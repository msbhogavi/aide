export interface LLMRequest {
  model: string;
  systemPrompt: string;
  userPrompt: string;
  maxTokens?: number;
  jsonMode?: boolean;
}

export interface LLMResponse {
  content: string;
  promptTokens: number;
  completionTokens: number;
}

const DEFAULT_LLM_TIMEOUT_MS = 60_000;
const DEFAULT_LLM_RETRIES = 2;

type Provider = 'anthropic' | 'openai-compatible' | 'circuit';

interface ResolvedConfig {
  provider: Provider;
  apiKey: string;
  baseUrl: string;
  model: string;
}

function getTimeoutMs(): number {
  const raw = Number(process.env['STEWARD_LLM_TIMEOUT_MS'] ?? DEFAULT_LLM_TIMEOUT_MS);
  return Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_LLM_TIMEOUT_MS;
}

function getRetryCount(): number {
  const raw = Number(process.env['STEWARD_LLM_RETRIES'] ?? DEFAULT_LLM_RETRIES);
  return Number.isFinite(raw) && raw >= 0 ? Math.floor(raw) : DEFAULT_LLM_RETRIES;
}

function isRetryableFetchError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return error.name === 'AbortError'
    || error.name === 'TimeoutError'
    || error instanceof TypeError;
}

async function fetchWithPolicy(
  url: string,
  init: RequestInit,
  label: string,
): Promise<Response> {
  const retries = getRetryCount();
  const timeoutMs = getTimeoutMs();
  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(url, {
        ...init,
        signal: controller.signal,
      });
      clearTimeout(timeout);
      return response;
    } catch (error) {
      clearTimeout(timeout);
      const err = error instanceof Error ? error : new Error(String(error));
      lastError = err;

      if (attempt < retries && isRetryableFetchError(err)) {
        process.stderr.write(
          `[steward] ${label} request failed (${err.name}: ${err.message}). Retrying ${attempt + 1}/${retries}...\n`,
        );
        continue;
      }
    }
  }

  if (lastError?.name === 'AbortError') {
    throw new Error(`${label} request timed out after ${timeoutMs}ms`);
  }

  throw new Error(`${label} request failed: ${lastError?.message ?? 'unknown error'}`);
}

// Circuit AI OAuth2 token cache with promise coalescing to prevent refresh races
let circuitTokenCache: { token: string; expiresAt: number } | null = null;
let inflightTokenRequest: Promise<string> | null = null;

async function getCircuitToken(): Promise<string> {
  const now = Date.now() / 1000;
  if (circuitTokenCache && now < circuitTokenCache.expiresAt - 60) {
    return circuitTokenCache.token;
  }

  // Coalesce concurrent refresh attempts into a single request
  if (inflightTokenRequest) {
    return inflightTokenRequest;
  }

  inflightTokenRequest = fetchCircuitToken();
  try {
    return await inflightTokenRequest;
  } finally {
    inflightTokenRequest = null;
  }
}

async function fetchCircuitToken(): Promise<string> {
  const clientId = process.env['CIRCUIT_CLIENT_ID'] ?? '';
  const clientSecret = process.env['CIRCUIT_CLIENT_SECRET'] ?? '';
  const tokenUrl = process.env['CIRCUIT_TOKEN_URL']
    ?? 'https://id.cisco.com/oauth2/default/v1/token';

  if (!clientId || !clientSecret) {
    throw new Error('CIRCUIT_CLIENT_ID and CIRCUIT_CLIENT_SECRET must be set for Circuit AI.');
  }

  const creds = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');

  const response = await fetchWithPolicy(tokenUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'Accept': '*/*',
      'Authorization': `Basic ${creds}`,
    },
    body: 'grant_type=client_credentials',
  }, 'Circuit AI token');

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Circuit AI token request failed (${response.status}): ${body}`);
  }

  const data = (await response.json()) as { access_token: string; expires_in?: number };
  const expiresIn = data.expires_in ?? 3600;
  const now = Date.now() / 1000;

  circuitTokenCache = {
    token: data.access_token,
    expiresAt: now + expiresIn,
  };

  return circuitTokenCache.token;
}

function resolveConfig(requestModel: string): ResolvedConfig {
  const providerEnv = process.env['STEWARD_PROVIDER']?.toLowerCase();
  const baseUrl = process.env['STEWARD_BASE_URL'];

  // Circuit AI (Cisco internal)
  if (providerEnv === 'circuit' || process.env['CIRCUIT_CLIENT_ID']) {
    return {
      provider: 'circuit',
      apiKey: '',  // token fetched dynamically via OAuth2
      baseUrl: process.env['CIRCUIT_CHAT_URL'] ?? 'https://chat-ai.cisco.com',
      model: requestModel || process.env['STEWARD_MODEL']
        || process.env['CIRCUIT_VISION_MODEL'] || process.env['CIRCUIT_MODEL'] || 'gpt-4.1',
    };
  }

  const apiKey = process.env['STEWARD_API_KEY'] ?? '';
  if (!apiKey) {
    throw new Error(
      'No LLM credentials found. Set STEWARD_API_KEY (for standard providers) '
      + 'or CIRCUIT_CLIENT_ID + CIRCUIT_CLIENT_SECRET (for Cisco Circuit AI).',
    );
  }

  // Explicit provider override
  if (providerEnv === 'anthropic') {
    return {
      provider: 'anthropic',
      apiKey,
      baseUrl: baseUrl ?? 'https://api.anthropic.com',
      model: requestModel || process.env['STEWARD_MODEL'] || 'claude-sonnet-4-20250514',
    };
  }

  if (providerEnv && providerEnv !== 'anthropic') {
    const defaultUrls: Record<string, string> = {
      openai: 'https://api.openai.com',
      openrouter: 'https://openrouter.ai/api',
      together: 'https://api.together.xyz',
      groq: 'https://api.groq.com/openai',
      fireworks: 'https://api.fireworks.ai/inference',
      ollama: 'http://localhost:11434',
    };
    return {
      provider: 'openai-compatible',
      apiKey,
      baseUrl: baseUrl ?? defaultUrls[providerEnv] ?? 'https://api.openai.com',
      model: requestModel || process.env['STEWARD_MODEL'] || 'gpt-4o',
    };
  }

  // Auto-detect from API key format
  if (apiKey.startsWith('sk-ant-')) {
    return {
      provider: 'anthropic',
      apiKey,
      baseUrl: baseUrl ?? 'https://api.anthropic.com',
      model: requestModel || process.env['STEWARD_MODEL'] || 'claude-sonnet-4-20250514',
    };
  }

  return {
    provider: 'openai-compatible',
    apiKey,
    baseUrl: baseUrl ?? 'https://api.openai.com',
    model: requestModel || process.env['STEWARD_MODEL'] || 'gpt-4o',
  };
}

export async function callLLM(request: LLMRequest): Promise<LLMResponse> {
  const config = resolveConfig(request.model);

  if (config.provider === 'anthropic') {
    return callAnthropic(config, request);
  }
  if (config.provider === 'circuit') {
    return callCircuit(config, request);
  }
  return callOpenAICompatible(config, request);
}

async function callAnthropic(
  config: ResolvedConfig,
  request: LLMRequest,
): Promise<LLMResponse> {
  const url = `${config.baseUrl}/v1/messages`;

  const response = await fetchWithPolicy(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': config.apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: config.model,
      max_tokens: request.maxTokens ?? 4096,
      system: request.systemPrompt,
      messages: [{ role: 'user', content: request.userPrompt }],
    }),
  }, 'Anthropic API');

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Anthropic API error (${response.status}): ${body}`);
  }

  const data = (await response.json()) as {
    content: Array<{ type: string; text: string }>;
    usage: { input_tokens: number; output_tokens: number };
  };

  const text = data.content
    .filter((b) => b.type === 'text')
    .map((b) => b.text)
    .join('');

  return {
    content: text,
    promptTokens: data.usage.input_tokens,
    completionTokens: data.usage.output_tokens,
  };
}

async function callCircuit(
  config: ResolvedConfig,
  request: LLMRequest,
): Promise<LLMResponse> {
  const token = await getCircuitToken();
  const appKey = process.env['CIRCUIT_APP_KEY'] ?? '';

  // Azure-style endpoint: {baseUrl}/openai/deployments/{model}/chat/completions
  const url = `${config.baseUrl}/openai/deployments/${config.model}/chat/completions?api-version=2024-12-01-preview`;

  const body: Record<string, unknown> = {
    messages: [
      { role: 'system', content: request.systemPrompt },
      { role: 'user', content: request.userPrompt },
    ],
    max_tokens: request.maxTokens ?? 4096,
    temperature: 0,
    user: JSON.stringify({ appkey: appKey }),
  };

  if (request.jsonMode) {
    body['response_format'] = { type: 'json_object' };
  }

  const response = await fetchWithPolicy(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'api-key': token,
    },
    body: JSON.stringify(body),
  }, 'Circuit AI');

  if (!response.ok) {
    const respBody = await response.text();
    throw new Error(`Circuit AI error (${response.status}): ${respBody}`);
  }

  const data = (await response.json()) as {
    choices: Array<{ message: { content: string } }>;
    usage?: { prompt_tokens: number; completion_tokens: number };
  };

  return {
    content: data.choices[0]?.message.content ?? '',
    promptTokens: data.usage?.prompt_tokens ?? 0,
    completionTokens: data.usage?.completion_tokens ?? 0,
  };
}

async function callOpenAICompatible(
  config: ResolvedConfig,
  request: LLMRequest,
): Promise<LLMResponse> {
  const url = `${config.baseUrl}/v1/chat/completions`;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${config.apiKey}`,
  };

  if (config.baseUrl.includes('openrouter.ai')) {
    headers['HTTP-Referer'] = 'https://github.com/steward-ai/steward';
    headers['X-Title'] = 'Steward';
  }

  const response = await fetchWithPolicy(url, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model: config.model,
      max_tokens: request.maxTokens ?? 4096,
      messages: [
        { role: 'system', content: request.systemPrompt },
        { role: 'user', content: request.userPrompt },
      ],
    }),
  }, 'LLM API');

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`LLM API error (${response.status}): ${body}`);
  }

  const data = (await response.json()) as {
    choices: Array<{ message: { content: string } }>;
    usage?: { prompt_tokens: number; completion_tokens: number };
  };

  return {
    content: data.choices[0]?.message.content ?? '',
    promptTokens: data.usage?.prompt_tokens ?? 0,
    completionTokens: data.usage?.completion_tokens ?? 0,
  };
}

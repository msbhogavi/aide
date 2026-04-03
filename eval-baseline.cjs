const fs = require('fs');
const path = require('path');

for (const line of fs.readFileSync(path.join(__dirname, '.env'), 'utf-8').split('\n')) {
  const t = line.trim();
  if (!t || t.startsWith('#') || !t.includes('=')) continue;
  const i = t.indexOf('=');
  const k = t.slice(0, i).trim(), v = t.slice(i + 1).trim();
  if (k && !process.env[k]) process.env[k] = v;
}

const question = process.argv[2];
const filesArg = process.argv.slice(3);

if (!question || filesArg.length === 0) {
  console.error('Usage: node eval-baseline.cjs "<question>" file1 file2 ...');
  process.exit(1);
}

const fileContents = filesArg.map(f => {
  const content = fs.readFileSync(f, 'utf-8');
  const rel = path.relative(process.cwd(), f);
  return `=== ${rel} ===\n${content}`;
}).join('\n\n');

const systemPrompt = `You are a senior engineer answering questions about a codebase.
You have been given the contents of specific files below. Answer the question accurately
based only on the provided file contents. Cite file names when making claims.

${fileContents}`;

async function getCircuitToken() {
  const clientId = process.env['CIRCUIT_CLIENT_ID'] || '';
  const clientSecret = process.env['CIRCUIT_CLIENT_SECRET'] || '';
  const tokenUrl = process.env['CIRCUIT_TOKEN_URL'] || 'https://id.cisco.com/oauth2/default/v1/token';
  const creds = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');

  const resp = await fetch(tokenUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'Accept': '*/*',
      'Authorization': `Basic ${creds}`,
    },
    body: 'grant_type=client_credentials',
  });
  if (!resp.ok) throw new Error(`Token error ${resp.status}: ${await resp.text()}`);
  const data = await resp.json();
  return data.access_token;
}

async function run() {
  const token = await getCircuitToken();
  const chatUrl = process.env['CIRCUIT_CHAT_URL'] || 'https://chat-ai.cisco.com';
  const model = process.env['STEWARD_MODEL'] || process.env['CIRCUIT_MODEL'] || 'gpt-4.1';
  const appKey = process.env['CIRCUIT_APP_KEY'] || '';

  const url = `${chatUrl}/openai/deployments/${model}/chat/completions?api-version=2024-12-01-preview`;
  const start = Date.now();

  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'api-key': token },
    body: JSON.stringify({
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: question },
      ],
      max_tokens: 4096,
      temperature: 0,
      user: JSON.stringify({ appkey: appKey }),
    }),
  });

  if (!resp.ok) throw new Error(`LLM error ${resp.status}: ${await resp.text()}`);
  const data = await resp.json();
  const elapsed = Date.now() - start;

  console.log(JSON.stringify({
    question,
    files: filesArg.map(f => path.relative(process.cwd(), f)),
    elapsedMs: elapsed,
    answer: data.choices[0]?.message?.content || '',
    promptTokens: data.usage?.prompt_tokens || 0,
    completionTokens: data.usage?.completion_tokens || 0,
  }, null, 2));
}

run().catch(e => { console.error('Fatal:', e.message); process.exit(1); });

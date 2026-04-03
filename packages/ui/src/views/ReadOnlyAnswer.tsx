interface ReadOnlyAnswerProps {
  response: {
    answer: string;
    referencedFiles: string[];
    confidence: 'high' | 'medium' | 'low';
  };
  onNewTask: () => void;
}

const confidenceLabels: Record<string, string> = {
  high: 'High confidence',
  medium: 'Medium confidence',
  low: 'Low confidence',
};

export function ReadOnlyAnswer({ response, onNewTask }: ReadOnlyAnswerProps) {
  return (
    <div className="phase read-only-answer">
      <div className="phase-header">
        <h2>Response</h2>
        <span className={`confidence-badge ${response.confidence}`}>
          {confidenceLabels[response.confidence]}
        </span>
      </div>
      <div className="phase-body">
        <div className="answer-text">
          {response.answer}
        </div>

        {response.referencedFiles.length > 0 && (
          <div className="referenced-files">
            <h3>Referenced files</h3>
            <ul>
              {response.referencedFiles.map((f, i) => (
                <li key={i}><code>{f}</code></li>
              ))}
            </ul>
          </div>
        )}
      </div>
      <div className="btn-row">
        <button className="btn primary" onClick={onNewTask}>
          New Task
        </button>
      </div>
    </div>
  );
}

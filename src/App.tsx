import { FormEvent, useMemo, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Circle, Loader2, Play, Square } from 'lucide-react';
import MermaidPreview from './components/MermaidPreview';
import { parseSseStream, SsePayload } from './utils/sse';

type FormState = {
  username: string;
  repo: string;
  github_pat: string;
  api_key: string;
};

type TimelineItem = {
  status: string;
  label: string;
  tone: 'active' | 'done' | 'error';
};

const STATUS_LABELS: Record<string, string> = {
  started: 'Started',
  explanation_sent: 'Explanation request sent',
  explanation: 'Explanation received',
  explanation_chunk: 'Writing explanation',
  graph_sent: 'Graph request sent',
  graph: 'Graph received',
  graph_retry: 'Retrying graph',
  graph_validating: 'Validating graph',
  diagram_compiling: 'Compiling diagram',
  complete: 'Complete',
  error: 'Error',
};

const initialForm: FormState = {
  username: '',
  repo: '',
  github_pat: '',
  api_key: '',
};

function App() {
  const [form, setForm] = useState<FormState>(initialForm);
  const [timeline, setTimeline] = useState<TimelineItem[]>([]);
  const [explanation, setExplanation] = useState('');
  const [diagram, setDiagram] = useState('');
  const [graph, setGraph] = useState<unknown>(null);
  const [techStacks, setTechStacks] = useState<string[]>([]);
  const [finalResponse, setFinalResponse] = useState<SsePayload | null>(null);
  const [error, setError] = useState<{ code?: string; message: string } | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const apiBaseUrl = useMemo(() => {
    return (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '');
  }, []);

  const updateForm = (field: keyof FormState, value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const appendTimeline = (status: string, tone: TimelineItem['tone'] = 'active') => {
    setTimeline((current) => {
      const next = current.map((item) =>
        item.tone === 'active' ? { ...item, tone: 'done' as const } : item,
      );
      return [
        ...next,
        {
          status,
          label: STATUS_LABELS[status] ?? status,
          tone,
        },
      ];
    });
  };

  const resetResultState = () => {
    setTimeline([]);
    setExplanation('');
    setDiagram('');
    setGraph(null);
    setTechStacks([]);
    setFinalResponse(null);
    setError(null);
  };

  const handleMessage = (message: SsePayload) => {
    appendTimeline(message.status, message.status === 'error' ? 'error' : 'active');

    if (message.status === 'explanation_chunk') {
      setExplanation((current) => current + String(message.chunk ?? message.explanation ?? ''));
    }

    if (message.status === 'explanation' && typeof message.explanation === 'string') {
      setExplanation(message.explanation);
    }

    if (message.status === 'graph') {
      setGraph(message.graph ?? message.payload ?? message);
    }

    if (message.status === 'complete') {
      setFinalResponse(message);
      if (typeof message.diagram === 'string') {
        setDiagram(message.diagram);
      }
      if (typeof message.explanation === 'string') {
        setExplanation(message.explanation);
      }
      if (message.graph !== undefined || message.payload !== undefined) {
        setGraph(message.graph ?? message.payload);
      }
      setTechStacks(normalizeTechStacks(message.techStacks ?? message.tech_stacks));
      setTimeline((current) => current.map((item) => ({ ...item, tone: 'done' })));
    }

    if (message.status === 'error') {
      setError({
        code: message.error_code,
        message: String(message.error ?? message.message ?? 'Unknown stream error'),
      });
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    resetResultState();

    if (!apiBaseUrl) {
      setError({ message: 'VITE_API_BASE_URL is not configured.' });
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setIsGenerating(true);

    try {
      const response = await fetch(`${apiBaseUrl}/generate/stream`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream',
        },
        body: JSON.stringify({
          username: form.username.trim(),
          repo: form.repo.trim(),
          github_pat: form.github_pat,
          ...(form.api_key.trim() ? { api_key: form.api_key.trim() } : {}),
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`Request failed with HTTP ${response.status}`);
      }

      if (!response.body) {
        throw new Error('Response body is empty.');
      }

      for await (const message of parseSseStream(response.body, controller.signal)) {
        handleMessage(message);
      }
    } catch (caught) {
      if (caught instanceof DOMException && caught.name === 'AbortError') {
        appendTimeline('aborted', 'error');
        setError({ message: 'Request was cancelled.' });
      } else {
        setError({
          message: caught instanceof Error ? caught.message : 'Unexpected request failure.',
        });
      }
    } finally {
      setIsGenerating(false);
      abortRef.current = null;
    }
  };

  const handleAbort = () => {
    abortRef.current?.abort();
  };

  return (
    <main className="app-shell">
      <section className="workspace">
        <header className="page-header">
          <div>
            <p className="eyebrow">Repository Generator</p>
            <h1>GitHub SSE Generate Dashboard</h1>
          </div>
          <div className={`run-state ${isGenerating ? 'running' : ''}`}>
            {isGenerating ? <Loader2 size={18} /> : <Circle size={18} />}
            {isGenerating ? 'Streaming' : 'Idle'}
          </div>
        </header>

        <div className="content-grid">
          <form className="input-panel" onSubmit={handleSubmit}>
            <label>
              <span>Username</span>
              <input
                value={form.username}
                onChange={(event) => updateForm('username', event.target.value)}
                placeholder="octocat"
                required
              />
            </label>

            <label>
              <span>Repository</span>
              <input
                value={form.repo}
                onChange={(event) => updateForm('repo', event.target.value)}
                placeholder="hello-world"
                required
              />
            </label>

            <label>
              <span>GitHub PAT</span>
              <input
                type="password"
                value={form.github_pat}
                onChange={(event) => updateForm('github_pat', event.target.value)}
                placeholder="ghp_..."
                required
              />
            </label>

            <label>
              <span>API Key</span>
              <input
                type="password"
                value={form.api_key}
                onChange={(event) => updateForm('api_key', event.target.value)}
                placeholder="Optional"
              />
            </label>

            <div className="button-row">
              <button className="primary-button" type="submit" disabled={isGenerating}>
                {isGenerating ? <Loader2 size={18} /> : <Play size={18} />}
                Generate
              </button>
              <button
                className="secondary-button"
                type="button"
                onClick={handleAbort}
                disabled={!isGenerating}
              >
                <Square size={17} />
                Cancel
              </button>
            </div>
          </form>

          <section className="timeline-panel">
            <div className="panel-heading">
              <h2>Timeline</h2>
              <span>{timeline.length} events</span>
            </div>
            <ol className="timeline">
              {timeline.length === 0 ? (
                <li className="empty-state">No stream events yet.</li>
              ) : (
                timeline.map((item, index) => (
                  <li className={item.tone} key={`${item.status}-${index}`}>
                    {item.tone === 'done' ? (
                      <CheckCircle2 size={18} />
                    ) : item.tone === 'error' ? (
                      <AlertCircle size={18} />
                    ) : (
                      <Loader2 size={18} />
                    )}
                    <span>{item.label}</span>
                  </li>
                ))
              )}
            </ol>
          </section>
        </div>

        {error && (
          <section className="error-panel">
            <AlertCircle size={20} />
            <div>
              <strong>{error.code ?? 'Stream error'}</strong>
              <p>{error.message}</p>
            </div>
          </section>
        )}

        <section className="result-grid">
          <article className="result-panel">
            <div className="panel-heading">
              <h2>Explanation</h2>
              <span>{explanation.length} chars</span>
            </div>
            <pre className="text-preview">{explanation || 'Waiting for explanation chunks.'}</pre>
          </article>

          <article className="result-panel">
            <div className="panel-heading">
              <h2>Graph JSON</h2>
              <span>{graph ? 'ready' : 'pending'}</span>
            </div>
            <pre className="json-preview">
              {graph ? JSON.stringify(graph, null, 2) : 'Waiting for graph payload.'}
            </pre>
          </article>

          <article className="result-panel tech-stack-panel">
            <div className="panel-heading">
              <h2>Tech Stacks</h2>
              <span>{techStacks.length ? `${techStacks.length} items` : 'pending'}</span>
            </div>
            {techStacks.length ? (
              <ul className="tech-stack-list">
                {techStacks.map((techStack) => (
                  <li key={techStack}>{techStack}</li>
                ))}
              </ul>
            ) : (
              <div className="tech-stack-empty">Waiting for tech stack data.</div>
            )}
          </article>

          <article className="result-panel final-response-panel">
            <div className="panel-heading">
              <h2>Final Response</h2>
              <span>{finalResponse ? 'complete' : 'pending'}</span>
            </div>
            <pre className="json-preview">
              {finalResponse
                ? JSON.stringify(finalResponse, null, 2)
                : 'Waiting for complete payload.'}
            </pre>
          </article>
        </section>

        <section className="diagram-panel">
          <div className="panel-heading">
            <h2>Mermaid Diagram</h2>
            <span>{diagram ? 'rendered' : 'pending'}</span>
          </div>
          <MermaidPreview chart={diagram} />
        </section>
      </section>
    </main>
  );
}

function normalizeTechStacks(techStacks: unknown): string[] {
  if (!Array.isArray(techStacks)) {
    return [];
  }

  return techStacks.filter((item): item is string => typeof item === 'string');
}

export default App;

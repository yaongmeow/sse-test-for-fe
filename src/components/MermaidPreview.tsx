import { useEffect, useId, useState } from 'react';
import mermaid from 'mermaid';

mermaid.initialize({
  startOnLoad: false,
  securityLevel: 'strict',
  theme: 'neutral',
});

type MermaidPreviewProps = {
  chart: string;
};

function MermaidPreview({ chart }: MermaidPreviewProps) {
  const id = useId().replace(/:/g, '');
  const [svg, setSvg] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;

    async function renderChart() {
      if (!chart.trim()) {
        setSvg('');
        setError('');
        return;
      }

      try {
        const result = await mermaid.render(`diagram-${id}`, chart);
        if (!cancelled) {
          setSvg(result.svg);
          setError('');
        }
      } catch (caught) {
        if (!cancelled) {
          setSvg('');
          setError(caught instanceof Error ? caught.message : 'Failed to render diagram.');
        }
      }
    }

    renderChart();

    return () => {
      cancelled = true;
    };
  }, [chart, id]);

  if (error) {
    return <pre className="diagram-error">{error}</pre>;
  }

  if (!svg) {
    return <div className="diagram-empty">Waiting for compiled diagram.</div>;
  }

  return <div className="diagram-render" dangerouslySetInnerHTML={{ __html: svg }} />;
}

export default MermaidPreview;

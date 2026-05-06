export type GenerateStatus =
  | 'started'
  | 'explanation_sent'
  | 'explanation'
  | 'explanation_chunk'
  | 'graph_sent'
  | 'graph'
  | 'graph_retry'
  | 'graph_validating'
  | 'diagram_compiling'
  | 'complete'
  | 'error'
  | string;

export type SsePayload = {
  status: GenerateStatus;
  explanation?: string;
  chunk?: string;
  diagram?: string;
  graph?: unknown;
  techStacks?: string[];
  tech_stacks?: string[];
  payload?: unknown;
  error?: string;
  message?: string;
  error_code?: string;
  [key: string]: unknown;
};

export function parseSseMessage(rawMessage: string): SsePayload | null {
  const dataLines = rawMessage
    .split(/\r?\n/)
    .filter((line) => line.startsWith('data:'))
    .map((line) => line.slice(5).trimStart());

  if (dataLines.length === 0) {
    return null;
  }

  const data = dataLines.join('\n').trim();
  if (!data || data === '[DONE]') {
    return null;
  }

  return JSON.parse(data) as SsePayload;
}

export async function* parseSseStream(
  stream: ReadableStream<Uint8Array>,
  signal?: AbortSignal,
): AsyncGenerator<SsePayload> {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    while (true) {
      if (signal?.aborted) {
        throw new DOMException('The operation was aborted.', 'AbortError');
      }

      const { value, done } = await reader.read();
      if (done) {
        break;
      }

      buffer += decoder.decode(value, { stream: true });

      let separatorIndex = findMessageSeparator(buffer);
      while (separatorIndex >= 0) {
        const rawMessage = buffer.slice(0, separatorIndex);
        buffer = buffer.slice(separatorIndex + separatorLength(buffer, separatorIndex));

        const parsed = parseSseMessage(rawMessage);
        if (parsed) {
          yield parsed;
        }

        separatorIndex = findMessageSeparator(buffer);
      }
    }

    buffer += decoder.decode();
    const tail = buffer.trim();
    if (tail) {
      const parsed = parseSseMessage(tail);
      if (parsed) {
        yield parsed;
      }
    }
  } finally {
    reader.releaseLock();
  }
}

function findMessageSeparator(value: string): number {
  const lf = value.indexOf('\n\n');
  const crlf = value.indexOf('\r\n\r\n');

  if (lf === -1) {
    return crlf;
  }

  if (crlf === -1) {
    return lf;
  }

  return Math.min(lf, crlf);
}

function separatorLength(value: string, index: number): number {
  return value.startsWith('\r\n\r\n', index) ? 4 : 2;
}

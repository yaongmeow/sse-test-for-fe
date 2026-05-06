import { describe, expect, it } from 'vitest';
import { parseSseMessage, parseSseStream } from './sse';

function streamFromChunks(chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();

  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(encoder.encode(chunk));
      }
      controller.close();
    },
  });
}

describe('SSE parser', () => {
  it('parses a single data message', () => {
    expect(parseSseMessage('data: {"status":"started"}')).toEqual({
      status: 'started',
    });
  });

  it('buffers chunks split across message boundaries', async () => {
    const stream = streamFromChunks([
      'data: {"status":"started"}\n\n',
      'data: {"status":"explanation_chunk","chunk":"Hel',
      'lo"}\n\ndata: {"status":"complete","diagram":"graph TD; A-->B"}\n\n',
    ]);

    const messages = [];
    for await (const message of parseSseStream(stream)) {
      messages.push(message);
    }

    expect(messages).toEqual([
      { status: 'started' },
      { status: 'explanation_chunk', chunk: 'Hello' },
      { status: 'complete', diagram: 'graph TD; A-->B' },
    ]);
  });

  it('supports CRLF separated SSE messages', async () => {
    const stream = streamFromChunks([
      'data: {"status":"graph_validating"}\r\n\r\n',
      'data: {"status":"diagram_compiling"}\r\n\r\n',
    ]);

    const messages = [];
    for await (const message of parseSseStream(stream)) {
      messages.push(message.status);
    }

    expect(messages).toEqual(['graph_validating', 'diagram_compiling']);
  });
});

import {
  parseJsonEventStream,
  readUIMessageStream,
  uiMessageChunkSchema,
  type UIMessage,
} from "ai";

function toUIMessageChunkStream(body: ReadableStream<Uint8Array>) {
  return parseJsonEventStream({
    stream: body,
    schema: uiMessageChunkSchema,
  }).pipeThrough(
    new TransformStream({
      transform(chunk, controller) {
        if (!chunk.success) throw chunk.error;
        controller.enqueue(chunk.value);
      },
    }),
  );
}

export async function consumeAssistantStream(
  body: ReadableStream<Uint8Array>,
  messageId: string,
  onMessage: (message: UIMessage) => void,
) {
  const stream = readUIMessageStream({
    stream: toUIMessageChunkStream(body),
    message: {
      id: messageId,
      role: "assistant",
      parts: [],
    },
  });

  for await (const message of stream) {
    onMessage(message);
  }
}

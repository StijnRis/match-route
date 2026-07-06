import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  hasToolCall,
  stepCountIs,
  streamText,
  type UIMessage,
  type UIMessageChunk,
} from "ai";
import { INTERACTION_WIDGET_TOOL_NAMES } from "@/lib/ai/interaction-tools";
import {
  getRetryDelayMs,
  getTripModel,
  isRetryableError,
  MODEL_MAX_ATTEMPTS,
  TRIP_MODEL_ID,
} from "@/lib/ai/model";

type StreamChatParams = {
  system: string;
  messages: UIMessage[];
  tools: ReturnType<typeof import("@/lib/ai/tools").createTripTools>;
  onFinish: NonNullable<Parameters<typeof streamText>[0]["onFinish"]>;
};

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isMeaningfulChunk(chunk: UIMessageChunk) {
  return (
    chunk.type === "text-delta" ||
    chunk.type === "reasoning-delta" ||
    chunk.type === "tool-input-start" ||
    chunk.type === "tool-input-available" ||
    chunk.type === "tool-output-available"
  );
}

async function readUntilMeaningfulOrError(source: ReadableStream<UIMessageChunk>) {
  const reader = source.getReader();
  const prefix: UIMessageChunk[] = [];
  let sawMeaningful = false;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      if (value.type === "error") {
        const err = new Error(value.errorText);
        (err as { statusCode?: number }).statusCode = 500;
        throw err;
      }

      prefix.push(value);
      if (isMeaningfulChunk(value)) {
        sawMeaningful = true;
        break;
      }
    }
  } catch (error) {
    await reader.cancel().catch(() => {});
    throw error;
  }

  return { prefix, reader, sawMeaningful };
}

function continueStream(
  prefix: UIMessageChunk[],
  reader: ReadableStreamDefaultReader<UIMessageChunk>,
) {
  return new ReadableStream<UIMessageChunk>({
    async start(controller) {
      for (const chunk of prefix) {
        controller.enqueue(chunk);
      }
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          controller.enqueue(value);
        }
        controller.close();
      } catch (error) {
        controller.error(error);
      }
    },
  });
}

export async function streamChatWithRetry(
  params: StreamChatParams,
): Promise<Response> {
  let lastError: unknown;

  for (let attempt = 1; attempt <= MODEL_MAX_ATTEMPTS; attempt++) {
    if (attempt > 1) {
      const delay = getRetryDelayMs(attempt);
      console.warn(
        `[chat] retrying in ${delay}ms (attempt ${attempt}/${MODEL_MAX_ATTEMPTS})…`,
      );
      await sleep(delay);
    }

    console.info(
      `[chat] stream attempt ${attempt}/${MODEL_MAX_ATTEMPTS} (${TRIP_MODEL_ID})`,
    );

    let finishPermitted = false;

    try {
      const result = streamText({
        model: getTripModel(),
        system: params.system,
        messages: await convertToModelMessages(params.messages),
        tools: params.tools,
        stopWhen: [
          stepCountIs(8),
          hasToolCall(...INTERACTION_WIDGET_TOOL_NAMES),
        ],
        maxRetries: 0,
        onError: ({ error }) => {
          console.error(`[chat] stream error (${TRIP_MODEL_ID})`, error);
        },
        onFinish: async (event) => {
          if (!finishPermitted) return;
          await params.onFinish(event);
        },
      });

      const source = result.toUIMessageStream({
        onError: (error) => {
          console.error("[chat] ui stream error", error);
          return friendlyStreamError(error);
        },
      });

      const { prefix, reader, sawMeaningful } =
        await readUntilMeaningfulOrError(source);

      if (!sawMeaningful) {
        await reader.cancel().catch(() => {});
        throw new Error("Stream ended before any response content");
      }

      finishPermitted = true;
      console.info(`[chat] stream started (${TRIP_MODEL_ID})`);

      return createUIMessageStreamResponse({
        stream: continueStream(prefix, reader),
      });
    } catch (error) {
      lastError = error;
      console.error(`[chat] attempt ${attempt} failed`, error);

      if (!isRetryableError(error) || attempt >= MODEL_MAX_ATTEMPTS) break;
    }
  }

  const message = friendlyStreamError(lastError);

  return Response.json({ error: message }, { status: 502 });
}

export function friendlyStreamError(error: unknown): string {
  if (!error || typeof error !== "object") {
    return "The AI service had a temporary problem. Please try again.";
  }

  const err = error as { message?: string; statusCode?: number };
  if (err.statusCode === 500 || err.message?.includes("Internal error")) {
    return "The AI service had a temporary problem. Please try again in a moment.";
  }

  if (typeof err.message === "string" && err.message.trim()) {
    return err.message;
  }

  return "Something went wrong while generating a response. Please try again.";
}

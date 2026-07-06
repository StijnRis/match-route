import { google } from "@ai-sdk/google";

export const TRIP_MODEL_ID = "gemini-3.1-flash-lite" as const;

export function getTripModel() {
  return google(TRIP_MODEL_ID);
}

export function isRetryableError(error: unknown): boolean {
  if (!error || typeof error !== "object") return true;

  const err = error as {
    name?: string;
    reason?: string;
    message?: string;
    statusCode?: number;
    lastError?: { statusCode?: number };
    cause?: { statusCode?: number };
    errors?: Array<{ statusCode?: number }>;
  };

  const statusCode =
    err.statusCode ??
    err.lastError?.statusCode ??
    err.cause?.statusCode ??
    err.errors?.find((e) => e.statusCode)?.statusCode;

  if (statusCode === 401 || statusCode === 403) return false;
  if (statusCode === 500 || statusCode === 502 || statusCode === 503 || statusCode === 429) {
    return true;
  }

  if ("isRetryable" in err && err.isRetryable === true) return true;
  if ("isRetryable" in err && err.isRetryable === false) return false;

  const message = err.message?.toLowerCase() ?? "";
  if (
    message.includes("internal error") ||
    message.includes("stream interrupted") ||
    message.includes("overloaded") ||
    message.includes("rate limit")
  ) {
    return true;
  }

  return true;
}

export const MODEL_RETRY_DELAY_MS = 2000;
export const MODEL_MAX_ATTEMPTS = 3;

export function getRetryDelayMs(attempt: number) {
  return MODEL_RETRY_DELAY_MS * 2 ** Math.max(0, attempt - 2);
}

/** @deprecated use getTripModel() */
export const tripModel = getTripModel();

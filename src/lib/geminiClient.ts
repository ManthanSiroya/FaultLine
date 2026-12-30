import { GoogleGenAI, ThinkingLevel, type Schema } from "@google/genai";

export type FaultLineThinkingLevel = "MINIMAL" | "LOW" | "MEDIUM";

export class GeminiClientError extends Error {
  public readonly code: string;
  public readonly status: number;

  constructor(message: string, options?: { code?: string; status?: number }) {
    super(message);
    this.name = "GeminiClientError";
    this.code = options?.code ?? "UPSTREAM_ERROR";
    this.status = options?.status ?? 502;
  }
}

export interface GenerateStructuredJsonParams {
  systemInstruction?: string;
  prompt: string;
  responseSchema: Schema;
  temperature?: number;
  timeoutMs?: number;
  thinkingLevel?: FaultLineThinkingLevel;
  signal?: AbortSignal;
}

export interface GenerateStructuredJsonResult<T> {
  data: T;
  modelUsed: string;
}

const DEFAULT_TIMEOUT_MS = 25_000;
const TRANSIENT_RETRY_DELAY_MS = 400;

function getModelChain(): string[] {
  const candidates = [
    process.env.GEMINI_MODEL?.trim(),
    "gemini-helium",
    "gemini-3.5-flash-lite",
    "gemini-4-hydrogen",
  ];
  const seen = new Set<string>();
  const chain: string[] = [];

  for (const model of candidates) {
    if (!model || seen.has(model)) continue;
    seen.add(model);
    chain.push(model);
  }
  return chain;
}

function toSdkThinkingLevel(level: FaultLineThinkingLevel): ThinkingLevel {
  switch (level) {
    case "MINIMAL":
      return ThinkingLevel.MINIMAL;
    case "MEDIUM":
      return ThinkingLevel.MEDIUM;
    case "LOW":
    default:
      return ThinkingLevel.LOW;
  }
}

function createAbortError(message = "Request aborted by caller."): Error {
  const err = new Error(message);
  err.name = "AbortError";
  return err;
}

function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) {
    return Promise.reject(createAbortError());
  }
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      cleanup();
      resolve();
    }, ms);
    const onAbort = () => {
      cleanup();
      reject(createAbortError());
    };
    const cleanup = () => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

function extractStatusCode(error: unknown): number | undefined {
  if (!error || typeof error !== "object") return undefined;
  const record = error as Record<string, unknown>;
  if (typeof record.status === "number") return record.status;
  if (typeof record.statusCode === "number") return record.statusCode;
  if (typeof record.code === "number") return record.code;
  return undefined;
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}

function isAbortSignalError(error: unknown, callerSignal?: AbortSignal): boolean {
  if (callerSignal?.aborted) return true;
  if (error instanceof Error && error.name === "AbortError") return true;
  return false;
}

function isTimeoutError(error: unknown): boolean {
  if (error instanceof Error && error.name === "TimeoutError") return true;
  const msg = getErrorMessage(error).toUpperCase();
  return msg.includes("TIMED OUT") || msg.includes("TIMEOUT");
}

function isNotFoundError(error: unknown): boolean {
  const status = extractStatusCode(error);
  if (status === 404) return true;
  const msg = getErrorMessage(error).toUpperCase();
  return (
    msg.includes("NOT_FOUND") ||
    msg.includes("404") ||
    msg.includes("MODEL IS NOT FOUND") ||
    msg.includes("DOES NOT EXIST") ||
    msg.includes("DEPRECATED")
  );
}

function isInvalidThinkingConfigError(error: unknown): boolean {
  const status = extractStatusCode(error);
  const msg = getErrorMessage(error).toUpperCase();
  const isBadArg = status === 400 || msg.includes("INVALID_ARGUMENT") || msg.includes("400");
  return (
    isBadArg &&
    (msg.includes("THINKING") || msg.includes("THINKING_CONFIG") || msg.includes("THINKING_LEVEL"))
  );
}

function isTransientError(error: unknown): boolean {
  const status = extractStatusCode(error);
  if (status === 429 || status === 503 || status === 500 || status === 504) return true;
  const msg = getErrorMessage(error).toUpperCase();
  return (
    msg.includes("429") ||
    msg.includes("503") ||
    msg.includes("UNAVAILABLE") ||
    msg.includes("RESOURCE_EXHAUSTED") ||
    msg.includes("OVERLOADED") ||
    msg.includes("ECONNRESET") ||
    msg.includes("ETIMEDOUT") ||
    msg.includes("FETCH FAILED") ||
    msg.includes("SOCKET") ||
    msg.includes("NETWORK")
  );
}

function stripJsonFences(text: string): string {
  const trimmed = text.trim();
  if (trimmed.startsWith("```")) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();
  }
  return trimmed;
}

async function runSingleAttempt<T>(
  ai: GoogleGenAI,
  model: string,
  params: GenerateStructuredJsonParams,
  timeoutMs: number,
  useThinkingConfig: boolean
): Promise<T> {
  if (params.signal?.aborted) {
    throw createAbortError();
  }

  const attemptController = new AbortController();
  let timedOut = false;

  const onCallerAbort = () => {
    attemptController.abort(createAbortError());
  };
  params.signal?.addEventListener("abort", onCallerAbort, { once: true });

  const timeoutHandle = setTimeout(() => {
    timedOut = true;
    const timeoutErr = new Error(`Model ${model} timed out after ${timeoutMs}ms.`);
    timeoutErr.name = "TimeoutError";
    attemptController.abort(timeoutErr);
  }, timeoutMs);

  const effectiveLevel: FaultLineThinkingLevel =
    params.thinkingLevel ?? (model === "gemini-3.5-flash-lite" ? "MINIMAL" : "LOW");

  const raceTimeoutPromise = new Promise<never>((_, reject) => {
    const hardTimer = setTimeout(() => {
      timedOut = true;
      const err = new Error(`Model ${model} timed out after ${timeoutMs}ms.`);
      err.name = "TimeoutError";
      reject(err);
    }, timeoutMs + 250);
    attemptController.signal.addEventListener(
      "abort",
      () => {
        clearTimeout(hardTimer);
        if (params.signal?.aborted) {
          reject(createAbortError());
        } else if (timedOut) {
          const err = new Error(`Model ${model} timed out after ${timeoutMs}ms.`);
          err.name = "TimeoutError";
          reject(err);
        }
      },
      { once: true }
    );
  });

  try {
    const generatePromise = ai.models.generateContent({
      model,
      contents: params.prompt,
      config: {
        ...(params.systemInstruction
          ? { systemInstruction: params.systemInstruction }
          : {}),
        responseMimeType: "application/json",
        responseSchema: params.responseSchema,
        ...(params.temperature !== undefined
          ? { temperature: params.temperature }
          : {}),
        ...(useThinkingConfig
          ? {
              thinkingConfig: {
                thinkingLevel: toSdkThinkingLevel(effectiveLevel),
              },
            }
          : {}),
        abortSignal: attemptController.signal,
      },
    });

    const response = await Promise.race([generatePromise, raceTimeoutPromise]);

    const rawText = response.text?.trim();
    if (!rawText) {
      throw new Error("Empty structured response received from model.");
    }

    try {
      return JSON.parse(stripJsonFences(rawText)) as T;
    } catch (parseErr) {
      throw new Error(
        `Invalid JSON response: ${parseErr instanceof Error ? parseErr.message : String(parseErr)}`
      );
    }
  } catch (error) {
    if (params.signal?.aborted) {
      throw createAbortError();
    }
    if (timedOut) {
      const err = new Error(`Model ${model} timed out after ${timeoutMs}ms.`);
      err.name = "TimeoutError";
      throw err;
    }
    throw error;
  } finally {
    clearTimeout(timeoutHandle);
    params.signal?.removeEventListener("abort", onCallerAbort);
  }
}

export async function generateStructuredJson<T>(
  params: GenerateStructuredJsonParams
): Promise<GenerateStructuredJsonResult<T>> {
  if (params.signal?.aborted) {
    throw createAbortError();
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new GeminiClientError(
      "GEMINI_API_KEY is not configured. Switch to Instant Demo mode or add your key in .env.local.",
      { code: "MISSING_API_KEY", status: 503 }
    );
  }

  const ai = new GoogleGenAI({ apiKey });
  const models = getModelChain();
  const timeoutMs = params.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const attemptErrors: string[] = [];
  let sawTransientFailure = false;

  for (const model of models) {
    if (params.signal?.aborted) {
      throw createAbortError();
    }

    let useThinkingConfig = true;
    let retriedWithoutThinking = false;

    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const data = await runSingleAttempt<T>(
          ai,
          model,
          params,
          timeoutMs,
          useThinkingConfig
        );
        return { data, modelUsed: model };
      } catch (error) {
        if (isAbortSignalError(error, params.signal)) {
          throw createAbortError();
        }

        const message = getErrorMessage(error);

        // Model rejected thinkingConfig: retry immediately once without thinkingConfig
        if (useThinkingConfig && !retriedWithoutThinking && isInvalidThinkingConfigError(error)) {
          console.warn(`[geminiClient] ${model} rejected thinkingConfig; retrying without it.`);
          useThinkingConfig = false;
          retriedWithoutThinking = true;
          attempt -= 1;
          continue;
        }

        // Timeout or 404/NOT_FOUND: immediately advance to next fallback model
        if (isTimeoutError(error)) {
          console.warn(`[geminiClient] ${model} timed out after ${timeoutMs}ms; failing over.`);
          sawTransientFailure = true;
          attemptErrors.push(`${model}: ${message}`);
          break;
        }

        if (isNotFoundError(error)) {
          console.warn(`[geminiClient] ${model} unavailable (404); failing over.`);
          attemptErrors.push(`${model}: unavailable (${message})`);
          break;
        }

        const transient = isTransientError(error);
        if (transient) {
          sawTransientFailure = true;
        }

        if (attempt === 0) {
          attemptErrors.push(`${model} (attempt 1): ${message}`);
          await sleepWithAbort(TRANSIENT_RETRY_DELAY_MS, params.signal);
          continue;
        }

        attemptErrors.push(`${model} (attempt 2): ${message}`);
        break;
      }
    }
  }

  const consolidated =
    attemptErrors[attemptErrors.length - 1] ?? "All configured Gemini models failed.";
  throw new GeminiClientError(
    `All Gemini models in fallback chain failed (${models.join(" → ")}). Last error: ${consolidated}`,
    {
      code: sawTransientFailure ? "MODEL_OVERLOAD" : "UPSTREAM_ERROR",
      status: sawTransientFailure ? 503 : 502,
    }
  );
}

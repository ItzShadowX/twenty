import { ai } from 'twenty-sdk/logic-function';

type GenerateInput = Parameters<typeof ai.generate>[0];
type GenerateResult = Awaited<ReturnType<typeof ai.generate>>;

const DEFAULT_AI_TIMEOUT_MS = 60_000;

// A failed agent run (for example no AI model configured) can leave the call pending forever.
export const generateWithTimeout = async (
  input: Omit<GenerateInput, 'signal'>,
  timeoutMs = DEFAULT_AI_TIMEOUT_MS,
): Promise<GenerateResult> => {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;

  const timeout = new Promise<GenerateResult>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(
        new Error(
          `The AI model did not answer within ${Math.round(timeoutMs / 1000)}s. Check that an AI provider is configured.`,
        ),
      );
    }, timeoutMs);
  });

  try {
    return await Promise.race([
      ai.generate({ ...input, signal: controller.signal }),
      timeout,
    ]);
  } finally {
    clearTimeout(timer);
  }
};

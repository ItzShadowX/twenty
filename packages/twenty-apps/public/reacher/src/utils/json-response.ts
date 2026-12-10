import { Response } from 'twenty-sdk/logic-function';

export const jsonResponse = (payload: unknown, status = 200): Response =>
  new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

export const toErrorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

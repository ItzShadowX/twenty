import { createHash } from 'node:crypto';

export const hashText = (text: string, length = 64): string =>
  createHash('sha256').update(text).digest('hex').slice(0, length);

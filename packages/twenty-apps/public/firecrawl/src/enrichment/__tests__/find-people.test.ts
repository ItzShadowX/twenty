import { describe, expect, it, vi } from 'vitest';

vi.mock('twenty-sdk/logic-function', () => ({
  ai: { generate: vi.fn() },
  kv: { get: vi.fn(), set: vi.fn(), delete: vi.fn() },
  enqueueJobs: vi.fn(),
}));

import { normalizeName } from 'src/enrichment/find-people';

describe('normalizeName', () => {
  it('strips accents and punctuation', () => {
    expect(normalizeName('  José  O’Brien-Núñez ')).toBe('jose obriennunez');
  });

  it('keeps names in non-Latin scripts distinct', () => {
    const russian = normalizeName('Иван Петров');
    const chinese = normalizeName('王 小明');

    expect(russian).toBe('иван петров');
    expect(chinese).toBe('王 小明');
    expect(russian).not.toBe(chinese);
  });
});

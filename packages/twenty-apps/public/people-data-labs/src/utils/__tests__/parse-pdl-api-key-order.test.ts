import { describe, expect, it } from 'vitest';

import { parsePdlApiKeyOrder } from 'src/utils/parse-pdl-api-key-order';

describe('parsePdlApiKeyOrder', () => {
  it('returns an empty list for a missing or malformed value', () => {
    expect(parsePdlApiKeyOrder(undefined)).toEqual([]);
    expect(parsePdlApiKeyOrder('{not json')).toEqual([]);
    expect(parsePdlApiKeyOrder('{}')).toEqual([]);
  });

  it('keeps valid slots in order and drops invalid or repeated ones', () => {
    expect(
      parsePdlApiKeyOrder(
        JSON.stringify([
          { slot: 2, hint: '••••2222' },
          { slot: 9, hint: 'out of range' },
          { slot: 1, hint: '' },
          { slot: 2, hint: 'duplicate' },
          { slot: 1, hint: '••••1111' },
        ]),
      ),
    ).toEqual([
      { slot: 2, hint: '••••2222' },
      { slot: 1, hint: '••••1111' },
    ]);
  });
});

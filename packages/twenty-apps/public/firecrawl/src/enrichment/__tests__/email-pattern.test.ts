import { describe, expect, it } from 'vitest';

import {
  guessEmail,
  inferEmailPattern,
  splitFullName,
} from 'src/enrichment/email-pattern';

describe('email patterns', () => {
  it('infers the pattern from a real address of a known person', () => {
    const pattern = inferEmailPattern({
      emails: ['hello@acme.com', 'jane.doe@acme.com'],
      people: [splitFullName('Jane Doe'), splitFullName('John Smith')],
      domain: 'acme.com',
    });

    expect(pattern?.name).toBe('first.last');
    expect(
      pattern && guessEmail(pattern, splitFullName('José Álvarez'), 'acme.com'),
    ).toBe('jose.alvarez@acme.com');
  });

  it('does not infer a pattern from generic inboxes', () => {
    expect(
      inferEmailPattern({
        emails: ['john@acme.com', 'sales@acme.com'],
        people: [splitFullName('John Smith')],
        domain: 'acme.com',
      }),
    ).toBeNull();
  });

  it('strips titles and suffixes from names', () => {
    expect(splitFullName('Dr. Ada Lovelace, PhD')).toEqual({
      firstName: 'Ada',
      lastName: 'Lovelace',
    });
  });
});

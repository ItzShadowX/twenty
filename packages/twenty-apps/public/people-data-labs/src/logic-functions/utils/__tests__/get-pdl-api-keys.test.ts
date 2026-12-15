import { afterEach, describe, expect, it, vi } from 'vitest';

import { PdlConfigError } from 'src/logic-functions/errors/pdl-config-error';
import { getPdlApiKeys } from 'src/logic-functions/utils/get-pdl-api-keys';

const stubWorkspaceKeys = (
  slots: number[],
  keysBySlot: Record<number, string>,
) => {
  vi.stubEnv(
    'PDL_API_KEY_ORDER',
    JSON.stringify(slots.map((slot) => ({ slot, hint: '••••' }))),
  );

  for (const [slot, key] of Object.entries(keysBySlot)) {
    vi.stubEnv(`PDL_API_KEY_${slot}`, key);
  }
};

describe('getPdlApiKeys', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('returns the workspace keys in their saved order', () => {
    stubWorkspaceKeys([3, 1], { 1: 'workspace-a', 3: 'workspace-c' });
    vi.stubEnv('PDL_API_KEY', 'server-key');

    expect(getPdlApiKeys()).toEqual(['workspace-c', 'workspace-a']);
  });

  it('skips listed slots whose key is empty', () => {
    stubWorkspaceKeys([1, 2], { 1: '', 2: 'workspace-b' });

    expect(getPdlApiKeys()).toEqual(['workspace-b']);
  });

  it('falls back to the server keys when the workspace has none', () => {
    vi.stubEnv('PDL_API_KEY_ORDER', '[]');
    vi.stubEnv('PDL_API_KEY', ' key-a, key-b\nkey-c,,key-a ');

    expect(getPdlApiKeys()).toEqual(['key-a', 'key-b', 'key-c']);
  });

  it('throws a PdlConfigError when no key is set anywhere', () => {
    vi.stubEnv('PDL_API_KEY_ORDER', '');
    vi.stubEnv('PDL_API_KEY', ' , ');

    expect(() => getPdlApiKeys()).toThrow(PdlConfigError);
  });
});

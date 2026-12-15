import { describe, expect, it } from 'vitest';

import { toWebsiteUrl } from 'src/utils/website-url';

describe('toWebsiteUrl', () => {
  it('adds https to a bare domain and keeps paths', () => {
    expect(toWebsiteUrl('acme.com')).toBe('https://acme.com/');
    expect(toWebsiteUrl('http://www.acme.com/en#top')).toBe(
      'http://www.acme.com/en',
    );
  });

  it('rejects empty values, other protocols and private hosts', () => {
    expect(toWebsiteUrl('')).toBeNull();
    expect(toWebsiteUrl(null)).toBeNull();
    expect(toWebsiteUrl('ftp://acme.com')).toBeNull();
    expect(toWebsiteUrl('http://localhost:3000')).toBeNull();
    expect(toWebsiteUrl('http://10.0.0.5')).toBeNull();
    expect(toWebsiteUrl('http://192.168.1.10')).toBeNull();
    expect(toWebsiteUrl('http://server')).toBeNull();
    expect(toWebsiteUrl('printer.local')).toBeNull();
    expect(toWebsiteUrl('app.corp.internal')).toBeNull();
    expect(toWebsiteUrl('http://[::1]/')).toBeNull();
  });

  it('accepts public hosts that start with private-looking words', () => {
    expect(toWebsiteUrl('www.localfirstbank.com')).toBe(
      'https://www.localfirstbank.com/',
    );
    expect(toWebsiteUrl('app.localize.com')).toBe('https://app.localize.com/');
    expect(toWebsiteUrl('www.internalcomms.co')).toBe(
      'https://www.internalcomms.co/',
    );
    expect(toWebsiteUrl('localhostr.com')).toBe('https://localhostr.com/');
    expect(toWebsiteUrl('10best.com')).toBe('https://10best.com/');
  });
});

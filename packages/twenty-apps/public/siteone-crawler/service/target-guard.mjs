import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

const PRIVATE_V4_RANGES = [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
];

const ipv4ToNumber = (address) =>
  address.split('.').reduce((total, part) => total * 256 + Number(part), 0);

const isPrivateIpv4 = (address) =>
  PRIVATE_V4_RANGES.some(([base, bits]) => {
    const mask = bits === 0 ? 0 : 2 ** 32 - 2 ** (32 - bits);

    return (
      (ipv4ToNumber(address) & mask) >>> 0 === (ipv4ToNumber(base) & mask) >>> 0
    );
  });

export const isPrivateAddress = (address) => {
  if (isIP(address) === 4) {
    return isPrivateIpv4(address);
  }

  const normalized = address.toLowerCase();
  const mappedIpv4 = normalized.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);

  if (mappedIpv4) {
    return isPrivateIpv4(mappedIpv4[1]);
  }

  return (
    normalized === '::' ||
    normalized === '::1' ||
    /^f[cd][0-9a-f]{2}:/.test(normalized) ||
    /^fe[89ab][0-9a-f]:/.test(normalized)
  );
};

export class TargetError extends Error {}

// Only public websites are audited, so the service cannot be used to reach the private network it runs in.
export const assertPublicTarget = async (
  rawUrl,
  { allowPrivateTargets = false } = {},
) => {
  let url;

  try {
    url = new URL(rawUrl);
  } catch {
    throw new TargetError('The url parameter is not a valid URL.');
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new TargetError('Only http and https URLs can be audited.');
  }

  if (allowPrivateTargets) {
    return url;
  }

  const hostname = url.hostname.replace(/^\[|\]$/g, '');
  const addresses = isIP(hostname)
    ? [{ address: hostname }]
    : await lookup(hostname, { all: true }).catch(() => {
        throw new TargetError(`The host ${hostname} could not be resolved.`);
      });

  if (addresses.some(({ address }) => isPrivateAddress(address))) {
    throw new TargetError(
      'Private and local network addresses cannot be audited.',
    );
  }

  return url;
};

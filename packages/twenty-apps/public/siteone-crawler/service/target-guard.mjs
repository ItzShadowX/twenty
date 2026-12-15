import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

const PRIVATE_V4_RANGES = [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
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

const toIpv4 = (high, low) =>
  `${high >> 8}.${high & 255}.${low >> 8}.${low & 255}`;

const parseIpv6 = (address) => {
  let text = address.toLowerCase().split('%')[0];
  const dottedTail = text.match(/^(.*:)(\d+\.\d+\.\d+\.\d+)$/);

  if (dottedTail) {
    const value = ipv4ToNumber(dottedTail[2]);

    text = `${dottedTail[1]}${Math.floor(value / 65536).toString(16)}:${(value % 65536).toString(16)}`;
  }

  const [head, tail] = text.split('::');
  const headParts = head === '' ? [] : head.split(':');

  if (tail === undefined) {
    return headParts.map((part) => parseInt(part, 16));
  }

  const tailParts = tail === '' ? [] : tail.split(':');
  const zeros = Array(8 - headParts.length - tailParts.length).fill('0');

  return [...headParts, ...zeros, ...tailParts].map((part) =>
    parseInt(part, 16),
  );
};

// Only global unicast (2000::/3) is public; forms that embed an IPv4 address are judged by that address.
const isPrivateIpv6 = (address) => {
  const groups = parseIpv6(address);
  const embeddedIpv4 = toIpv4(groups[6], groups[7]);
  const isZero = (from, to) =>
    groups.slice(from, to).every((group) => group === 0);

  if (isZero(0, 5) && (groups[5] === 0 || groups[5] === 0xffff)) {
    return isPrivateIpv4(embeddedIpv4);
  }

  if (isZero(0, 4) && groups[4] === 0xffff && groups[5] === 0) {
    return isPrivateIpv4(embeddedIpv4);
  }

  if (groups[0] === 0x64 && groups[1] === 0xff9b && isZero(2, 6)) {
    return isPrivateIpv4(embeddedIpv4);
  }

  if (groups[0] === 0x2002) {
    return isPrivateIpv4(toIpv4(groups[1], groups[2]));
  }

  if (groups[0] === 0x2001 && (groups[1] === 0 || groups[1] === 0xdb8)) {
    return true;
  }

  return (groups[0] & 0xe000) !== 0x2000;
};

export const isPrivateAddress = (address) => {
  const version = isIP(address);

  if (version === 4) {
    return isPrivateIpv4(address);
  }

  return version === 6 ? isPrivateIpv6(address) : true;
};

export class TargetError extends Error {}

// Returns an address the caller can connect to directly, so a second DNS answer cannot swap in a private one.
export const resolvePublicAddress = async (rawHostname) => {
  const hostname = rawHostname.replace(/^\[|\]$/g, '');
  const addresses = isIP(hostname)
    ? [{ address: hostname }]
    : await lookup(hostname, { all: true }).catch(() => {
        throw new TargetError(`The host ${hostname} could not be resolved.`);
      });

  if (
    addresses.length === 0 ||
    addresses.some(({ address }) => isPrivateAddress(address))
  ) {
    throw new TargetError(
      'Private and local network addresses cannot be audited.',
    );
  }

  return addresses[0].address;
};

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

  if (!allowPrivateTargets) {
    await resolvePublicAddress(url.hostname);
  }

  return url;
};

const INTERNAL_HOSTNAME_SUFFIXES = [
  '.localhost',
  '.local',
  '.internal',
  '.lan',
  '.home.arpa',
];

const BLOCKED_IPV4_CIDRS: ReadonlyArray<[string, number]> = [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
];

const IPV4_PATTERN = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

const ipv4ToNumber = (address: string): number | null => {
  const match = IPV4_PATTERN.exec(address);

  if (!match) {
    return null;
  }

  const octets = match.slice(1).map(Number);

  if (octets.some((octet) => octet > 255)) {
    return null;
  }

  return (
    ((octets[0] << 24) >>> 0) + (octets[1] << 16) + (octets[2] << 8) + octets[3]
  );
};

const isBlockedIpv4 = (address: string): boolean => {
  const value = ipv4ToNumber(address);

  if (value === null) {
    return false;
  }

  return BLOCKED_IPV4_CIDRS.some(([base, prefixLength]) => {
    const mask = prefixLength === 0 ? 0 : (~0 << (32 - prefixLength)) >>> 0;

    return (value & mask) >>> 0 === (ipv4ToNumber(base)! & mask) >>> 0;
  });
};

const expandIpv6 = (address: string): number[] | null => {
  const [head, tail, ...rest] = address.split('::');

  if (rest.length > 0) {
    return null;
  }

  const parseGroups = (part: string | undefined) =>
    part ? part.split(':').map((group) => parseInt(group, 16)) : [];

  const headGroups = parseGroups(head);
  const tailGroups = parseGroups(tail);
  const missing = 8 - headGroups.length - tailGroups.length;

  if (tail === undefined ? missing !== 0 : missing < 0) {
    return null;
  }

  const groups = [...headGroups, ...Array(missing).fill(0), ...tailGroups];

  return groups.some((group) => Number.isNaN(group) || group > 0xffff)
    ? null
    : groups;
};

const isBlockedIpv6 = (address: string): boolean => {
  const groups = expandIpv6(address);

  if (!groups) {
    return true;
  }

  const isAllZeroUntil = (index: number) =>
    groups.slice(0, index).every((group) => group === 0);

  if (isAllZeroUntil(8) || (isAllZeroUntil(7) && groups[7] === 1)) {
    return true;
  }

  if ((groups[0] & 0xfe00) === 0xfc00 || (groups[0] & 0xffc0) === 0xfe80) {
    return true;
  }

  const embeddedIpv4 = `${groups[6] >> 8}.${groups[6] & 0xff}.${groups[7] >> 8}.${groups[7] & 0xff}`;
  const isMapped = isAllZeroUntil(5) && groups[5] === 0xffff;
  const isCompatible = isAllZeroUntil(6);
  const isNat64 =
    groups[0] === 0x64 &&
    groups[1] === 0xff9b &&
    groups.slice(2, 6).every((group) => group === 0);

  return (isMapped || isCompatible || isNat64) && isBlockedIpv4(embeddedIpv4);
};

// Firecrawl shares a Docker network with Twenty's database, Redis and other
// services, so single-label names like `db` or `server` must never be scraped.
export const isInternalTargetHostname = (rawHostname: string): boolean => {
  const hostname = rawHostname.trim().toLowerCase().replace(/\.$/, '');

  if (hostname.startsWith('[') && hostname.endsWith(']')) {
    return isBlockedIpv6(hostname.slice(1, -1));
  }

  if (IPV4_PATTERN.test(hostname)) {
    return isBlockedIpv4(hostname);
  }

  return (
    hostname === '' ||
    hostname === 'localhost' ||
    !hostname.includes('.') ||
    INTERNAL_HOSTNAME_SUFFIXES.some((suffix) => hostname.endsWith(suffix))
  );
};

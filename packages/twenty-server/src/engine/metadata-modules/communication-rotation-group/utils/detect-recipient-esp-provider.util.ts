export type EspProviderHint = 'google' | 'microsoft' | 'other';

export const classifyMxHostsToEspProvider = (
  mxHosts: string[],
): EspProviderHint => {
  const normalized = mxHosts.map((host) => host.trim().toLowerCase());

  if (
    normalized.some(
      (host) =>
        host.endsWith('.google.com') ||
        host.endsWith('.googlemail.com') ||
        host === 'smtp.google.com',
    )
  ) {
    return 'google';
  }

  if (
    normalized.some(
      (host) =>
        host.endsWith('.protection.outlook.com') ||
        host.endsWith('.outlook.com') ||
        host.endsWith('.hotmail.com') ||
        host.endsWith('.eo.outlook.com'),
    )
  ) {
    return 'microsoft';
  }

  return 'other';
};

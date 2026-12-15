export const toPdlApiKeyHint = (apiKey: string): string =>
  apiKey.length > 8 ? `••••${apiKey.slice(-4)}` : '••••';

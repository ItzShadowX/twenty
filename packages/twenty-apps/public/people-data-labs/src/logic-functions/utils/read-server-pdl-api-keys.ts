export const readServerPdlApiKeys = (): string[] => [
  ...new Set(
    (process.env.PDL_API_KEY ?? '')
      .split(/[\s,]+/)
      .filter((apiKey) => apiKey.length > 0),
  ),
];

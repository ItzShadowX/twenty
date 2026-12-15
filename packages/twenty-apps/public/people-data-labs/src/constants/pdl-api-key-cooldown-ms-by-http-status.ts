const ONE_MINUTE_MS = 60_000;

export const PDL_API_KEY_COOLDOWN_MS_BY_HTTP_STATUS: ReadonlyMap<
  number,
  number
> = new Map([
  [401, 10 * ONE_MINUTE_MS],
  [402, 10 * ONE_MINUTE_MS],
  [403, 10 * ONE_MINUTE_MS],
  [429, ONE_MINUTE_MS],
]);

import { isNonEmptyString } from '@sniptt/guards';
import { kv } from 'twenty-sdk/logic-function';

export type SweepCursor = { since: string; startingAfter?: string };

const getCursorKey = (objectNameSingular: string) =>
  `sweep-cursor:${objectNameSingular}`;

export const getSweepCursor = async (
  objectNameSingular: string,
): Promise<SweepCursor | null> => {
  const cursor = await kv.get<SweepCursor>(getCursorKey(objectNameSingular));

  return cursor !== null && isNonEmptyString(cursor.since) ? cursor : null;
};

export const setSweepCursor = (
  objectNameSingular: string,
  cursor: SweepCursor,
): Promise<void> => kv.set(getCursorKey(objectNameSingular), cursor);

export const initializeSweepCursor = async (
  objectNameSingular: string,
  now: number = Date.now(),
): Promise<void> => {
  if ((await getSweepCursor(objectNameSingular)) === null) {
    await setSweepCursor(objectNameSingular, {
      since: new Date(now).toISOString(),
    });
  }
};

export const deleteSweepCursor = async (
  objectNameSingular: string,
): Promise<void> => {
  await kv.delete(getCursorKey(objectNameSingular));
};

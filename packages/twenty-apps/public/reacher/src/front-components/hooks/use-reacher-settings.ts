import { useCallback, useEffect, useState } from 'react';
import { enqueueSnackbar } from 'twenty-sdk/front-component';

import { callSettingsRoute } from 'src/front-components/utils/call-settings-route';
import {
  type ConnectionHealth,
  type EligibleObject,
} from 'src/types/verification.types';

const toMessage = (error: unknown) =>
  error instanceof Error ? error.message : 'The request failed.';

export const useReacherSettings = () => {
  const [health, setHealth] = useState<ConnectionHealth | null>(null);
  const [isChecking, setIsChecking] = useState(true);
  const [objects, setObjects] = useState<EligibleObject[] | null>(null);
  const [objectsError, setObjectsError] = useState<string | null>(null);
  const [busyObjectName, setBusyObjectName] = useState<string | null>(null);

  const checkHealth = useCallback(async () => {
    setIsChecking(true);

    try {
      setHealth(await callSettingsRoute<ConnectionHealth>('health'));
    } catch (error) {
      setHealth({
        success: false,
        apiUrl: '',
        hasToken: false,
        latencyMs: 0,
        error: toMessage(error),
      });
    } finally {
      setIsChecking(false);
    }
  }, []);

  const loadObjects = useCallback(async () => {
    try {
      setObjects(await callSettingsRoute<EligibleObject[]>('list-objects'));
      setObjectsError(null);
    } catch (error) {
      setObjectsError(toMessage(error));
    }
  }, []);

  useEffect(() => {
    void checkHealth();
    void loadObjects();
  }, [checkHealth, loadObjects]);

  const runObjectAction = async ({
    objectNameSingular,
    action,
    params,
    successMessage,
  }: {
    objectNameSingular: string;
    action: 'enable-object' | 'disable-object' | 'remove-fields';
    params?: Record<string, unknown>;
    successMessage: string;
  }) => {
    setBusyObjectName(objectNameSingular);

    try {
      await callSettingsRoute(action, { objectNameSingular, ...params });
      await enqueueSnackbar({ message: successMessage, variant: 'success' });
    } catch (error) {
      await enqueueSnackbar({ message: toMessage(error), variant: 'error' });
    } finally {
      await loadObjects();
      setBusyObjectName(null);
    }
  };

  return {
    health,
    isChecking,
    checkHealth,
    objects,
    objectsError,
    busyObjectName,
    enableObject: (object: EligibleObject, emailFieldName: string) =>
      runObjectAction({
        objectNameSingular: object.objectNameSingular,
        action: 'enable-object',
        params: { emailFieldName },
        successMessage: `Email verification is on for ${object.labelPlural}.`,
      }),
    disableObject: (object: EligibleObject) =>
      runObjectAction({
        objectNameSingular: object.objectNameSingular,
        action: 'disable-object',
        successMessage: `Email verification is off for ${object.labelPlural}. Its fields are kept.`,
      }),
    removeFields: (object: EligibleObject) =>
      runObjectAction({
        objectNameSingular: object.objectNameSingular,
        action: 'remove-fields',
        successMessage: `Removed the email verification fields from ${object.labelPlural}.`,
      }),
  };
};

import { useCallback, useEffect, useState } from 'react';
import { enqueueSnackbar } from 'twenty-sdk/front-component';

import { callSettingsRoute } from 'src/front-components/utils/call-settings-route';
import {
  type ConnectionHealth,
  type ObjectVerificationSummary,
} from 'src/types/verification.types';

const toMessage = (error: unknown) =>
  error instanceof Error ? error.message : 'The request failed.';

export const useReacherSettings = () => {
  const [health, setHealth] = useState<ConnectionHealth | null>(null);
  const [isChecking, setIsChecking] = useState(true);
  const [objects, setObjects] = useState<ObjectVerificationSummary[] | null>(null);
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
      setObjects(
        await callSettingsRoute<ObjectVerificationSummary[]>('list-objects'),
      );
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
    object,
    action,
    params,
    successMessage,
  }: {
    object: ObjectVerificationSummary;
    action: 'enable-object' | 'disable-object' | 'remove-fields';
    params?: Record<string, unknown>;
    successMessage: string;
  }) => {
    setBusyObjectName(object.objectNameSingular);

    try {
      await callSettingsRoute(action, {
        objectNameSingular: object.objectNameSingular,
        ...params,
      });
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
    enableObject: (object: ObjectVerificationSummary, emailFieldName: string) =>
      runObjectAction({
        object,
        action: 'enable-object',
        params: { emailFieldName },
        successMessage: `Email verification is on for ${object.labelPlural}.`,
      }),
    disableObject: (object: ObjectVerificationSummary) =>
      runObjectAction({
        object,
        action: 'disable-object',
        successMessage: `Email verification is off for ${object.labelPlural}. Its fields are kept.`,
      }),
    removeFields: (object: ObjectVerificationSummary) =>
      runObjectAction({
        object,
        action: 'remove-fields',
        successMessage: `Removed the email verification fields from ${object.labelPlural}.`,
      }),
  };
};

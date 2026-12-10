import { useCallback, useEffect, useState } from 'react';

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
      setObjects(await callSettingsRoute<ObjectVerificationSummary[]>('list-objects'));
      setObjectsError(null);
    } catch (error) {
      setObjectsError(toMessage(error));
    }
  }, []);

  useEffect(() => {
    void checkHealth();
    void loadObjects();
  }, [checkHealth, loadObjects]);

  return {
    health,
    isChecking,
    checkHealth,
    objects,
    objectsError,
  };
};

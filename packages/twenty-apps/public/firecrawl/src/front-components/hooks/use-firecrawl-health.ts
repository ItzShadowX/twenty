import { useCallback, useEffect, useState } from 'react';
import { getApplicationVariable } from 'twenty-sdk/front-component';

import { FIRECRAWL_VARIABLE_NAMES } from 'src/constants/universal-identifiers';
import { executeFirecrawlAction } from 'src/front-components/utils/execute-firecrawl-action.util';
import { type FirecrawlHealthResult } from 'src/types/firecrawl.types';
import {
  isFirecrawlCloudUrl,
  normalizeBaseUrl,
} from 'src/utils/firecrawl-client';

export const useFirecrawlHealth = () => {
  const [health, setHealth] = useState<FirecrawlHealthResult | null>(null);
  const [isChecking, setIsChecking] = useState(true);

  const checkHealth = useCallback(async () => {
    setIsChecking(true);

    try {
      setHealth(await executeFirecrawlAction<FirecrawlHealthResult>('health'));
    } catch (error) {
      const baseUrl = normalizeBaseUrl(
        getApplicationVariable(FIRECRAWL_VARIABLE_NAMES.baseUrl),
      );

      setHealth({
        success: false,
        baseUrl,
        isCloud: isFirecrawlCloudUrl(baseUrl),
        hasApiKey: false,
        latencyMs: 0,
        error:
          error instanceof Error
            ? error.message
            : 'Could not reach the Firecrawl connection check.',
      });
    } finally {
      setIsChecking(false);
    }
  }, []);

  useEffect(() => {
    void checkHealth();
  }, [checkHealth]);

  return { health, isChecking, checkHealth };
};

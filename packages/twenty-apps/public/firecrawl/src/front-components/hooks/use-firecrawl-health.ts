import { useCallback, useEffect, useState } from 'react';
import { RestApiClient } from 'twenty-client-sdk/rest';

import { type FirecrawlHealthResult } from 'src/types/firecrawl.types';

export const useFirecrawlHealth = () => {
  const [health, setHealth] = useState<FirecrawlHealthResult | null>(null);
  const [isChecking, setIsChecking] = useState(true);

  const checkHealth = useCallback(async () => {
    setIsChecking(true);

    try {
      setHealth(
        await new RestApiClient().post<FirecrawlHealthResult>(
          '/s/firecrawl/execute',
          { action: 'health' },
        ),
      );
    } catch (error) {
      setHealth({
        success: false,
        baseUrl: '',
        isCloud: false,
        hasApiKey: false,
        latencyMs: 0,
        error: error instanceof Error ? error.message : undefined,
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

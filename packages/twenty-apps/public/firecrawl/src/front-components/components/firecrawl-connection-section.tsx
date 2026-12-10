import { isNonEmptyString } from '@sniptt/guards';
import { useState } from 'react';
import {
  enqueueSnackbar,
  getApplicationVariable,
} from 'twenty-sdk/front-component';
import { Section } from 'twenty-ui/components/layout';
import { IconCloud, IconServer } from 'twenty-ui/icon';
import { Loader } from 'twenty-ui/primitives/feedback';
import { Status } from 'twenty-ui/primitives/data-display';
import { Button, Field, Input } from 'twenty-ui/primitives/input';
import { Card } from 'twenty-ui/primitives/surfaces';

import { FIRECRAWL_VARIABLE_NAMES } from 'src/constants/universal-identifiers';
import { SettingsOptionCardContent } from 'src/front-components/components/settings-option-card-content';
import { StyledSettingsSectionStack } from 'src/front-components/components/styled-settings-section-stack';
import { saveFirecrawlConnection } from 'src/front-components/utils/save-firecrawl-connection.util';
import { type FirecrawlHealthResult } from 'src/types/firecrawl.types';

const FIRECRAWL_CLOUD_BASE_URL = 'https://api.firecrawl.dev';

const COMPACT_NUMBER_FORMAT = new Intl.NumberFormat('en', {
  notation: 'compact',
});

type FirecrawlConnectionSectionProps = {
  health: FirecrawlHealthResult | null;
  isChecking: boolean;
  onCheck: () => void;
};

const getTitle = (health: FirecrawlHealthResult | null) => {
  if (health === null) {
    return 'Firecrawl';
  }

  return health.isCloud ? 'Firecrawl Cloud' : 'Self-hosted Firecrawl';
};

const getDescription = (health: FirecrawlHealthResult | null) => {
  if (!isNonEmptyString(health?.baseUrl)) {
    return 'Checking the connection with Firecrawl.';
  }

  if (!health.success) {
    return health.error ?? health.baseUrl;
  }

  const latency = `${health.latencyMs} ms`;

  if (health.isCloud && health.remainingCredits !== undefined) {
    return `${COMPACT_NUMBER_FORMAT.format(health.remainingCredits)} credits left · ${latency}`;
  }

  return `${health.baseUrl} · ${latency}`;
};

export const FirecrawlConnectionSection = ({
  health,
  isChecking,
  onCheck,
}: FirecrawlConnectionSectionProps) => {
  const [savedBaseUrl, setSavedBaseUrl] = useState(
    () =>
      getApplicationVariable(FIRECRAWL_VARIABLE_NAMES.baseUrl)?.trim() ||
      FIRECRAWL_CLOUD_BASE_URL,
  );
  const [baseUrl, setBaseUrl] = useState(savedBaseUrl);
  const [apiKey, setApiKey] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const saveConnection = async ({
    nextBaseUrl,
    nextApiKey,
  }: {
    nextBaseUrl: string;
    nextApiKey: string;
  }) => {
    if (isSaving) {
      return;
    }

    setIsSaving(true);

    try {
      await saveFirecrawlConnection({
        baseUrl: nextBaseUrl,
        apiKey: nextApiKey,
      });
      setSavedBaseUrl(nextBaseUrl);
      setBaseUrl(nextBaseUrl);
      setApiKey('');
      onCheck();
    } catch {
      await enqueueSnackbar({
        message: 'Could not save the Firecrawl connection. Try again.',
        variant: 'error',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleBaseUrlBlur = () => {
    const nextBaseUrl = baseUrl.trim().replace(/\/+$/, '');

    if (!isNonEmptyString(nextBaseUrl)) {
      setBaseUrl(savedBaseUrl);

      return;
    }

    if (nextBaseUrl !== savedBaseUrl) {
      void saveConnection({ nextBaseUrl, nextApiKey: '' });
    }
  };

  const handleApiKeyBlur = () => {
    const nextApiKey = apiKey.trim();

    if (isNonEmptyString(nextApiKey)) {
      void saveConnection({ nextBaseUrl: savedBaseUrl, nextApiKey });
    }
  };

  const blurOnEnter = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.currentTarget.blur();
    }
  };

  return (
    <Section.Root>
      <Section.Header
        title="Firecrawl API"
        description="Use Firecrawl Cloud with an API key, or point to your own Firecrawl instance."
      />
      <StyledSettingsSectionStack>
        <Card.Root fullWidth>
          <SettingsOptionCardContent
            Icon={health?.isCloud === false ? IconServer : IconCloud}
            title={getTitle(health)}
            description={getDescription(health)}
          >
            {isChecking || isSaving ? (
              <Loader />
            ) : (
              <Status color={health?.success ? 'green' : 'red'} weight="medium">
                {health?.success ? 'Connected' : 'Not connected'}
              </Status>
            )}
            <Button
              type="button"
              size="sm"
              disabled={isChecking || isSaving}
              onClick={onCheck}
            >
              Test connection
            </Button>
          </SettingsOptionCardContent>
        </Card.Root>

        <Field.Root>
          <Field.Label>API URL</Field.Label>
          <Input
            type="url"
            autoComplete="off"
            placeholder={FIRECRAWL_CLOUD_BASE_URL}
            value={baseUrl}
            onValueChange={setBaseUrl}
            onBlur={handleBaseUrlBlur}
            onKeyDown={blurOnEnter}
          />
          <Field.Description>
            {`${FIRECRAWL_CLOUD_BASE_URL} for Firecrawl Cloud, or the URL of your self-hosted instance.`}
          </Field.Description>
        </Field.Root>

        <Field.Root>
          <Field.Label>API key</Field.Label>
          <Input
            type="password"
            autoComplete="off"
            placeholder={
              health?.hasApiKey
                ? 'Saved. Enter a new key to replace it.'
                : 'fc-…'
            }
            value={apiKey}
            onValueChange={setApiKey}
            onBlur={handleApiKeyBlur}
            onKeyDown={blurOnEnter}
          />
          <Field.Description>
            Required for Firecrawl Cloud. Optional for self-hosted instances
            without authentication.
          </Field.Description>
        </Field.Root>
      </StyledSettingsSectionStack>
    </Section.Root>
  );
};

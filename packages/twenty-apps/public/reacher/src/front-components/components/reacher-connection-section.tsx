import { isNonEmptyString } from '@sniptt/guards';
import { useState } from 'react';
import {
  enqueueSnackbar,
  getApplicationVariable,
} from 'twenty-sdk/front-component';
import { Section } from 'twenty-ui/components/layout';
import { IconPlug } from 'twenty-ui/icon';
import { Status } from 'twenty-ui/primitives/data-display';
import { Loader } from 'twenty-ui/primitives/feedback';
import { Button, Field, Input } from 'twenty-ui/primitives/input';
import { Card } from 'twenty-ui/primitives/surfaces';

import { REACHER_VARIABLE_NAMES } from 'src/constants/universal-identifiers';
import { SettingsOptionCardContent } from 'src/front-components/components/settings-option-card-content';
import { StyledSettingsSectionStack } from 'src/front-components/components/styled-settings-section-stack';
import { saveReacherConnection } from 'src/front-components/utils/save-reacher-connection';
import { type ConnectionHealth } from 'src/types/verification.types';

const SELF_HOSTED_URL_EXAMPLE = 'http://reacher:8080';
const HOSTED_URL = 'https://api.reacher.email';

type ReacherConnectionSectionProps = {
  health: ConnectionHealth | null;
  isChecking: boolean;
  onCheck: () => void;
};

const getDescription = (health: ConnectionHealth | null) => {
  if (health === null) {
    return 'Checking the connection with Reacher.';
  }

  if (!health.success) {
    return health.error ?? health.apiUrl;
  }

  const version = isNonEmptyString(health.version) ? ` · v${health.version}` : '';

  return `${health.apiUrl}${version} · ${health.latencyMs} ms`;
};

export const ReacherConnectionSection = ({
  health,
  isChecking,
  onCheck,
}: ReacherConnectionSectionProps) => {
  const [savedApiUrl, setSavedApiUrl] = useState(
    () =>
      getApplicationVariable(REACHER_VARIABLE_NAMES.apiUrl)?.trim() ||
      SELF_HOSTED_URL_EXAMPLE,
  );
  const [apiUrl, setApiUrl] = useState(savedApiUrl);
  const [apiToken, setApiToken] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const saveConnection = async ({
    nextApiUrl,
    nextApiToken,
  }: {
    nextApiUrl: string;
    nextApiToken: string;
  }) => {
    if (isSaving) {
      return;
    }

    setIsSaving(true);

    try {
      await saveReacherConnection({ apiUrl: nextApiUrl, apiToken: nextApiToken });
      setSavedApiUrl(nextApiUrl);
      setApiUrl(nextApiUrl);
      setApiToken('');
      onCheck();
    } catch {
      await enqueueSnackbar({
        message: 'Could not save the Reacher connection. Try again.',
        variant: 'error',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleApiUrlBlur = () => {
    const nextApiUrl = apiUrl.trim().replace(/\/+$/, '');

    if (!isNonEmptyString(nextApiUrl)) {
      setApiUrl(savedApiUrl);

      return;
    }

    if (nextApiUrl !== savedApiUrl) {
      void saveConnection({ nextApiUrl, nextApiToken: '' });
    }
  };

  const handleApiTokenBlur = () => {
    const nextApiToken = apiToken.trim();

    if (isNonEmptyString(nextApiToken)) {
      void saveConnection({ nextApiUrl: savedApiUrl, nextApiToken });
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
        title="Reacher API"
        description="Point to your self-hosted Reacher backend, or to the hosted Reacher service."
      />
      <StyledSettingsSectionStack>
        <Card.Root fullWidth>
          <SettingsOptionCardContent
            Icon={IconPlug}
            title="Reacher"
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
            placeholder={SELF_HOSTED_URL_EXAMPLE}
            value={apiUrl}
            onValueChange={setApiUrl}
            onBlur={handleApiUrlBlur}
            onKeyDown={blurOnEnter}
          />
          <Field.Description>
            {`Your Reacher backend, for example ${SELF_HOSTED_URL_EXAMPLE} on the same Docker network. Use ${HOSTED_URL} for the hosted service.`}
          </Field.Description>
        </Field.Root>

        <Field.Root>
          <Field.Label>Secret</Field.Label>
          <Input
            type="password"
            autoComplete="off"
            placeholder={
              health?.hasToken ? 'Saved. Enter a new secret to replace it.' : ''
            }
            value={apiToken}
            onValueChange={setApiToken}
            onBlur={handleApiTokenBlur}
            onKeyDown={blurOnEnter}
          />
          <Field.Description>
            The RCH__HEADER_SECRET of your Reacher instance, or your hosted API
            token. Leave empty if your instance has no secret.
          </Field.Description>
        </Field.Root>
      </StyledSettingsSectionStack>
    </Section.Root>
  );
};

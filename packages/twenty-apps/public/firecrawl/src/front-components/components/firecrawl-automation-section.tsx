import { isNonEmptyString } from '@sniptt/guards';
import { useState } from 'react';
import {
  enqueueSnackbar,
  getApplicationVariable,
} from 'twenty-sdk/front-component';
import { Section } from 'twenty-ui/components/layout';
import {
  IconBell,
  IconCheckbox,
  IconEye,
  IconSparkles,
  IconUser,
} from 'twenty-ui/icon';
import { Field, Input } from 'twenty-ui/primitives/input';
import { Card } from 'twenty-ui/primitives/surfaces';

import { FIRECRAWL_VARIABLE_NAMES } from 'src/constants/universal-identifiers';
import { SettingsNumberField } from 'src/front-components/components/settings-number-field';
import { SettingsOptionCardContentSwitch } from 'src/front-components/components/settings-option-card-content-switch';
import { StyledSettingsSectionStack } from 'src/front-components/components/styled-settings-section-stack';
import { saveApplicationVariables } from 'src/front-components/utils/save-application-variables.util';
import {
  FIRECRAWL_LIMIT_DEFAULTS,
  FIRECRAWL_LIMIT_MINIMUMS,
} from 'src/utils/automation-settings';

type ToggleKey =
  | 'autoEnrichOnCreate'
  | 'discoverPeople'
  | 'autoTrackPages'
  | 'newsMonitoring'
  | 'signalTasks';

const TOGGLE_DEFAULTS: Record<ToggleKey, boolean> = {
  autoEnrichOnCreate: true,
  discoverPeople: false,
  autoTrackPages: false,
  newsMonitoring: true,
  signalTasks: false,
};

const readToggle = (key: ToggleKey): boolean => {
  const raw = getApplicationVariable(FIRECRAWL_VARIABLE_NAMES[key])
    ?.trim()
    .toLowerCase();

  return isNonEmptyString(raw)
    ? raw === 'true' || raw === '1' || raw === 'yes'
    : TOGGLE_DEFAULTS[key];
};

export const FirecrawlAutomationSection = () => {
  const [toggles, setToggles] = useState<Record<ToggleKey, boolean>>(() => ({
    autoEnrichOnCreate: readToggle('autoEnrichOnCreate'),
    discoverPeople: readToggle('discoverPeople'),
    autoTrackPages: readToggle('autoTrackPages'),
    newsMonitoring: readToggle('newsMonitoring'),
    signalTasks: readToggle('signalTasks'),
  }));

  const [savedWebhookBaseUrl, setSavedWebhookBaseUrl] = useState(
    () =>
      getApplicationVariable(FIRECRAWL_VARIABLE_NAMES.webhookBaseUrl)?.trim() ??
      '',
  );
  const [webhookBaseUrl, setWebhookBaseUrl] = useState(savedWebhookBaseUrl);

  const save = async (updates: { key: string; value: string }[]) => {
    try {
      await saveApplicationVariables(updates);

      return true;
    } catch {
      await enqueueSnackbar({
        message: 'Could not save the setting. Try again.',
        variant: 'error',
      });

      return false;
    }
  };

  const handleWebhookBaseUrlBlur = async () => {
    const nextWebhookBaseUrl = webhookBaseUrl.trim().replace(/\/+$/, '');

    setWebhookBaseUrl(nextWebhookBaseUrl);

    if (
      nextWebhookBaseUrl !== savedWebhookBaseUrl &&
      (await save([
        {
          key: FIRECRAWL_VARIABLE_NAMES.webhookBaseUrl,
          value: nextWebhookBaseUrl,
        },
      ]))
    ) {
      setSavedWebhookBaseUrl(nextWebhookBaseUrl);
    }
  };

  const handleToggle = async (key: ToggleKey, checked: boolean) => {
    setToggles((current) => ({ ...current, [key]: checked }));

    try {
      await saveApplicationVariables([
        { key: FIRECRAWL_VARIABLE_NAMES[key], value: String(checked) },
      ]);
    } catch {
      setToggles((current) => ({ ...current, [key]: !checked }));
      await enqueueSnackbar({
        message: 'Could not save the setting. Try again.',
        variant: 'error',
      });
    }
  };

  const toggleRows: {
    key: ToggleKey;
    Icon: typeof IconSparkles;
    title: string;
    description: string;
  }[] = [
    {
      key: 'autoEnrichOnCreate',
      Icon: IconSparkles,
      title: 'Enrich new companies',
      description: 'Enrich a company when it is created or its domain changes.',
    },
    {
      key: 'discoverPeople',
      Icon: IconUser,
      title: 'Add people from team pages',
      description:
        'After enriching, add the people listed on the website as contacts.',
    },
    {
      key: 'autoTrackPages',
      Icon: IconEye,
      title: 'Watch enriched companies',
      description:
        'Start tracking pricing, careers and news pages after each enrichment.',
    },
    {
      key: 'newsMonitoring',
      Icon: IconBell,
      title: 'Weekly news scan',
      description: 'Search news about watched companies once a week.',
    },
    {
      key: 'signalTasks',
      Icon: IconCheckbox,
      title: 'Tasks for important signals',
      description:
        'Create a task for the account owner when a high importance signal is found.',
    },
  ];

  return (
    <Section.Root>
      <Section.Header
        title="Automation"
        description="What Firecrawl does on its own, how often, and how fast."
      />
      <StyledSettingsSectionStack>
        <Card.Root fullWidth>
          {toggleRows.map((row, index) => (
            <SettingsOptionCardContentSwitch
              key={row.key}
              Icon={row.Icon}
              title={row.title}
              description={row.description}
              checked={toggles[row.key]}
              divider={index < toggleRows.length - 1}
              onChange={(checked) => void handleToggle(row.key, checked)}
            />
          ))}
        </Card.Root>

        <SettingsNumberField
          label="Refresh enrichment after (days)"
          description="Enrich a company again once its last enrichment is this old. 0 turns scheduled refresh off."
          variableName={FIRECRAWL_VARIABLE_NAMES.refreshIntervalDays}
          fallback={FIRECRAWL_LIMIT_DEFAULTS.refreshIntervalDays}
          min={FIRECRAWL_LIMIT_MINIMUMS.refreshIntervalDays}
          onSave={save}
        />

        <SettingsNumberField
          label="Refreshes per day"
          description="Most companies the daily refresh queues for a new enrichment, oldest first."
          variableName={FIRECRAWL_VARIABLE_NAMES.refreshesPerDay}
          fallback={FIRECRAWL_LIMIT_DEFAULTS.refreshesPerDay}
          min={FIRECRAWL_LIMIT_MINIMUMS.refreshesPerDay}
          onSave={save}
        />

        <SettingsNumberField
          label="Enrichments per minute"
          description="Spaces out queued enrichments so Firecrawl keeps up. 0 turns pacing off."
          variableName={FIRECRAWL_VARIABLE_NAMES.enrichmentsPerMinute}
          fallback={FIRECRAWL_LIMIT_DEFAULTS.enrichmentsPerMinute}
          min={FIRECRAWL_LIMIT_MINIMUMS.enrichmentsPerMinute}
          onSave={save}
        />

        <SettingsNumberField
          label="News scans per day"
          description="Most watched companies scanned for news each day."
          variableName={FIRECRAWL_VARIABLE_NAMES.newsScansPerDay}
          fallback={FIRECRAWL_LIMIT_DEFAULTS.newsScansPerDay}
          min={FIRECRAWL_LIMIT_MINIMUMS.newsScansPerDay}
          onSave={save}
        />

        <SettingsNumberField
          label="Page checks per day"
          description="Most due tracked pages checked by the daily run."
          variableName={FIRECRAWL_VARIABLE_NAMES.pageChecksPerDay}
          fallback={FIRECRAWL_LIMIT_DEFAULTS.pageChecksPerDay}
          min={FIRECRAWL_LIMIT_MINIMUMS.pageChecksPerDay}
          onSave={save}
        />

        <SettingsNumberField
          label="Watch setups per minute"
          description="Spaces out queued watch setups. Each can take most of a minute. 0 turns pacing off."
          variableName={FIRECRAWL_VARIABLE_NAMES.watchSetupsPerMinute}
          fallback={FIRECRAWL_LIMIT_DEFAULTS.watchSetupsPerMinute}
          min={FIRECRAWL_LIMIT_MINIMUMS.watchSetupsPerMinute}
          onSave={save}
        />

        <SettingsNumberField
          label="News scans per minute"
          description="Spaces out the daily news scans. 0 turns pacing off."
          variableName={FIRECRAWL_VARIABLE_NAMES.newsScansPerMinute}
          fallback={FIRECRAWL_LIMIT_DEFAULTS.newsScansPerMinute}
          min={FIRECRAWL_LIMIT_MINIMUMS.newsScansPerMinute}
          onSave={save}
        />

        <SettingsNumberField
          label="Crawl time limit (minutes)"
          description="A crawl or page check Firecrawl has not finished after this long is marked failed."
          variableName={FIRECRAWL_VARIABLE_NAMES.jobTimeLimitMinutes}
          fallback={FIRECRAWL_LIMIT_DEFAULTS.jobTimeLimitMinutes}
          min={FIRECRAWL_LIMIT_MINIMUMS.jobTimeLimitMinutes}
          onSave={save}
        />

        <Field.Root>
          <Field.Label>Webhook base URL</Field.Label>
          <Input
            type="url"
            autoComplete="off"
            placeholder="http://server:3000"
            value={webhookBaseUrl}
            onValueChange={setWebhookBaseUrl}
            onBlur={() => void handleWebhookBaseUrlBlur()}
            onKeyDown={(event: React.KeyboardEvent<HTMLInputElement>) => {
              if (event.key === 'Enter') {
                event.currentTarget.blur();
              }
            }}
          />
          <Field.Description>
            Origin Firecrawl calls back when long jobs finish. Leave empty to
            use the internal server URL for self-hosted Firecrawl and the public
            URL for Firecrawl Cloud.
          </Field.Description>
        </Field.Root>
      </StyledSettingsSectionStack>
    </Section.Root>
  );
};

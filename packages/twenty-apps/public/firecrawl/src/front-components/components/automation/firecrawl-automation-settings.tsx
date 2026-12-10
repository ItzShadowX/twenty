import 'twenty-ui/style.css';

import styled from '@emotion/styled';
import { isNonEmptyString } from '@sniptt/guards';
import { type KeyboardEvent, useState } from 'react';
import {
  enqueueSnackbar,
  getApplicationVariable,
} from 'twenty-sdk/front-component';
import { SegmentedControl } from 'twenty-ui/components/input';
import { Section } from 'twenty-ui/components/layout';
import {
  IconBell,
  IconBuildingSkyscraper,
  IconCheckbox,
  IconEye,
  IconSparkles,
  IconUser,
} from 'twenty-ui/icon';
import { Button, Field, Input } from 'twenty-ui/primitives/input';
import { Card } from 'twenty-ui/primitives/surfaces';
import { themeCssVariables } from 'twenty-ui/theme';

import { FIRECRAWL_VARIABLE_NAMES } from 'src/constants/universal-identifiers';
import { ExtractionTestCard } from 'src/front-components/components/automation/extraction-test-card';
import { FrontComponentThemeProvider } from 'src/front-components/components/front-component-theme-provider';
import { SettingsOptionCardContent } from 'src/front-components/components/settings-option-card-content';
import { SettingsOptionCardContentSwitch } from 'src/front-components/components/settings-option-card-content-switch';
import { StyledSettingsSectionStack } from 'src/front-components/components/styled-settings-section-stack';
import { useFirecrawlAction } from 'src/front-components/hooks/use-firecrawl-action';
import { saveApplicationVariables } from 'src/front-components/utils/save-application-variables.util';
import { type ExtractionEngine } from 'src/types/firecrawl.types';

const StyledContainer = styled.div`
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: ${() => themeCssVariables.spacing[8]};
  width: 100%;

  button svg {
    pointer-events: none;
  }
`;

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

const ENGINE_OPTIONS: { value: ExtractionEngine; label: string }[] = [
  { value: 'auto', label: 'Automatic' },
  { value: 'firecrawl', label: 'Firecrawl' },
  { value: 'twenty', label: 'Twenty AI' },
];

const readToggle = (key: ToggleKey): boolean => {
  const raw = getApplicationVariable(FIRECRAWL_VARIABLE_NAMES[key])
    ?.trim()
    .toLowerCase();

  return isNonEmptyString(raw)
    ? raw === 'true' || raw === '1' || raw === 'yes'
    : TOGGLE_DEFAULTS[key];
};

const readEngine = (): ExtractionEngine => {
  const raw = getApplicationVariable(FIRECRAWL_VARIABLE_NAMES.extractionEngine)
    ?.trim()
    .toLowerCase();

  return raw === 'firecrawl' || raw === 'twenty' ? raw : 'auto';
};

const blurOnEnter = (event: KeyboardEvent<HTMLInputElement>) => {
  if (event.key === 'Enter') {
    event.currentTarget.blur();
  }
};

export const FirecrawlAutomationSettings = () => {
  const [toggles, setToggles] = useState<Record<ToggleKey, boolean>>(() => ({
    autoEnrichOnCreate: readToggle('autoEnrichOnCreate'),
    discoverPeople: readToggle('discoverPeople'),
    autoTrackPages: readToggle('autoTrackPages'),
    newsMonitoring: readToggle('newsMonitoring'),
    signalTasks: readToggle('signalTasks'),
  }));
  const [engine, setEngine] = useState<ExtractionEngine>(readEngine);
  const [savedRefreshDays, setSavedRefreshDays] = useState(
    () =>
      getApplicationVariable(
        FIRECRAWL_VARIABLE_NAMES.refreshIntervalDays,
      )?.trim() || '90',
  );
  const [refreshDays, setRefreshDays] = useState(savedRefreshDays);
  const [savedWebhookUrl, setSavedWebhookUrl] = useState(
    () =>
      getApplicationVariable(FIRECRAWL_VARIABLE_NAMES.webhookBaseUrl)?.trim() ??
      '',
  );
  const [webhookUrl, setWebhookUrl] = useState(savedWebhookUrl);
  const { runningAction, isRunning, runAction } = useFirecrawlAction();

  const save = async (key: string, value: string): Promise<boolean> => {
    try {
      await saveApplicationVariables([{ key, value }]);

      return true;
    } catch {
      await enqueueSnackbar({
        message: 'Could not save the setting. Try again.',
        variant: 'error',
      });

      return false;
    }
  };

  const handleToggle = async (key: ToggleKey, checked: boolean) => {
    setToggles((current) => ({ ...current, [key]: checked }));

    if (!(await save(FIRECRAWL_VARIABLE_NAMES[key], String(checked)))) {
      setToggles((current) => ({ ...current, [key]: !checked }));
    }
  };

  const handleEngineChange = async (nextEngine: ExtractionEngine) => {
    const previousEngine = engine;

    setEngine(nextEngine);

    if (!(await save(FIRECRAWL_VARIABLE_NAMES.extractionEngine, nextEngine))) {
      setEngine(previousEngine);
    }
  };

  const handleRefreshDaysBlur = async () => {
    const parsed = Number(refreshDays);

    if (!Number.isFinite(parsed) || parsed < 0) {
      setRefreshDays(savedRefreshDays);

      return;
    }

    const nextValue = String(Math.floor(parsed));

    setRefreshDays(nextValue);

    if (
      nextValue !== savedRefreshDays &&
      (await save(FIRECRAWL_VARIABLE_NAMES.refreshIntervalDays, nextValue))
    ) {
      setSavedRefreshDays(nextValue);
    }
  };

  const handleWebhookUrlBlur = async () => {
    const nextValue = webhookUrl.trim().replace(/\/+$/, '');

    setWebhookUrl(nextValue);

    if (
      nextValue !== savedWebhookUrl &&
      (await save(FIRECRAWL_VARIABLE_NAMES.webhookBaseUrl, nextValue))
    ) {
      setSavedWebhookUrl(nextValue);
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
    <FrontComponentThemeProvider>
      <StyledContainer>
        <Section.Root>
          <Section.Header
            title="Automation"
            description="What Firecrawl does on its own. Scheduled work runs once a day."
          />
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
          <Field.Root>
            <Field.Label>Refresh profiles every (days)</Field.Label>
            <Input
              type="number"
              min={0}
              value={refreshDays}
              onValueChange={setRefreshDays}
              onBlur={() => void handleRefreshDaysBlur()}
              onKeyDown={blurOnEnter}
            />
            <Field.Description>
              Use 0 to never refresh automatically.
            </Field.Description>
          </Field.Root>
          <Card.Root fullWidth>
            <SettingsOptionCardContent
              Icon={IconBuildingSkyscraper}
              title="Enrich existing companies"
              description="Queue every company with a domain that was never enriched, up to 500 at a time."
            >
              <Button
                type="button"
                size="sm"
                variant="outline"
                loading={runningAction === 'backfill'}
                disabled={isRunning}
                onClick={() => void runAction('backfill', {})}
              >
                Enrich all
              </Button>
            </SettingsOptionCardContent>
          </Card.Root>
        </Section.Root>

        <Section.Root>
          <Section.Header
            title="Extraction"
            description="Firecrawl JSON mode needs an LLM key on self-hosted instances. Twenty AI uses this workspace's AI model. Automatic tries Firecrawl first and falls back to Twenty AI."
          />
          <StyledSettingsSectionStack>
            <SegmentedControl
              aria-label="Extraction engine"
              options={ENGINE_OPTIONS}
              value={engine}
              onValueChange={(value) =>
                void handleEngineChange(value as ExtractionEngine)
              }
            />
            <ExtractionTestCard />
          </StyledSettingsSectionStack>
        </Section.Root>

        <Section.Root>
          <Section.Header
            title="Webhooks"
            description="Firecrawl reports finished crawls and page checks to Twenty. Without a reachable URL, the app checks on jobs itself, which is slower."
          />
          <Field.Root>
            <Field.Label>Public Twenty URL for Firecrawl</Field.Label>
            <Input
              type="url"
              autoComplete="off"
              placeholder="Leave empty to pick it automatically"
              value={webhookUrl}
              onValueChange={setWebhookUrl}
              onBlur={() => void handleWebhookUrlBlur()}
              onKeyDown={blurOnEnter}
            />
            <Field.Description>
              Only needed when Firecrawl cannot reach Twenty at its usual
              address, for example http://server:3000 when both run in the same
              Docker network.
            </Field.Description>
          </Field.Root>
        </Section.Root>
      </StyledContainer>
    </FrontComponentThemeProvider>
  );
};

import 'twenty-ui/style.css';

import styled from '@emotion/styled';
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
import { Card } from 'twenty-ui/primitives/surfaces';
import { themeCssVariables } from 'twenty-ui/theme';

import { FIRECRAWL_VARIABLE_NAMES } from 'src/constants/universal-identifiers';
import { FrontComponentThemeProvider } from 'src/front-components/components/front-component-theme-provider';
import { SettingsOptionCardContentSwitch } from 'src/front-components/components/settings-option-card-content-switch';
import { saveApplicationVariables } from 'src/front-components/utils/save-application-variables.util';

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

const readToggle = (key: ToggleKey): boolean => {
  const raw = getApplicationVariable(FIRECRAWL_VARIABLE_NAMES[key])
    ?.trim()
    .toLowerCase();

  return isNonEmptyString(raw)
    ? raw === 'true' || raw === '1' || raw === 'yes'
    : TOGGLE_DEFAULTS[key];
};

export const FirecrawlAutomationSettings = () => {
  const [toggles, setToggles] = useState<Record<ToggleKey, boolean>>(() => ({
    autoEnrichOnCreate: readToggle('autoEnrichOnCreate'),
    discoverPeople: readToggle('discoverPeople'),
    autoTrackPages: readToggle('autoTrackPages'),
    newsMonitoring: readToggle('newsMonitoring'),
    signalTasks: readToggle('signalTasks'),
  }));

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
    <FrontComponentThemeProvider>
      <StyledContainer>
        <Section.Root>
          <Section.Header
            title="Automation"
            description="What Firecrawl does on its own. Enriched profiles refresh every 90 days."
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
        </Section.Root>
      </StyledContainer>
    </FrontComponentThemeProvider>
  );
};

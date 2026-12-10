import 'twenty-ui/style.css';

import styled from '@emotion/styled';
import { defineFrontComponent } from 'twenty-sdk/define';
import {
  closeSidePanel,
  unmountFrontComponent,
  useSelectedRecordIds,
} from 'twenty-sdk/front-component';
import { Section } from 'twenty-ui/components/layout';
import { IconEye, IconEyeOff, IconSparkles } from 'twenty-ui/icon';
import { Button } from 'twenty-ui/primitives/input';
import { Card } from 'twenty-ui/primitives/surfaces';
import { themeCssVariables } from 'twenty-ui/theme';

import { UI_IDS } from 'src/constants/universal-identifiers';
import { FrontComponentThemeProvider } from 'src/front-components/components/front-component-theme-provider';
import { SettingsCardSeparator } from 'src/front-components/components/settings-card-separator';
import { SettingsOptionCardContent } from 'src/front-components/components/settings-option-card-content';
import { useFirecrawlAction } from 'src/front-components/hooks/use-firecrawl-action';

const MAX_WATCH_SELECTION = 50;

const StyledPanel = styled.div`
  box-sizing: border-box;
  padding: ${() => themeCssVariables.spacing[4]};
  width: 100%;

  button svg {
    pointer-events: none;
  }
`;

const pluralizeCompanies = (count: number) =>
  `${count} compan${count === 1 ? 'y' : 'ies'}`;

const EnrichCompaniesPanel = () => {
  const selectedRecordIds = useSelectedRecordIds();
  const { runningAction, isRunning, runAction } = useFirecrawlAction();
  const count = selectedRecordIds.length;
  const canWatch = count > 0 && count <= MAX_WATCH_SELECTION;

  const runAndClose = async (
    action: string,
    params: Record<string, unknown>,
  ) => {
    const result = await runAction(action, params);

    if (result?.success) {
      unmountFrontComponent();
      closeSidePanel();
    }
  };

  return (
    <FrontComponentThemeProvider>
      <StyledPanel>
        <Section.Root>
          <Section.Header
            title="Firecrawl"
            description={`${pluralizeCompanies(count)} selected. Work runs in the background and results appear on each company.`}
          />
          <Card.Root fullWidth>
            <SettingsOptionCardContent
              Icon={IconSparkles}
              title="Enrich"
              description="Read each website and fill in the company profile."
            >
              <Button
                type="button"
                size="sm"
                color="accent"
                loading={runningAction === 'enqueue-enrich'}
                disabled={isRunning || count === 0}
                onClick={() =>
                  void runAndClose('enqueue-enrich', {
                    companyIds: selectedRecordIds,
                  })
                }
              >
                Enrich
              </Button>
            </SettingsOptionCardContent>
            <SettingsCardSeparator />
            <SettingsOptionCardContent
              Icon={IconEye}
              title="Watch"
              description={
                canWatch || count === 0
                  ? 'Track pricing, careers and news pages and collect signals.'
                  : `Select at most ${MAX_WATCH_SELECTION} companies to watch at once.`
              }
            >
              <Button
                type="button"
                size="sm"
                variant="outline"
                loading={runningAction === 'watch-many'}
                disabled={isRunning || !canWatch}
                onClick={() =>
                  void runAndClose('watch-many', {
                    companyIds: selectedRecordIds,
                    watch: true,
                  })
                }
              >
                Watch
              </Button>
            </SettingsOptionCardContent>
            <SettingsCardSeparator />
            <SettingsOptionCardContent
              Icon={IconEyeOff}
              title="Stop watching"
              description="Pause all tracked pages for these companies."
            >
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isRunning || !canWatch}
                onClick={() =>
                  void runAndClose('watch-many', {
                    companyIds: selectedRecordIds,
                    watch: false,
                  })
                }
              >
                Stop
              </Button>
            </SettingsOptionCardContent>
          </Card.Root>
        </Section.Root>
      </StyledPanel>
    </FrontComponentThemeProvider>
  );
};

export default defineFrontComponent({
  universalIdentifier: UI_IDS.companyPanelFrontComponent,
  name: 'scrape-company-panel',
  description:
    'Side panel from the Company command menu to enrich or watch the selected companies.',
  component: EnrichCompaniesPanel,
});

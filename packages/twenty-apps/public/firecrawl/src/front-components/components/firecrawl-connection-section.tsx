import { isNonEmptyString } from '@sniptt/guards';
import { Section } from 'twenty-ui/components/layout';
import { IconServer } from 'twenty-ui/icon';
import { Loader } from 'twenty-ui/primitives/feedback';
import { Status } from 'twenty-ui/primitives/data-display';
import { Button } from 'twenty-ui/primitives/input';
import { Card } from 'twenty-ui/primitives/surfaces';

import { SettingsOptionCardContent } from 'src/front-components/components/settings-option-card-content';
import { type FirecrawlHealthResult } from 'src/types/firecrawl.types';

type FirecrawlConnectionSectionProps = {
  health: FirecrawlHealthResult | null;
  isChecking: boolean;
  onCheck: () => void;
};

const getDescription = (health: FirecrawlHealthResult | null) => {
  if (!isNonEmptyString(health?.baseUrl)) {
    return 'Checking the connection with Firecrawl.';
  }

  return health.success
    ? `${health.baseUrl} · ${health.latencyMs} ms`
    : health.baseUrl;
};

export const FirecrawlConnectionSection = ({
  health,
  isChecking,
  onCheck,
}: FirecrawlConnectionSectionProps) => (
  <Section.Root>
    <Section.Header
      title="Connection"
      description="The self-hosted Firecrawl instance this workspace uses. Change it in the Overview tab."
    />
    <Card.Root fullWidth>
      <SettingsOptionCardContent
        Icon={IconServer}
        title="Firecrawl instance"
        description={getDescription(health)}
      >
        {isChecking ? (
          <Loader />
        ) : (
          <Status color={health?.success ? 'green' : 'red'} weight="medium">
            {health?.success ? 'Connected' : 'Unreachable'}
          </Status>
        )}
        <Button size="sm" disabled={isChecking} onClick={onCheck}>
          Test connection
        </Button>
      </SettingsOptionCardContent>
    </Card.Root>
  </Section.Root>
);

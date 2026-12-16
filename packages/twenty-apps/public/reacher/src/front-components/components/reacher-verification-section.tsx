import { isNonEmptyString } from '@sniptt/guards';
import { useState } from 'react';
import {
  enqueueSnackbar,
  getApplicationVariable,
} from 'twenty-sdk/front-component';
import { Section } from 'twenty-ui/components/layout';
import {
  IconApi,
  IconDatabase,
  IconPencil,
  IconUserPlus,
} from 'twenty-ui/icon';
import { Card } from 'twenty-ui/primitives/surfaces';

import { REACHER_VARIABLE_NAMES } from 'src/constants/universal-identifiers';
import { SettingsNumberField } from 'src/front-components/components/settings-number-field';
import { SettingsOptionCardContentSwitch } from 'src/front-components/components/settings-option-card-content-switch';
import { StyledSettingsSectionStack } from 'src/front-components/components/styled-settings-section-stack';
import { saveReacherVariables } from 'src/front-components/utils/save-reacher-variables';
import {
  DEFAULT_REACHER_CONFIG,
  MAX_REQUEST_TIMEOUT_MS,
  MIN_REQUEST_TIMEOUT_MS,
} from 'src/utils/get-reacher-config';

type SwitchSetting =
  | 'verifyOnCreate'
  | 'verifyOnEmailChange'
  | 'backfillEnabled';

const readBoolean = (key: string, fallback: boolean) => {
  const raw = getApplicationVariable(key)?.trim();

  return isNonEmptyString(raw) ? raw === 'true' : fallback;
};

export const ReacherVerificationSection = () => {
  const [isSaving, setIsSaving] = useState(false);
  const [switches, setSwitches] = useState<Record<SwitchSetting, boolean>>(
    () => ({
      verifyOnCreate: readBoolean(
        REACHER_VARIABLE_NAMES.verifyOnCreate,
        DEFAULT_REACHER_CONFIG.verifyOnCreate,
      ),
      verifyOnEmailChange: readBoolean(
        REACHER_VARIABLE_NAMES.verifyOnEmailChange,
        DEFAULT_REACHER_CONFIG.verifyOnEmailChange,
      ),
      backfillEnabled: readBoolean(
        REACHER_VARIABLE_NAMES.backfillEnabled,
        DEFAULT_REACHER_CONFIG.backfillEnabled,
      ),
    }),
  );
  const [isLegacyApi, setIsLegacyApi] = useState(
    () =>
      getApplicationVariable(REACHER_VARIABLE_NAMES.apiVersion)?.trim() ===
      'v0',
  );

  const save = async (updates: { key: string; value: string }[]) => {
    setIsSaving(true);

    try {
      await saveReacherVariables(updates);

      return true;
    } catch {
      await enqueueSnackbar({
        message: 'Could not save the setting. Try again.',
        variant: 'error',
      });

      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const handleSwitchChange = async (
    setting: SwitchSetting,
    checked: boolean,
  ) => {
    setSwitches((current) => ({ ...current, [setting]: checked }));

    if (
      !(await save([
        { key: REACHER_VARIABLE_NAMES[setting], value: String(checked) },
      ]))
    ) {
      setSwitches((current) => ({ ...current, [setting]: !checked }));
    }
  };

  const handleLegacyApiChange = async (checked: boolean) => {
    setIsLegacyApi(checked);

    if (
      !(await save([
        {
          key: REACHER_VARIABLE_NAMES.apiVersion,
          value: checked ? 'v0' : 'v1',
        },
      ]))
    ) {
      setIsLegacyApi(!checked);
    }
  };

  return (
    <Section.Root>
      <Section.Header
        title="Verification"
        description="Choose which emails get verified, how often, and how fast."
      />
      <StyledSettingsSectionStack>
        <Card.Root fullWidth>
          <SettingsOptionCardContentSwitch
            Icon={IconUserPlus}
            title="Verify new records"
            description="Verify the email of new People, and of new records on enabled custom objects."
            checked={switches.verifyOnCreate}
            disabled={isSaving}
            divider
            onChange={(checked) =>
              void handleSwitchChange('verifyOnCreate', checked)
            }
          />
          <SettingsOptionCardContentSwitch
            Icon={IconPencil}
            title="Verify changed emails"
            description="Verify an email again when it changes on a record."
            checked={switches.verifyOnEmailChange}
            disabled={isSaving}
            divider
            onChange={(checked) =>
              void handleSwitchChange('verifyOnEmailChange', checked)
            }
          />
          <SettingsOptionCardContentSwitch
            Icon={IconDatabase}
            title="Verify existing records"
            description="Gradually verify records that were never checked."
            checked={switches.backfillEnabled}
            disabled={isSaving}
            onChange={(checked) =>
              void handleSwitchChange('backfillEnabled', checked)
            }
          />
        </Card.Root>

        <SettingsNumberField
          label="Re-verify after (days)"
          description="Verify emails again once their last check is this old. 0 turns re-verification off."
          variableName={REACHER_VARIABLE_NAMES.reverifyAfterDays}
          fallback={DEFAULT_REACHER_CONFIG.reverifyAfterDays}
          min={0}
          disabled={isSaving}
          onSave={save}
        />

        <SettingsNumberField
          label="Reuse results for (days)"
          description="A result this recent is reused instead of calling Reacher again, including for the same address on another record."
          variableName={REACHER_VARIABLE_NAMES.freshnessDays}
          fallback={DEFAULT_REACHER_CONFIG.freshnessDays}
          min={0}
          disabled={isSaving}
          onSave={save}
        />

        <SettingsNumberField
          label="Verifications per minute"
          description="Spaces out queued verifications. Match it to the throttle of your Reacher instance. 0 turns pacing off."
          variableName={REACHER_VARIABLE_NAMES.requestsPerMinute}
          fallback={DEFAULT_REACHER_CONFIG.requestsPerMinute}
          min={0}
          disabled={isSaving}
          onSave={save}
        />

        <SettingsNumberField
          label="Daily verification limit"
          description="Most Reacher calls per UTC day. Work over the limit waits for the next day. 0 means no limit."
          variableName={REACHER_VARIABLE_NAMES.dailyLimit}
          fallback={DEFAULT_REACHER_CONFIG.dailyLimit}
          min={0}
          disabled={isSaving}
          onSave={save}
        />

        <SettingsNumberField
          label="Records queued per hourly sweep"
          description="Most records the hourly sweep queues for verification, including ones left pending by an earlier limit."
          variableName={REACHER_VARIABLE_NAMES.recordsPerSweep}
          fallback={DEFAULT_REACHER_CONFIG.recordsPerSweep}
          min={1}
          disabled={isSaving}
          onSave={save}
        />

        <SettingsNumberField
          label="Request timeout (ms)"
          description={`How long to wait for one verification (${MIN_REQUEST_TIMEOUT_MS}-${MAX_REQUEST_TIMEOUT_MS}). Keep it above the RCH__SMTP_TIMEOUT of your Reacher instance.`}
          variableName={REACHER_VARIABLE_NAMES.requestTimeoutMs}
          fallback={DEFAULT_REACHER_CONFIG.requestTimeoutMs}
          min={MIN_REQUEST_TIMEOUT_MS}
          max={MAX_REQUEST_TIMEOUT_MS}
          disabled={isSaving}
          onSave={save}
        />

        <Card.Root fullWidth>
          <SettingsOptionCardContentSwitch
            Icon={IconApi}
            title="Use the v0 API"
            description="Only for Reacher instances older than 0.10. The v1 API respects the throttle configured on Reacher."
            checked={isLegacyApi}
            disabled={isSaving}
            onChange={(checked) => void handleLegacyApiChange(checked)}
          />
        </Card.Root>
      </StyledSettingsSectionStack>
    </Section.Root>
  );
};

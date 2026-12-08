import { styled } from '@linaria/react';
import { useLingui } from '@lingui/react/macro';
import { doNotTranslate } from 'twenty-shared/i18n';
import { useState } from 'react';
import {
  type CampaignDayOfWeek,
  type CampaignSendingSchedule,
  MessageCampaignStatus,
  StandardObjectNameSingular,
} from 'twenty-shared/types';
import { isDefined } from 'twenty-shared/utils';
import { SegmentedControl } from 'twenty-ui/components/input';
import { Button, Checkbox, Field } from 'twenty-ui/primitives/input';
import { Text } from 'twenty-ui/primitives/typography';
import { themeCssVariables } from 'twenty-ui/theme';

import { useCampaignSequenceActions } from '@/activities/emails/sequence/hooks/useCampaignSequenceActions';
import { formatCampaignWeekday } from '@/activities/emails/sequence/utils/formatCampaignWeekday';
import { resolveCampaignSchedule } from '@/activities/emails/sequence/utils/resolveCampaignSchedule';
import { type MessageCampaign } from '@/activities/emails/types/MessageCampaign';
import { useCreateOneRecord } from '@/object-record/hooks/useCreateOneRecord';
import { useFindOneRecord } from '@/object-record/hooks/useFindOneRecord';
import { useUpdateOneRecord } from '@/object-record/hooks/useUpdateOneRecord';
import { FormNumberFieldInput } from '@/object-record/record-field/ui/form-types/components/FormNumberFieldInput';
import { FormSingleRecordPicker } from '@/object-record/record-field/ui/form-types/components/FormSingleRecordPicker';
import { FormTextFieldInput } from '@/object-record/record-field/ui/form-types/components/FormTextFieldInput';
import { useSidePanelMenu } from '@/side-panel/hooks/useSidePanelMenu';
import { campaignSequenceSidePanelComponentState } from '@/side-panel/pages/campaign-sequence/states/campaignSequenceSidePanelComponentState';
import { FormFieldInputContainer } from '@/ui/input/components/FormFieldInputContainer';
import { Select } from '@/ui/input/components/Select';
import { SidePanelFooter } from '@/ui/layout/side-panel/components/SidePanelFooter';
import { useAtomComponentStateValue } from '@/ui/utilities/state/jotai/hooks/useAtomComponentStateValue';

const StyledContainer = styled.div`
  display: flex;
  flex-direction: column;
  height: 100%;
`;

const StyledContent = styled.div`
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: ${themeCssVariables.spacing[4]};
  overflow-y: auto;
  padding: ${themeCssVariables.spacing[4]} ${themeCssVariables.spacing[3]};
`;

const StyledDaysRow = styled.div`
  display: flex;
  gap: ${themeCssVariables.spacing[1]};
`;

const StyledDayPill = styled.button<{ active: boolean }>`
  align-items: center;
  background: ${({ active }) =>
    active
      ? themeCssVariables.accent.quaternary
      : themeCssVariables.background.primary};
  border: 1px solid
    ${({ active }) =>
      active
        ? themeCssVariables.color.blue
        : themeCssVariables.border.color.medium};
  border-radius: ${themeCssVariables.border.radius.mdRound};
  color: ${({ active }) =>
    active
      ? themeCssVariables.color.blue
      : themeCssVariables.font.color.secondary};
  cursor: pointer;
  display: inline-flex;
  font-size: ${themeCssVariables.font.size.xs};
  font-weight: ${themeCssVariables.font.weight.semiBold};
  height: 28px;
  justify-content: center;
  width: 34px;

  &:disabled {
    cursor: default;
    opacity: 0.6;
  }
`;

const StyledTwoCol = styled.div`
  display: grid;
  gap: ${themeCssVariables.spacing[2]};
  grid-template-columns: repeat(2, 1fr);
`;

const StyledCheckboxRow = styled.label`
  align-items: center;
  cursor: pointer;
  display: flex;
  gap: ${themeCssVariables.spacing[2]};
`;

const COMMON_TIMEZONES: string[] = [
  doNotTranslate('UTC'),
  doNotTranslate('America/New_York'),
  doNotTranslate('America/Chicago'),
  doNotTranslate('America/Denver'),
  doNotTranslate('America/Los_Angeles'),
  doNotTranslate('Europe/London'),
  doNotTranslate('Europe/Paris'),
  doNotTranslate('Europe/Berlin'),
  doNotTranslate('Asia/Dubai'),
  doNotTranslate('Asia/Singapore'),
  doNotTranslate('Asia/Tokyo'),
  doNotTranslate('Australia/Sydney'),
];

const DAYS_FROM_MONDAY: CampaignDayOfWeek[] = [1, 2, 3, 4, 5, 6, 0];

export const SidePanelCampaignScheduleSettingsPage = () => {
  const campaignSequenceSidePanel = useAtomComponentStateValue(
    campaignSequenceSidePanelComponentState,
  );
  const { record: campaign } = useFindOneRecord<MessageCampaign>({
    objectNameSingular: StandardObjectNameSingular.MessageCampaign,
    objectRecordId: campaignSequenceSidePanel?.campaignId ?? '',
    skip: !isDefined(campaignSequenceSidePanel?.campaignId),
  });

  if (!isDefined(campaign)) {
    return null;
  }

  return <CampaignScheduleSettingsForm key={campaign.id} campaign={campaign} />;
};

export const CampaignScheduleSettingsForm = ({
  campaign,
}: {
  campaign: MessageCampaign;
}) => {
  const { t, i18n } = useLingui();
  const { closeSidePanelMenu } = useSidePanelMenu();
  const { saveSequence, isSaving } = useCampaignSequenceActions();
  const { updateOneRecord: updateCampaign } = useUpdateOneRecord();
  const { createOneRecord: createList } = useCreateOneRecord({
    objectNameSingular: StandardObjectNameSingular.MessageList,
  });

  const [listId, setListId] = useState<string | null>(campaign.listId);
  const [schedule, setSchedule] = useState<CampaignSendingSchedule>(() =>
    resolveCampaignSchedule(campaign),
  );

  const readonly =
    campaign.status === MessageCampaignStatus.COMPLETED ||
    campaign.status === MessageCampaignStatus.CANCELED;

  const primaryWindow = schedule.windows[0] ?? {
    daysOfWeek: [1, 2, 3, 4, 5] as CampaignDayOfWeek[],
    startTime: '09:00',
    endTime: '17:00',
  };

  const toggleDay = (day: CampaignDayOfWeek) => {
    const exists = primaryWindow.daysOfWeek.includes(day);
    const nextDays = exists
      ? primaryWindow.daysOfWeek.filter((item) => item !== day)
      : [...primaryWindow.daysOfWeek, day];

    if (nextDays.length === 0) {
      return;
    }

    setSchedule({
      ...schedule,
      windows: [{ ...primaryWindow, daysOfWeek: nextDays }],
    });
  };

  const handleSave = async () => {
    if (listId !== campaign.listId) {
      await updateCampaign({
        objectNameSingular: StandardObjectNameSingular.MessageCampaign,
        idToUpdate: campaign.id,
        updateOneRecordInput: { listId },
      });
    }

    const ok = await saveSequence({
      campaignId: campaign.id,
      sendingSchedule: schedule,
    });

    if (ok) {
      closeSidePanelMenu();
    }
  };

  const timezoneOptions = [
    ...(COMMON_TIMEZONES.includes(schedule.timezone)
      ? []
      : [schedule.timezone]),
    ...COMMON_TIMEZONES,
  ].map((tz) => ({ label: tz, value: tz }));

  return (
    <StyledContainer>
      <StyledContent>
        <FormSingleRecordPicker
          label={t`Audience list`}
          objectNameSingulars={[StandardObjectNameSingular.MessageList]}
          defaultValue={listId ?? undefined}
          disabled={campaign.status !== MessageCampaignStatus.DRAFT}
          onChange={(recordId) => setListId(recordId ?? null)}
          onCreate={async (searchInput) => {
            const created = await createList({
              name: searchInput?.trim() || t`Untitled list`,
            });

            if (isDefined(created)) {
              setListId(created.id);
            }
          }}
        />

        <FormFieldInputContainer>
          <Field.Label>{t`Sending days`}</Field.Label>
          <StyledDaysRow>
            {DAYS_FROM_MONDAY.map((day) => (
              <StyledDayPill
                key={day}
                type="button"
                active={primaryWindow.daysOfWeek.includes(day)}
                disabled={readonly}
                onClick={() => toggleDay(day)}
              >
                {formatCampaignWeekday({
                  day,
                  locale: i18n.locale,
                  weekday: doNotTranslate('narrow'),
                })}
              </StyledDayPill>
            ))}
          </StyledDaysRow>
        </FormFieldInputContainer>

        <StyledTwoCol>
          <FormTextFieldInput
            label={t`Start time (HH:mm)`}
            defaultValue={primaryWindow.startTime}
            readonly={readonly}
            onChange={(value) =>
              setSchedule({
                ...schedule,
                windows: [{ ...primaryWindow, startTime: value || '09:00' }],
              })
            }
          />
          <FormTextFieldInput
            label={t`End time (HH:mm)`}
            defaultValue={primaryWindow.endTime}
            readonly={readonly}
            onChange={(value) =>
              setSchedule({
                ...schedule,
                windows: [{ ...primaryWindow, endTime: value || '17:00' }],
              })
            }
          />
        </StyledTwoCol>

        <Select
          dropdownId="campaign-schedule-timezone"
          label={t`Timezone`}
          fullWidth
          disabled={readonly}
          value={schedule.timezone}
          options={timezoneOptions}
          onChange={(timezone) => setSchedule({ ...schedule, timezone })}
        />

        <FormFieldInputContainer>
          <Field.Label>{t`Sending pace`}</Field.Label>
          <SegmentedControl
            aria-label={t`Sending pace`}
            value={schedule.pacing.mode}
            onValueChange={(mode: string) => {
              setSchedule({
                ...schedule,
                pacing: {
                  ...schedule.pacing,
                  mode:
                    mode === 'IMMEDIATE_BATCH' ? 'IMMEDIATE_BATCH' : 'INTERVAL',
                },
              });
            }}
            options={[
              {
                value: 'INTERVAL',
                label: t`Interval paced`,
                disabled: readonly,
              },
              {
                value: 'IMMEDIATE_BATCH',
                label: t`Immediate batch`,
                disabled: readonly,
              },
            ]}
          />
        </FormFieldInputContainer>

        {schedule.pacing.mode === 'INTERVAL' && (
          <StyledTwoCol>
            <FormNumberFieldInput
              label={t`Min interval (sec)`}
              defaultValue={schedule.pacing.minIntervalSeconds}
              readonly={readonly}
              onChange={(value) =>
                setSchedule({
                  ...schedule,
                  pacing: {
                    ...schedule.pacing,
                    minIntervalSeconds: Math.max(0, Number(value ?? 60)),
                  },
                })
              }
            />
            <FormNumberFieldInput
              label={t`Max interval (sec)`}
              defaultValue={schedule.pacing.maxIntervalSeconds}
              readonly={readonly}
              onChange={(value) =>
                setSchedule({
                  ...schedule,
                  pacing: {
                    ...schedule.pacing,
                    maxIntervalSeconds: Math.max(0, Number(value ?? 180)),
                  },
                })
              }
            />
          </StyledTwoCol>
        )}

        <FormNumberFieldInput
          label={t`Daily limit per sender (optional)`}
          defaultValue={schedule.pacing.maxSendsPerDayPerChannel ?? undefined}
          readonly={readonly}
          onChange={(value) =>
            setSchedule({
              ...schedule,
              pacing: {
                ...schedule.pacing,
                maxSendsPerDayPerChannel:
                  isDefined(value) && Number(value) > 0 ? Number(value) : null,
              },
            })
          }
        />

        <FormFieldInputContainer>
          <Field.Label>{t`Exit rules`}</Field.Label>
          <StyledCheckboxRow>
            <Checkbox
              checked={schedule.exitConditions.stopOnEmailReply}
              disabled={readonly}
              onCheckedChange={(checked: boolean) =>
                setSchedule({
                  ...schedule,
                  exitConditions: {
                    ...schedule.exitConditions,
                    stopOnEmailReply: checked,
                  },
                })
              }
            />
            <Text size="sm" color="secondary">
              {t`Stop sequence when recipient replies to email`}
            </Text>
          </StyledCheckboxRow>
          <StyledCheckboxRow>
            <Checkbox
              checked={schedule.exitConditions.stopOnLinkedInReply}
              disabled={readonly}
              onCheckedChange={(checked: boolean) =>
                setSchedule({
                  ...schedule,
                  exitConditions: {
                    ...schedule.exitConditions,
                    stopOnLinkedInReply: checked,
                  },
                })
              }
            />
            <Text size="sm" color="secondary">
              {t`Stop sequence when recipient replies on LinkedIn`}
            </Text>
          </StyledCheckboxRow>
          <StyledCheckboxRow>
            <Checkbox
              checked={schedule.exitConditions.stopOnHardBounce}
              disabled={readonly}
              onCheckedChange={(checked: boolean) =>
                setSchedule({
                  ...schedule,
                  exitConditions: {
                    ...schedule.exitConditions,
                    stopOnHardBounce: checked,
                  },
                })
              }
            />
            <Text size="sm" color="secondary">
              {t`Stop sequence on hard bounce`}
            </Text>
          </StyledCheckboxRow>
          <StyledCheckboxRow>
            <Checkbox
              checked={schedule.openTrackingPolicy.excludePrivacyProxyOpens}
              disabled={readonly}
              onCheckedChange={(checked: boolean) =>
                setSchedule({
                  ...schedule,
                  openTrackingPolicy: {
                    ...schedule.openTrackingPolicy,
                    excludePrivacyProxyOpens: checked,
                  },
                })
              }
            />
            <Text size="sm" color="secondary">
              {t`Exclude Apple Mail Privacy Protection opens from conditions`}
            </Text>
          </StyledCheckboxRow>
        </FormFieldInputContainer>
      </StyledContent>

      {!readonly && (
        <SidePanelFooter
          actions={[
            <Button
              key="cancel"
              size="sm"
              variant="outline"
              onClick={closeSidePanelMenu}
            >
              {t`Cancel`}
            </Button>,
            <Button
              key="save"
              size="sm"
              variant="solid"
              color="accent"
              loading={isSaving}
              disabled={isSaving}
              onClick={handleSave}
            >
              {t`Save settings`}
            </Button>,
          ]}
        />
      )}
    </StyledContainer>
  );
};

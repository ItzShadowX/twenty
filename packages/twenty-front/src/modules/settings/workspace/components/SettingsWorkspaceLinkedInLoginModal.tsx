import { styled } from '@linaria/react';
import { useLingui } from '@lingui/react/macro';
import {
  type ClipboardEvent,
  type KeyboardEvent,
  type MouseEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
  type WheelEvent,
} from 'react';
import { isDefined } from 'twenty-shared/utils';
import { useToast } from 'twenty-ui/components/feedback';
import {
  IconArrowLeft,
  IconBrandLinkedin,
  IconCheck,
  IconRefresh,
  IconX,
} from 'twenty-ui/icon';
import { Status } from 'twenty-ui/primitives/data-display';
import { Button } from 'twenty-ui/primitives/input';
import { Dialog } from 'twenty-ui/primitives/surfaces';
import { themeCssVariables, useTheme } from 'twenty-ui/theme';

import {
  type StartLinkedInLoginSessionVariablesInput,
  useLinkedInBrowserLogin,
} from '@/settings/accounts/hooks/useLinkedInBrowserLogin';
import { type LinkedInChannel } from '@/settings/accounts/types/LinkedInChannel';
import { type LinkedInLoginSession } from '@/settings/accounts/types/LinkedInLoginSession';
import { DialogInstance } from '@/ui/layout/dialog/components/DialogInstance';
import { useDialog } from '@/ui/layout/dialog/hooks/useDialog';
import { isDialogOpenedComponentState } from '@/ui/layout/dialog/states/isDialogOpenedComponentState';
import { useAtomComponentStateValue } from '@/ui/utilities/state/jotai/hooks/useAtomComponentStateValue';

const POLL_INTERVAL_MS = 250;
const TYPE_FLUSH_DELAY_MS = 60;

const FORWARDED_SPECIAL_KEYS = new Set([
  'Enter',
  'Backspace',
  'Tab',
  'Delete',
  'Escape',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Home',
  'End',
  'PageUp',
  'PageDown',
]);

const StyledPopupShell = styled.div`
  background: ${themeCssVariables.background.primary};
  border: 1px solid ${themeCssVariables.border.color.medium};
  border-radius: ${themeCssVariables.border.radius.md};
  box-shadow: ${themeCssVariables.boxShadow.strong};
  display: flex;
  flex-direction: column;
  max-height: 92vh;
  max-width: 96vw;
  overflow: hidden;
  width: 920px;
`;

const StyledHeader = styled.div`
  align-items: center;
  border-bottom: 1px solid ${themeCssVariables.border.color.light};
  display: flex;
  gap: ${themeCssVariables.spacing[2]};
  justify-content: space-between;
  padding: ${themeCssVariables.spacing[3]} ${themeCssVariables.spacing[4]};
`;

const StyledHeaderTitle = styled.div`
  align-items: center;
  color: ${themeCssVariables.font.color.primary};
  display: flex;
  font-size: ${themeCssVariables.font.size.md};
  font-weight: ${themeCssVariables.font.weight.semiBold};
  gap: ${themeCssVariables.spacing[2]};
`;

const StyledHeaderActions = styled.div`
  align-items: center;
  display: flex;
  gap: ${themeCssVariables.spacing[2]};
`;

const StyledToolbar = styled.div`
  align-items: center;
  background: ${themeCssVariables.background.secondary};
  border-bottom: 1px solid ${themeCssVariables.border.color.light};
  display: flex;
  gap: ${themeCssVariables.spacing[2]};
  padding: ${themeCssVariables.spacing[2]} ${themeCssVariables.spacing[4]};
`;

const StyledUrlBar = styled.div`
  background: ${themeCssVariables.background.primary};
  border: 1px solid ${themeCssVariables.border.color.medium};
  border-radius: ${themeCssVariables.border.radius.sm};
  color: ${themeCssVariables.font.color.secondary};
  flex: 1;
  font-size: ${themeCssVariables.font.size.xs};
  overflow: hidden;
  padding: ${themeCssVariables.spacing[1]} ${themeCssVariables.spacing[2]};
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const StyledViewportContainer = styled.div`
  align-items: center;
  aspect-ratio: 1024 / 680;
  background: ${themeCssVariables.background.tertiary};
  cursor: pointer;
  display: flex;
  justify-content: center;
  max-height: 68vh;
  outline: none;
  overflow: hidden;
  position: relative;
  user-select: none;
  width: 100%;

  &:focus {
    box-shadow: inset 0 0 0 2px ${themeCssVariables.color.blue};
  }
`;

const StyledStreamImage = styled.img`
  display: block;
  height: 100%;
  object-fit: contain;
  width: 100%;
`;

const StyledCenterState = styled.div`
  align-items: center;
  color: ${themeCssVariables.font.color.secondary};
  display: flex;
  flex-direction: column;
  font-size: ${themeCssVariables.font.size.sm};
  gap: ${themeCssVariables.spacing[3]};
  max-width: 440px;
  padding: ${themeCssVariables.spacing[6]};
  text-align: center;
`;

const StyledFooter = styled.div`
  align-items: center;
  border-top: 1px solid ${themeCssVariables.border.color.light};
  color: ${themeCssVariables.font.color.tertiary};
  display: flex;
  font-size: ${themeCssVariables.font.size.xs};
  gap: ${themeCssVariables.spacing[3]};
  justify-content: space-between;
  padding: ${themeCssVariables.spacing[3]} ${themeCssVariables.spacing[4]};
`;

const StyledErrorBanner = styled.div`
  background: ${themeCssVariables.background.danger};
  border-bottom: 1px solid ${themeCssVariables.border.color.danger};
  color: ${themeCssVariables.font.color.danger};
  font-size: ${themeCssVariables.font.size.xs};
  padding: ${themeCssVariables.spacing[2]} ${themeCssVariables.spacing[4]};
`;

type SettingsWorkspaceLinkedInLoginSessionContentProps = {
  dialogId: string;
  sessionOptions?: StartLinkedInLoginSessionVariablesInput;
  onAuthenticated: (channel: LinkedInChannel) => void;
};

const SettingsWorkspaceLinkedInLoginSessionContent = ({
  dialogId,
  sessionOptions,
  onAuthenticated,
}: SettingsWorkspaceLinkedInLoginSessionContentProps) => {
  const { t } = useLingui();
  const theme = useTheme();
  const { enqueueToast } = useToast();
  const { closeDialog } = useDialog();
  const {
    startSession,
    fetchSessionState,
    sendInput,
    completeSession,
    cancelSession,
    refetchLinkedInQueries,
    completing,
  } = useLinkedInBrowserLogin();

  const [session, setSession] = useState<LinkedInLoginSession | null>(null);
  const [frameDataUrl, setFrameDataUrl] = useState<string | null>(null);
  const [launching, setLaunching] = useState(true);
  const [hasCompleted, setHasCompleted] = useState(false);
  const [pendingTypedText, setPendingTypedText] = useState('');
  const [pollTick, setPollTick] = useState(0);

  const imageRef = useRef<HTMLImageElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);

  const sessionId = session?.sessionId ?? null;
  const sessionStatus = session?.status ?? null;
  const sessionFrameSeq = session?.frameSeq ?? 0;

  const applySessionUpdate = useCallback(
    (next: LinkedInLoginSession | null) => {
      if (!isDefined(next)) {
        return;
      }

      setSession(next);

      if (isDefined(next.screenshotBase64)) {
        setFrameDataUrl(`data:image/jpeg;base64,${next.screenshotBase64}`);
      }
    },
    [],
  );

  const handleAuthenticatedSuccess = useCallback(
    async (channel: LinkedInChannel) => {
      if (hasCompleted) {
        return;
      }

      setHasCompleted(true);
      await refetchLinkedInQueries();
      closeDialog(dialogId);
      enqueueToast({
        status: 'success',
        children: t`LinkedIn account connected`,
      });
      onAuthenticated(channel);
    },
    [
      closeDialog,
      dialogId,
      enqueueToast,
      hasCompleted,
      onAuthenticated,
      refetchLinkedInQueries,
      t,
    ],
  );

  const handleCloseModal = useCallback(() => {
    if (isDefined(sessionId) && !hasCompleted) {
      void cancelSession(sessionId);
    }

    closeDialog(dialogId);
  }, [cancelSession, closeDialog, dialogId, hasCompleted, sessionId]);

  // Launch a fresh isolated Playwright session when the modal mounts
  useEffect(() => {
    let cancelled = false;
    let launchedSessionId: string | null = null;

    void startSession(sessionOptions).then((created) => {
      if (cancelled) {
        if (isDefined(created)) {
          void cancelSession(created.sessionId);
        }

        return;
      }

      setLaunching(false);

      if (!isDefined(created)) {
        closeDialog(dialogId);

        return;
      }

      launchedSessionId = created.sessionId;
      applySessionUpdate(created);
      viewportRef.current?.focus();
    });

    return () => {
      cancelled = true;
      if (isDefined(launchedSessionId)) {
        void cancelSession(launchedSessionId);
      }
    };
    // Session options are captured once when the login modal opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Poll live screencast frames sequentially while login session is active
  useEffect(() => {
    if (
      !isDefined(sessionId) ||
      hasCompleted ||
      (sessionStatus !== 'ACTIVE' && sessionStatus !== 'VERIFYING')
    ) {
      return;
    }

    let cancelled = false;

    const timer = setTimeout(() => {
      void fetchSessionState(sessionId, sessionFrameSeq)
        .then(async (updated) => {
          if (cancelled) {
            return;
          }

          if (isDefined(updated)) {
            applySessionUpdate(updated);

            if (
              updated.status === 'AUTHENTICATED' &&
              isDefined(updated.channel)
            ) {
              await handleAuthenticatedSuccess(updated.channel);

              return;
            }
          }

          setPollTick((tick) => tick + 1);
        })
        .catch(() => {
          if (!cancelled) {
            setPollTick((tick) => tick + 1);
          }
        });
    }, POLL_INTERVAL_MS);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    applySessionUpdate,
    fetchSessionState,
    handleAuthenticatedSuccess,
    hasCompleted,
    pollTick,
    sessionFrameSeq,
    sessionId,
    sessionStatus,
  ]);

  // Batch rapid character keystrokes so typing sends one network request per short burst
  useEffect(() => {
    if (!isDefined(sessionId) || pendingTypedText.length === 0) {
      return;
    }

    const textToSend = pendingTypedText;
    const timer = setTimeout(() => {
      setPendingTypedText('');
      void sendInput({
        sessionId,
        type: 'TYPE',
        text: textToSend,
      }).then(applySessionUpdate);
    }, TYPE_FLUSH_DELAY_MS);

    return () => {
      clearTimeout(timer);
    };
  }, [applySessionUpdate, pendingTypedText, sendInput, sessionId]);

  const flushPendingTextNow = useCallback(async () => {
    if (!isDefined(sessionId) || pendingTypedText.length === 0) {
      return;
    }

    const textToSend = pendingTypedText;

    setPendingTypedText('');
    const updated = await sendInput({
      sessionId,
      type: 'TYPE',
      text: textToSend,
    });

    applySessionUpdate(updated);
  }, [applySessionUpdate, pendingTypedText, sendInput, sessionId]);

  const handleViewportClick = async (event: MouseEvent<HTMLDivElement>) => {
    viewportRef.current?.focus();

    const imgElement = imageRef.current;

    if (!isDefined(sessionId) || !isDefined(imgElement) || !isDefined(session)) {
      return;
    }

    const rect = imgElement.getBoundingClientRect();

    if (rect.width === 0 || rect.height === 0) {
      return;
    }

    const x =
      ((event.clientX - rect.left) / rect.width) * session.viewportWidth;
    const y =
      ((event.clientY - rect.top) / rect.height) * session.viewportHeight;

    await flushPendingTextNow();

    const updated = await sendInput({
      sessionId,
      type: 'CLICK',
      x,
      y,
    });

    applySessionUpdate(updated);

    if (updated?.status === 'AUTHENTICATED' && isDefined(updated.channel)) {
      await handleAuthenticatedSuccess(updated.channel);
    }
  };

  const handleViewportWheel = (event: WheelEvent<HTMLDivElement>) => {
    if (!isDefined(sessionId)) {
      return;
    }

    void sendInput({
      sessionId,
      type: 'WHEEL',
      deltaX: event.deltaX,
      deltaY: event.deltaY,
    }).then(applySessionUpdate);
  };

  const handleViewportKeyDown = async (
    event: KeyboardEvent<HTMLDivElement>,
  ) => {
    if (!isDefined(sessionId)) {
      return;
    }

    // Allow browser clipboard paste event to fire naturally so onPaste handles it
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'v') {
      return;
    }

    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a') {
      event.preventDefault();
      await flushPendingTextNow();
      const updated = await sendInput({
        sessionId,
        type: 'KEY_PRESS',
        key: 'Control+A',
      });

      applySessionUpdate(updated);

      return;
    }

    if (FORWARDED_SPECIAL_KEYS.has(event.key)) {
      event.preventDefault();
      await flushPendingTextNow();
      const updated = await sendInput({
        sessionId,
        type: 'KEY_PRESS',
        key: event.key,
      });

      applySessionUpdate(updated);

      if (updated?.status === 'AUTHENTICATED' && isDefined(updated.channel)) {
        await handleAuthenticatedSuccess(updated.channel);
      }

      return;
    }

    if (
      event.key.length === 1 &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey
    ) {
      event.preventDefault();
      setPendingTypedText((previous) => previous + event.key);
    }
  };

  const handleViewportPaste = async (
    event: ClipboardEvent<HTMLDivElement>,
  ) => {
    const pastedText = event.clipboardData.getData('text');

    if (!isDefined(sessionId) || pastedText.length === 0) {
      return;
    }

    event.preventDefault();
    await flushPendingTextNow();

    const updated = await sendInput({
      sessionId,
      type: 'TYPE',
      text: pastedText,
    });

    applySessionUpdate(updated);
  };

  const handleNavigationAction = async (type: 'GO_BACK' | 'RELOAD') => {
    if (!isDefined(sessionId)) {
      return;
    }

    await flushPendingTextNow();
    const updated = await sendInput({
      sessionId,
      type,
    });

    applySessionUpdate(updated);
  };

  const handleFinishNow = async () => {
    if (!isDefined(sessionId)) {
      return;
    }

    await flushPendingTextNow();
    const updated = await completeSession(sessionId);

    applySessionUpdate(updated);

    if (updated?.status === 'AUTHENTICATED' && isDefined(updated.channel)) {
      await handleAuthenticatedSuccess(updated.channel);
    }
  };

  const isInteractive = sessionStatus === 'ACTIVE';

  return (
    <Dialog.Popup>
      <StyledPopupShell>
        <StyledHeader>
          <StyledHeaderTitle>
            <IconBrandLinkedin size={theme.icon.size.md} />
            <span>{t`Sign in to LinkedIn`}</span>
            {sessionStatus === 'ACTIVE' ? (
              <Status color="green">{t`Live`}</Status>
            ) : sessionStatus === 'VERIFYING' ? (
              <Status color="blue">{t`Verifying...`}</Status>
            ) : sessionStatus === 'FAILED' || sessionStatus === 'EXPIRED' ? (
              <Status color="red">{t`Ended`}</Status>
            ) : null}
          </StyledHeaderTitle>
          <StyledHeaderActions>
            <Button
              startIcon={<IconCheck />}
              variant="solid"
              color="accent"
              size="sm"
              loading={completing || sessionStatus === 'VERIFYING'}
              disabled={!isInteractive || completing}
              onClick={handleFinishNow}
            >
              {t`Finish & Save`}
            </Button>
            <Button
              startIcon={<IconX />}
              variant="outline"
              size="sm"
              onClick={handleCloseModal}
            >
              {t`Cancel`}
            </Button>
          </StyledHeaderActions>
        </StyledHeader>

        <StyledToolbar>
          <Button
            startIcon={<IconArrowLeft />}
            variant="outline"
            size="sm"
            disabled={!isInteractive}
            onClick={() => handleNavigationAction('GO_BACK')}
          />
          <Button
            startIcon={<IconRefresh />}
            variant="outline"
            size="sm"
            disabled={!isInteractive}
            onClick={() => handleNavigationAction('RELOAD')}
          />
          <StyledUrlBar>
            {session?.currentUrl ?? 'https://www.linkedin.com/login'}
          </StyledUrlBar>
        </StyledToolbar>

        {session?.errorMessage ? (
          <StyledErrorBanner>{session.errorMessage}</StyledErrorBanner>
        ) : null}

        <StyledViewportContainer
          ref={viewportRef}
          tabIndex={0}
          onClick={handleViewportClick}
          onWheel={handleViewportWheel}
          onKeyDown={handleViewportKeyDown}
          onPaste={handleViewportPaste}
        >
          {launching ? (
            <StyledCenterState>
              <div>{t`Launching isolated browser session...`}</div>
            </StyledCenterState>
          ) : isDefined(frameDataUrl) ? (
            <StyledStreamImage
              ref={imageRef}
              src={frameDataUrl}
              alt={t`LinkedIn login browser`}
              draggable={false}
            />
          ) : (
            <StyledCenterState>
              <div>
                {session?.errorMessage ??
                  t`Waiting for LinkedIn login page to render...`}
              </div>
            </StyledCenterState>
          )}
        </StyledViewportContainer>

        <StyledFooter>
          <span>
            {t`Click inside the browser to type or paste (Ctrl+V / Cmd+V). Once your LinkedIn feed loads, your encrypted session is saved automatically.`}
          </span>
          <span>{t`Session auto-closes after 5 min`}</span>
        </StyledFooter>
      </StyledPopupShell>
    </Dialog.Popup>
  );
};

type SettingsWorkspaceLinkedInLoginModalProps = {
  dialogId: string;
  sessionOptions?: StartLinkedInLoginSessionVariablesInput;
  onAuthenticated: (channel: LinkedInChannel) => void;
};

export const SettingsWorkspaceLinkedInLoginModal = ({
  dialogId,
  sessionOptions,
  onAuthenticated,
}: SettingsWorkspaceLinkedInLoginModalProps) => {
  const isDialogOpened = useAtomComponentStateValue(
    isDialogOpenedComponentState,
    dialogId,
  );

  return (
    <DialogInstance
      dialogId={dialogId}
      dismissible={false}
      renderInDocumentBody={true}
    >
      {() =>
        isDialogOpened ? (
          <SettingsWorkspaceLinkedInLoginSessionContent
            dialogId={dialogId}
            sessionOptions={sessionOptions}
            onAuthenticated={onAuthenticated}
          />
        ) : null
      }
    </DialogInstance>
  );
};

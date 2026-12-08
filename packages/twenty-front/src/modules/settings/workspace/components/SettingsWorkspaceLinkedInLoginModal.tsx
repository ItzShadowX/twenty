import { styled } from '@linaria/react';
import { useLingui } from '@lingui/react/macro';
import {
  type ClipboardEvent,
  type CompositionEvent,
  type KeyboardEvent,
  type PointerEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
  type WheelEvent,
} from 'react';
import { doNotTranslate } from 'twenty-shared/i18n';
import { isDefined } from 'twenty-shared/utils';
import { Callout, useToast } from 'twenty-ui/components/feedback';
import {
  IconAlertTriangle,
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
const DRAG_THRESHOLD_PX = 4;
const POINTER_MOVE_THROTTLE_MS = 60;

const FORWARDED_SPECIAL_KEYS = new Set(
  doNotTranslate([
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
  ]),
);

const formatRemainingTime = (remainingSeconds: number): string => {
  const clamped = Math.max(0, Math.floor(remainingSeconds));
  const minutes = Math.floor(clamped / 60);
  const seconds = clamped % 60;

  return `${minutes}:${String(seconds).padStart(2, '0')}`;
};

const StyledPopupShell = styled.div`
  background: ${themeCssVariables.background.primary};
  display: flex;
  flex-direction: column;
  max-height: 90vh;
  overflow: hidden;
  width: 100%;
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

const StyledBannerSlot = styled.div`
  border-bottom: 1px solid ${themeCssVariables.border.color.light};
  padding: ${themeCssVariables.spacing[2]} ${themeCssVariables.spacing[4]};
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
  touch-action: none;
  user-select: none;
  width: 100%;

  &:focus {
    box-shadow: inset 0 0 0 2px ${themeCssVariables.color.blue};
  }
`;

const StyledStreamImage = styled.img`
  display: block;
  height: auto;
  max-height: 100%;
  max-width: 100%;
  width: auto;
`;

const StyledCenterState = styled.div`
  align-items: center;
  color: ${themeCssVariables.font.color.secondary};
  display: flex;
  flex-direction: column;
  font-size: ${themeCssVariables.font.size.sm};
  gap: ${themeCssVariables.spacing[3]};
  line-height: 1.5;
  max-width: 480px;
  padding: ${themeCssVariables.spacing[6]};
  text-align: center;
`;

const StyledCenterActions = styled.div`
  display: flex;
  gap: ${themeCssVariables.spacing[2]};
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
  const [launchErrorMessage, setLaunchErrorMessage] = useState<string | null>(
    null,
  );
  const [launchAttempt, setLaunchAttempt] = useState(0);
  const [hasCompleted, setHasCompleted] = useState(false);
  const [pollTick, setPollTick] = useState(0);
  const [pollErrorMessage, setPollErrorMessage] = useState<string | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);

  const imageRef = useRef<HTMLImageElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const [controller] = useState(() => ({
    latestFrameSeq: 0,
    hasCompleted: false,
    hasCancelled: false,
    consecutivePollErrors: 0,
    isComposing: false,
    pendingTypedText: '',
    typeFlushTimer: null as ReturnType<typeof setTimeout> | null,
    pendingWheelDelta: { deltaX: 0, deltaY: 0 },
    wheelFlushTimer: null as ReturnType<typeof setTimeout> | null,
    pointerState: null as {
      pointerId: number;
      startClientX: number;
      startClientY: number;
      startX: number;
      startY: number;
      dragging: boolean;
      lastMoveSentAt: number;
    } | null,
    inputQueue: Promise.resolve() as Promise<void>,
  }));

  const sessionId = session?.sessionId ?? null;
  const sessionStatus = session?.status ?? null;
  const sessionFrameSeq = session?.frameSeq ?? 0;
  const sessionExpiresAt = session?.expiresAt ?? null;

  const isTerminalStatus = (status: LinkedInLoginSession['status'] | null) =>
    status === 'AUTHENTICATED' ||
    status === 'FAILED' ||
    status === 'EXPIRED' ||
    status === 'CANCELLED';

  const applySessionUpdate = useCallback(
    (next: LinkedInLoginSession | null) => {
      if (!isDefined(next)) {
        return;
      }

      setSession((previous) => {
        if (
          isDefined(previous) &&
          isTerminalStatus(previous.status) &&
          !isTerminalStatus(next.status)
        ) {
          return previous;
        }

        if (
          isDefined(previous) &&
          next.frameSeq < previous.frameSeq &&
          !isTerminalStatus(next.status)
        ) {
          return previous;
        }

        return next;
      });

      if (
        isDefined(next.screenshotBase64) &&
        next.frameSeq >= controller.latestFrameSeq
      ) {
        controller.latestFrameSeq = next.frameSeq;
        setFrameDataUrl(`data:image/jpeg;base64,${next.screenshotBase64}`);
      }
    },
    [controller],
  );

  const handleAuthenticatedSuccess = useCallback(
    async (channel: LinkedInChannel) => {
      if (controller.hasCompleted) {
        return;
      }

      controller.hasCompleted = true;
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
      controller,
      dialogId,
      enqueueToast,
      onAuthenticated,
      refetchLinkedInQueries,
      t,
    ],
  );

  const handleCloseModal = useCallback(() => {
    if (
      isDefined(sessionId) &&
      !controller.hasCompleted &&
      !controller.hasCancelled
    ) {
      controller.hasCancelled = true;
      void cancelSession(sessionId);
    }

    closeDialog(dialogId);
  }, [cancelSession, closeDialog, controller, dialogId, sessionId]);

  const handleRetryLaunch = useCallback(() => {
    if (
      isDefined(sessionId) &&
      !controller.hasCompleted &&
      !controller.hasCancelled
    ) {
      controller.hasCancelled = true;
      void cancelSession(sessionId);
    }

    controller.latestFrameSeq = 0;
    controller.consecutivePollErrors = 0;
    controller.pointerState = null;
    setSession(null);
    setFrameDataUrl(null);
    setPollErrorMessage(null);
    setLaunchErrorMessage(null);
    setLaunching(true);
    setLaunchAttempt((attempt) => attempt + 1);
  }, [cancelSession, controller, sessionId]);

  const enqueueSerializedInput = useCallback(
    (
      task: () => Promise<LinkedInLoginSession | null>,
      options?: { checkAuth?: boolean },
    ): Promise<void> => {
      const nextPromise = controller.inputQueue
        .then(async () => {
          const updated = await task();

          applySessionUpdate(updated);

          if (
            options?.checkAuth === true &&
            updated?.status === 'AUTHENTICATED' &&
            isDefined(updated.channel)
          ) {
            await handleAuthenticatedSuccess(updated.channel);
          }
        })
        .catch(() => {
          // Error toast or status banner handles input failures
        });

      controller.inputQueue = nextPromise;

      return nextPromise;
    },
    [applySessionUpdate, controller, handleAuthenticatedSuccess],
  );

  // Launch a fresh isolated Playwright session; defer by 0ms so React StrictMode double-mount cancels before spawning two browsers
  useEffect(() => {
    let cancelled = false;
    let launchedSessionId: string | null = null;

    controller.hasCancelled = false;

    const launchTimer = setTimeout(() => {
      void startSession(sessionOptions).then(
        ({ session: created, errorMessage }) => {
          if (cancelled) {
            if (isDefined(created) && !controller.hasCancelled) {
              controller.hasCancelled = true;
              void cancelSession(created.sessionId);
            }

            return;
          }

          setLaunching(false);

          if (!isDefined(created)) {
            setLaunchErrorMessage(
              errorMessage ??
                t`Could not start the LinkedIn browser login session. Ensure Chromium is installed on the server and your proxy (if configured) is reachable.`,
            );

            return;
          }

          launchedSessionId = created.sessionId;
          setLaunchErrorMessage(null);
          applySessionUpdate(created);
          viewportRef.current?.focus();
        },
      );
    }, 0);

    return () => {
      cancelled = true;
      clearTimeout(launchTimer);
      if (controller.typeFlushTimer !== null) {
        clearTimeout(controller.typeFlushTimer);
      }
      if (controller.wheelFlushTimer !== null) {
        clearTimeout(controller.wheelFlushTimer);
      }
      if (
        isDefined(launchedSessionId) &&
        !controller.hasCompleted &&
        !controller.hasCancelled
      ) {
        controller.hasCancelled = true;
        void cancelSession(launchedSessionId);
      }
    };
    // Session options are captured when the modal opens or retries
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [launchAttempt]);

  // Live countdown timer from session.expiresAt
  useEffect(() => {
    if (
      !isDefined(sessionExpiresAt) ||
      (sessionStatus !== 'ACTIVE' && sessionStatus !== 'VERIFYING')
    ) {
      setRemainingSeconds(null);

      return;
    }

    const updateRemaining = () => {
      const diffMs = Date.parse(sessionExpiresAt) - Date.now();

      setRemainingSeconds(
        Number.isFinite(diffMs) ? Math.max(0, Math.ceil(diffMs / 1000)) : null,
      );
    };

    updateRemaining();
    const interval = setInterval(updateRemaining, 1_000);

    return () => clearInterval(interval);
  }, [sessionExpiresAt, sessionStatus]);

  // Poll live screencast frames sequentially with exponential backoff on transient errors
  useEffect(() => {
    if (
      !isDefined(sessionId) ||
      hasCompleted ||
      (sessionStatus !== 'ACTIVE' && sessionStatus !== 'VERIFYING')
    ) {
      return;
    }

    let cancelled = false;
    const backoffDelayMs = Math.min(
      4_000,
      POLL_INTERVAL_MS * 2 ** controller.consecutivePollErrors,
    );

    const timer = setTimeout(() => {
      void fetchSessionState(sessionId, sessionFrameSeq)
        .then(async (updated) => {
          if (cancelled) {
            return;
          }

          if (isDefined(updated)) {
            controller.consecutivePollErrors = 0;
            setPollErrorMessage(null);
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
          if (cancelled) {
            return;
          }

          controller.consecutivePollErrors += 1;

          if (controller.consecutivePollErrors >= 8) {
            setPollErrorMessage(
              t`Lost connection to the remote LinkedIn login session. Click Retry to start a new session.`,
            );

            return;
          }

          setPollTick((tick) => tick + 1);
        });
    }, backoffDelayMs);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    applySessionUpdate,
    controller,
    fetchSessionState,
    handleAuthenticatedSuccess,
    hasCompleted,
    pollTick,
    sessionFrameSeq,
    sessionId,
    sessionStatus,
    t,
  ]);

  const flushPendingTextNow = useCallback(async () => {
    if (controller.typeFlushTimer !== null) {
      clearTimeout(controller.typeFlushTimer);
      controller.typeFlushTimer = null;
    }

    const textToSend = controller.pendingTypedText;

    if (!isDefined(sessionId) || textToSend.length === 0) {
      return;
    }

    controller.pendingTypedText = '';

    await enqueueSerializedInput(() =>
      sendInput({
        sessionId,
        type: 'TYPE',
        text: textToSend,
      }),
    );
  }, [controller, enqueueSerializedInput, sendInput, sessionId]);

  const schedulePendingTextFlush = useCallback(() => {
    if (controller.typeFlushTimer !== null) {
      clearTimeout(controller.typeFlushTimer);
    }

    controller.typeFlushTimer = setTimeout(() => {
      controller.typeFlushTimer = null;
      void flushPendingTextNow();
    }, TYPE_FLUSH_DELAY_MS);
  }, [controller, flushPendingTextNow]);

  const isInteractive = sessionStatus === 'ACTIVE';

  const mapClientToViewport = (
    clientX: number,
    clientY: number,
    options?: { clamp?: boolean },
  ): { x: number; y: number } | null => {
    const imgElement = imageRef.current;

    if (!isDefined(imgElement) || !isDefined(session)) {
      return null;
    }

    const rect = imgElement.getBoundingClientRect();

    if (rect.width === 0 || rect.height === 0) {
      return null;
    }

    if (
      options?.clamp !== true &&
      (clientX < rect.left ||
        clientX > rect.right ||
        clientY < rect.top ||
        clientY > rect.bottom)
    ) {
      return null;
    }

    const clampedClientX = Math.max(rect.left, Math.min(rect.right, clientX));
    const clampedClientY = Math.max(rect.top, Math.min(rect.bottom, clientY));

    return {
      x: ((clampedClientX - rect.left) / rect.width) * session.viewportWidth,
      y: ((clampedClientY - rect.top) / rect.height) * session.viewportHeight,
    };
  };

  const handleViewportPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    viewportRef.current?.focus();

    if (!isInteractive || !isDefined(sessionId) || event.button !== 0) {
      return;
    }

    const mapped = mapClientToViewport(event.clientX, event.clientY);

    if (!isDefined(mapped)) {
      return;
    }

    event.currentTarget.setPointerCapture(event.pointerId);
    controller.pointerState = {
      pointerId: event.pointerId,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startX: mapped.x,
      startY: mapped.y,
      dragging: false,
      lastMoveSentAt: 0,
    };
  };

  const handleViewportPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const pointerState = controller.pointerState;

    if (
      !isInteractive ||
      !isDefined(sessionId) ||
      !isDefined(pointerState) ||
      pointerState.pointerId !== event.pointerId
    ) {
      return;
    }

    const mapped = mapClientToViewport(event.clientX, event.clientY, {
      clamp: true,
    });

    if (!isDefined(mapped)) {
      return;
    }

    const distance = Math.hypot(
      event.clientX - pointerState.startClientX,
      event.clientY - pointerState.startClientY,
    );

    if (!pointerState.dragging && distance >= DRAG_THRESHOLD_PX) {
      pointerState.dragging = true;
      pointerState.lastMoveSentAt = Date.now();
      void flushPendingTextNow();
      void enqueueSerializedInput(() =>
        sendInput({
          sessionId,
          type: 'MOUSE_DOWN',
          x: pointerState.startX,
          y: pointerState.startY,
        }),
      );
      void enqueueSerializedInput(() =>
        sendInput({
          sessionId,
          type: 'MOUSE_MOVE',
          x: mapped.x,
          y: mapped.y,
        }),
      );

      return;
    }

    if (
      pointerState.dragging &&
      Date.now() - pointerState.lastMoveSentAt >= POINTER_MOVE_THROTTLE_MS
    ) {
      pointerState.lastMoveSentAt = Date.now();
      void enqueueSerializedInput(() =>
        sendInput({
          sessionId,
          type: 'MOUSE_MOVE',
          x: mapped.x,
          y: mapped.y,
        }),
      );
    }
  };

  const handleViewportPointerUp = async (
    event: PointerEvent<HTMLDivElement>,
  ) => {
    const pointerState = controller.pointerState;

    if (
      !isDefined(pointerState) ||
      pointerState.pointerId !== event.pointerId
    ) {
      return;
    }

    controller.pointerState = null;

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    if (!isInteractive || !isDefined(sessionId)) {
      return;
    }

    if (pointerState.dragging) {
      const clampedEnd = mapClientToViewport(event.clientX, event.clientY, {
        clamp: true,
      });

      await enqueueSerializedInput(
        () =>
          sendInput({
            sessionId,
            type: 'MOUSE_UP',
            x: clampedEnd?.x ?? pointerState.startX,
            y: clampedEnd?.y ?? pointerState.startY,
          }),
        { checkAuth: true },
      );

      return;
    }

    const mapped = mapClientToViewport(event.clientX, event.clientY);

    if (!isDefined(mapped)) {
      return;
    }

    await flushPendingTextNow();
    await enqueueSerializedInput(
      () =>
        sendInput({
          sessionId,
          type: 'CLICK',
          x: mapped.x,
          y: mapped.y,
        }),
      { checkAuth: true },
    );
  };

  const handleViewportPointerCancel = async (
    event: PointerEvent<HTMLDivElement>,
  ) => {
    const pointerState = controller.pointerState;

    if (
      !isDefined(pointerState) ||
      pointerState.pointerId !== event.pointerId
    ) {
      return;
    }

    controller.pointerState = null;

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    if (pointerState.dragging && isInteractive && isDefined(sessionId)) {
      const clampedEnd = mapClientToViewport(event.clientX, event.clientY, {
        clamp: true,
      });

      await enqueueSerializedInput(() =>
        sendInput({
          sessionId,
          type: 'MOUSE_UP',
          x: clampedEnd?.x ?? pointerState.startX,
          y: clampedEnd?.y ?? pointerState.startY,
        }),
      );
    }
  };

  const handleViewportWheel = (event: WheelEvent<HTMLDivElement>) => {
    if (!isInteractive || !isDefined(sessionId)) {
      return;
    }

    controller.pendingWheelDelta = {
      deltaX: controller.pendingWheelDelta.deltaX + event.deltaX,
      deltaY: controller.pendingWheelDelta.deltaY + event.deltaY,
    };

    if (controller.wheelFlushTimer !== null) {
      return;
    }

    controller.wheelFlushTimer = setTimeout(() => {
      controller.wheelFlushTimer = null;
      const { deltaX, deltaY } = controller.pendingWheelDelta;

      controller.pendingWheelDelta = { deltaX: 0, deltaY: 0 };

      if (deltaX === 0 && deltaY === 0) {
        return;
      }

      void enqueueSerializedInput(() =>
        sendInput({
          sessionId,
          type: 'WHEEL',
          deltaX,
          deltaY,
        }),
      );
    }, 120);
  };

  const handleViewportCompositionStart = () => {
    controller.isComposing = true;
  };

  const handleViewportCompositionEnd = async (
    event: CompositionEvent<HTMLDivElement>,
  ) => {
    controller.isComposing = false;
    const composedText = event.data;

    if (!isInteractive || !isDefined(sessionId) || composedText.length === 0) {
      return;
    }

    await flushPendingTextNow();
    await enqueueSerializedInput(() =>
      sendInput({
        sessionId,
        type: 'TYPE',
        text: composedText,
      }),
    );
  };

  const handleViewportKeyDown = async (
    event: KeyboardEvent<HTMLDivElement>,
  ) => {
    if (
      !isInteractive ||
      !isDefined(sessionId) ||
      controller.isComposing ||
      event.nativeEvent.isComposing
    ) {
      return;
    }

    // Allow browser clipboard paste event to fire naturally so onPaste handles it
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'v') {
      return;
    }

    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a') {
      event.preventDefault();
      await flushPendingTextNow();
      await enqueueSerializedInput(() =>
        sendInput({
          sessionId,
          type: 'KEY_PRESS',
          key: 'Control+A',
        }),
      );

      return;
    }

    if (FORWARDED_SPECIAL_KEYS.has(event.key)) {
      event.preventDefault();
      await flushPendingTextNow();
      await enqueueSerializedInput(
        () =>
          sendInput({
            sessionId,
            type: 'KEY_PRESS',
            key: event.key,
          }),
        { checkAuth: true },
      );

      return;
    }

    if (
      event.key.length === 1 &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey
    ) {
      event.preventDefault();
      controller.pendingTypedText += event.key;
      schedulePendingTextFlush();
    }
  };

  const handleViewportPaste = async (event: ClipboardEvent<HTMLDivElement>) => {
    const pastedText = event.clipboardData.getData('text');

    if (!isInteractive || !isDefined(sessionId) || pastedText.length === 0) {
      return;
    }

    event.preventDefault();
    await flushPendingTextNow();
    await enqueueSerializedInput(() =>
      sendInput({
        sessionId,
        type: 'TYPE',
        text: pastedText,
      }),
    );
  };

  const handleNavigationAction = async (type: 'GO_BACK' | 'RELOAD') => {
    if (!isInteractive || !isDefined(sessionId)) {
      return;
    }

    await flushPendingTextNow();
    await enqueueSerializedInput(() =>
      sendInput({
        sessionId,
        type,
      }),
    );
  };

  const handleFinishNow = async () => {
    if (!isInteractive || !isDefined(sessionId)) {
      return;
    }

    await flushPendingTextNow();
    await enqueueSerializedInput(() => completeSession(sessionId), {
      checkAuth: true,
    });
  };

  const showEndedRetryState =
    !launching &&
    (isDefined(launchErrorMessage) ||
      sessionStatus === 'FAILED' ||
      sessionStatus === 'EXPIRED');
  const activeErrorMessage =
    launchErrorMessage ?? session?.errorMessage ?? pollErrorMessage;

  return (
    <StyledPopupShell>
      <StyledHeader>
        <StyledHeaderTitle>
          <IconBrandLinkedin size={theme.icon.size.md} />
          <span>{t`Sign in to LinkedIn`}</span>
          {sessionStatus === 'ACTIVE' ? (
            <Status color="green">{t`Live`}</Status>
          ) : sessionStatus === 'VERIFYING' ? (
            <Status color="blue">{t`Verifying...`}</Status>
          ) : showEndedRetryState ? (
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
            {t`Close`}
          </Button>
        </StyledHeaderActions>
      </StyledHeader>

      <StyledToolbar>
        <Button
          aria-label={t`Go back`}
          title={t`Go back`}
          startIcon={<IconArrowLeft />}
          variant="outline"
          size="sm"
          disabled={!isInteractive}
          onClick={() => handleNavigationAction('GO_BACK')}
        />
        <Button
          aria-label={t`Reload page`}
          title={t`Reload page`}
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

      {isDefined(activeErrorMessage) && !showEndedRetryState ? (
        <StyledBannerSlot>
          <Callout
            status="error"
            title={activeErrorMessage}
            action={
              isDefined(pollErrorMessage) ? (
                <Button
                  startIcon={<IconRefresh />}
                  variant="outline"
                  size="sm"
                  onClick={handleRetryLaunch}
                >
                  {t`Retry`}
                </Button>
              ) : undefined
            }
          />
        </StyledBannerSlot>
      ) : null}

      <StyledViewportContainer
        ref={viewportRef}
        tabIndex={0}
        onPointerDown={handleViewportPointerDown}
        onPointerMove={handleViewportPointerMove}
        onPointerUp={handleViewportPointerUp}
        onPointerCancel={handleViewportPointerCancel}
        onWheel={handleViewportWheel}
        onCompositionStart={handleViewportCompositionStart}
        onCompositionEnd={handleViewportCompositionEnd}
        onKeyDown={handleViewportKeyDown}
        onPaste={handleViewportPaste}
      >
        {launching ? (
          <StyledCenterState>
            <div>{t`Launching isolated browser session...`}</div>
          </StyledCenterState>
        ) : showEndedRetryState ? (
          <StyledCenterState>
            <IconAlertTriangle
              size={theme.icon.size.lg}
              color={theme.font.color.danger}
            />
            <div>
              {activeErrorMessage ??
                t`The LinkedIn browser login session ended before sign-in completed.`}
            </div>
            <StyledCenterActions>
              <Button
                startIcon={<IconRefresh />}
                variant="solid"
                color="accent"
                size="sm"
                onClick={handleRetryLaunch}
              >
                {t`Retry`}
              </Button>
              <Button variant="outline" size="sm" onClick={handleCloseModal}>
                {t`Close`}
              </Button>
            </StyledCenterActions>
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
            <div>{t`Waiting for LinkedIn login page to render...`}</div>
          </StyledCenterState>
        )}
      </StyledViewportContainer>

      <StyledFooter>
        <span>
          {t`Click or drag inside the browser to interact, type, or paste (Ctrl+V / Cmd+V). Once your LinkedIn feed loads, your encrypted session is saved automatically.`}
        </span>
        <span>
          {isDefined(remainingSeconds)
            ? t`${formatRemainingTime(remainingSeconds)} remaining`
            : t`Session auto-closes after 5 min`}
        </span>
      </StyledFooter>
    </StyledPopupShell>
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
      {({ onKeyDown }) => (
        <Dialog.Popup
          onKeyDown={onKeyDown}
          data-globally-prevent-click-outside
          size="xl"
        >
          {isDialogOpened ? (
            <SettingsWorkspaceLinkedInLoginSessionContent
              dialogId={dialogId}
              sessionOptions={sessionOptions}
              onAuthenticated={onAuthenticated}
            />
          ) : null}
        </Dialog.Popup>
      )}
    </DialogInstance>
  );
};

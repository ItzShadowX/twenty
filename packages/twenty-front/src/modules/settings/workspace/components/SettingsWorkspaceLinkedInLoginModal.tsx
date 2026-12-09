import { styled } from '@linaria/react';
import { useLingui } from '@lingui/react/macro';
import { isNonEmptyString } from '@sniptt/guards';
import { type MouseEvent, useCallback, useEffect, useState } from 'react';
import { isDefined } from 'twenty-shared/utils';
import { Callout, useToast } from 'twenty-ui/components/feedback';
import { IconBrandLinkedin } from 'twenty-ui/icon';
import { Loader } from 'twenty-ui/primitives/feedback';
import { Button } from 'twenty-ui/primitives/input';
import { Dialog } from 'twenty-ui/primitives/surfaces';
import { themeCssVariables } from 'twenty-ui/theme';

import {
  type LinkedInLoginSessionOptions,
  useLinkedInBrowserLogin,
} from '@/settings/accounts/hooks/useLinkedInBrowserLogin';
import { type LinkedInChannel } from '@/settings/accounts/types/LinkedInChannel';
import { type LinkedInLoginSession } from '@/settings/accounts/types/LinkedInLoginSession';
import { SettingsTextInput } from '@/ui/input/components/SettingsTextInput';
import { DialogInstance } from '@/ui/layout/dialog/components/DialogInstance';
import { useDialog } from '@/ui/layout/dialog/hooks/useDialog';
import { isDialogOpenedComponentState } from '@/ui/layout/dialog/states/isDialogOpenedComponentState';
import { useAtomComponentStateValue } from '@/ui/utilities/state/jotai/hooks/useAtomComponentStateValue';

const APP_APPROVAL_POLL_INTERVAL_MS = 2_000;
const CAPTCHA_POLL_INTERVAL_MS = 1_000;
const MAX_CONSECUTIVE_POLL_FAILURES = 3;
const VERIFICATION_CODE_PATTERN = /^[0-9A-Za-z]{4,12}$/;

const StyledBodyStack = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${themeCssVariables.spacing[4]};
`;

const StyledWaitingRow = styled.div`
  align-items: center;
  color: ${themeCssVariables.font.color.secondary};
  display: flex;
  font-size: ${themeCssVariables.font.size.sm};
  gap: ${themeCssVariables.spacing[3]};
`;

const StyledCaptchaButton = styled.button`
  align-self: center;
  background: none;
  border: 1px solid ${themeCssVariables.border.color.medium};
  border-radius: ${themeCssVariables.border.radius.sm};
  cursor: pointer;
  display: block;
  line-height: 0;
  max-width: 100%;
  overflow: hidden;
  padding: 0;

  &:disabled {
    cursor: progress;
    opacity: 0.6;
  }
`;

const StyledCaptchaImage = styled.img`
  display: block;
  height: auto;
  max-width: 100%;
`;

const StyledChallengeMessage = styled.div`
  color: ${themeCssVariables.font.color.tertiary};
  font-size: ${themeCssVariables.font.size.sm};
`;

const isLiveChallenge = (session: LinkedInLoginSession | null) =>
  session?.status === 'SIGNING_IN' ||
  session?.status === 'CAPTCHA_REQUIRED' ||
  session?.status === 'VERIFICATION_CODE_REQUIRED' ||
  session?.status === 'APP_APPROVAL_REQUIRED';

const getPollIntervalMs = (session: LinkedInLoginSession | null) => {
  switch (session?.status) {
    case 'APP_APPROVAL_REQUIRED':
      return APP_APPROVAL_POLL_INTERVAL_MS;
    case 'CAPTCHA_REQUIRED':
    case 'SIGNING_IN':
      return CAPTCHA_POLL_INTERVAL_MS;
    default:
      return null;
  }
};

type SettingsWorkspaceLinkedInLoginFormProps = {
  dialogId: string;
  sessionOptions?: LinkedInLoginSessionOptions;
  onAuthenticated: (channel: LinkedInChannel) => void;
};

const SettingsWorkspaceLinkedInLoginForm = ({
  dialogId,
  sessionOptions,
  onAuthenticated,
}: SettingsWorkspaceLinkedInLoginFormProps) => {
  const { t } = useLingui();
  const { enqueueToast } = useToast();
  const { closeDialog } = useDialog();
  const {
    startSession,
    submitVerificationCode,
    clickCaptcha,
    fetchSessionState,
    cancelSession,
    refetchLinkedInQueries,
    starting,
    submittingCode,
    clickingCaptcha,
  } = useLinkedInBrowserLogin();

  const [emailOrPhone, setEmailOrPhone] = useState('');
  const [password, setPassword] = useState('');
  const [verificationCode, setVerificationCode] = useState('');
  const [session, setSession] = useState<LinkedInLoginSession | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isFinishing, setIsFinishing] = useState(false);

  const isBusy = starting || submittingCode || isFinishing;
  const sessionId = session?.sessionId ?? null;
  const sessionStatus = session?.status ?? null;

  const [liveSession] = useState(() => ({
    id: null as string | null,
    interactionCount: 0,
  }));

  liveSession.id = isLiveChallenge(session) ? sessionId : null;

  useEffect(
    () => () => {
      if (isDefined(liveSession.id)) {
        void cancelSession(liveSession.id);
      }
    },
    [cancelSession, liveSession],
  );

  const returnToCredentials = useCallback(
    (message: string | null) => {
      // The server keeps a live session open until it expires unless it is cancelled
      if (isDefined(liveSession.id)) {
        void cancelSession(liveSession.id);
        liveSession.id = null;
      }

      setSession(null);
      setPassword('');
      setVerificationCode('');
      setErrorMessage(message);
    },
    [cancelSession, liveSession],
  );

  const applySessionResult = useCallback(
    async (next: LinkedInLoginSession) => {
      if (next.status === 'AUTHENTICATED' && isDefined(next.channel)) {
        setIsFinishing(true);
        liveSession.id = null;

        // The channel is already saved; a failed refresh must not undo the success
        try {
          await refetchLinkedInQueries();
        } catch {
          // The lists refresh again on their next query
        }

        closeDialog(dialogId);
        enqueueToast({
          status: 'success',
          children: t`LinkedIn account connected`,
        });
        onAuthenticated(next.channel);

        return;
      }

      if (isLiveChallenge(next)) {
        setSession(next);
        setErrorMessage(next.errorMessage);

        return;
      }

      returnToCredentials(
        next.errorMessage ??
          t`The LinkedIn sign-in ended before it finished. Please try again.`,
      );
    },
    [
      closeDialog,
      dialogId,
      enqueueToast,
      liveSession,
      onAuthenticated,
      refetchLinkedInQueries,
      returnToCredentials,
      t,
    ],
  );

  const pollIntervalMs = getPollIntervalMs(session);

  useEffect(() => {
    if (!isDefined(sessionId) || !isDefined(pollIntervalMs)) {
      return;
    }

    let cancelled = false;
    let timeout: ReturnType<typeof setTimeout> | null = null;
    let consecutiveFailures = 0;

    const poll = async () => {
      const interactionCountAtStart = liveSession.interactionCount;

      try {
        const next = await fetchSessionState(sessionId);

        // A captcha click answered while this poll was in flight carries the newer state
        if (
          !cancelled &&
          isDefined(next) &&
          interactionCountAtStart === liveSession.interactionCount
        ) {
          await applySessionResult(next);
        }

        consecutiveFailures = 0;
      } catch {
        consecutiveFailures += 1;

        if (cancelled) {
          return;
        }

        if (consecutiveFailures >= MAX_CONSECUTIVE_POLL_FAILURES) {
          returnToCredentials(
            t`This LinkedIn sign-in expired or was closed. Please sign in again.`,
          );

          return;
        }
      }

      if (!cancelled) {
        timeout = setTimeout(poll, pollIntervalMs * (consecutiveFailures + 1));
      }
    };

    timeout = setTimeout(poll, pollIntervalMs);

    return () => {
      cancelled = true;

      if (isDefined(timeout)) {
        clearTimeout(timeout);
      }
    };
  }, [
    applySessionResult,
    fetchSessionState,
    liveSession,
    pollIntervalMs,
    returnToCredentials,
    sessionId,
    t,
  ]);

  const canSubmitCredentials =
    isNonEmptyString(emailOrPhone.trim()) &&
    isNonEmptyString(password) &&
    !isBusy;
  const trimmedVerificationCode = verificationCode.trim();
  const canSubmitCode =
    VERIFICATION_CODE_PATTERN.test(trimmedVerificationCode) && !isBusy;

  const handleSignIn = async () => {
    if (!canSubmitCredentials) {
      return;
    }

    setErrorMessage(null);

    const result = await startSession({
      ...sessionOptions,
      emailOrPhone: emailOrPhone.trim(),
      password,
    });

    if (isDefined(result.session)) {
      await applySessionResult(result.session);

      return;
    }

    returnToCredentials(result.errorMessage);
  };

  const handleSubmitCode = async () => {
    if (!canSubmitCode || !isDefined(sessionId)) {
      return;
    }

    setErrorMessage(null);

    const result = await submitVerificationCode(
      sessionId,
      trimmedVerificationCode,
    );

    if (isDefined(result.session)) {
      setVerificationCode('');
      await applySessionResult(result.session);

      return;
    }

    returnToCredentials(result.errorMessage);
  };

  const handleCaptchaClick = async (event: MouseEvent<HTMLButtonElement>) => {
    const captcha = session?.captcha;
    const image = event.currentTarget.querySelector('img');

    // Keyboard activation has no pointer position to forward
    if (
      !isDefined(sessionId) ||
      !isDefined(captcha) ||
      !isDefined(image) ||
      event.detail === 0 ||
      clickingCaptcha
    ) {
      return;
    }

    const imageRect = image.getBoundingClientRect();
    const scale = captcha.width / imageRect.width;
    const x = captcha.left + (event.clientX - imageRect.left) * scale;
    const y = captcha.top + (event.clientY - imageRect.top) * scale;

    liveSession.interactionCount += 1;

    const result = await clickCaptcha(sessionId, x, y);

    liveSession.interactionCount += 1;

    if (isDefined(result.session)) {
      await applySessionResult(result.session);

      return;
    }

    returnToCredentials(result.errorMessage);
  };

  const cancelLiveSession = () => {
    if (isDefined(liveSession.id)) {
      void cancelSession(liveSession.id);
      liveSession.id = null;
    }
  };

  const handleStartOver = () => {
    returnToCredentials(null);
  };

  const handleClose = () => {
    cancelLiveSession();
    closeDialog(dialogId);
  };

  const verificationTitle =
    session?.verificationMethod === 'EMAIL'
      ? t`Enter the code LinkedIn sent to your email`
      : session?.verificationMethod === 'SMS'
        ? t`Enter the code LinkedIn sent to your phone`
        : session?.verificationMethod === 'AUTHENTICATOR_APP'
          ? t`Enter the code from your authenticator app`
          : t`Enter your LinkedIn verification code`;

  const errorCallout = isNonEmptyString(errorMessage) ? (
    <Callout status="error" title={errorMessage} />
  ) : null;

  if (sessionStatus === 'VERIFICATION_CODE_REQUIRED') {
    return (
      <>
        <Dialog.Header>
          <Dialog.Title>{t`Verify your LinkedIn sign-in`}</Dialog.Title>
          <Dialog.Description>{verificationTitle}</Dialog.Description>
        </Dialog.Header>
        <Dialog.Body>
          <StyledBodyStack>
            {isNonEmptyString(session?.challengeMessage) ? (
              <StyledChallengeMessage>
                {session.challengeMessage}
              </StyledChallengeMessage>
            ) : null}
            {errorCallout}
            <SettingsTextInput
              instanceId="linkedin-login-verification-code"
              label={t`Verification code`}
              placeholder="123456"
              value={verificationCode}
              onChange={setVerificationCode}
              onInputEnter={handleSubmitCode}
              autoComplete="one-time-code"
              inputProps={{ inputMode: 'numeric' }}
              maxLength={12}
              disabled={isBusy}
              autoFocusOnMount
            />
          </StyledBodyStack>
        </Dialog.Body>
        <Dialog.Footer>
          <Button
            variant="outline"
            size="sm"
            disabled={isBusy}
            onClick={handleStartOver}
          >
            {t`Start over`}
          </Button>
          <Button
            variant="solid"
            color="accent"
            size="sm"
            loading={isBusy}
            disabled={!canSubmitCode}
            onClick={handleSubmitCode}
          >
            {t`Verify`}
          </Button>
        </Dialog.Footer>
      </>
    );
  }

  if (sessionStatus === 'CAPTCHA_REQUIRED' && isDefined(session?.captcha)) {
    return (
      <>
        <Dialog.Header>
          <Dialog.Title>{t`Complete LinkedIn's security check`}</Dialog.Title>
          <Dialog.Description>
            {t`Click inside the image just like you would on linkedin.com. It updates on its own.`}
          </Dialog.Description>
        </Dialog.Header>
        <Dialog.Body>
          <StyledBodyStack>
            {errorCallout}
            <StyledCaptchaButton
              type="button"
              aria-label={t`LinkedIn security check`}
              disabled={clickingCaptcha || isFinishing}
              onClick={handleCaptchaClick}
            >
              <StyledCaptchaImage
                src={session.captcha.image}
                width={session.captcha.width}
                height={session.captcha.height}
                alt={t`LinkedIn security check`}
                draggable={false}
              />
            </StyledCaptchaButton>
          </StyledBodyStack>
        </Dialog.Body>
        <Dialog.Footer>
          <Button
            variant="outline"
            size="sm"
            disabled={isFinishing}
            onClick={handleStartOver}
          >
            {t`Start over`}
          </Button>
        </Dialog.Footer>
      </>
    );
  }

  if (sessionStatus === 'SIGNING_IN' || sessionStatus === 'CAPTCHA_REQUIRED') {
    return (
      <>
        <Dialog.Header>
          <Dialog.Title>{t`Signing in to LinkedIn`}</Dialog.Title>
          <Dialog.Description>
            {t`LinkedIn accepted the security check. This window updates on its own.`}
          </Dialog.Description>
        </Dialog.Header>
        <Dialog.Body>
          <StyledWaitingRow>
            <Loader />
            <span>{t`Finishing sign-in...`}</span>
          </StyledWaitingRow>
        </Dialog.Body>
        <Dialog.Footer>
          <Button
            variant="outline"
            size="sm"
            disabled={isFinishing}
            onClick={handleStartOver}
          >
            {t`Start over`}
          </Button>
        </Dialog.Footer>
      </>
    );
  }

  if (sessionStatus === 'APP_APPROVAL_REQUIRED') {
    return (
      <>
        <Dialog.Header>
          <Dialog.Title>{t`Approve the sign-in on your phone`}</Dialog.Title>
          <Dialog.Description>
            {t`Open the LinkedIn app and confirm it's you. This window updates on its own.`}
          </Dialog.Description>
        </Dialog.Header>
        <Dialog.Body>
          <StyledBodyStack>
            <StyledWaitingRow>
              <Loader />
              <span>{t`Waiting for approval...`}</span>
            </StyledWaitingRow>
            {isNonEmptyString(session?.challengeMessage) ? (
              <StyledChallengeMessage>
                {session.challengeMessage}
              </StyledChallengeMessage>
            ) : null}
          </StyledBodyStack>
        </Dialog.Body>
        <Dialog.Footer>
          <Button
            variant="outline"
            size="sm"
            disabled={isFinishing}
            onClick={handleStartOver}
          >
            {t`Start over`}
          </Button>
        </Dialog.Footer>
      </>
    );
  }

  return (
    <>
      <Dialog.Header>
        <Dialog.Title>{t`Sign in to LinkedIn`}</Dialog.Title>
        <Dialog.Description>
          {t`Twenty signs in through your proxy and keeps only the encrypted session. Your password is never stored.`}
        </Dialog.Description>
      </Dialog.Header>
      <Dialog.Body>
        <StyledBodyStack>
          {errorCallout}
          <SettingsTextInput
            instanceId="linkedin-login-email"
            label={t`Email or phone`}
            placeholder={t`name@acme.com`}
            value={emailOrPhone}
            onChange={setEmailOrPhone}
            autoComplete="username"
            maxLength={255}
            disabled={isBusy}
            autoFocusOnMount
          />
          <SettingsTextInput
            instanceId="linkedin-login-password"
            label={t`Password`}
            type="password"
            value={password}
            onChange={setPassword}
            onInputEnter={handleSignIn}
            autoComplete="current-password"
            maxLength={512}
            disabled={isBusy}
          />
        </StyledBodyStack>
      </Dialog.Body>
      <Dialog.Footer>
        <Button
          variant="outline"
          size="sm"
          disabled={isBusy}
          onClick={handleClose}
        >
          {t`Cancel`}
        </Button>
        <Button
          variant="solid"
          color="accent"
          size="sm"
          startIcon={<IconBrandLinkedin />}
          loading={isBusy}
          disabled={!canSubmitCredentials}
          onClick={handleSignIn}
        >
          {starting ? t`Signing in...` : t`Sign in`}
        </Button>
      </Dialog.Footer>
    </>
  );
};

type SettingsWorkspaceLinkedInLoginModalProps = {
  dialogId: string;
  sessionOptions?: LinkedInLoginSessionOptions;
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
          size="md"
        >
          {isDialogOpened ? (
            <SettingsWorkspaceLinkedInLoginForm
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

import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createStore, Provider as JotaiProvider } from 'jotai';
import { useEffect } from 'react';

import { type LinkedInChannel } from '@/settings/accounts/types/LinkedInChannel';
import { type LinkedInLoginSession } from '@/settings/accounts/types/LinkedInLoginSession';
import { SettingsWorkspaceLinkedInLoginModal } from '@/settings/workspace/components/SettingsWorkspaceLinkedInLoginModal';
import { useDialog } from '@/ui/layout/dialog/hooks/useDialog';

const startSessionMock = jest.fn();
const submitVerificationCodeMock = jest.fn();
const cancelSessionMock = jest.fn();
const clickCaptchaMock = jest.fn();

jest.mock('@/settings/accounts/hooks/useLinkedInBrowserLogin', () => ({
  useLinkedInBrowserLogin: () => ({
    startSession: startSessionMock,
    submitVerificationCode: submitVerificationCodeMock,
    clickCaptcha: clickCaptchaMock,
    fetchSessionState: jest.fn(),
    cancelSession: cancelSessionMock,
    refetchLinkedInQueries: jest.fn().mockResolvedValue(undefined),
    starting: false,
    submittingCode: false,
    clickingCaptcha: false,
  }),
}));

jest.mock('twenty-ui/components/feedback', () => ({
  ...jest.requireActual('twenty-ui/components/feedback'),
  useToast: () => ({ enqueueToast: jest.fn() }),
}));

const DIALOG_ID = 'linkedin-login-test';

const CHANNEL = { id: 'channel-1' } as LinkedInChannel;

const buildSession = (
  overrides: Partial<LinkedInLoginSession>,
): LinkedInLoginSession => ({
  sessionId: 'session-1',
  status: 'VERIFICATION_CODE_REQUIRED',
  verificationMethod: null,
  challengeMessage: null,
  captcha: null,
  expiresAt: new Date(Date.now() + 300_000).toISOString(),
  errorMessage: null,
  channel: null,
  ...overrides,
});

const OpenDialogOnMountEffect = () => {
  const { openDialog } = useDialog();

  useEffect(() => {
    openDialog(DIALOG_ID);
  }, [openDialog]);

  return null;
};

const renderModal = (onAuthenticated = jest.fn()) => {
  render(
    <JotaiProvider store={createStore()}>
      <OpenDialogOnMountEffect />
      <SettingsWorkspaceLinkedInLoginModal
        dialogId={DIALOG_ID}
        sessionOptions={{ proxyUrl: 'http://proxy.acme.com:8000' }}
        onAuthenticated={onAuthenticated}
      />
    </JotaiProvider>,
  );

  return { onAuthenticated };
};

const signIn = async () => {
  const user = userEvent.setup();

  await user.type(
    await screen.findByLabelText('Email or phone'),
    'founder@acme.com',
  );
  await user.type(screen.getByLabelText('Password'), 'secret-password');
  await user.click(screen.getByRole('button', { name: 'Sign in' }));

  return user;
};

describe('SettingsWorkspaceLinkedInLoginModal', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('signs in, asks for the email code, then connects the account', async () => {
    startSessionMock.mockResolvedValue({
      session: buildSession({
        verificationMethod: 'EMAIL',
        challengeMessage: 'We sent a code to f***@acme.com',
      }),
      errorMessage: null,
    });
    submitVerificationCodeMock.mockResolvedValue({
      session: buildSession({ status: 'AUTHENTICATED', channel: CHANNEL }),
      errorMessage: null,
    });

    const { onAuthenticated } = renderModal();
    const user = await signIn();

    expect(startSessionMock).toHaveBeenCalledWith({
      proxyUrl: 'http://proxy.acme.com:8000',
      emailOrPhone: 'founder@acme.com',
      password: 'secret-password',
    });
    expect(
      await screen.findByText('Enter the code LinkedIn sent to your email'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('We sent a code to f***@acme.com'),
    ).toBeInTheDocument();

    await user.type(screen.getByLabelText('Verification code'), '123456');
    await user.click(screen.getByRole('button', { name: 'Verify' }));

    await waitFor(() => expect(onAuthenticated).toHaveBeenCalledWith(CHANNEL));
    expect(submitVerificationCodeMock).toHaveBeenCalledWith(
      'session-1',
      '123456',
    );
  });

  it('keeps the email and clears the password when LinkedIn rejects the sign-in', async () => {
    startSessionMock.mockResolvedValue({
      session: buildSession({
        status: 'FAILED',
        errorMessage: 'LinkedIn did not accept that email or password.',
      }),
      errorMessage: null,
    });

    renderModal();
    await signIn();

    expect(
      await screen.findByText(
        'LinkedIn did not accept that email or password.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Email or phone')).toHaveValue(
      'founder@acme.com',
    );
    expect(screen.getByLabelText('Password')).toHaveValue('');
  });

  it('forwards clicks on the security check image in LinkedIn page coordinates', async () => {
    startSessionMock.mockResolvedValue({
      session: buildSession({
        status: 'CAPTCHA_REQUIRED',
        captcha: {
          image: 'data:image/jpeg;base64,AAAA',
          left: 480,
          top: 406,
          width: 320,
          height: 95,
        },
      }),
      errorMessage: null,
    });
    clickCaptchaMock.mockResolvedValue({
      session: buildSession({ status: 'AUTHENTICATED', channel: CHANNEL }),
      errorMessage: null,
    });

    const { onAuthenticated } = renderModal();
    const user = await signIn();

    const image = await screen.findByAltText('LinkedIn security check');

    // Rendered at half size, so each on-screen pixel maps to two page pixels
    image.getBoundingClientRect = () =>
      ({ left: 100, top: 50, width: 160, height: 47.5 }) as DOMRect;

    await user.pointer({
      keys: '[MouseLeft]',
      target: screen.getByRole('button', { name: 'LinkedIn security check' }),
      coords: { clientX: 110, clientY: 70 },
    });

    await waitFor(() => expect(onAuthenticated).toHaveBeenCalledWith(CHANNEL));
    expect(clickCaptchaMock).toHaveBeenCalledWith('session-1', 500, 446);
  });

  it('cancels the server session when a step fails on the client', async () => {
    startSessionMock.mockResolvedValue({
      session: buildSession({ verificationMethod: 'SMS' }),
      errorMessage: null,
    });
    submitVerificationCodeMock.mockResolvedValue({
      session: null,
      errorMessage: 'Network error',
    });

    renderModal();
    const user = await signIn();

    await user.type(
      await screen.findByLabelText('Verification code'),
      '123456',
    );
    await user.click(screen.getByRole('button', { name: 'Verify' }));

    expect(await screen.findByText('Network error')).toBeInTheDocument();
    expect(cancelSessionMock).toHaveBeenCalledWith('session-1');
  });
});

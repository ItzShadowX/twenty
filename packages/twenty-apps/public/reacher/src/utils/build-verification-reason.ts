import { isNonEmptyString } from '@sniptt/guards';

import { type ReacherCheckEmailResponse } from 'src/types/verification.types';

export const buildVerificationReason = (
  response: ReacherCheckEmailResponse,
): string => {
  const { syntax, mx, smtp, misc } = response;
  const reasons: string[] = [];

  if (syntax?.is_valid_syntax === false) {
    reasons.push(
      isNonEmptyString(syntax.suggestion)
        ? `Invalid syntax. Did you mean ${syntax.suggestion}?`
        : 'Invalid syntax',
    );
  }

  if (mx?.accepts_mail === false) {
    reasons.push('Domain does not accept mail');
  }

  if (smtp?.is_disabled === true) {
    reasons.push('Mailbox disabled');
  }

  if (smtp?.has_full_inbox === true) {
    reasons.push('Inbox full');
  }

  if (smtp?.is_catch_all === true) {
    reasons.push('Catch-all domain');
  }

  if (misc?.is_disposable === true) {
    reasons.push('Disposable address');
  }

  if (misc?.is_role_account === true) {
    reasons.push('Role account');
  }

  if (
    smtp?.can_connect_smtp === false &&
    mx?.accepts_mail !== false &&
    syntax?.is_valid_syntax !== false
  ) {
    reasons.push('Could not connect to the mail server');
  }

  if (reasons.length > 0) {
    return reasons.join('; ');
  }

  switch (response.is_reachable) {
    case 'safe':
      return 'Mailbox accepts mail';
    case 'invalid':
      return 'Mailbox does not exist';
    case 'risky':
      return 'Delivery is uncertain';
    case 'unknown':
      return 'The mail server did not give a clear answer';
  }
};

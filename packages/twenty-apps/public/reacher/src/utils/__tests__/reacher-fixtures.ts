import { type ReacherCheckEmailResponse } from 'src/types/verification.types';

const baseResponse = (email: string): ReacherCheckEmailResponse => ({
  input: email,
  is_reachable: 'safe',
  misc: {
    is_disposable: false,
    is_role_account: false,
    gravatar_url: null,
    haveibeenpwned: null,
  },
  mx: { accepts_mail: true, records: ['mx1.example.com.'] },
  smtp: {
    can_connect_smtp: true,
    has_full_inbox: false,
    is_catch_all: false,
    is_deliverable: true,
    is_disabled: false,
  },
  syntax: {
    address: email,
    domain: email.split('@')[1],
    is_valid_syntax: true,
    username: email.split('@')[0],
    normalized_email: email,
    suggestion: null,
  },
  debug: { duration: { secs: 1, nanos: 0 } },
});

export const SAFE_RESPONSE = baseResponse('jane@acme.com');

export const CATCH_ALL_RESPONSE: ReacherCheckEmailResponse = {
  ...baseResponse('anyone@catchall.com'),
  is_reachable: 'risky',
  smtp: { ...baseResponse('a@b.c').smtp, is_catch_all: true },
};

export const ROLE_ACCOUNT_RESPONSE: ReacherCheckEmailResponse = {
  ...baseResponse('sales@acme.com'),
  is_reachable: 'risky',
  misc: { is_disposable: false, is_role_account: true },
};

export const INVALID_SYNTAX_RESPONSE: ReacherCheckEmailResponse = {
  ...baseResponse('jane@gmial.com'),
  is_reachable: 'invalid',
  mx: { accepts_mail: false, records: [] },
  smtp: {
    can_connect_smtp: false,
    has_full_inbox: false,
    is_catch_all: false,
    is_deliverable: false,
    is_disabled: false,
  },
  syntax: {
    address: null,
    domain: '',
    is_valid_syntax: false,
    username: '',
    normalized_email: null,
    suggestion: 'jane@gmail.com',
  },
};

export const DISABLED_MAILBOX_RESPONSE: ReacherCheckEmailResponse = {
  ...baseResponse('someone@gmail.com'),
  is_reachable: 'invalid',
  smtp: {
    can_connect_smtp: true,
    has_full_inbox: false,
    is_catch_all: false,
    is_deliverable: false,
    is_disabled: true,
  },
};

export const UNKNOWN_RESPONSE: ReacherCheckEmailResponse = {
  ...baseResponse('who@slow.example'),
  is_reachable: 'unknown',
  smtp: {
    can_connect_smtp: false,
    has_full_inbox: false,
    is_catch_all: false,
    is_deliverable: false,
    is_disabled: false,
  },
};

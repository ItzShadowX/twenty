import { createServer } from 'node:http';

// Answers by local part: safe@, risky@, invalid@, unknown@, slow@, ratelimit@, auth@, boom@.
const PORT = Number(process.env.PORT ?? 8080);
const SECRET = process.env.RCH__HEADER_SECRET ?? '';
const SLOW_MS = Number(process.env.SLOW_MS ?? 90_000);

const hits = [];

const buildResponse = (email, reachability) => {
  const isInvalid = reachability === 'invalid';
  const isRisky = reachability === 'risky';

  return {
    input: email,
    is_reachable: reachability,
    misc: { is_disposable: false, is_role_account: isRisky, gravatar_url: null },
    mx: { accepts_mail: true, records: ['mx.example.test.'] },
    smtp: {
      can_connect_smtp: reachability !== 'unknown',
      has_full_inbox: false,
      is_catch_all: isRisky,
      is_deliverable: !isInvalid && reachability !== 'unknown',
      is_disabled: isInvalid,
    },
    syntax: {
      address: email,
      domain: email.split('@')[1] ?? '',
      is_valid_syntax: email.includes('@'),
      username: email.split('@')[0] ?? '',
      suggestion: null,
    },
    debug: { duration: { secs: 1, nanos: 0 } },
  };
};

const send = (response, status, body, headers = {}) => {
  response.writeHead(status, { 'content-type': 'application/json', ...headers });
  response.end(typeof body === 'string' ? body : JSON.stringify(body));
};

const readBody = async (request) => {
  let raw = '';

  for await (const chunk of request) {
    raw += chunk;
  }

  return raw === '' ? {} : JSON.parse(raw);
};

const server = createServer(async (request, response) => {
  if (request.method === 'GET' && request.url === '/version') {
    return send(response, 200, '"0.0.0-mock"');
  }

  if (request.method === 'GET' && request.url === '/__hits') {
    return send(response, 200, hits);
  }

  if (request.method !== 'POST' || !/^\/v[01]\/check_email$/.test(request.url ?? '')) {
    return send(response, 404, { error: 'Not found' });
  }

  if (SECRET !== '' && request.headers['x-reacher-secret'] !== SECRET) {
    return send(response, 401, { error: 'Invalid secret' });
  }

  let email = '';

  try {
    email = String((await readBody(request)).to_email ?? '').trim().toLowerCase();
  } catch {
    return send(response, 400, { error: 'Invalid JSON' });
  }

  const localPart = email.split('@')[0];

  hits.push({ email, at: new Date().toISOString() });
  console.log(`${request.url} ${email}`);

  switch (localPart) {
    case 'auth':
      return send(response, 401, { error: 'Invalid secret' });
    case 'ratelimit':
      return send(response, 429, { error: 'Too many requests' }, { 'retry-after': '30' });
    case 'boom':
      return send(response, 500, { error: 'Internal error' });
    case 'slow':
      await new Promise((resolve) => setTimeout(resolve, SLOW_MS));
      return send(response, 200, buildResponse(email, 'safe'));
    case 'risky':
    case 'invalid':
    case 'unknown':
      return send(response, 200, buildResponse(email, localPart));
    default:
      return send(response, 200, buildResponse(email, 'safe'));
  }
});

server.listen(PORT, () => {
  console.log(`Mock Reacher listening on http://localhost:${PORT}`);
});

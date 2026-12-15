import { createServer, request as httpRequest } from 'node:http';
import { connect } from 'node:net';

import { resolvePublicAddress, TargetError } from './target-guard.mjs';

const UPSTREAM_TIMEOUT_MS = 60_000;
const HOP_BY_HOP_HEADERS = [
  'connection',
  'keep-alive',
  'proxy-authorization',
  'proxy-connection',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
];

const parseTarget = (authority, defaultPort) => {
  const url = new URL(`http://${authority}`);

  return {
    hostname: url.hostname,
    port: Number(url.port || defaultPort),
  };
};

const rejectionStatus = (error) => (error instanceof TargetError ? 403 : 502);

const handleConnect = async (request, clientSocket, head) => {
  clientSocket.on('error', () => clientSocket.destroy());

  try {
    const { hostname, port } = parseTarget(request.url ?? '', 443);
    const address = await resolvePublicAddress(hostname);
    const upstream = connect({ host: address, port });
    let isConnected = false;

    upstream.setTimeout(UPSTREAM_TIMEOUT_MS, () => upstream.destroy());
    upstream.on('error', () => {
      if (!isConnected) {
        clientSocket.end('HTTP/1.1 502 Bad Gateway\r\n\r\n');
      } else {
        clientSocket.destroy();
      }
    });
    upstream.on('close', () => clientSocket.destroy());
    upstream.on('connect', () => {
      isConnected = true;
      upstream.setTimeout(0);
      clientSocket.write('HTTP/1.1 200 Connection Established\r\n\r\n');
      upstream.write(head);
      upstream.pipe(clientSocket);
      clientSocket.pipe(upstream);
    });
    clientSocket.on('close', () => upstream.destroy());
  } catch (error) {
    clientSocket.end(
      `HTTP/1.1 ${rejectionStatus(error)} Blocked\r\nContent-Length: 0\r\n\r\n`,
    );
  }
};

const handleRequest = async (request, response) => {
  try {
    const target = new URL(request.url ?? '');

    if (target.protocol !== 'http:') {
      throw new TargetError('Only http requests can be proxied directly.');
    }

    const address = await resolvePublicAddress(target.hostname);
    const headers = { ...request.headers, host: target.host };

    for (const name of HOP_BY_HOP_HEADERS) {
      delete headers[name];
    }

    const upstream = httpRequest(
      {
        host: address,
        port: Number(target.port || 80),
        method: request.method,
        path: `${target.pathname}${target.search}`,
        headers,
        setHost: false,
        timeout: UPSTREAM_TIMEOUT_MS,
      },
      (upstreamResponse) => {
        response.writeHead(
          upstreamResponse.statusCode ?? 502,
          upstreamResponse.headers,
        );
        upstreamResponse.pipe(response);
      },
    );

    upstream.on('timeout', () => upstream.destroy());
    upstream.on('error', () => {
      if (!response.headersSent) {
        response.writeHead(502).end();
      } else {
        response.destroy();
      }
    });
    request.pipe(upstream);
  } catch (error) {
    response.writeHead(rejectionStatus(error)).end();
  }
};

// Chrome and the crawler follow redirects and resolve hosts on their own, so all their
// traffic goes through this proxy, which only dials addresses it has checked.
export const startEgressProxy = () =>
  new Promise((resolve, reject) => {
    const server = createServer((request, response) => {
      void handleRequest(request, response);
    });

    server.on('connect', (request, socket, head) => {
      void handleConnect(request, socket, head);
    });
    server.on('upgrade', (_request, socket) => socket.destroy());
    server.on('clientError', (_error, socket) => socket.destroy());
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      resolve({
        address: `127.0.0.1:${server.address().port}`,
        close: () => server.close(),
      });
    });
  });

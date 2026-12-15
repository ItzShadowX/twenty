import assert from 'node:assert/strict';
import { request } from 'node:http';
import { connect } from 'node:net';
import { after, before, test } from 'node:test';

import { startEgressProxy } from './egress-proxy.mjs';

let proxy;

before(async () => {
  proxy = await startEgressProxy();
});

after(() => proxy.close());

test('refuses tunnels to private addresses', async () => {
  const [host, port] = proxy.address.split(':');
  const statusLine = await new Promise((resolve, reject) => {
    const socket = connect({ host, port: Number(port) }, () => {
      socket.write('CONNECT 127.0.0.1:22 HTTP/1.1\r\nHost: 127.0.0.1:22\r\n\r\n');
    });

    socket.once('data', (chunk) => {
      resolve(chunk.toString('utf8').split('\r\n')[0]);
      socket.destroy();
    });
    socket.on('error', reject);
  });

  assert.match(statusLine, /^HTTP\/1\.1 403/);
});

test('refuses plain requests to private addresses', async () => {
  const [host, port] = proxy.address.split(':');
  const status = await new Promise((resolve, reject) => {
    request(
      { host, port: Number(port), path: 'http://169.254.169.254/latest/' },
      (response) => {
        response.resume();
        resolve(response.statusCode);
      },
    )
      .on('error', reject)
      .end();
  });

  assert.equal(status, 403);
});

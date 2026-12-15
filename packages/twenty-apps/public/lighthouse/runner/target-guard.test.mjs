import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  assertPublicTarget,
  isPrivateAddress,
  TargetError,
} from './target-guard.mjs';

test('flags private, loopback and link-local addresses', () => {
  for (const address of [
    '127.0.0.1',
    '10.1.2.3',
    '172.20.0.5',
    '192.168.1.1',
    '169.254.169.254',
    '100.64.0.1',
    '::1',
    'fd00::1',
    'fe80::1',
    '::ffff:10.0.0.1',
    '::ffff:7f00:1',
    '::127.0.0.1',
    '::ffff:0:7f00:1',
    '64:ff9b::a9fe:a9fe',
    '2002:7f00:1::1',
    '2001::1',
    '2001:db8::1',
    'fec0::1',
    'ff02::1',
    '::',
  ]) {
    assert.equal(isPrivateAddress(address), true, address);
  }

  for (const address of [
    '8.8.8.8',
    '172.32.0.1',
    '2606:4700::1111',
    '::ffff:8.8.8.8',
    '64:ff9b::808:808',
    '2002:808:808::1',
  ]) {
    assert.equal(isPrivateAddress(address), false, address);
  }
});

test('rejects private targets unless allowed', async () => {
  await assert.rejects(
    assertPublicTarget('http://127.0.0.1:3000/'),
    TargetError,
  );
  await assert.rejects(assertPublicTarget('http://[::1]/'), TargetError);
  await assert.rejects(
    assertPublicTarget('http://[::ffff:127.0.0.1]/'),
    TargetError,
  );
  await assert.rejects(
    assertPublicTarget('http://[::ffff:169.254.169.254]/'),
    TargetError,
  );
  await assert.rejects(assertPublicTarget('ftp://example.com/'), TargetError);
  assert.equal(
    (
      await assertPublicTarget('http://10.0.0.1/', {
        allowPrivateTargets: true,
      })
    ).hostname,
    '10.0.0.1',
  );
  assert.equal(
    (await assertPublicTarget('https://93.184.215.14/')).hostname,
    '93.184.215.14',
  );
});

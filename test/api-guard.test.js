import { test } from 'node:test';
import assert from 'node:assert/strict';
import os from 'os';
import { apiGuard, isAllowedHost, hostnameOfHeader, isLoopbackRequest } from '../lib/api-guard.js';

test('hostname is read from the Host header', () => {
  assert.equal(hostnameOfHeader('localhost:9001'), 'localhost');
  assert.equal(hostnameOfHeader('[::1]:9001'), '::1');
  assert.equal(hostnameOfHeader('Example.COM'), 'example.com');
});

test('allows localhost, IPs, the machine name and ALLOWED_HOSTS only', () => {
  for (const host of ['localhost:9001', '127.0.0.1:9001', '192.168.0.12:9001', '[::1]:9001', `${os.hostname()}:9001`]) {
    assert.ok(isAllowedHost(host, []), host);
  }
  assert.equal(isAllowedHost('evil.example:9001', []), false);
  assert.equal(isAllowedHost('', []), false);
  assert.ok(isAllowedHost('tools.team.lan', ['tools.team.lan']));
});

test('loopback detection covers IPv4, IPv6 and mapped addresses', () => {
  for (const addr of ['127.0.0.1', '::1', '::ffff:127.0.0.1']) {
    assert.ok(isLoopbackRequest({ socket: { remoteAddress: addr } }), addr);
  }
  assert.equal(isLoopbackRequest({ socket: { remoteAddress: '192.168.0.5' } }), false);
});

function run(req) {
  let status = 200;
  let nextCalled = false;
  const res = {
    status(code) {
      status = code;
      return this;
    },
    json() {
      return this;
    },
  };
  apiGuard({ headers: {}, ...req, headers: { host: 'localhost:9001', ...req.headers } }, res, () => {
    nextCalled = true;
  });
  return { status, nextCalled };
}

test('writes need application/json (blocks simple cross-site POSTs)', () => {
  assert.equal(run({ method: 'POST', headers: { 'content-type': 'text/plain' } }).status, 415);
  assert.equal(run({ method: 'PUT', headers: {} }).status, 415);
  assert.ok(run({ method: 'POST', headers: { 'content-type': 'application/json; charset=utf-8' } }).nextCalled);
  assert.ok(run({ method: 'GET', headers: {} }).nextCalled);
});

test('unknown Host is refused (DNS rebinding)', () => {
  assert.equal(run({ method: 'GET', headers: { host: 'rebind.attacker.example' } }).status, 403);
});

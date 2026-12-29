import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile, mkdir } from 'node:fs/promises';
import http from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { loadConfig, startupWarnings } from '../../src/server/config.js';
import { createSessionStore } from '../../src/server/sessions.js';
import { setup } from './helpers.js';

/** fetch() normalises paths, so send them raw. */
const raw = (origin, target, headers = {}) => new Promise((resolve, reject) => {
  const { hostname, port } = new URL(origin);
  http.get({ hostname, port, path: target, headers }, (res) => {
    let body = '';
    res.on('data', (d) => { body += d; });
    res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
  }).on('error', reject);
});

async function publicDir(t) {
  const root = await mkdtemp(path.join(tmpdir(), 'hp-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const dir = path.join(root, 'public');
  await mkdir(dir);
  await writeFile(path.join(root, 'secret.js'), 'SECRET');
  await writeFile(path.join(dir, '.env.js'), 'SECRET');
  for (const [name, body] of [['index.html', '<p>home</p>'], ['privacy.html', 'p'], ['a.webp', 'x'], ['a.svg', 'x'], ['a.png', 'x'], ['a.css', 'x'], ['a.js', 'x']]) {
    await writeFile(path.join(dir, name), body);
  }
  return dir;
}

test('static files, types, headers and traversal', async (t) => {
  const { origin } = await setup(t, { config: { publicDir: await publicDir(t) } });
  const home = await raw(origin, '/');
  assert.equal(home.body, '<p>home</p>');
  assert.match(home.headers['content-security-policy'], /default-src 'self'/);
  assert.doesNotMatch(home.headers['content-security-policy'], /unsafe/);
  assert.equal(home.headers['x-content-type-options'], 'nosniff');
  for (const [file, type] of [['a.webp', 'image/webp'], ['a.svg', 'image/svg+xml'], ['a.png', 'image/png'], ['a.css', 'text/css'], ['a.js', 'text/javascript'], ['privacy', 'text/html']]) {
    const res = await raw(origin, `/${file}`);
    assert.equal(res.status, 200, file);
    assert.ok(res.headers['content-type'].startsWith(type), file);
  }
  for (const target of ['/../secret.js', '/..%2fsecret.js', '/%2e%2e/secret.js', '/..%5csecret.js', '/.env.js', '/%00', '/%E0%A4%A', '/a.js::$DATA', '//etc/passwd']) {
    const res = await raw(origin, target);
    assert.equal(res.status, 404, target);
    assert.doesNotMatch(res.body, /SECRET/);
  }
  assert.equal((await raw(origin, '/healthz')).body, '{"ok":true}');
});

test('POSTs need a matching Origin and CSRF token', async (t) => {
  const { client } = await setup(t);
  const c = client();
  assert.equal((await c.post('/api/demo', {})).status, 403, 'no session');
  await c.status();
  assert.equal((await c.post('/api/demo', {}, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await c.post('/api/demo', {}, { 'x-csrf-token': 'nope' })).status, 403);
  const other = client();
  await other.status();
  assert.equal((await c.post('/api/demo', {}, { 'x-csrf-token': other.csrf })).status, 403);
  assert.equal((await c.post('/api/disconnect', undefined, { 'x-csrf-token': '' })).status, 403);
  assert.equal((await c.post('/api/demo', { scenario: 'nope' })).status, 400);
  assert.equal((await c.post('/api/demo', { pad: 'x'.repeat(5000) })).status, 400);
});

test('demo scenarios rotate the session and never touch Hevy', async (t) => {
  const { mock, client } = await setup(t);
  const c = client();
  await c.status();
  for (const [scenario, state] of [['regular', 'ready'], ['new', 'new'], ['empty', 'empty']]) {
    const before = c.cookie;
    assert.deepEqual(await (await c.post('/api/demo', { scenario })).json(), { ok: true });
    assert.notEqual(c.cookie, before);
    const res = await c.roasts('lang=es&tz=Not/AZone');
    assert.equal(res.body.mode, 'demo');
    assert.equal(res.body.metrics.state, state);
    assert.ok(res.body.roasts.length >= 1 && res.body.roasts.length <= 12);
    assert.ok(res.body.roasts.every((r) => r.lang === 'es'));
  }
  assert.equal(mock.state.log.length, 0);
});

test('key mode: localhost and non-production only', async (t) => {
  const { origin, client } = await setup(t, { config: { apiKey: 'mock-api-key' } });
  const c = client();
  assert.equal((await c.status()).keyModeAvailable, true);
  assert.equal((await c.post('/api/key')).status, 200);
  assert.equal((await c.roasts()).status, 200);
  assert.doesNotMatch(JSON.stringify(await c.status()), /mock-api-key/);
  for (const headers of [{ host: 'evil.example' }, { 'x-forwarded-for': '203.0.113.9' }]) {
    assert.equal(JSON.parse((await raw(origin, '/api/status', headers)).body).keyModeAvailable, false);
  }

  const prod = await setup(t, { config: { apiKey: 'mock-api-key', nodeEnv: 'production' } });
  const p = prod.client();
  assert.equal((await p.status()).keyModeAvailable, false);
  assert.equal((await p.post('/api/key')).status, 403);
});

test('per-IP rate limit on API and OAuth routes', async (t) => {
  const { client, origin } = await setup(t, { config: { rateLimit: { max: 3, windowMs: 60_000 } } });
  const c = client();
  for (let i = 0; i < 3; i++) await c.status();
  const res = await c.request('/api/status');
  assert.equal(res.status, 429);
  assert.deepEqual(await res.json(), { error: 'too_many_requests' });
  for (const target of ['/oauth/start', '/oauth/callback?code=x&state=y']) {
    const page = await c.request(target);
    assert.deepEqual([page.status, page.headers.get('location')], [302, '/?error=too_many_requests']);
  }
  assert.equal((await c.request('/oauth/start', { headers: { accept: 'application/json' } })).status, 429);
  assert.equal((await raw(origin, '/healthz')).status, 200);
});

test('default limit tolerates a serial e2e run', async (t) => {
  const { client } = await setup(t);
  const c = client();
  for (let i = 0; i < 100; i++) assert.equal((await c.request('/api/status')).status, 200);
});

test('dev loopback pages are moved to the configured origin', async (t) => {
  const { origin } = await setup(t);
  const { port } = new URL(origin);
  const other = { host: `localhost:${port}` };
  for (const target of ['/', '/privacy?x=1', '/oauth/start', '//evil.example']) {
    const res = await raw(origin, target, other);
    assert.equal(res.status, 302, target);
    assert.equal(res.headers.location, origin + target);
  }
  assert.equal((await raw(origin, '/healthz', other)).status, 200);
  assert.equal((await raw(origin, '/api/status', other)).status, 200);

  const prod = await setup(t, { config: { nodeEnv: 'production' } });
  const res = await raw(prod.origin, '/healthz.txt', { host: `localhost:${new URL(prod.origin).port}` });
  assert.equal(res.status, 404, 'no redirect in production');
});

test('eviction takes anonymous, then demo, then real sessions', () => {
  let time = 0;
  const store = createSessionStore({ now: () => ++time, idleTtlMs: 1e9, maxAgeMs: 1e9, maxSessions: 3 });
  const real = store.create();
  real.mode = 'oauth';
  const demo = store.create();
  demo.mode = 'demo';
  const anonymous = store.create();
  store.create().mode = 'oauth';
  assert.deepEqual([anonymous.destroyed, demo.destroyed, real.destroyed], [true, false, false]);
  store.create().mode = 'oauth';
  assert.deepEqual([demo.destroyed, real.destroyed], [true, false]);
});

test('production warns when TRUST_PROXY is unset', () => {
  const env = { NODE_ENV: 'production', APP_ORIGIN: 'https://pet.example' };
  assert.match(startupWarnings(loadConfig(env), env).join(), /TRUST_PROXY/);
  const set = { ...env, TRUST_PROXY: '1' };
  assert.deepEqual(startupWarnings(loadConfig(set), set), []);
  assert.deepEqual(startupWarnings(loadConfig({}), {}), []);
});

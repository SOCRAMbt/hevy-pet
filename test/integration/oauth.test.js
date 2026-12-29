import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setup } from './helpers.js';

const location = (res) => res.headers.get('location');
const tokenCalls = (mock) => mock.state.log.filter((e) => e.path === '/api/token');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('connect: exact redirect URI, rotated HttpOnly session, no tokens in browser or logs', async (t) => {
  const { mock, origin, client, logs } = await setup(t);
  const c = client();
  await c.status();
  const before = c.cookie;
  const callback = await c.authorize();
  const authorize = mock.state.log.find((e) => e.path === '/oauth/authorize');
  assert.equal(authorize.query.redirect_uri, `${origin}/oauth/callback`);
  assert.ok(authorize.query.state.length >= 40);
  assert.equal(location(await c.request(callback)), '/?connected=1');
  assert.notEqual(c.cookie, before);
  assert.match(c.setCookie, /HttpOnly; SameSite=Lax/);
  assert.doesNotMatch(c.setCookie, /Secure/);

  const status = await c.status();
  assert.deepEqual([status.connected, status.mode, status.username], [true, 'oauth', 'mock-gorilla']);
  const roasts = await c.roasts();
  assert.equal(roasts.status, 200);
  assert.doesNotMatch(JSON.stringify([status, roasts.body]), /access-\d|refresh-\d|very-secret/);
  assert.doesNotMatch(logs.join('\n'), /code-\d|access-\d|refresh-\d|very-secret|state=/);
  assert.ok(mock.state.log.filter((e) => e.path.startsWith('/v1/')).every((e) => e.method === 'GET'));
});

test('https origin marks the cookie Secure; production ignores upstream overrides', async (t) => {
  const { client } = await setup(t, { config: { appOrigin: 'https://pet.example', nodeEnv: 'production' } });
  const c = client();
  const res = await c.request('/oauth/start');
  assert.match(res.headers.get('set-cookie'), /Secure/);
  assert.match(res.headers.get('strict-transport-security'), /max-age/);
  assert.ok(location(res).startsWith('https://hevy.com/oauth/authorize?'));
});

test('without credentials OAuth is unavailable', async (t) => {
  const { client } = await setup(t, { config: { clientId: undefined, clientSecret: undefined } });
  const c = client();
  assert.equal((await c.status()).oauthConfigured, false);
  const res = await c.request('/oauth/start', { headers: { accept: 'application/json' } });
  assert.equal(res.status, 503);
  assert.deepEqual(await res.json(), { error: 'oauth_not_configured' });
  const page = await c.request('/oauth/start', { headers: { accept: 'text/html' } });
  assert.deepEqual([page.status, location(page)], [302, '/?error=oauth_not_configured']);
});

test('denial', async (t) => {
  const { client } = await setup(t, { mock: { deny: true } });
  const c = client();
  assert.equal(await c.connect(), '/?error=access_denied');
  assert.equal((await c.status()).connected, false);
});

test('invalid, replayed, foreign and expired state are rejected', async (t) => {
  const { mock, client, clock } = await setup(t);
  const a = client();
  const b = client();
  const callback = await a.authorize();
  await b.status();

  assert.equal(location(await a.request('/oauth/callback?code=x&state=forged')), '/?error=invalid_state');
  assert.equal(location(await b.request(callback)), '/?error=invalid_state', 'state is bound to the session cookie');
  assert.equal(location(await client().request(callback)), '/?error=invalid_state', 'no cookie');
  assert.equal(tokenCalls(mock).length, 0);

  const oldCookie = a.cookie;
  assert.equal(location(await a.request(callback)), '/?connected=1');
  assert.equal(location(await a.request(callback)), '/?error=invalid_state');
  a.cookie = oldCookie;
  assert.equal(location(await a.request(callback)), '/?error=invalid_state');
  assert.equal(tokenCalls(mock).length, 1);

  const late = client();
  const lateCallback = await late.authorize();
  clock.offset = 11 * 60_000;
  assert.equal(location(await late.request(lateCallback)), '/?error=invalid_state');
});

test('failed code exchange', async (t) => {
  const { mock, client } = await setup(t);
  mock.state.tokenStatus = 500;
  const c = client();
  assert.equal(await c.connect(), '/?error=exchange_failed');
  assert.equal((await c.status()).connected, false);
});

test('expired token is refreshed once and rotated', async (t) => {
  const { mock, client, clock } = await setup(t);
  const c = client();
  await c.connect();
  clock.offset = 3600_000;
  assert.equal((await c.roasts()).status, 200);
  assert.equal(mock.state.refreshes, 1);
  // A second expiry must use the rotated refresh token (the old one is single use).
  clock.offset = 2 * 3600_000 - 1000;
  c.cookie = c.cookie || '';
  assert.equal((await c.roasts()).status, 200);
  assert.equal(mock.state.refreshes, 2);
  const used = tokenCalls(mock).filter((e) => e.form.grant_type === 'refresh_token').map((e) => e.form.refresh_token);
  assert.equal(new Set(used).size, used.length);
});

test('a 401 from the API refreshes once and retries', async (t) => {
  const { mock, client } = await setup(t);
  const c = client();
  await c.connect();
  mock.state.expireAccessTokens();
  assert.equal((await c.roasts()).status, 200);
  assert.equal(mock.state.refreshes, 1);
});

test('concurrent requests share one refresh', async (t) => {
  const { mock, client, clock } = await setup(t);
  const c = client();
  await c.connect();
  clock.offset = 3600_000;
  mock.state.tokenDelay = 80;
  const results = await Promise.all([c.roasts(), c.roasts(), c.roasts(), c.roasts()]);
  assert.deepEqual(results.map((r) => r.status), [200, 200, 200, 200]);
  assert.equal(mock.state.refreshes, 1);
  assert.equal(mock.state.log.filter((e) => e.path === '/v1/workouts/count').length, 1);
});

test('failed refresh drops the tokens and asks to reauthorize', async (t) => {
  const { mock, app, client, clock } = await setup(t);
  const c = client();
  await c.connect();
  clock.offset = 3600_000;
  mock.state.tokenStatus = 400;
  assert.deepEqual(await c.roasts(), { status: 401, body: { error: 'reauthorize' } });
  assert.deepEqual(await c.roasts(), { status: 401, body: { error: 'reauthorize' } });
  assert.equal((await c.status()).connected, false);
  assert.equal(tokenCalls(mock).length, 2);
  assert.equal(app.sessionStore.get(c.cookie.split('=')[1]).tokens, null);
});

for (const [name, field] of [['refresh', 'tokenDelay'], ['fetch', 'apiDelay']]) {
  test(`disconnect defeats an in-flight ${name}`, async (t) => {
    const { mock, app, client, clock } = await setup(t);
    const c = client();
    await c.connect();
    await c.status();
    if (name === 'refresh') clock.offset = 3600_000;
    mock.state[field] = 150;
    const session = app.sessionStore.get(c.cookie.split('=')[1]);
    const pending = c.roasts();
    await sleep(50);
    assert.equal((await c.post('/api/disconnect')).status, 200);
    assert.deepEqual(await pending, { status: 401, body: { error: 'not_connected' } });
    await sleep(200);
    assert.deepEqual([session.tokens, session.cache, session.pending, session.mode], [null, null, null, null]);
    assert.equal(app.sessionStore.size, 0);
  });
}

test('disconnect during the code exchange discards the tokens', async (t) => {
  const { mock, app, client } = await setup(t);
  const c = client();
  await c.status();
  const callback = await c.authorize();
  mock.state.tokenDelay = 150;
  const cookie = c.cookie;
  const pending = c.request(callback);
  await sleep(50);
  c.cookie = cookie;
  await c.post('/api/disconnect');
  assert.equal(location(await pending), '/?error=invalid_state');
  assert.equal(app.sessionStore.size, 0);
});

test('disconnect deletes data and sessions are isolated', async (t) => {
  const { mock, app, client } = await setup(t);
  const a = client();
  const b = client();
  await a.connect();
  await a.status();
  await a.roasts();
  await b.status();
  assert.deepEqual(await b.roasts(), { status: 401, body: { error: 'not_connected' } });

  mock.state.workouts = [];
  await b.connect();
  const empty = await b.roasts();
  assert.equal(empty.body.metrics.state, 'empty');
  assert.ok((await a.roasts()).body.metrics.workouts > 0, 'a keeps its own cache');

  const aCookie = a.cookie;
  const res = await a.post('/api/disconnect');
  assert.match(res.headers.get('set-cookie'), /Max-Age=0/);
  a.cookie = aCookie;
  assert.deepEqual(await a.roasts(), { status: 401, body: { error: 'not_connected' } });
  assert.equal((await b.roasts()).status, 200);
  assert.equal(app.sessionStore.get(aCookie.split('=')[1]), null);
});

test('idle sessions expire and lose their tokens', async (t) => {
  const { app, client, clock } = await setup(t);
  const c = client();
  await c.connect();
  const session = app.sessionStore.get(c.cookie.split('=')[1]);
  clock.offset = 3 * 3600_000;
  assert.deepEqual(await c.roasts(), { status: 401, body: { error: 'not_connected' } });
  assert.equal(session.tokens, null);
});

for (const [status, code, error] of [[429, 429, 'rate_limited'], [500, 502, 'hevy_unavailable'], [503, 502, 'hevy_unavailable'], [403, 502, 'hevy_unavailable']]) {
  test(`a ${status} from the token endpoint keeps the tokens`, async (t) => {
    const { mock, client, clock } = await setup(t);
    const c = client();
    await c.connect();
    clock.offset = 3600_000;
    mock.state.tokenStatus = status;
    assert.deepEqual(await c.roasts(), { status: code, body: { error } });
    assert.equal(tokenCalls(mock).length, 2, 'one exchange, one refresh attempt');
    assert.equal((await c.status()).connected, true);
    mock.state.tokenStatus = null;
    clock.offset += 16_000;
    assert.equal((await c.roasts()).status, 200);
  });
}

test('a refresh timeout keeps the tokens', async (t) => {
  const { mock, client, clock } = await setup(t, { config: { timeoutMs: 80 } });
  const c = client();
  await c.connect();
  clock.offset = 3600_000;
  mock.state.tokenDelay = 300;
  assert.deepEqual(await c.roasts(), { status: 502, body: { error: 'hevy_unavailable' } });
  assert.equal((await c.status()).connected, true);
});

test('a 401 from the token endpoint revokes', async (t) => {
  const { mock, client, clock } = await setup(t);
  const c = client();
  await c.connect();
  clock.offset = 3600_000;
  mock.state.tokenStatus = 401;
  assert.deepEqual(await c.roasts(), { status: 401, body: { error: 'reauthorize' } });
  assert.equal((await c.status()).connected, false);
});

test('a 429 during the code exchange is reported as rate_limited', async (t) => {
  const { mock, client } = await setup(t);
  mock.state.tokenStatus = 429;
  assert.equal(await client().connect(), '/?error=rate_limited');
});

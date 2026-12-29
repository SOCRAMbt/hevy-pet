import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setup } from './helpers.js';

const DAY = 86400000;
const history = (n, spacingDays = 1) => Array.from({ length: n }, (_, i) => ({
  id: `w${i}`, title: 'Session', start_time: new Date(Date.now() - (i + 1) * spacingDays * DAY).toISOString(),
  end_time: new Date(Date.now() - (i + 1) * spacingDays * DAY + 3600_000).toISOString(), exercises: [],
}));
const calls = (mock, path) => mock.state.log.filter((e) => e.path === path);

async function connected(t, opts) {
  const ctx = await setup(t, opts);
  const c = ctx.client();
  await c.connect();
  return { ...ctx, c };
}

test('paginates with the documented page sizes and caches per session', async (t) => {
  const { mock, c, clock } = await connected(t, { mock: { workouts: history(25) } });
  const first = await c.roasts('lang=en&tz=UTC');
  assert.equal(first.body.metrics.workouts, 25);
  assert.deepEqual(first.body.metrics.coverage, { complete: true, workoutsRead: 25, totalOnAccount: 25 });
  assert.deepEqual(calls(mock, '/v1/workouts').map((e) => [e.query.page, e.query.pageSize]), [['1', '10'], ['2', '10'], ['3', '10']]);
  assert.equal(calls(mock, '/v1/exercise_templates')[0].query.pageSize, '100');

  const before = mock.state.log.length;
  assert.equal((await c.roasts('lang=es&tz=Europe/Madrid')).status, 200);
  assert.equal(mock.state.log.length, before, 'language toggle must not refetch');
  clock.offset = 6 * 60_000;
  await c.roasts();
  assert.ok(mock.state.log.length > before);
});

test('stops early only when newest-first order passes the window', async (t) => {
  const { mock, c } = await connected(t, { mock: { workouts: history(80, 10) } });
  const res = await c.roasts();
  assert.equal(res.body.metrics.coverage.complete, true);
  assert.equal(calls(mock, '/v1/workouts').length, 2);
});

test('two workouts with the same start do not break the early stop', async (t) => {
  const workouts = history(80, 10);
  workouts[1].start_time = workouts[0].start_time;
  const { mock, c } = await connected(t, { mock: { workouts }, config: { maxWorkoutPages: 3 } });
  assert.equal((await c.roasts()).body.metrics.coverage.complete, true);
  assert.equal(calls(mock, '/v1/workouts').length, 2);
});

test('page cap: unordered or unfinished history is reported as incomplete', async (t) => {
  for (const workouts of [history(30).reverse(), history(30, 1)]) {
    const { c } = await connected(t, { mock: { workouts }, config: { maxWorkoutPages: 2 } });
    const { coverage } = (await c.roasts()).body.metrics;
    assert.deepEqual(coverage, { complete: false, workoutsRead: 20, totalOnAccount: 30 });
  }
});

test('empty account', async (t) => {
  const { mock, c } = await connected(t, { mock: { workouts: [] } });
  const res = await c.roasts();
  assert.equal(res.body.metrics.state, 'empty');
  assert.ok(res.body.roasts.length > 0);
  assert.equal(calls(mock, '/v1/workouts').length, 0);
});

for (const [failure, status, error] of [
  [429, 429, 'rate_limited'], [500, 502, 'hevy_unavailable'], [503, 502, 'hevy_unavailable'],
  ['malformed', 502, 'bad_response'], [404, 502, 'bad_response'], [403, 401, 'reauthorize'], [401, 401, 'reauthorize'],
]) {
  test(`upstream ${failure} becomes ${error}`, async (t) => {
    const { mock, c } = await connected(t);
    mock.state.fail.workouts = failure;
    assert.deepEqual(await c.roasts(), { status, body: { error } });
    // 401 refreshes exactly once before giving up.
    assert.equal(mock.state.refreshes, failure === 401 ? 1 : 0);
  });
}

test('errors are not cached and a failing count only loses the total', async (t) => {
  const { mock, c, clock } = await connected(t);
  mock.state.fail.workouts = 500;
  assert.equal((await c.roasts()).status, 502);
  mock.state.fail = { count: 500 };
  clock.offset = 16_000; // past the error backoff
  const res = await c.roasts();
  assert.equal(res.status, 200);
  assert.equal(res.body.metrics.coverage.totalOnAccount, null);
});

test('timeout', async (t) => {
  const { mock, c } = await connected(t, { config: { timeoutMs: 80 } });
  mock.state.apiDelay = 300;
  assert.deepEqual(await c.roasts(), { status: 502, body: { error: 'hevy_unavailable' } });
});

test('request budget and shared upstream limit', async (t) => {
  const budget = await connected(t, { mock: { workouts: history(50) }, config: { requestBudget: 3 } });
  assert.equal((await budget.c.roasts()).status, 429);
  const shared = await connected(t, { config: { upstreamLimit: { max: 1, windowMs: 60_000 } } });
  assert.equal((await shared.c.roasts()).status, 429);
});

test('an upstream error backs the session off for about 15 s', async (t) => {
  const { mock, c, clock } = await connected(t);
  mock.state.fail.workouts = 429;
  assert.equal((await c.roasts()).status, 429);
  mock.state.fail = {};
  const before = mock.state.log.length;
  assert.deepEqual(await c.roasts(), { status: 429, body: { error: 'rate_limited' } });
  assert.equal(mock.state.log.length, before, 'no upstream call during backoff');
  clock.offset = 16_000;
  assert.equal((await c.roasts()).status, 200);
});

test('sweep drops expired workout caches', async (t) => {
  const { app, c, clock } = await connected(t);
  await c.roasts();
  const session = app.sessionStore.get(c.cookie.split('=')[1]);
  app.sessionStore.sweep();
  assert.ok(session.cache);
  clock.offset = 5 * 60_000 + 1;
  app.sessionStore.sweep();
  assert.equal(session.cache, null);
  assert.ok(session.tokens, 'the connection itself stays');
});

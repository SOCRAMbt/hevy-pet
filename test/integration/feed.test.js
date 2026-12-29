import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setup } from './helpers.js';

const connect = async (t, opts) => {
  const ctx = await setup(t, opts);
  const c = ctx.client();
  await c.connect();
  return { ...ctx, c };
};

test('a connected account gets its username and its own workouts, read with GETs only and cached', async (t) => {
  const { mock, c } = await connect(t, { mock: { username: 'silverback_fan' } });
  const { status, body } = await c.roasts('lang=en&tz=UTC');
  assert.equal(status, 200);
  assert.equal(body.you, 'silverback_fan');
  assert.equal(body.feed.length, 10);
  assert.equal(body.feed[0].id, mock.state.workouts[0].id);
  assert.ok(body.feed[0].comment.en && body.feed[0].comment.es);
  const before = mock.state.log.length;
  assert.deepEqual((await c.roasts('lang=es&tz=UTC')).body.feed, body.feed, 'bilingual payload, same for both languages');
  assert.equal(mock.state.log.length, before, 'served from the session cache');
  assert.ok(mock.state.log.filter((e) => e.path.startsWith('/v1/')).every((e) => e.method === 'GET'));
});

test('an empty account has an empty feed', async (t) => {
  const { c } = await connect(t, { mock: { workouts: [] } });
  const { body } = await c.roasts();
  assert.deepEqual([body.feed, body.metrics.state], [[], 'empty']);
});

test('demo scenarios have a feed and no username', async (t) => {
  const { client } = await setup(t);
  for (const [scenario, length] of [['regular', 10], ['new', 2], ['empty', 0]]) {
    const c = client();
    await c.status();
    assert.equal((await c.post('/api/demo', { scenario })).status, 200);
    await c.status();
    const { body } = await c.roasts();
    assert.equal(body.you, null);
    assert.equal(body.feed.length, length, scenario);
  }
});

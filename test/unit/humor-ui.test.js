import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { errorKey, isSmallAccount, posterWindow, seenForReload } from '../../public/logic.js';
import { STRINGS } from '../../public/i18n.js';
import { drawPoster } from '../../public/share.js';

const read = (file) => readFile(new URL(`../../public/${file}`, import.meta.url), 'utf8');

test('H1: banner only when the whole account is small', () => {
  const m = (workouts, total, read = total) => ({ workouts, coverage: { totalOnAccount: total, workoutsRead: read } });
  assert.equal(isSmallAccount(m(2, 2)), true);
  assert.equal(isSmallAccount(m(2, 300)), false);
  assert.equal(isSmallAccount(m(3, 3)), false);
  assert.equal(isSmallAccount(m(0, 0)), false);
  assert.equal(isSmallAccount(m(1, null, 1)), false);
});

test('M6: the current joke is not sent back as seen', () => {
  assert.deepEqual(seenForReload(['a', 'b', 'c'], 'b'), ['a', 'c']);
});

test('L1: every known code has copy in both languages; unknown ones are neutral', () => {
  for (const { errors } of Object.values(STRINGS)) {
    for (const code of ['too_many_requests', 'oauth_not_configured', 'csrf', 'bad_origin', 'unknown']) {
      assert.equal(errors[code].length, 2, code);
    }
    assert.equal(errorKey(errors, 'internal'), 'unknown');
    assert.equal(errorKey(errors, 'toString'), 'unknown');
    assert.doesNotMatch(errors.unknown.join(' '), /hevy/i);
  }
});

test('L4: the poster prints its window, and says when it is partial', () => {
  const full = { windowDays: 90, coverage: { complete: true } };
  const partial = { windowDays: 90, coverage: { complete: false } };
  assert.equal(posterWindow(STRINGS.en, full), 'Last 90 days');
  assert.match(posterWindow(STRINGS.en, partial), /workouts I read, last 90 days/);
  assert.match(posterWindow(STRINGS.es, partial), /entrenos que leí, últimos 90 días/);

  const drawn = [];
  const ctx = new Proxy({ measureText: (s) => ({ width: s.length * 10 }), fillText: (s) => drawn.push(s) }, {
    get: (target, key) => (key in target ? target[key] : () => {}),
    set: () => true,
  });
  const canvas = /** @type {any} */ ({ getContext: () => ctx });
  const image = /** @type {any} */ ({ naturalWidth: 900, naturalHeight: 1000 });
  for (const metric of [null, { label: 'sets', value: '40' }]) {
    drawn.length = 0;
    drawPoster(canvas, { text: 'x', metric, image, demo: false, demoStamp: '', tagline: 't', windowNote: 'Last 90 days', disclaimer: 'd' });
    assert.ok(drawn.includes('Last 90 days'));
  }
});

test('L6: stale requests are aborted and there is a single Connect link', async () => {
  const app = await read('app.js');
  assert.match(app, /state\.inflight\?\.abort\(\)/);
  assert.match(app, /signal: controller\.signal/);
  assert.equal((await read('index.html')).match(/data-testid="connect"/g).length, 1);
});

test('M5: privacy page states retention periods in both languages', async () => {
  const [en, es] = (await read('privacy.html')).split('<section lang="es">');
  for (const re of [/5 minutes/, /2 hours/, /24 hours/, /IP addresses in memory/]) assert.match(en, re);
  for (const re of [/5 minutos/, /2 horas/, /24 horas/, /direcciones IP en memoria/]) assert.match(es, re);
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { demoData } from '../../src/core/demo-data.js';
import { buildFeed, workoutFacts } from '../../src/core/feed.js';
import { COMMENTS, CONTEXT_REPLIES, CORE_REPLIES } from '../../src/core/feed-lines.js';

const NOW = Date.parse('2026-06-15T12:00:00Z');
const DAY = 86400000;
const MOODS = ['smug', 'proud', 'shocked', 'confused', 'celebrating', 'flex'];
const set = (weight_kg, reps, type = 'normal', extra = {}) => ({ type, weight_kg, reps, ...extra });
const ex = (title, sets, extra = {}) => ({ title, exercise_template_id: title.toLowerCase(), sets, ...extra });
const times = (n, kg = 50, reps = 10) => Array.from({ length: n }, () => set(kg, reps));
/** Workout `daysAgo` days before NOW at `hour` UTC. */
function wk(id, daysAgo, { hour = 12, minute = 0, minutes = 60, title = 'Session', exercises = [ex('Bench', times(3))], ...extra } = {}) {
  const start = Math.floor(NOW / DAY) * DAY - daysAgo * DAY + hour * 3600000 + minute * 60000;
  return {
    id, title, start_time: new Date(start).toISOString(),
    end_time: minutes === null ? null : new Date(start + minutes * 60000).toISOString(), exercises, ...extra,
  };
}
const input = (workouts, extra = {}) => ({
  workouts, templates: [], coverage: { complete: true, totalOnAccount: workouts.length }, now: NOW, timeZone: 'UTC', ...extra,
});
/** Facts of the workout with this id. */
const facts = (workouts, id, extra) => workoutFacts(input(workouts, extra)).find((f) => f.id === id);
const eligible = (f) => new Set(COMMENTS.filter((c) => c.when(f)).map((c) => c.family));
const allText = (post) => [post.comment, ...post.replies.flatMap((r) => [r.you, r.him])].flatMap((t) => [t.en, t.es]);

test('feed shape: newest first, at most 10, first 3 exercises, metrics rules', () => {
  const list = Array.from({ length: 14 }, (_, i) => wk(`w${i}`, i + 1));
  list[0] = wk('w0', 1, {
    title: 'Big', minutes: 75,
    exercises: [
      ex('A', [set(20, 10, 'warmup'), set(100, 5), set(60, 8, 'dropset'), set(500, 50, 'mystery')]),
      ex('Pull Up (Assisted)', [set(40, 8)]), ex('C', [set(10.5, 3)]), ex('D', [set(null, null)]), ex('E', []),
    ],
  });
  const feed = buildFeed(input(list));
  assert.equal(feed.length, 10);
  assert.deepEqual(feed.map((p) => p.id), list.slice(0, 10).map((w) => w.id));
  const [p] = feed;
  assert.deepEqual([p.title, p.startTime, p.durationMin, p.volumeKg, p.sets, p.moreExercises],
    ['Big', list[0].start_time, 75, 1011, 5, 2]);
  assert.deepEqual(p.exercises, [
    { title: 'A', sets: 2, thumb: null, art: 'generic' }, { title: 'Pull Up (Assisted)', sets: 1, thumb: null, art: 'pulldown' },
    { title: 'C', sets: 1, thumb: null, art: 'generic' },
  ]);
});

test('missing data is null, never invented; invalid entries are skipped', () => {
  const feed = buildFeed(input([
    wk('a', 1, { minutes: null, exercises: [ex('Plank', [set(null, null)])] }),
    wk('b', 2, { minutes: 600 }), wk('future', -2), wk('old', 120), { id: 'junk' }, null,
  ]));
  assert.deepEqual(feed.map((p) => p.id), ['a', 'b']);
  assert.deepEqual([feed[0].durationMin, feed[0].volumeKg, feed[1].durationMin], [null, null, null]);
  assert.deepEqual(buildFeed(input([])), []);
  assert.deepEqual(buildFeed({}), []);
});

test('clock, duration, title and structure conditions', () => {
  const one = (opts) => eligible(facts([wk('x', 1, opts)], 'x'));
  assert.ok(one({ hour: 3 }).has('night'));
  assert.ok(one({ hour: 6 }).has('early'));
  assert.ok(one({ hour: 23 }).has('late'));
  assert.ok(!['night', 'early', 'late'].some((k) => one({ hour: 12 }).has(k)));
  assert.ok(one({ minutes: 12 }).has('short'));
  assert.ok(one({ minutes: 150 }).has('long'));
  assert.ok(!['short', 'long'].some((k) => one({ minutes: 60 }).has(k)));
  assert.ok(one({ title: 'Morning workout' }).has('defaultTitle'));
  assert.ok(one({ title: 'Morning workout', hour: 20 }).has('wrongClock'));
  assert.ok(!one({ title: 'Morning workout', hour: 9 }).has('wrongClock'));
  assert.ok(!one({ title: 'Push' }).has('defaultTitle'));
  assert.ok(one({ exercises: [ex('Curl', times(5))] }).has('onlyOne'));
  const dom = one({ exercises: [ex('Curl', times(6)), ex('Row', times(2))] });
  assert.ok(dom.has('dominant') && !dom.has('onlyOne'));
  assert.ok(!one({ exercises: [ex('A', times(3)), ex('B', times(3)), ex('C', times(3))] }).has('dominant'));
  assert.ok(one({ exercises: [ex('A', [set(50, 5, 'failure')])] }).has('failure'));
  assert.ok(one({ exercises: [ex('A', [set(50, 5, 'dropset')])] }).has('drop'));
  assert.ok(one({ exercises: [ex('A', times(2), { superset_id: 0 }), ex('B', times(2), { superset_id: 0 })] }).has('superset'));
  assert.ok(one({ description: 'felt ok' }).has('described'));
});

test('comparison with the previous session of the same exercise', () => {
  const at = (id, day, kg) => wk(id, day, { exercises: [ex('Bench', times(3, kg))] });
  const up = facts([at('now', 1, 60), at('mid', 3, 50), at('old', 9, 90)], 'now');
  assert.deepEqual([up.compare.delta, up.compare.days, up.compare.title], [300, 2, 'Bench']);
  assert.ok(eligible(up).has('up'));
  assert.ok(eligible(facts([at('now', 1, 40), at('mid', 3, 50)], 'now')).has('down'));
  const same = eligible(facts([at('now', 1, 50), at('mid', 3, 50)], 'now'));
  assert.ok(same.has('identical') && !same.has('up') && !same.has('down'));
  // Nothing to compare with, or history that may have holes: no claim.
  assert.equal(facts([at('now', 1, 50)], 'now').compare, null);
  const partial = { coverage: { complete: false, totalOnAccount: 99 } };
  assert.equal(facts([at('now', 1, 60), at('mid', 3, 50)], 'now', partial).compare, null);
});

/** Sessions every six days back to the start of the 90 day window, so no older stretch is long. */
const steady = (from) => Array.from({ length: 20 }, (_, i) => from + i * 6).filter((d) => d <= 89).map((d) => wk(`s${d}`, d));

test('history claims need complete coverage and a strict record', () => {
  const list = [
    wk('now', 1, { minutes: 90, title: 'Legs', exercises: [ex('Squat', times(9))] }),
    wk('b', 13, { title: 'Legs' }), wk('c', 15, { title: 'Legs' }), ...steady(17),
  ];
  const f = facts(list, 'now');
  assert.deepEqual([f.daysOff, f.longestGap, f.mostSets, f.longestSession, f.titleCount, f.newExercise],
    [11, true, true, true, 3, 'Squat']);
  for (const family of ['gap', 'mostSets', 'longest', 'repeatTitle', 'newExercise']) assert.ok(eligible(f).has(family), family);
  const partial = facts(list, 'now', { coverage: { complete: false, totalOnAccount: 50 } });
  assert.deepEqual([partial.daysOff, partial.longestGap, partial.mostSets, partial.longestSession, partial.titleCount, partial.newExercise],
    [null, false, false, false, 0, null]);
  const tie = facts([wk('now', 1), wk('b', 2), wk('c', 3)], 'now');
  assert.deepEqual([tie.mostSets, tie.longestSession, tie.shortestSession, tie.longestGap], [false, false, false, false]);
  assert.ok(eligible(facts([wk('now', 1, { minutes: 30 }), wk('b', 2), wk('c', 3)], 'now')).has('shortest'));
});

test('longest break counts the empty stretches at both ends of the window; days off exclude both workout days', () => {
  // Nothing before day 17: the 72 day stretch since the window started is the real record.
  assert.equal(facts([wk('now', 1), wk('b', 13), wk('c', 15), wk('d', 17)], 'now').longestGap, false);
  // Twenty days without a workout up to today beats the eleven day break.
  assert.equal(facts([wk('now', 20), wk('b', 32), ...steady(34)], 'now').longestGap, false);
  assert.equal(facts([wk('now', 1), wk('b', 13), ...steady(15)], 'now').longestGap, true);
  assert.equal(facts([wk('now', 1), wk('b', 2), ...steady(3)], 'now').daysOff, 0);
});

test('same day: the second of two can say so, a third cannot', () => {
  const ids = (f) => COMMENTS.filter((c) => c.family.startsWith('sameDay') && c.when(f)).map((c) => c.id);
  const two = [wk('late', 1, { hour: 18 }), wk('first', 1, { hour: 8 })];
  assert.deepEqual(ids(facts(two, 'late')), ['sameDay-1', 'sameDaySecond-1']);
  assert.deepEqual(ids(facts(two, 'first')), []);
  const three = [...two, wk('noon', 1, { hour: 12 })];
  assert.deepEqual(ids(facts(three, 'late')), ['sameDay-1']);
  assert.deepEqual(ids(facts(three, 'noon')), ['sameDay-1']);
});

test('duration records are dropped when any duration in the window is excluded', () => {
  for (const minutes of [600, 2, null]) {
    const long = facts([wk('now', 1, { minutes: 90 }), wk('b', 2), wk('c', 3), wk('odd', 4, { minutes })], 'now');
    const short = facts([wk('now', 1, { minutes: 30 }), wk('b', 2), wk('c', 3), wk('odd', 4, { minutes })], 'now');
    assert.deepEqual([long.longestSession, short.shortestSession], [false, false], String(minutes));
  }
});

test('the same exercise logged in several blocks counts as one', () => {
  const split = (kg) => [ex('Bench', times(2, kg)), ex('Row', times(1)), ex('Bench', times(2, kg))];
  const list = [wk('now', 1, { exercises: split(60) }), wk('b', 3, { exercises: split(50) })];
  const f = facts(list, 'now');
  assert.deepEqual([f.compare.today, f.compare.delta, f.topSets, f.exerciseCount, f.dominant], [2400, 400, 4, 2, true]);
  const only = facts([wk('x', 1, { exercises: [ex('Curl', times(2)), ex('Curl', times(2))] })], 'x');
  assert.ok(eligible(only).has('onlyOne'));
  // The card still lists the blocks as logged.
  assert.deepEqual(buildFeed(input(list))[0].exercises.map((e) => e.sets), [2, 1, 2]);
  // Half the sets is not "dominating".
  assert.equal(facts([wk('x', 1, { exercises: [ex('A', times(4)), ex('B', times(4))] })], 'x').dominant, false);
});

test('copy makes no claim its condition cannot prove', () => {
  const f = {
    clock: '23:05', title: 'T', dur: 40, volume: 1234, sets: 9, reps: 90, topTitle: 'X', topSets: 5, daysOff: 9,
    failureSets: 1, dropSets: 1, titleCount: 3, newExercise: 'Y', compare: { title: 'Z', delta: 10, today: 100 },
  };
  const line = (l) => (typeof l === 'function' ? l(f) : l);
  const byId = new Map(COMMENTS.map((c) => [c.id, [line(c.en), line(c.es)]]));
  for (const [id, [en, es]] of byId) {
    assert.doesNotMatch(en, /\btoday|in bed|gym was empty|sunrise|took turns|volume again/i, id);
    assert.doesNotMatch(es, /\bhoy\b|en la cama|vac[ií]o|salir el sol|turnaron|otra vez\. La/i, id);
  }
  assert.match(byId.get('newExercise-2')[0], /first time .* in my last 90 days of posts/);
  assert.match(byId.get('newExercise-2')[1], /primera vez .* en mis últimos 90 días de posteos/);
  const exact = {
    'any-1': ['Nailed it. From the sofa.', 'Me salió perfecto. Desde el sillón.'],
    'any-7': ["I've reread this post four times. Cried at two.", 'Releí este posteo cuatro veces. En dos lloré.'],
    'any-3': ['Filmed the whole thing with the lens cap on. Raw, honest cinema.', 'Filmé todo con la tapa puesta. Cine crudo y honesto.'],
    'sameDay-1': ["Another workout, same day. I'm calling the earlier one the pilot.", 'Otro entreno el mismo día. Al anterior ya le digo el piloto.'],
    'wrongClock-2': ['"T", 23:05. I haven\'t set the clock since I stole this account.', '"T", 23:05. No pongo en hora el reloj desde que me robé esta cuenta.'],
    'volume-5': ['{kg:1234}?? I only agreed to hold the phone.', '¿¿{kg:1234}?? Yo solo quedé en sostener el teléfono.'],
    'drop-1': ['A drop set? I checked the floor. Nothing got dropped. Somebody is lying.', '¿Un drop set? Revisé el piso y no se cayó nada. Acá alguien miente.'],
    'described-1': ["This one has a description. Haven't read it. Very proud of what I wrote.",
      'Este tiene descripción. No la leí. Estoy muy orgulloso de lo que escribí.'],
  };
  for (const [id, expected] of Object.entries(exact)) assert.deepEqual(byId.get(id), expected, id);
});

test('demo posts differ from each other and show a spread of jokes', () => {
  for (const zone of ['UTC', 'America/Los_Angeles', 'Asia/Tokyo']) {
    const data = demoData('regular', NOW, zone);
    assert.ok(data.workouts.every((w) => Date.parse(w.end_time) < NOW));
    const feed = buildFeed({ ...data, now: NOW, timeZone: zone });
    const shape = (p) => `${p.title}|${p.durationMin}|${p.volumeKg}|${p.exercises.map((e) => e.title)}`;
    assert.equal(new Set(feed.map(shape)).size, 10);
    assert.ok(new Set(feed.map((p) => p.title)).size >= 8);
    assert.ok(new Set(feed.map((p) => p.durationMin)).size >= 8);
    const all = workoutFacts({ ...data, now: NOW, timeZone: zone }).slice(-10);
    const shown = new Set(all.flatMap((f) => [...eligible(f)]));
    for (const family of ['night', 'early', 'late', 'short', 'long', 'wrongClock', 'onlyOne', 'dominant', 'up', 'gap', 'sameDay', 'newExercise']) {
      assert.ok(shown.has(family), `${family} in ${zone}`);
    }
  }
});

test('time zone decides the hour', () => {
  const list = [wk('x', 1, { hour: 12, minute: 5 })];
  assert.equal(facts(list, 'x', { timeZone: 'Asia/Tokyo' }).clock, '21:05');
});

test('library: size, moods, both languages, no forbidden topics', () => {
  assert.equal(new Set(COMMENTS.map((c) => c.id)).size, COMMENTS.length);
  assert.ok(COMMENTS.length >= 60, `${COMMENTS.length}`);
  for (const c of COMMENTS) assert.ok(MOODS.includes(c.mood), c.id);
  const pairs = CORE_REPLIES.flatMap((r) => r.him).length + CONTEXT_REPLIES.length;
  assert.ok(pairs >= 20, `${pairs}`);
  assert.ok(COMMENTS.filter((c) => c.family === 'any').length >= 12);
  const source = [...COMMENTS, ...CONTEXT_REPLIES, ...CORE_REPLIES].map((x) => JSON.stringify(x) + [x.en, x.es].join(' ')).join(' ');
  const banned = /\b(banana|food|eat|diet|protein|calorie|fat|skinny|body|natural|naturally|natural(?:es|mente)|weigh yourself|injur|sore|pain|doctor|old man|bro|girl|boy|tomorrow|banan|comida|comer|dieta|prote[ií]na|calor[ií]a|gordo|flaco|cuerpo|lesi[oó]n|dolor|m[eé]dico|mañana vas|viejo)\b/i;
  assert.doesNotMatch(source, banned);
});

test('every comment and reply renders cleanly whenever its condition holds', () => {
  const scenarios = [
    demoData('regular', NOW), demoData('new', NOW),
    input([wk('a', 1, { hour: 3, minutes: 8, exercises: [ex('Curl', [set(null, null, 'failure')])] }), wk('b', 1, { hour: 23, minutes: 200 })]),
    input([wk('e', 1, { title: '', exercises: [] })]),
  ];
  const fired = new Set();
  for (const data of scenarios) {
    for (const f of workoutFacts({ ...data, now: NOW, timeZone: 'UTC' })) {
      for (const c of [...COMMENTS, ...CONTEXT_REPLIES]) {
        if (!c.when(f)) continue;
        fired.add(c.id);
        for (const fn of c.him ? [c.him.en, c.him.es] : [c.en, c.es]) {
          assert.doesNotMatch(typeof fn === 'function' ? fn(f) : fn, /undefined|null|NaN|\[object/, c.id);
        }
      }
    }
  }
  assert.ok(fired.size >= 40, `${fired.size}`);
});

test('posts: unique comments and comebacks, 2-3 replies, stable between visits and when a workout is added', () => {
  const data = demoData('regular', NOW);
  const run = (workouts) => buildFeed({ ...data, workouts, now: NOW, timeZone: 'UTC' });
  const feed = run(data.workouts);
  assert.equal(feed.length, 10);
  for (const lang of ['en', 'es']) {
    assert.equal(new Set(feed.map((p) => p.comment[lang])).size, 10);
    const him = feed.flatMap((p) => p.replies.map((r) => r.him[lang]));
    assert.equal(new Set(him).size, him.length);
  }
  for (const p of feed) {
    assert.ok(MOODS.includes(p.mood));
    assert.ok(p.replies.length >= 2 && p.replies.length <= 3);
    assert.equal(new Set(p.replies.map((r) => r.id)).size, p.replies.length);
    for (const s of allText(p)) assert.ok(typeof s === 'string' && s.length > 0 && !/undefined|NaN/.test(s), s);
  }
  assert.deepEqual(run(data.workouts), feed);
  const older = run(data.workouts.slice(1));
  assert.deepEqual(older.slice(0, 9).map((p) => p.comment), feed.slice(1).map((p) => p.comment));
});

test('ten identical workouts still get ten different comments', () => {
  const feed = buildFeed(input(Array.from({ length: 10 }, (_, i) => wk(`w${i}`, i + 1, { exercises: [] })), {
    coverage: { complete: false, totalOnAccount: 99 },
  }));
  assert.equal(new Set(feed.map((p) => p.comment.es)).size, 10);
});

test('weekday lines follow the local day, and a one-set record is not bragged about in plural', () => {
  // NOW is Monday 2026-06-15, so one day back is a Sunday.
  const monday = facts([wk('x', 0, { hour: 9 })], 'x');
  const sunday = facts([wk('x', 1)], 'x');
  assert.deepEqual([eligible(monday).has('monday'), eligible(monday).has('sunday')], [true, false]);
  assert.deepEqual([eligible(sunday).has('monday'), eligible(sunday).has('sunday')], [false, true]);
  const one = facts([wk('x', 1, { exercises: [ex('A', times(1))] }), wk('b', 2, { exercises: [] }), wk('c', 3, { exercises: [] })], 'x');
  assert.equal(one.mostSets, true);
  assert.equal(eligible(one).has('mostSets'), false);
});

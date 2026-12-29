import assert from 'node:assert/strict';
import { test } from 'node:test';
import { analyze } from '../../src/core/analyze.js';
import { demoData } from '../../src/core/demo-data.js';
import { buildFeed } from '../../src/core/feed.js';
import { ART_KEYS, artKey, buildAllTimeLine, buildCustody, buildMuscles, buildReport, buildWeeks, thumbUrl } from '../../src/core/takeover.js';

const NOW = Date.parse('2026-06-17T12:00:00Z'); // a Wednesday
const DAY = 86400000;
const HOST = 'https://pump-app.s3.eu-west-2.amazonaws.com';
const set = (weight_kg, reps = 5, type = 'normal') => ({ type, weight_kg, reps });
const ex = (title, sets, id = title.toLowerCase()) => ({ title, exercise_template_id: id, sets });
const template = (title, extra = {}) => ({ id: title.toLowerCase(), title, type: 'weight_reps', primary_muscle_group: 'chest', ...extra });
function wk(id, daysAgo, { hour = 12, minutes = 60, title = 'Session', exercises = [ex('Bench', [set(50)])] } = {}) {
  const start = Math.floor(NOW / DAY) * DAY - daysAgo * DAY + hour * 3600000;
  return {
    id, title, start_time: new Date(start).toISOString(),
    end_time: minutes === null ? null : new Date(start + minutes * 60000).toISOString(), exercises,
  };
}
const input = (workouts, extra = {}) => ({
  workouts, templates: [template('Bench')], coverage: { complete: true, totalOnAccount: workouts.length },
  now: NOW, timeZone: 'UTC', ...extra,
});
const records = (workouts, extra) => Object.fromEntries(buildFeed(input(workouts, extra)).map((p) => [p.id, p.records]));
const partial = { coverage: { complete: false } };
const report = (i) => buildReport(i, analyze(i));
const strings = (value) => (typeof value === 'string' ? [value] : Object.values(value ?? {}).flatMap(strings));

test('records: only the strictly heaviest session of a complete window', () => {
  const at = (id, day, kg) => wk(id, day, { exercises: [ex('Bench', [set(kg)])] });
  assert.deepEqual(records([at('a', 9, 60), at('b', 5, 80), at('c', 1, 70)]), { a: [], b: [{ exercise: 'Bench', weightKg: 80 }], c: [] });
  assert.deepEqual(records([at('a', 9, 80), at('b', 5, 80)]), { a: [], b: [] }, 'a tie is nobody\'s record');
  assert.deepEqual(records([at('a', 9, 80)]), { a: [] }, 'nothing to beat');
  assert.deepEqual(records([at('a', 9, 60), at('b', 5, 80)], partial), { a: [], b: [] }, 'partial history');
  assert.deepEqual(records([at('a', 120, 200), at('b', 9, 60), at('c', 5, 80)]).c, [{ exercise: 'Bench', weightKg: 80 }], '90 days only');
});

test('records: repeated blocks take the max; warm-ups, zero reps, assisted and unknown exercises never count', () => {
  const block = (id, day, sets, title = 'Bench', templateId) => wk(id, day, { exercises: sets.map((s) => ex(title, [s], templateId)) });
  assert.deepEqual(records([block('a', 9, [set(60)]), block('b', 5, [set(70), set(90), set(65)])]).b, [{ exercise: 'Bench', weightKg: 90 }]);
  assert.deepEqual(records([block('a', 9, [set(60)]), block('b', 5, [set(100, 5, 'warmup'), set(100, 0), set(50)])]).b, []);
  for (const templates of [[], [template('Bench', { type: 'bodyweight_assisted_reps' })]]) {
    assert.deepEqual(records([block('a', 9, [set(60)]), block('b', 5, [set(90)])], { templates }).b, []);
  }
});

test('thumbnails only from the Hevy image host over https', () => {
  assert.equal(thumbUrl(`${HOST}/exercise-thumbnails/a.jpg`), `${HOST}/exercise-thumbnails/a.jpg`);
  for (const bad of [null, '', 7, 'nope', `http://pump-app.s3.eu-west-2.amazonaws.com/a.jpg`, 'https://evil.test/a.jpg',
    `${HOST}.evil.test/a.jpg`, 'https://u:p@pump-app.s3.eu-west-2.amazonaws.com/a.jpg', `${HOST}:444/a.jpg`]) {
    assert.equal(thumbUrl(bad), null, String(bad));
  }
  const i = input([wk('a', 1)], { templates: [template('Bench', { thumbnail_url: `${HOST}/b.jpg` })] });
  assert.deepEqual(buildFeed(i)[0].exercises, [{ title: 'Bench', sets: 1, thumb: `${HOST}/b.jpg`, art: 'bench' }]);
});

test('art keys for English and Spanish titles, then muscle group, then generic', () => {
  const cases = {
    bench: ['Bench Press (Barbell)', 'Press de Banca (Barra)', 'Chest Press (Machine)'],
    incline: ['Incline Bench Press (Dumbbell)', 'Press de Banca Inclinado (Mancuerna)'],
    fly: ['Chest Fly (Machine)', 'Aperturas (Máquina)', 'Cable Crossover'],
    curl: ['Bicep Curl (Dumbbell)', 'Curl de Bíceps (Barra)', 'Hammer Curl'],
    triceps: ['Triceps Pushdown', 'Extensión de Tríceps', 'Skullcrusher (Barbell)', 'Press Francés'],
    shoulder: ['Shoulder Press (Dumbbell)', 'Press Militar (Barra)', 'Face Pull', 'Rear Delt Reverse Fly'],
    lateral: ['Lateral Raise (Dumbbell)', 'Elevación Lateral (Mancuerna)'],
    row: ['Seated Row (Machine)', 'Remo con Barra'],
    pulldown: ['Lat Pulldown (Cable)', 'Jalón al Pecho (Cable)', 'Pull Up (Assisted)', 'Dominadas'],
    squat: ['Squat (Barbell)', 'Sentadilla (Barra)', 'Bulgarian Split Squat'],
    legpress: ['Leg Press (Machine)', 'Prensa de Piernas', 'Leg Extension (Machine)'],
    legcurl: ['Lying Leg Curl (Machine)', 'Curl Femoral Tumbado', 'Curl de Piernas Sentado'],
    deadlift: ['Romanian Deadlift (Barbell)', 'Peso Muerto (Barra)'],
    calf: ['Standing Calf Raise', 'Elevación de Talones', 'Calf Press'],
    core: ['Plank', 'Plancha', 'Crunch', 'Hanging Leg Raise', 'Elevación de Piernas'],
    cardio: ['Treadmill', 'Cinta de Correr', 'Rowing Machine', 'Elíptica'],
  };
  for (const [key, titles] of Object.entries(cases)) for (const t of titles) assert.equal(artKey(t), key, t);
  assert.deepEqual(Object.keys(cases).concat('generic').sort(), [...ART_KEYS].sort());
  assert.equal(artKey('My Thing', 'hamstrings'), 'legcurl');
  assert.equal(artKey('My Thing', 'other'), 'generic');
  assert.equal(artKey('', ''), 'generic');
});

test('weeks: whole Monday weeks inside the window, oldest first, counted by local day', () => {
  const weeks = buildWeeks(input([wk('a', 0), wk('b', 2), wk('c', 3, { minutes: null }), wk('edge', 89)]));
  assert.equal(weeks.at(-1).start, '2026-06-15');
  assert.ok(weeks[0].start >= '2026-03-20', 'no week that starts before the window');
  assert.ok(weeks.every((w) => new Date(w.start).getUTCDay() === 1));
  assert.deepEqual([weeks.at(-1).workouts, weeks.at(-1).sets, weeks.at(-1).volumeKg, weeks.at(-1).durationMin], [2, 2, 500, 120]);
  assert.deepEqual([weeks.at(-2).workouts, weeks.at(-2).durationMin], [1, null]);
  assert.equal(weeks.reduce((n, w) => n + w.workouts, 0), 3, 'the partial first week is left out');
  const late = wk('tz', 2, { hour: 1 }); // Monday 01:00 UTC is Sunday in Buenos Aires
  assert.equal(buildWeeks(input([late], { timeZone: 'America/Argentina/Buenos_Aires' })).at(-1).workouts, 0);
  assert.deepEqual(buildWeeks(input([wk('a', 1)], partial)), []);
  assert.deepEqual(buildWeeks(input([])), []);
});

test('week notes are never repeated and superlatives are strict', () => {
  const weeks = buildWeeks(input([wk('a', 1), wk('b', 8), wk('c', 15)]));
  const notes = weeks.map((w) => w.note?.en).filter(Boolean);
  assert.equal(new Set(notes).size, notes.length);
  assert.ok(!notes.some((n) => /most sets|tallest|longest/i.test(n)), 'three equal weeks have no winner');
});

test('muscles: biggest first, nothing from partial history', () => {
  assert.deepEqual(buildMuscles({ muscleSets: { biceps: 2, chest: 9 }, coverage: { complete: true } }),
    [{ group: 'chest', sets: 9 }, { group: 'biceps', sets: 2 }]);
  assert.deepEqual(buildMuscles({ muscleSets: { chest: 9 }, coverage: { complete: false } }), []);
});

test('report: five bilingual cards from real numbers, or none', () => {
  const i = { ...demoData('regular', NOW), now: NOW, timeZone: 'UTC' };
  const metrics = analyze(i);
  const cards = buildReport(i, metrics);
  assert.equal(cards.length, 5);
  assert.equal(new Set(cards.map((c) => c.id)).size, 5);
  assert.equal(cards[0].big.en, String(metrics.workouts));
  assert.equal(cards[1].big.es, `{kg:${metrics.volumeKg}}`);
  for (const c of cards) {
    assert.ok(c.mood);
    for (const field of [c.big, c.label, c.line]) assert.ok(field.en && field.es);
  }
  assert.ok(strings(cards).every((s) => !/undefined|NaN|null|\d kg/.test(s)));
  assert.deepEqual(report(input([wk('a', 1), wk('b', 3)])), [], 'two workouts are too few');
  assert.deepEqual(report(input([wk('a', 1), wk('b', 3), wk('c', 5)], partial)), [], 'partial history');
});

test('report fallbacks: no weights, ties for weekday, user titles cannot forge tokens', () => {
  const plank = (id, day) => wk(id, day, { title: 'Morning {kg:9} day', minutes: null, exercises: [ex('Plank', [set(null, null)])] });
  const cards = report(input([plank('a', 1), plank('b', 2), plank('c', 3)]));
  assert.equal(cards.length, 5);
  assert.deepEqual(cards.map((c) => c.id), ['heist', 'sets', 'obsession', 'clock', 'title']);
  assert.ok(strings(cards).every((s) => !s.includes('{kg')));
  assert.ok(!/\d+ h /.test(cards[0].line.en), 'no time total when sessions are untimed');
});

test('weights in post comments travel as {kg:n} tokens', () => {
  const i = { ...demoData('regular', NOW), now: NOW, timeZone: 'UTC' };
  const all = strings(buildFeed(i).map((p) => p.comment));
  assert.ok(all.every((s) => !/\d kg/.test(s)), all.join('\n'));
});

test('his lines about your own stuff appear only when the workout really has it', () => {
  const post = (extra) => buildFeed(input([{ ...wk('a', 1), ...extra }]))[0].comment.en;
  const wrote = post({ description: 'my own private words' });
  assert.match(wrote, /^You wrote something under this one/);
  assert.doesNotMatch(wrote, /private words/, 'what the user wrote is never quoted');
  assert.match(post({ routine_id: 'r1' }), /followed a routine/);
  assert.match(post({ media: [{ type: 'image', url: 'https://example.invalid/a.jpg' }] }), /media on this one/);
  for (const extra of [{}, { routine_id: null, media: [], description: null }]) {
    assert.doesNotMatch(post(extra), /You wrote|routine\. I followed|media on this/);
  }
});

test('all-time line needs a real total of at least 100', () => {
  const line = (totalOnAccount) => buildAllTimeLine({ coverage: { totalOnAccount } });
  assert.equal(line(99), null);
  assert.equal(line(null), null);
  assert.match(line(1234).en, /^1,234 workouts on this account/);
  assert.match(line(1234).es, /^1\.234 entrenos/);
});

test('custody agreement: real counts from a complete window, or nothing', () => {
  const metrics = analyze(input([wk('a', 1), wk('b', 3)]));
  const custody = buildCustody(metrics);
  assert.deepEqual([custody.workouts, custody.sets, custody.volumeKg], [2, 2, 500]);
  assert.equal(custody.clauses[0].en, 'You keep: the 2 workouts. He keeps: the credit for all 2.');
  assert.equal(custody.clauses[0].es, 'Vos te quedás con los 2 entrenos. Él se queda con el crédito de los 2.');
  assert.equal(buildCustody(analyze(input([wk('a', 1)]))), null);
  assert.equal(buildCustody(analyze(input([wk('a', 1), wk('b', 3)], partial))), null);
});

test('report punchlines are stable for the same history and change as new workouts arrive', () => {
  const list = [wk('a', 9), wk('b', 7), wk('c', 5)];
  const lines = (id) => report(input([...list, wk(id, 1)])).slice(0, 3).map((c) => c.line.en).join('|');
  assert.equal(lines('n1'), lines('n1'));
  assert.ok(new Set(Array.from({ length: 12 }, (_, i) => lines(`n${i}`))).size > 1);
});

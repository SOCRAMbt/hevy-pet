import assert from 'node:assert/strict';
import { test } from 'node:test';
import { analyze } from '../../src/core/analyze.js';
import { demoData } from '../../src/core/demo-data.js';

const NOW = Date.parse('2026-06-15T12:00:00Z'); // a Monday
const workout = (start, extra = {}) => ({ id: start, title: 'T', start_time: start, exercises: [], ...extra });
const set = (type, weight_kg = null, reps = null, rpe = null) => ({ type, weight_kg, reps, rpe });
const run = (workouts, extra = {}) => analyze({
  workouts, templates: [], coverage: { complete: true, totalOnAccount: workouts.length }, now: NOW, timeZone: 'UTC', ...extra,
});

const templates = [
  { id: 'bench', title: 'Bench', type: 'weight_reps', primary_muscle_group: 'chest' },
  { id: 'assist', title: 'Pull Up (Assisted)', type: 'bodyweight_assisted_reps', primary_muscle_group: 'lats' },
  { id: 'mine', title: 'Mine', type: 'weight_reps', primary_muscle_group: 'biceps', is_custom: true },
];

test('set eligibility, classification and volume', () => {
  const m = run([workout('2026-06-10T10:00:00Z', {
    description: ' hard ',
    exercises: [
      { exercise_template_id: 'bench', title: 'Bench', superset_id: 0, notes: 'n', sets: [
        set('warmup', 20, 10, 5), set('normal', 100, 5, 9), set('failure', 100, 3), set('dropset', 60, 8), set('mystery', 500, 50),
      ] },
      { exercise_template_id: 'assist', title: 'Pull Up (Assisted)', pinned_notes: [{ content: 'x' }], sets: [set('normal', 40, 8)] },
      { exercise_template_id: 'unknown', title: 'Unknown', sets: [set('normal')] },
      { exercise_template_id: 'mine', title: 'Mine', superset_id: null, sets: [set('normal', 10, 10)] },
    ],
  })], { templates });
  assert.deepEqual(
    [m.sets, m.warmupSets, m.failureSets, m.dropSets, m.unknownTypeSets, m.rpeSets, m.reps],
    [6, 1, 1, 1, 1, 1, 34],
  );
  assert.equal(m.volumeKg, 500 + 300 + 480 + 100);
  assert.deepEqual(m.muscleSets, { chest: 3, lats: 1, biceps: 1 });
  assert.equal(m.unclassifiedSets, 1);
  assert.deepEqual([m.distinctExercises, m.onceOnlyExercises, m.customExercises], [4, 4, 1]);
  assert.deepEqual(m.topExercise, { title: 'Bench', sessions: 1, sets: 3 });
  assert.deepEqual([m.supersetWorkouts, m.notedExercises, m.describedWorkouts], [1, 2, 1]);
});

test('window is 90 local calendar days', () => {
  // 2026-06-15 minus 89 days is 2026-03-18.
  const m = run([workout('2026-03-18T00:00:00Z'), workout('2026-03-17T23:59:00Z'), workout('2026-06-16T00:00:00Z')]);
  assert.equal(m.workouts, 1);
  assert.equal(m.coverage.workoutsRead, 3);
});

test('time zone moves dates, hours and weekdays; invalid falls back to UTC', () => {
  const list = [workout('2026-06-14T23:30:00Z')]; // Sunday 23:30 UTC
  const utc = run(list);
  assert.deepEqual([utc.topWeekday.day, utc.lateCount, utc.earlyCount], [0, 1, 0]);
  const tokyo = run(list, { timeZone: 'Asia/Tokyo' }); // Monday 08:30
  assert.deepEqual([tokyo.topWeekday.day, tokyo.lateCount, tokyo.earlyCount], [1, 0, 0]);
  assert.deepEqual(run(list, { timeZone: 'Nope/Zone' }), utc);
});

test('DST transitions do not break week streaks or hours', () => {
  // Europe/Madrid switches on 2026-03-29. Local 06:30 on three consecutive Sundays/Mondays.
  const m = run([
    workout('2026-03-22T05:30:00Z'), workout('2026-03-29T04:30:00Z'), workout('2026-03-30T04:30:00Z'),
  ], { timeZone: 'Europe/Madrid' });
  assert.deepEqual([m.earlyCount, m.weeksActive, m.longestWeekStreak], [3, 3, 3]);
});

test('durations, titles and defaults', () => {
  const at = (day, minutes, title) => workout(`2026-06-${day}T10:00:00Z`, {
    title, end_time: new Date(Date.parse(`2026-06-${day}T10:00:00Z`) + minutes * 60000).toISOString(),
  });
  const m = run([at('01', 4, 'Morning workout'), at('02', 30, 'Morning Workout \u{1F4AA}'), at('03', 60, 'Legs'), at('08', 361, 'legs'), at('09', 90, 'Legs')]);
  assert.deepEqual([m.durationSamples, m.medianDurationMin, m.longestDurationMin], [3, 60, 90]);
  assert.deepEqual(m.topTitle, { title: 'Legs', count: 3 });
  assert.equal(m.defaultTitleCount, 2);
  assert.equal(m.distinctTitles, 3);
});

test('Spanish factory titles count as default', () => {
  const titles = ['Entrenamiento nocturno \u{1F3CB}\u{FE0F}', 'Entrenamiento matutino', 'Entrenamiento de la tarde', 'Entrenamiento de piernas'];
  const m = run(titles.map((title, i) => workout(`2026-06-0${i + 1}T10:00:00Z`, { title })));
  assert.equal(m.defaultTitleCount, 3);
});

test('missing and malformed data is skipped, never invented', () => {
  const m = analyze({
    workouts: [null, 5, {}, { start_time: 'soon' }, { start_time: '2026-06-01T10:00:00Z', exercises: [null, { sets: [null, {}] }] }],
    templates: [null, {}], now: NOW,
  });
  assert.equal(m.workouts, 1);
  assert.deepEqual([m.sets, m.unknownTypeSets, m.volumeKg, m.medianDurationMin], [0, 1, null, null]);
  assert.deepEqual([m.topExercise, m.topTitle], [null, null]);
  assert.deepEqual(m.coverage, { complete: false, workoutsRead: 1, totalOnAccount: null });
  assert.doesNotThrow(() => analyze({}));
  assert.doesNotThrow(() => analyze());
});

test('state and confidence', () => {
  const empty = run([]);
  assert.deepEqual([empty.state, empty.confidence, empty.volumeKg, empty.topWeekday], ['empty', 'none', null, null]);
  const low = run([workout('2026-06-01T10:00:00Z')]);
  assert.deepEqual([low.state, low.confidence], ['new', 'low']);
  const old = run([workout('2020-01-01T10:00:00Z')]);
  assert.deepEqual([old.state, old.confidence], ['new', 'none']);
  const unread = run([], { coverage: { complete: false, totalOnAccount: 50 } });
  assert.equal(unread.state, 'ready');
});

test('demo scenarios are deterministic, synthetic and cover the metrics', () => {
  assert.deepEqual(demoData('regular', NOW), demoData('regular', NOW));
  for (const now of [NOW, NOW + 86400000, NOW + 3 * 86400000, NOW + 6 * 86400000, Date.parse('2027-01-01T00:30:00Z')]) {
    const data = demoData('regular', now);
    assert.ok(data.workouts.every((w) => w.id.startsWith('demo-') && Date.parse(w.start_time) < now));
    const m = analyze({ ...data, now, timeZone: 'UTC' });
    assert.equal(m.state, 'ready');
    for (const key of ['warmupSets', 'failureSets', 'dropSets', 'onceOnlyExercises', 'customExercises', 'defaultTitleCount',
      'earlyCount', 'lateCount', 'supersetWorkouts', 'rpeSets', 'notedExercises', 'describedWorkouts', 'longestWeekStreak', 'volumeKg']) {
      assert.ok(m[key] > 0, `${key} at ${new Date(now).toISOString()}`);
    }
    assert.ok(m.muscleSets.chest > (m.muscleSets.quadriceps ?? 0) * 5);
    assert.ok(m.coverage.workoutsRead > m.workouts);
  }
  assert.equal(analyze({ ...demoData('new', NOW), now: NOW }).confidence, 'low');
  assert.equal(analyze({ ...demoData('empty', NOW), now: NOW }).state, 'empty');
});

test('a veteran is never new, whatever the window holds', () => {
  const one = [workout('2026-06-01T10:00:00Z')];
  const returning = run(one, { coverage: { complete: true, totalOnAccount: 300 } });
  assert.deepEqual([returning.state, returning.confidence], ['ready', 'low']);
  assert.equal(run([], { coverage: { complete: true, totalOnAccount: 300 } }).state, 'ready');
  assert.equal(run(one, { coverage: { complete: false, totalOnAccount: null } }).state, 'ready');
  assert.equal(run(one, { coverage: { complete: false, totalOnAccount: 2 } }).state, 'new');
  assert.equal(run(one, { coverage: { complete: true, totalOnAccount: null } }).state, 'new');
});

test('warm-up-only exercises count as present', () => {
  const ex = (id, type) => ({ exercise_template_id: id, title: id, sets: [set(type, 50, 5)] });
  const m = run([
    workout('2026-06-01T10:00:00Z', { exercises: [ex('bench', 'warmup'), ex('mine', 'warmup')] }),
    workout('2026-06-02T10:00:00Z', { exercises: [ex('bench', 'normal')] }),
  ], { templates });
  assert.deepEqual([m.distinctExercises, m.allDistinctExercises, m.onceOnlyExercises, m.customExercises], [1, 2, 1, 1]);
  assert.deepEqual(m.topExercise, { title: 'bench', sessions: 2, sets: 1 });
});

test('volume is rounded down, never up', () => {
  const volume = (kg, reps) => run([workout('2026-06-01T10:00:00Z', {
    exercises: [{ title: 'x', sets: [set('normal', kg, reps)] }],
  })]).volumeKg;
  assert.equal(volume(99.99, 10), 999);
  assert.equal(volume(0.7, 30), 21); // 20.999999999999996 in floating point
});

test('sessions over 360 minutes are counted as dropped', () => {
  const lasting = (day, hours) => workout(`2026-06-0${day}T00:00:00Z`, {
    end_time: new Date(Date.parse(`2026-06-0${day}T00:00:00Z`) + hours * 3600000).toISOString(),
  });
  const m = run([lasting(1, 1), lasting(2, 6), lasting(3, 7), lasting(4, 20)]);
  assert.deepEqual([m.longSessionsDropped, m.durationSamples], [2, 2]);
});

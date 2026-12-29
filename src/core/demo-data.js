// Synthetic demo data. Nothing here comes from a real account. Deterministic for a given `now` and time zone.
import { formatterFor, localParts } from './analyze.js';

const DAY = 86400000;

const TEMPLATES = [
  ['demo-bench', 'Bench Press (Barbell)', 'weight_reps', 'chest'],
  ['demo-incline', 'Incline Bench Press (Dumbbell)', 'weight_reps', 'chest'],
  ['demo-fly', 'Chest Fly (Machine)', 'weight_reps', 'chest'],
  ['demo-curl', 'Bicep Curl (Dumbbell)', 'weight_reps', 'biceps'],
  ['demo-pushdown', 'Triceps Pushdown', 'weight_reps', 'triceps'],
  ['demo-row', 'Seated Row (Machine)', 'weight_reps', 'upper_back'],
  ['demo-pulldown', 'Lat Pulldown (Cable)', 'weight_reps', 'lats'],
  ['demo-assisted', 'Pull Up (Assisted)', 'bodyweight_assisted_reps', 'lats'],
  ['demo-squat', 'Squat (Barbell)', 'weight_reps', 'quadriceps'],
  ['demo-lateral', 'Lateral Raise (Dumbbell)', 'weight_reps', 'shoulders'],
  ['demo-plank', 'Plank', 'duration', 'abdominals'],
  ['demo-treadmill', 'Treadmill', 'distance_duration', 'cardio'],
  ['demo-gorilla', 'Gorilla Curl (Demo Custom)', 'weight_reps', 'biceps', true],
].map(([id, title, type, muscle, custom]) => ({
  id, title, type, primary_muscle_group: muscle, secondary_muscle_groups: [], is_custom: custom === true, thumbnail_url: null,
}));

const byId = new Map(TEMPLATES.map((t) => [t.id, t]));

function set(index, type, weight, reps, extra = {}) {
  return { index, type, weight_kg: weight, reps, distance_meters: null, duration_seconds: null, rpe: null, ...extra };
}

function exercise(index, id, sets, extra = {}) {
  return { index, title: byId.get(id).title, notes: null, pinned_notes: [], exercise_template_id: id, superset_id: null, sets, ...extra };
}

function lifts(weight, count, last = 'normal') {
  const sets = [set(0, 'warmup', Math.round(weight / 2), 12)];
  for (let i = 1; i <= count; i++) sets.push(set(i, i === count ? last : 'normal', weight, 10));
  return sets;
}

/** UTC instant of a wall clock hour in the viewer's time zone, `daysAgo` local days before `now`. */
function localStart(fmt, now, daysAgo, hour, minute) {
  const guess = (localParts(fmt, now).day - daysAgo) * DAY + hour * 3600000 + minute * 60000;
  const seen = localParts(fmt, guess);
  return guess - (seen.day * DAY + seen.hour * 3600000 + seen.minute * 60000 - guess);
}

/** Workout `daysAgo` before `now`. Always at least two days back, so never in the future in any zone. */
function workout(start, n, minutes, title, exercises, description = null) {
  const iso = (ms) => new Date(ms).toISOString();
  return {
    id: `demo-workout-${n}`, title, routine_id: null, description,
    start_time: iso(start), end_time: iso(start + minutes * 60000),
    created_at: iso(start), updated_at: iso(start), exercises,
  };
}

/** Exercises in order, numbered. Each is [templateId, sets, extra?]. */
const session = (...list) => list.map(([id, sets, extra], i) => exercise(i, id, sets, extra));

const chest = (bench, extra = []) => session(
  ['demo-bench', lifts(bench, 4, 'failure')], ['demo-incline', lifts(30, 3)], ['demo-fly', lifts(55, 3, 'dropset')], ...extra,
);
const pull = (row) => session(['demo-row', lifts(row, 3)], ['demo-pulldown', lifts(45, 3)], ['demo-curl', lifts(14, 3)]);

function regular(now, fmt) {
  const list = [];
  let n = 0;
  const add = (daysAgo, hour, minute, minutes, title, exercises, description) =>
    list.push(workout(localStart(fmt, now, daysAgo, hour, minute), ++n, minutes, title, exercises, description));

  // The ten newest posts, each one a different story.
  add(2, 19, 10, 82, 'Chest Day', chest(85, [
    ['demo-curl', lifts(14, 3), { superset_id: 0 }], ['demo-pushdown', lifts(25, 3), { superset_id: 0 }],
  ]));
  add(4, 3, 12, 18, 'Curls. Only curls.', session(['demo-curl', lifts(12, 5, 'dropset')]));
  add(6, 23, 5, 154, 'Late Night Chest (the sequel)', chest(80, [['demo-lateral', lifts(8, 3)]]), 'Bench was free. Miracle. (demo)');
  add(8, 18, 40, 44, 'Morning workout', pull(50));
  add(9, 6, 5, 27, 'Before the alarm', session(['demo-lateral', lifts(8, 4)], ['demo-plank', [set(0, 'normal', null, null, { duration_seconds: 45 })]]));
  add(11, 7, 30, 51, 'Leg Day (finally)', session(['demo-squat', lifts(60, 4)], ['demo-plank', [set(0, 'normal', null, null, { duration_seconds: 60 })]]));
  add(11, 19, 45, 39, 'Arms (again)', session(
    ['demo-curl', lifts(16, 6, 'failure')], ['demo-gorilla', lifts(20, 2), { notes: 'Ooga. Felt strong. (demo note)' }],
    ['demo-assisted', [set(0, 'normal', 30, 8, { rpe: 9 })]],
  ));
  // A twelve day break before this one: the longest in the window.
  add(14, 17, 0, 66, 'We are so back', chest(70, [['demo-treadmill', [set(0, 'normal', null, null, { distance_meters: 900, duration_seconds: 480 })]]]));
  add(27, 18, 0, 74, 'Chest Day', chest(80));
  add(30, 12, 15, 58, 'Back and that', pull(47));
  // A saved routine and an attached photo, so those lines can be seen in the demo.
  list[5].media = [{ type: 'image', url: 'https://example.invalid/demo-photo.jpg' }];
  list[9].routine_id = 'demo-routine';

  // Older history, every five days back to the start of the window: what the newer posts are compared with.
  for (let daysAgo = 35, i = 0; daysAgo <= 85; daysAgo += 5, i++) {
    if (i % 2) add(daysAgo, 18, 0, 55, 'Pull Day', pull(45));
    else add(daysAgo, 18, 0, 74, 'Chest Day', chest(80, [['demo-curl', lifts(14, 3)]]));
  }
  add(130, 18, 0, 60, 'Chest Day', session(['demo-bench', lifts(75, 3)]));
  return list.sort((a, b) => b.start_time.localeCompare(a.start_time));
}

function fresh(now, fmt) {
  const at = (daysAgo, hour) => localStart(fmt, now, daysAgo, hour, 0);
  return [
    workout(at(2, 18), 1, 41, 'Morning workout', [exercise(0, 'demo-bench', lifts(40, 3)), exercise(1, 'demo-curl', lifts(8, 2))]),
    workout(at(6, 19), 2, 33, 'First day!', [exercise(0, 'demo-row', lifts(35, 3))]),
  ];
}

/**
 * @param {'regular'|'new'|'empty'} [scenario]
 * @param {Date|number} [now]
 * @param {string} [timeZone] the viewer's, so the demo's small hours are small hours for them
 */
export function demoData(scenario = 'regular', now = Date.now(), timeZone = 'UTC') {
  const at = new Date(now).getTime();
  const fmt = formatterFor(timeZone);
  const workouts = scenario === 'empty' ? [] : scenario === 'new' ? fresh(at, fmt) : regular(at, fmt);
  return {
    workouts,
    templates: structuredClone(TEMPLATES),
    // The regular account is pretend-old, so the all-time line can be seen.
    coverage: { complete: true, totalOnAccount: scenario === 'regular' ? 128 : workouts.length },
  };
}

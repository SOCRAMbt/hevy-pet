// Synthetic demo data. Nothing here comes from a real account. Deterministic for a given `now`.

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
  id, title, type, primary_muscle_group: muscle, secondary_muscle_groups: [], is_custom: custom === true,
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

/** Workout `daysAgo` before `now`, at a fixed UTC hour, never in the future. */
function workout(now, n, daysAgo, hour, minutes, title, exercises, description = null) {
  const start = Math.floor(now / DAY) * DAY - daysAgo * DAY + hour * 3600000;
  const iso = (ms) => new Date(ms).toISOString();
  return {
    id: `demo-workout-${n}`, title, routine_id: null, description,
    start_time: iso(start), end_time: iso(start + minutes * 60000),
    created_at: iso(start), updated_at: iso(start), exercises,
  };
}

function regular(now) {
  const today = Math.floor(now / DAY);
  const sinceMonday = (today + 3) % 7 || 7; // most recent Monday strictly in the past
  const list = [];
  let n = 0;
  const add = (daysAgo, hour, minutes, title, exercises, description) =>
    list.push(workout(now, ++n, daysAgo, hour, minutes, title, exercises, description));

  for (let week = 0; week < 12; week++) {
    const monday = sinceMonday + week * 7;
    add(monday, 18, 74, 'Chest Day', [
      exercise(0, 'demo-bench', lifts(80, 4, 'failure')),
      exercise(1, 'demo-incline', lifts(30, 3)),
      exercise(2, 'demo-fly', lifts(55, 3, 'dropset')),
      exercise(3, 'demo-curl', lifts(14, 3), { superset_id: 0 }),
      exercise(4, 'demo-pushdown', lifts(25, 3), { superset_id: 0 }),
    ]);
    if (week % 2 === 0 && monday >= 3) {
      add(monday - 2, week % 4 === 0 ? 6 : 20, 48, 'Morning workout', [
        exercise(0, 'demo-bench', lifts(70, 3)),
        exercise(1, 'demo-curl', lifts(16, 4, 'failure')),
        exercise(2, week % 4 === 0 ? 'demo-row' : 'demo-pulldown', lifts(45, 3)),
      ]);
    }
    if (week % 3 === 0 && monday >= 5) {
      add(monday - 4, 19, 55, 'Arms (again)', [
        exercise(0, 'demo-curl', lifts(16, 5, 'dropset')),
        exercise(1, 'demo-gorilla', lifts(20, 3, 'failure'), week === 3 ? { notes: 'Ooga. Felt strong. (demo note)' } : {}),
        exercise(2, 'demo-assisted', [set(0, 'normal', 30, 8), set(1, 'normal', 30, 6, { rpe: 9.5 })]),
      ]);
    }
  }
  add(sinceMonday + 16, 23, 191, 'Late Night Chest (the sequel)', [
    exercise(0, 'demo-bench', lifts(85, 6, 'failure')),
    exercise(1, 'demo-lateral', lifts(8, 3)),
    exercise(2, 'demo-treadmill', [set(0, 'normal', null, null, { distance_meters: 900, duration_seconds: 480 })]),
  ], 'Synthetic demo workout.');
  add(sinceMonday + 30, 12, 35, 'Leg Day (finally)', [
    exercise(0, 'demo-squat', lifts(60, 3)),
    exercise(1, 'demo-plank', [set(0, 'normal', null, null, { duration_seconds: 45 })]),
  ]);
  add(130, 18, 60, 'Chest Day', [exercise(0, 'demo-bench', lifts(75, 3))]);
  return list.sort((a, b) => b.start_time.localeCompare(a.start_time));
}

function fresh(now) {
  return [
    workout(now, 1, 2, 18, 41, 'Morning workout', [exercise(0, 'demo-bench', lifts(40, 3)), exercise(1, 'demo-curl', lifts(8, 2))]),
    workout(now, 2, 6, 19, 33, 'First day!', [exercise(0, 'demo-row', lifts(35, 3))]),
  ];
}

/**
 * @param {'regular'|'new'|'empty'} [scenario]
 * @param {Date|number} [now]
 */
export function demoData(scenario = 'regular', now = Date.now()) {
  const at = new Date(now).getTime();
  const workouts = scenario === 'empty' ? [] : scenario === 'new' ? fresh(at) : regular(at);
  return {
    workouts,
    templates: structuredClone(TEMPLATES),
    coverage: { complete: true, totalOnAccount: workouts.length },
  };
}

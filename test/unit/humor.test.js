import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickRoasts } from '../../src/core/humor.js';
import { JOKES, shorten } from '../../src/core/jokes.js';

const EMPTY = {
  windowDays: 90, coverage: { complete: true, workoutsRead: 0, totalOnAccount: 0 }, confidence: 'none', state: 'empty',
  workouts: 0, sets: 0, warmupSets: 0, failureSets: 0, dropSets: 0, unknownTypeSets: 0, reps: 0, volumeKg: null,
  distinctExercises: 0, allDistinctExercises: 0, longSessionsDropped: 0, onceOnlyExercises: 0, customExercises: 0, topExercise: null, topTitle: null,
  distinctTitles: 0, defaultTitleCount: 0, topWeekday: null, earlyCount: 0, lateCount: 0,
  medianDurationMin: null, longestDurationMin: null, durationSamples: 0, weeksActive: 0, longestWeekStreak: 0,
  supersetWorkouts: 0, rpeSets: 0, notedExercises: 0, describedWorkouts: 0, muscleSets: {}, unclassifiedSets: 0,
};

/** Everything at once; not a realistic account, only a way to reach most jokes. */
const RICH = {
  ...EMPTY, confidence: 'normal', state: 'ready', coverage: { complete: true, workoutsRead: 40, totalOnAccount: 40 },
  workouts: 40, sets: 600, warmupSets: 50, failureSets: 4, dropSets: 2, reps: 5400, volumeKg: 182345.5,
  distinctExercises: 31, allDistinctExercises: 31, onceOnlyExercises: 7, customExercises: 2,
  topExercise: { title: 'Bench Press (Barbell)', sessions: 30, sets: 110 },
  topTitle: { title: 'Push day', count: 12 }, distinctTitles: 9, defaultTitleCount: 5,
  topWeekday: { day: 1, count: 16 }, earlyCount: 5, lateCount: 4,
  medianDurationMin: 62, longestDurationMin: 140, durationSamples: 38, weeksActive: 12, longestWeekStreak: 9,
  supersetWorkouts: 6, rpeSets: 44, notedExercises: 8, describedWorkouts: 5,
  muscleSets: { chest: 120, lats: 90, biceps: 40, triceps: 40, quadriceps: 30, hamstrings: 20, glutes: 20, calves: 10, shoulders: 50, traps: 5 },
};

const NEW = {
  ...EMPTY, confidence: 'low', state: 'new', coverage: { complete: true, workoutsRead: 1, totalOnAccount: 1 },
  workouts: 1, sets: 9, reps: 80, volumeKg: 2100, distinctExercises: 3, allDistinctExercises: 3, onceOnlyExercises: 3,
  topExercise: { title: 'Squat (Barbell)', sessions: 1, sets: 3 }, topTitle: { title: 'Morning workout', count: 1 },
  distinctTitles: 1, defaultTitleCount: 1, topWeekday: { day: 3, count: 1 }, medianDurationMin: 45,
  longestDurationMin: 45, durationSamples: 1, weeksActive: 1, longestWeekStreak: 1, muscleSets: { chest: 9 },
};

const PARTIAL = { ...RICH, coverage: { complete: false, workoutsRead: 40, totalOnAccount: 900 } };

const LANGS = /** @type {const} */ (['en', 'es']);
const ids = (list) => list.map((r) => r.id);
const get = (id) => JOKES.find((j) => j.id === id);

/** Metric variations used to sweep output quality. */
const SCENARIOS = {
  empty: EMPTY,
  quiet: { ...EMPTY, state: 'new', coverage: { complete: true, workoutsRead: 3, totalOnAccount: 3 } },
  one: NEW,
  two: { ...NEW, workouts: 2, coverage: { complete: true, workoutsRead: 2, totalOnAccount: 2 } },
  rich: RICH,
  partial: PARTIAL,
  nulls: { ...RICH, volumeKg: null, topExercise: null, topTitle: null, topWeekday: null, medianDurationMin: null, longestDurationMin: null, muscleSets: {} },
  singular: { ...RICH, failureSets: 1, dropSets: 1, customExercises: 1, distinctExercises: 1, allDistinctExercises: 1, onceOnlyExercises: 0 },
  noWarmups: { ...RICH, warmupSets: 0 },
  allDefault: { ...RICH, defaultTitleCount: 40 },
  allUnique: { ...RICH, distinctTitles: 40 },
  short: { ...RICH, medianDurationMin: 33, longestDurationMin: 60, longestWeekStreak: 3 },
  missing: { confidence: 'normal', coverage: { complete: true }, workouts: 10 },
  nothing: {},
};

test('at least 36 jokes, unique ids, both languages complete', () => {
  assert.ok(JOKES.length >= 36);
  assert.equal(new Set(JOKES.map((j) => j.id)).size, JOKES.length);
  for (const j of JOKES) {
    for (const lang of LANGS) {
      assert.ok(j[lang].text && j[lang].evidence, `${j.id} ${lang}`);
      assert.equal(typeof j[lang].label, 'string');
    }
  }
});

test('every joke is reachable in some scenario', () => {
  const reached = new Set();
  for (const m of Object.values(SCENARIOS)) for (const r of pickRoasts(m)) reached.add(r.id);
  assert.deepEqual(JOKES.map((j) => j.id).filter((id) => !reached.has(id)), []);
});

test('no leaked placeholders, undefined, NaN or null in any output', () => {
  for (const [name, m] of Object.entries(SCENARIOS)) {
    for (const lang of LANGS) {
      const list = pickRoasts(m, { lang });
      assert.ok(list.length > 0, name);
      for (const r of list) {
        const out = [r.text, r.evidence, r.metric?.label ?? '', r.metric?.value ?? ''].join(' ');
        assert.doesNotMatch(out, /undefined|NaN|\bnull\b|\[object|[{}]/, `${name}/${lang}/${r.id}`);
      }
    }
  }
});

/** Each row: joke id, smallest metrics where it holds, metrics just past the boundary. */
const BOUNDARIES = [
  ['freq-credits', { workouts: 2 }, { workouts: 1 }],
  ['freq-documentary', { workouts: 20 }, { workouts: 19 }],
  ['freq-one', { workouts: 1 }, { workouts: 2 }],
  ['freq-two', { workouts: 2 }, { workouts: 3 }],
  ['freq-sets', { sets: 30 }, { sets: 29 }],
  ['freq-reps', { reps: 300 }, { reps: 299 }],
  ['rep-signature', { topExercise: { title: 'x', sessions: 5 } }, { topExercise: { title: 'x', sessions: 4 } }],
  ['rep-sequel', { topExercise: { title: 'x', sessions: 3 } }, { topExercise: { title: ' ', sessions: 3 } }],
  ['rep-loyal', { workouts: 10, topExercise: { title: 'x', sessions: 6 } }, { workouts: 10, topExercise: { title: 'x', sessions: 5 } }],
  ['rep-sets', { topExercise: { title: 'x', sets: 20 } }, { topExercise: { title: 'x', sets: 19 } }],
  ['log-rpe', { rpeSets: 10 }, { rpeSets: 9 }],
  ['log-notes', { notedExercises: 3 }, { notedExercises: 2 }],
  ['log-diary', { describedWorkouts: 3 }, { describedWorkouts: 2 }],
  ['log-superset', { supersetWorkouts: 2 }, { supersetWorkouts: 1 }],
  ['name-default', { defaultTitleCount: 3 }, { defaultTitleCount: 2 }],
  ['name-all-default', { workouts: 5, defaultTitleCount: 5 }, { workouts: 5, defaultTitleCount: 4 }],
  ['name-favourite', { topTitle: { title: 'x', count: 4 } }, { topTitle: { title: 'x', count: 3 } }],
  ['name-unique', { workouts: 6, distinctTitles: 6 }, { workouts: 6, distinctTitles: 5 }],
  ['name-custom', { customExercises: 1 }, { customExercises: 0 }],
  ['con-streak', { longestWeekStreak: 4 }, { longestWeekStreak: 3 }],
  ['con-trilogy', { longestWeekStreak: 2 }, { longestWeekStreak: 1 }],
  ['con-weeks', { weeksActive: 6 }, { weeksActive: 5 }],
  ['var-repertoire', { allDistinctExercises: 25 }, { allDistinctExercises: 24, distinctExercises: 30 }],
  ['var-setlist', { workouts: 6, allDistinctExercises: 8 }, { workouts: 6, allDistinctExercises: 9 }],
  ['var-cameo', { workouts: 3, onceOnlyExercises: 5 }, { workouts: 3, onceOnlyExercises: 4 }],
  ['var-muscle', { muscleSets: { chest: 15, other: 15 }, unclassifiedSets: 15 }, { muscleSets: { chest: 15, other: 16 } }],
  ['var-tour', { muscleSets: RICH.muscleSets }, { muscleSets: { chest: 5, other: 9 } }],
  ['dur-epic', { longestDurationMin: 100 }, { longestDurationMin: 99 }],
  ['dur-trailer', { durationSamples: 3, medianDurationMin: 40 }, { durationSamples: 3, medianDurationMin: 41 }],
  ['time-weekday', { workouts: 10, topWeekday: { day: 0, count: 4 } }, { workouts: 20, topWeekday: { day: 0, count: 4 } }],
  ['time-dawn', { earlyCount: 3 }, { earlyCount: 2 }],
  ['time-night', { lateCount: 3 }, { lateCount: 2 }],
  ['set-warmups', { warmupSets: 10 }, { warmupSets: 9 }],
  ['set-no-warmups', { warmupSets: 0, workouts: 5, sets: 30 }, { warmupSets: 1, workouts: 5, sets: 30 }],
  ['set-failure', { failureSets: 1 }, { failureSets: 0 }],
  ['set-drop', { dropSets: 1 }, { dropSets: 0 }],
  ['vol-moved', { volumeKg: 1000 }, { volumeKg: null }],
  ['vol-tonnes', { volumeKg: 20000 }, { volumeKg: 19999 }],
  ['new-origin', { workouts: 2, coverage: { complete: true, workoutsRead: 2, totalOnAccount: 2 } },
    { workouts: 2, coverage: { complete: true, workoutsRead: 40, totalOnAccount: 40 } }],
  ['empty-account', { state: 'empty', workouts: 0 }, { state: 'new', workouts: 0 }],
  ['quiet-window', { state: 'new', workouts: 0 }, { state: 'empty', workouts: 0 }],
];

test('each when() is true at its boundary and false just past it', () => {
  const covered = new Set(BOUNDARIES.map(([id]) => id));
  assert.deepEqual(JOKES.filter((j) => j.category !== 'fallback' && !covered.has(j.id)).map((j) => j.id), []);
  for (const [id, yes, no] of BOUNDARIES) {
    assert.equal(get(id).when({ ...EMPTY, state: 'ready', ...yes }), true, `${id} should hold`);
    assert.equal(get(id).when({ ...EMPTY, state: 'ready', ...no }), false, `${id} should not hold`);
  }
});

test('empty account gets the empty joke first, then only claim-free fallbacks', () => {
  const [first, ...rest] = pickRoasts(EMPTY);
  assert.equal(first.id, 'empty-account');
  assert.ok(rest.every((r) => r.category === 'fallback' && r.metric === null));
});

test('unknown metrics yield fallbacks only', () => {
  assert.ok(pickRoasts({}).every((r) => r.category === 'fallback'));
});

test('new account gets no habit claims', () => {
  const got = ids(pickRoasts(NEW));
  for (const id of ['rep-signature', 'name-favourite', 'con-streak', 'dur-trailer', 'time-weekday']) {
    assert.ok(!got.includes(id), id);
  }
});

test('partial coverage is disclosed and absence or exact-smallness claims are suppressed', () => {
  for (const lang of LANGS) {
    const note = lang === 'es' ? 'en los entrenos que leí' : 'in the workouts I read';
    for (const r of pickRoasts(PARTIAL, { lang })) {
      if (r.category === 'fallback') continue;
      assert.ok(r.text.includes(note), `${r.id} text`);
      assert.ok(r.evidence.includes(note), `${r.id} evidence`);
    }
  }
  const scarce = { ...PARTIAL, workouts: 1, confidence: 'low', warmupSets: 0, distinctExercises: 2 };
  const got = ids(pickRoasts(scarce));
  for (const id of ['freq-one', 'new-origin', 'set-no-warmups', 'var-setlist', 'quiet-window']) assert.ok(!got.includes(id), id);
});

test('singular and plural forms', () => {
  const find = (m, lang) => pickRoasts(m, { lang }).find((r) => r.id === 'set-failure');
  assert.match(find(SCENARIOS.singular, 'en').evidence, /^1 set tagged/);
  assert.match(find(RICH, 'en').evidence, /^4 sets tagged/);
  assert.match(find(SCENARIOS.singular, 'es').evidence, /^1 serie marcada/);
  assert.match(find(RICH, 'es').evidence, /^4 series marcadas/);
});

test('seen jokes move behind unseen ones; fallbacks stay last', () => {
  const all = pickRoasts(RICH);
  const seen = ids(all).slice(0, 3);
  const next = pickRoasts(RICH, { seen });
  assert.ok(!seen.includes(next[0].id));
  assert.equal(next.length, all.length);
  assert.equal(next.at(-1).category, 'fallback');
});

test('ids are not repeated and neighbouring categories differ at the top', () => {
  const list = pickRoasts(RICH);
  assert.equal(new Set(ids(list)).size, list.length);
  const top = list.slice(0, 6).map((r) => r.category);
  assert.equal(new Set(top).size, top.length);
});

test('long custom titles are truncated', () => {
  const title = 'Very '.repeat(60);
  assert.ok(Array.from(shorten(title)).length <= 40);
  const r = pickRoasts({ ...RICH, topExercise: { title, sessions: 30, sets: 110 } }).find((x) => x.id === 'rep-signature');
  assert.ok(r.text.length < 180);
});

test('copy avoids banned topics', () => {
  const banned = {
    en: /\b(bod(y|ies)|fat|thin|skinny|slim|weigh(t|ts|ing|s)?|ugly|looks?|injur\w*|hurts?|pain|sick|health\w*|therapy|depress\w*|anxiety|insane|crazy|age|aging|old|young|boy|girl|man|woman|sex\w*|race|food|eat\w*|diet|calorie\w*|protein|meals?|money|salary|rent|paid|pay|boyfriend|girlfriend|wife|husband|marriage|dating|single|lazy|should|must|harder|skipped)\b/i,
    es: /(?<!\p{L})(cuerpos?|gordo\w*|flaco\w*|peso|feo|lesi[oó]n\w*|dolor\w*|enferm\w*|salud|terapia|depre\w*|ansiedad|loco|edad|viejo|joven|hombre|mujer|sexo|raza|comida|comer\w*|dieta|calor[ií]a\w*|prote[ií]na|plata|dinero|sueldo|alquiler|novi[oa]|espos[oa]|pareja|vago|deber[ií]as|ten[eé]s que|m[aá]s fuerte)(?!\p{L})/iu,
  };
  for (const j of JOKES) {
    for (const lang of LANGS) assert.doesNotMatch(`${j[lang].text} ${j[lang].evidence}`, banned[lang], `${j.id} ${lang}`);
  }
});

// ---------------------------------------------------------------- red team regressions

const holds = (id, m) => get(id).when({ ...RICH, ...m });
const roast = (id, m, lang) => pickRoasts(m, { lang }).find((r) => r.id === id);

test('H1: an old account with a quiet window is not an origin story', () => {
  const old = { ...NEW, coverage: { complete: true, workoutsRead: 300, totalOnAccount: 300 } };
  assert.ok(!ids(pickRoasts(old)).includes('new-origin'));
  assert.ok(ids(pickRoasts(NEW)).includes('new-origin'));
});

test('H2: unnamed or unclassified sets above the top suppress muscle claims', () => {
  for (const extra of [{ other: 121 }, { cardio: 121 }, { full_body: 121 }, { neck: 121 }, { mystery: 121 }]) {
    const m = { muscleSets: { ...RICH.muscleSets, ...extra } };
    if (!('neck' in extra)) {
      assert.equal(holds('var-muscle', m), false, JSON.stringify(extra));
      assert.equal(holds('var-tour', m), false, JSON.stringify(extra));
    }
  }
  assert.equal(holds('var-muscle', { unclassifiedSets: 121 }), false);
  assert.equal(holds('var-tour', { unclassifiedSets: 121 }), false);
  assert.equal(roast('var-muscle', { ...RICH, muscleSets: { ...RICH.muscleSets, neck: 121 } }, 'es').metric.value, '121');
});

test('M1: distinct-exercise claims use every exercise, and "on repeat" needs repeats', () => {
  assert.equal(holds('var-setlist', { allDistinctExercises: 5, onceOnlyExercises: 1 }), false);
  assert.equal(holds('var-setlist', { allDistinctExercises: 5, onceOnlyExercises: 0 }), true);
  assert.equal(holds('var-setlist', { allDistinctExercises: undefined, distinctExercises: 5, onceOnlyExercises: 0 }), false);
  // Appearances include warm-up-only workouts, so the copy must not say every one had working sets.
  assert.match(roast('rep-sequel', RICH, 'en').evidence, /appears in 30 workouts .*no exercise with working sets appears in more/);
  assert.doesNotMatch(roast('name-custom', RICH, 'en').evidence, /working sets/);
});

test('M2: volume is scoped to working sets and never "over" at the boundary', () => {
  for (const id of ['vol-moved', 'vol-tonnes']) {
    const en = roast(id, { ...RICH, volumeKg: 20000 }, 'en');
    const es = roast(id, { ...RICH, volumeKg: 20000 }, 'es');
    assert.match(en.text, /working sets/);
    assert.match(es.text, /series efectivas/);
    assert.doesNotMatch(`${en.text} ${es.text}`, /\bover\b|más de/i);
  }
});

test('M3: dropped long sessions suppress "longest"; the two duration jokes exclude each other', () => {
  assert.equal(holds('dur-epic', { longSessionsDropped: 1 }), false);
  assert.equal(holds('dur-trailer', { medianDurationMin: 30, longestDurationMin: 60, longSessionsDropped: 1 }), false);
  for (const longestDurationMin of [60, 99, 100, 200]) {
    const m = { medianDurationMin: 30, longestDurationMin };
    assert.notEqual(holds('dur-epic', m), holds('dur-trailer', m), String(longestDurationMin));
  }
});

test('L7: the early-start joke says nothing about the sun', () => {
  const copy = `${get('time-dawn').en.text} ${get('time-dawn').es.text}`;
  assert.doesNotMatch(copy, /\bsun\b|\bsol\b|sunrise|amanec/i);
});

test('quality: cut jokes stay cut and the empty-account Spanish reads naturally', () => {
  for (const id of ['fb-statue', 'fb-autograph', 'dur-median']) assert.equal(get(id), undefined);
  assert.match(get('empty-account').es.text, /sigo invicto/);
});

test('M6: both languages rank the same ids for the same seen list', () => {
  const seen = ids(pickRoasts(RICH)).slice(0, 4);
  assert.deepEqual(ids(pickRoasts(RICH, { lang: 'es', seen })), ids(pickRoasts(RICH, { lang: 'en', seen })));
});

// Pure workout analysis. Input is raw Hevy API objects; invalid entries are skipped, never invented.

export const WINDOW_DAYS = 90;
export const ELIGIBLE = new Set(['normal', 'dropset', 'failure']);
// Titles Hevy fills in by itself. Only "Entrenamiento nocturno" was seen on a real account; the other Spanish forms are assumed.
export const DEFAULT_TITLE = /^((early morning|morning|midday|lunch|afternoon|evening|night|late night|midnight)\s+workout|entrenamiento\s+(matutino|vespertino|nocturno|(de\s+)?(la\s+)?(mañana|tarde|noche|madrugada|mediod[ií]a|medianoche)))[^\p{L}\p{N}]*$/iu;

export const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
export const arr = (v) => (Array.isArray(v) ? v : []);
export const text = (v) => (typeof v === 'string' ? v.trim() : '');
export const num = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);

/** @param {string|undefined} timeZone */
export function formatterFor(timeZone) {
  const opts = /** @type {const} */ ({
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
  try {
    return new Intl.DateTimeFormat('en-US', { ...opts, timeZone: timeZone || 'UTC' });
  } catch {
    return new Intl.DateTimeFormat('en-US', { ...opts, timeZone: 'UTC' });
  }
}

/**
 * Local calendar date as a day number (days since 1970-01-01), so arithmetic is DST safe.
 * @param {Intl.DateTimeFormat} fmt
 * @param {number} ms
 */
export function localParts(fmt, ms) {
  const p = {};
  for (const { type, value } of fmt.formatToParts(ms)) p[type] = Number(value);
  return { day: Date.UTC(p.year, p.month - 1, p.day) / 86400000, hour: p.hour, minute: p.minute };
}

/** Highest scoring entry; ties broken by the next score, then key order. */
function best(entries, ...scores) {
  return [...entries].sort((a, b) => {
    for (const score of scores) {
      const d = score(b) - score(a);
      if (d) return d;
    }
    return String(a[0]).localeCompare(String(b[0]));
  })[0];
}

/**
 * @param {{ workouts?: any[], templates?: any[], coverage?: {complete?: boolean, totalOnAccount?: number|null},
 *   now?: Date|number|string, timeZone?: string }} input
 */
export function analyze({ workouts, templates, coverage, now = Date.now(), timeZone } = {}) {
  const fmt = formatterFor(timeZone);
  const today = localParts(fmt, new Date(now).getTime()).day;
  const firstDay = today - (WINDOW_DAYS - 1);

  const templateById = new Map();
  for (const t of arr(templates)) if (isObj(t) && text(t.id)) templateById.set(t.id, t);

  const seenIds = new Set();
  const inWindow = [];
  let workoutsRead = 0;
  for (const w of arr(workouts)) {
    if (!isObj(w) || typeof w.start_time !== 'string') continue;
    const start = Date.parse(w.start_time);
    if (!Number.isFinite(start)) continue;
    const id = text(w.id);
    if (id) {
      if (seenIds.has(id)) continue;
      seenIds.add(id);
    }
    workoutsRead++;
    const local = localParts(fmt, start);
    if (local.day >= firstDay && local.day <= today) inWindow.push({ w, start, ...local });
  }

  let sets = 0;
  let warmupSets = 0;
  let failureSets = 0;
  let dropSets = 0;
  let unknownTypeSets = 0;
  let reps = 0;
  let volume = 0;
  let volumeSets = 0;
  let supersetWorkouts = 0;
  let rpeSets = 0;
  let notedExercises = 0;
  let describedWorkouts = 0;
  let unclassifiedSets = 0;
  let earlyCount = 0;
  let lateCount = 0;
  let defaultTitleCount = 0;
  const muscleSets = {};
  const exercises = new Map(); // key -> {title, workouts:Set, sets, custom}
  const titles = new Map(); // lowercase -> {title, count}
  const weekdays = new Map();
  const weeks = new Set();
  const durations = [];
  let longSessionsDropped = 0;

  inWindow.forEach(({ w, start, day, hour }, index) => {
    if (hour < 7) earlyCount++;
    if (hour >= 22) lateCount++;
    const weekday = (((day + 4) % 7) + 7) % 7; // 1970-01-01 was a Thursday
    weekdays.set(weekday, (weekdays.get(weekday) || 0) + 1);
    weeks.add(Math.floor((day + 3) / 7)); // Monday based

    const title = text(w.title);
    if (title) {
      const key = title.toLowerCase();
      const entry = titles.get(key) || { title, count: 0 };
      entry.count++;
      titles.set(key, entry);
      if (DEFAULT_TITLE.test(title)) defaultTitleCount++;
    }
    if (text(w.description)) describedWorkouts++;

    const minutes = (Date.parse(w.end_time) - start) / 60000;
    if (minutes >= 5 && minutes <= 360) durations.push(minutes);
    else if (minutes > 360) longSessionsDropped++;

    let superset = false;
    for (const ex of arr(w.exercises)) {
      if (!isObj(ex)) continue;
      if (typeof ex.superset_id === 'number') superset = true;
      if (text(ex.notes) || arr(ex.pinned_notes).some((n) => isObj(n) && text(n.content))) notedExercises++;

      const templateId = text(ex.exercise_template_id);
      const template = templateById.get(templateId);
      const exTitle = text(ex.title) || text(template?.title);
      const assisted = template?.type === 'bodyweight_assisted_reps' || /\(assisted\)/i.test(exTitle);
      const muscle = text(template?.primary_muscle_group);

      let eligibleHere = 0;
      for (const s of arr(ex.sets)) {
        if (!isObj(s)) continue;
        if (s.type === 'warmup') { warmupSets++; continue; }
        if (!ELIGIBLE.has(s.type)) { unknownTypeSets++; continue; }
        eligibleHere++;
        if (s.type === 'failure') failureSets++;
        if (s.type === 'dropset') dropSets++;
        if (num(s.rpe) !== null) rpeSets++;
        const r = num(s.reps);
        const kg = num(s.weight_kg);
        if (r !== null) reps += r;
        if (!assisted && r && kg) { volume += r * kg; volumeSets++; }
        if (muscle) muscleSets[muscle] = (muscleSets[muscle] || 0) + 1;
        else unclassifiedSets++;
      }
      sets += eligibleHere;

      const key = templateId || exTitle.toLowerCase();
      // Presence counts include warm-up-only exercises; `sets` stays eligible-only.
      if (!key) continue;
      const entry = exercises.get(key) || { title: exTitle, workouts: new Set(), sets: 0, custom: template?.is_custom === true };
      entry.workouts.add(index);
      entry.sets += eligibleHere;
      exercises.set(key, entry);
    }
    if (superset) supersetWorkouts++;
  });

  const named = [...exercises].filter(([, e]) => e.title && e.sets);
  const topEx = named.length ? best(named, ([, e]) => e.workouts.size, ([, e]) => e.sets)[1] : null;
  const topTitle = titles.size ? best(titles, ([, t]) => t.count)[1] : null;
  const topDay = weekdays.size ? best(weekdays, ([, n]) => n) : null;

  durations.sort((a, b) => a - b);
  const mid = durations.length >> 1;
  const median = !durations.length ? null
    : Math.round(durations.length % 2 ? durations[mid] : (durations[mid - 1] + durations[mid]) / 2);

  let longestWeekStreak = 0;
  let streak = 0;
  let previous = null;
  for (const week of [...weeks].sort((a, b) => a - b)) {
    streak = previous !== null && week === previous + 1 ? streak + 1 : 1;
    longestWeekStreak = Math.max(longestWeekStreak, streak);
    previous = week;
  }

  const total = Number.isInteger(coverage?.totalOnAccount) && coverage.totalOnAccount >= 0 ? coverage.totalOnAccount : null;
  const complete = coverage?.complete === true;
  const count = inWindow.length;
  const confidence = count === 0 ? 'none' : count <= 2 ? 'low' : 'normal';
  const empty = workoutsRead === 0 && (total === 0 || (total === null && complete));
  // "new" is about the whole account, not the window: a veteran coming back is not new.
  // A known total wins: "complete" only covers the window, so few workouts read does not mean a small account.
  const small = total !== null ? total <= 2 : complete && workoutsRead <= 2;

  return {
    windowDays: WINDOW_DAYS,
    coverage: { complete, workoutsRead, totalOnAccount: total },
    confidence,
    workouts: count,
    sets,
    warmupSets,
    failureSets,
    dropSets,
    unknownTypeSets,
    reps,
    // Rounded down (the epsilon only absorbs floating point error).
    volumeKg: volumeSets ? Math.floor(volume + 1e-6) : null,
    distinctExercises: [...exercises.values()].filter((e) => e.sets).length,
    allDistinctExercises: exercises.size,
    onceOnlyExercises: [...exercises.values()].filter((e) => e.workouts.size === 1).length,
    customExercises: [...exercises.values()].filter((e) => e.custom).length,
    topExercise: topEx ? { title: topEx.title, sessions: topEx.workouts.size, sets: topEx.sets } : null,
    topTitle: topTitle ? { ...topTitle } : null,
    distinctTitles: titles.size,
    defaultTitleCount,
    topWeekday: topDay ? { day: topDay[0], count: topDay[1] } : null,
    earlyCount,
    lateCount,
    medianDurationMin: median,
    longestDurationMin: durations.length ? Math.round(durations[durations.length - 1]) : null,
    durationSamples: durations.length,
    longSessionsDropped,
    weeksActive: weeks.size,
    longestWeekStreak,
    supersetWorkouts,
    rpeSets,
    notedExercises,
    describedWorkouts,
    muscleSets,
    unclassifiedSets,
    state: empty ? 'empty' : small ? 'new' : 'ready',
  };
}

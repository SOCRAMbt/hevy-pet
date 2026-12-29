// The stolen feed: the user's recent workouts, posted by the gorilla. Pure and deterministic.
// Every data fact a line states is computed here; anything that cannot be known stays null or false.
import { DEFAULT_TITLE, ELIGIBLE, WINDOW_DAYS, arr, formatterFor, isObj, localParts, num, text } from './analyze.js';
import { COMMENTS, CONTEXT_REPLIES, CORE_REPLIES } from './feed-lines.js';
import { shorten } from './jokes.js';
import { artKey, thumbUrl } from './takeover.js';

const FEED_SIZE = 10;
const plain = (s) => s.replaceAll('{', '(').replaceAll('}', ')');
// Only where the logged weight is the load itself (never assistance).
const RECORD_TYPES = new Set(['weight_reps', 'bodyweight_weighted']);

/** FNV-1a: the same workout id always lands on the same line. */
export function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Sets, volume and reps of one logged exercise, with the same eligibility rules as the metrics. */
function readExercise(ex, template) {
  const title = text(ex.title) || text(template?.title);
  const assisted = template?.type === 'bodyweight_assisted_reps' || /\(assisted\)/i.test(title);
  const out = {
    key: text(ex.exercise_template_id) || title.toLowerCase(), title, sets: 0, reps: 0, volume: 0, volumeSets: 0, failure: 0, drop: 0, maxKg: 0,
    thumb: thumbUrl(template?.thumbnail_url), art: artKey(title, template?.primary_muscle_group),
  };
  const ranked = !assisted && RECORD_TYPES.has(template?.type);
  for (const s of arr(ex.sets)) {
    if (!isObj(s) || !ELIGIBLE.has(s.type)) continue;
    out.sets++;
    if (s.type === 'failure') out.failure++;
    if (s.type === 'dropset') out.drop++;
    const reps = num(s.reps);
    const kg = num(s.weight_kg);
    if (reps !== null) out.reps += reps;
    if (!assisted && reps && kg) { out.volume += reps * kg; out.volumeSets++; }
    if (ranked && reps && kg > out.maxKg) out.maxKg = kg;
  }
  return out;
}

const sum = (list, key) => list.reduce((total, item) => total + item[key], 0);

/** An exercise logged in several blocks is still one exercise. */
function merge(blocks) {
  const byKey = new Map();
  for (const block of blocks) {
    const known = byKey.get(block.key);
    if (!known) byKey.set(block.key, { ...block });
    else {
      for (const k of ['sets', 'reps', 'volume', 'volumeSets', 'failure', 'drop']) known[k] += block[k];
      known.maxKg = Math.max(known.maxKg, block.maxKg);
    }
  }
  return [...byKey.values()];
}

/**
 * Workouts inside the window, oldest first.
 * @param {{ workouts?: any[], templates?: any[], now?: Date|number|string, timeZone?: string }} input
 */
function readWorkouts({ workouts, templates, now = Date.now(), timeZone }) {
  const fmt = formatterFor(timeZone);
  const nowMs = new Date(now).getTime();
  const today = localParts(fmt, nowMs).day;
  const templateById = new Map(arr(templates).filter(isObj).map((t) => [text(t.id), t]));
  const seen = new Set();
  const list = [];
  for (const w of arr(workouts)) {
    if (!isObj(w) || typeof w.start_time !== 'string') continue;
    const start = Date.parse(w.start_time);
    const id = text(w.id) || w.start_time;
    if (!Number.isFinite(start) || seen.has(id)) continue;
    seen.add(id);
    const local = localParts(fmt, start);
    if (local.day < today - (WINDOW_DAYS - 1) || local.day > today) continue;

    const logged = arr(w.exercises).filter(isObj).map((ex) => readExercise(ex, templateById.get(text(ex.exercise_template_id))));
    const blocks = logged.filter((e) => e.title);
    const named = merge(blocks);
    const minutes = (Date.parse(w.end_time) - start) / 60000;
    const top = named.reduce((a, b) => (b.sets > (a?.sets ?? 0) ? b : a), null);
    const title = text(w.title);
    list.push({
      id,
      startTime: w.start_time,
      start,
      day: local.day,
      hour: local.hour,
      clock: `${String(local.hour).padStart(2, '0')}:${String(local.minute).padStart(2, '0')}`,
      rawTitle: title,
      title: title ? shorten(title) : '',
      defaultTitle: DEFAULT_TITLE.test(title),
      dur: minutes >= 5 && minutes <= 360 ? Math.round(minutes) : null,
      // Rounded down (the epsilon only absorbs floating point error).
      volume: sum(logged, 'volumeSets') ? Math.floor(sum(logged, 'volume') + 1e-6) : null,
      sets: sum(logged, 'sets'),
      reps: sum(logged, 'reps'),
      failureSets: sum(logged, 'failure'),
      dropSets: sum(logged, 'drop'),
      superset: arr(w.exercises).some((ex) => isObj(ex) && typeof ex.superset_id === 'number'),
      described: Boolean(text(w.description)),
      routine: Boolean(text(w.routine_id)),
      media: arr(w.media).some((m) => isObj(m) && text(m.url)),
      blocks,
      exercises: named,
      exerciseCount: named.length,
      topTitle: top ? shorten(plain(top.title)) : '',
      topSets: top?.sets ?? 0,
    });
  }
  return list.sort((a, b) => a.start - b.start || a.id.localeCompare(b.id));
}

/** Volume of the most worked exercise that also appears, weighted, in an earlier session. */
function compareWithPrevious(workout, earlier) {
  for (const ex of [...workout.exercises].sort((a, b) => b.sets - a.sets)) {
    if (!ex.volumeSets) continue;
    for (let i = earlier.length - 1; i >= 0; i--) {
      const before = earlier[i].exercises.find((e) => e.key === ex.key);
      if (!before) continue;
      if (!before.volumeSets) break;
      const today = Math.floor(ex.volume + 1e-6);
      return { title: shorten(plain(ex.title)), today, delta: today - Math.floor(before.volume + 1e-6), days: workout.day - earlier[i].day };
    }
  }
  return null;
}

/**
 * Full days without a workout for every stretch of the window: before the first one, between each pair, and since the
 * last one (today is not over, so it does not count). Index i is the stretch before workout i.
 */
function stretchesOff(list, today) {
  if (!list.length) return [];
  const between = (a, b) => Math.max(0, b - a - 1);
  return [
    ...list.map((w, i) => between(i ? list[i - 1].day : today - WINDOW_DAYS, w.day)),
    between(list[list.length - 1].day, today),
  ];
}

/**
 * Facts about each workout in the window, oldest first. Claims that compare with other workouts are made only when
 * coverage is complete, because an unread workout could falsify them.
 * @param {{ workouts?: any[], templates?: any[], coverage?: {complete?: boolean}, now?: Date|number|string, timeZone?: string }} input
 */
export function workoutFacts(input) {
  const list = readWorkouts(input);
  const complete = input.coverage?.complete === true;
  const today = localParts(formatterFor(input.timeZone), new Date(input.now ?? Date.now()).getTime()).day;
  const stretches = stretchesOff(list, today);
  const perDay = new Map();
  for (const w of list) perDay.set(w.day, (perDay.get(w.day) || 0) + 1);
  // A duration left out (too short, too long, missing) could be the real record.
  const allTimed = list.every((w) => w.dur !== null);
  /** True when this value beats every other workout, among at least three. */
  const record = (w, key, sign = 1) => {
    const others = list.filter((o) => o !== w);
    return complete && others.length >= 2 && others.every((o) => sign * (w[key] - o[key]) > 0);
  };
  return list.map((w, i) => {
    const earlier = list.slice(0, i);
    const known = new Set(earlier.flatMap((o) => o.exercises.map((e) => e.key)));
    const debut = complete && earlier.length >= 3 ? w.exercises.find((e) => e.sets && !known.has(e.key)) : null;
    // The first post has no earlier post to have rested from.
    const daysOff = complete && i ? stretches[i] : null;
    const sameDay = i > 0 && list[i - 1].day === w.day;
    const titleKey = w.rawTitle.toLowerCase();
    return {
      ...w,
      wrongClock: w.hour >= 14 && /morning|matutino|mañana/i.test(w.rawTitle) && w.defaultTitle,
      dominant: w.exerciseCount >= 2 && w.topSets >= 4 && w.topSets * 2 > w.sets,
      compare: complete ? compareWithPrevious(w, earlier) : null,
      daysOff,
      longestGap: daysOff !== null && daysOff >= 7 && stretches.every((s, j) => j === i || s < daysOff),
      sameDay,
      secondOfDay: complete && sameDay && perDay.get(w.day) === 2,
      mostSets: record(w, 'sets'),
      longestSession: allTimed && record(w, 'dur'),
      shortestSession: allTimed && record(w, 'dur', -1),
      newExercise: debut ? shorten(debut.title) : null,
      titleCount: complete && titleKey && !w.defaultTitle ? list.filter((o) => o.rawTitle.toLowerCase() === titleKey).length : 0,
    };
  });
}

/** @typedef {ReturnType<typeof workoutFacts>[number]} Facts */

/**
 * Exercises whose weight in this workout beats every other session of the window that lifted them. It needs the
 * whole window and at least one other session; a tie is nobody's record.
 * @param {Facts} workout
 * @param {Facts[]} all
 */
function recordsOf(workout, all) {
  return workout.exercises.filter((e) => e.maxKg > 0).filter((e) => {
    const others = all.filter((w) => w !== workout).flatMap((w) => w.exercises.filter((o) => o.key === e.key && o.maxKg > 0));
    return others.length > 0 && others.every((o) => e.maxKg > o.maxKg);
  }).map((e) => ({ exercise: shorten(e.title), weightKg: Math.round(e.maxKg * 100) / 100 }));
}

const render = (line, f) => (typeof line === 'function' ? line(f) : line);

/**
 * Best unused line: highest priority, penalising a kind of joke each time the nine previous posts used it;
 * the workout id breaks ties.
 * `recent` holds the picks of the nine posts before this one, so no ten posts in a row repeat a line.
 */
function pickComment(f, recent) {
  const used = new Set(recent.map((c) => c.id));
  const kind = (c) => (['up', 'down', 'identical'].includes(c.family) ? 'compare' : c.family);
  const score = (c) => c.priority - 3 * recent.filter((r) => kind(r) === kind(c)).length;
  const rank = (c) => hash(`${f.id}:${c.id}`);
  return COMMENTS.filter((c) => !used.has(c.id) && c.when(f)).sort((a, b) => score(b) - score(a) || rank(a) - rank(b))[0];
}

/**
 * One chip about this workout when there is a fresh one, plus two of the standing complaints.
 * `offered` counts how often each complaint has appeared so far: the comeback escalates with it.
 */
function pickReplies(f, recentContext, offered) {
  const rank = (id) => hash(`${f.id}:${id}`);
  const context = CONTEXT_REPLIES.filter((r) => !recentContext.includes(r.id) && r.when(f))
    .sort((a, b) => rank(a.id) - rank(b.id))[0];
  const core = [...CORE_REPLIES]
    .sort((a, b) => offered.get(a.key) - offered.get(b.key) || rank(a.key) - rank(b.key))
    .slice(0, 2)
    .map((r) => {
      const n = offered.get(r.key);
      offered.set(r.key, n + 1);
      const level = n % r.him.length;
      return { id: `${r.key}-${level + 1}`, you: r.you, him: r.him[level] };
    });
  return { context: context?.id ?? '', replies: context ? [{ id: context.id, you: context.you, him: context.him }, ...core] : core };
}

/**
 * The newest posts, newest first. Lines are chosen oldest first over the whole window,
 * so a new workout never rewrites the posts that were already there.
 * @param {Parameters<typeof workoutFacts>[0]} input
 */
export function buildFeed(input) {
  const picked = [];
  const contexts = [];
  const offered = new Map(CORE_REPLIES.map((r) => [r.key, 0]));
  const all = workoutFacts(input);
  const complete = input.coverage?.complete === true;
  return all.map((f) => {
    const comment = pickComment(f, picked.slice(-(FEED_SIZE - 1)));
    picked.push(comment);
    const { context, replies } = pickReplies(f, contexts.slice(-(FEED_SIZE - 1)), offered);
    contexts.push(context);
    return {
      id: f.id,
      title: f.rawTitle,
      startTime: f.startTime,
      durationMin: f.dur,
      volumeKg: f.volume,
      sets: f.sets,
      exercises: f.blocks.slice(0, 3).map((e) => ({ title: e.title, sets: e.sets, thumb: e.thumb, art: e.art })),
      records: complete ? recordsOf(f, all) : [],
      moreExercises: Math.max(0, f.blocks.length - 3),
      comment: { en: render(comment.en, f), es: render(comment.es, f) },
      mood: comment.mood,
      replies,
    };
  }).reverse().slice(0, FEED_SIZE);
}

import { JOKES } from './jokes.js';

/**
 * @typedef {object} Roast
 * @property {string} id
 * @property {'en'|'es'} lang
 * @property {string} category
 * @property {string} text
 * @property {string} evidence
 * @property {{label:string, value:string}|null} metric
 * @property {'smug'|'proud'|'shocked'|'confused'|'celebrating'|'flex'|'point'} mood
 */

const RANK = { none: 0, low: 1, normal: 2 };

const PARTIAL = {
  en: ' All that, just in the workouts I read.',
  es: ' Y eso solo en los entrenos que leí.',
};

function windowPhrase(lang, days, partial) {
  if (lang === 'es') return partial ? `en los entrenos que leí de los últimos ${days} días` : `en los últimos ${days} días`;
  return partial ? `in the workouts I read from the last ${days} days` : `in the last ${days} days`;
}

/** Fills {key} and {key|one|many}. Returns null when a key has no usable value. */
function fill(template, values, format) {
  let ok = true;
  const out = template.replace(/\{(\w+)(?:\|([^|{}]*)\|([^|{}]*))?\}/g, (_, key, one, many) => {
    const v = values[key];
    if (v === undefined || v === null || (typeof v === 'number' && !Number.isFinite(v))) {
      ok = false;
      return '';
    }
    if (one !== undefined) return v === 1 ? one : many;
    return typeof v === 'number' ? format(v) : String(v);
  });
  return ok ? out : null;
}

/** @returns {Roast|null} */
function render(joke, m, lang) {
  const partial = m.coverage?.complete !== true;
  if (partial && joke.needsComplete) return null;
  if (RANK[m.confidence ?? 'none'] < RANK[joke.minConfidence] || !joke.when(m)) return null;

  const nf = new Intl.NumberFormat(lang === 'es' ? 'es-AR' : 'en-US', { maximumFractionDigits: 0 });
  const format = (n) => nf.format(n);
  const values = { ...joke.values(m, lang), window: windowPhrase(lang, m.windowDays ?? 90, partial) };
  const copy = joke[lang];
  const text = fill(copy.text, values, format);
  const evidence = fill(copy.evidence, values, format);
  if (text === null || evidence === null) return null;

  const value = values.value;
  const metric = copy.label && value !== undefined
    ? { label: copy.label, value: typeof value === 'number' ? format(value) : String(value) }
    : null;
  return {
    id: joke.id, lang, category: joke.category, mood: joke.mood,
    text: partial && !joke.claimsNothing ? text + PARTIAL[lang] : text,
    evidence, metric,
  };
}

/** Round-robin across categories, preserving priority inside each, so neighbours differ. */
function diversify(list) {
  const byCategory = new Map();
  for (const roast of list) {
    if (!byCategory.has(roast.category)) byCategory.set(roast.category, []);
    byCategory.get(roast.category).push(roast);
  }
  const queues = [...byCategory.values()];
  const out = [];
  while (out.length < list.length) {
    for (const queue of queues) if (queue.length) out.push(queue.shift());
  }
  return out;
}

/**
 * Roasts that are true for these metrics: unseen first, then priority, categories interleaved.
 * Fallbacks (which claim nothing) always sit last, so the result is never empty.
 * @param {Record<string, any>} metrics
 * @param {{lang?: 'en'|'es', seen?: string[]}} [options]
 * @returns {Roast[]}
 */
export function pickRoasts(metrics, { lang = 'en', seen = [] } = {}) {
  const language = lang === 'es' ? 'es' : 'en';
  const m = metrics ?? {};
  const seenIds = new Set(seen);
  const ranked = [...JOKES].sort((a, b) => b.priority - a.priority);
  const roasts = ranked.map((j) => render(j, m, language)).filter((r) => r !== null);

  const real = roasts.filter((r) => r.category !== 'fallback');
  const fallbacks = roasts.filter((r) => r.category === 'fallback');
  const fresh = (list) => list.filter((r) => !seenIds.has(r.id));
  const stale = (list) => list.filter((r) => seenIds.has(r.id));
  return [
    ...diversify(fresh(real)),
    ...diversify(stale(real)),
    ...fresh(fallbacks),
    ...stale(fallbacks),
  ];
}

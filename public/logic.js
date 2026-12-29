/** DOM-free decisions, kept apart so they can be unit tested. */

/** The "fresh history" banner is only true when the whole account holds one or two workouts. */
export function isSmallAccount(metrics) {
  const c = metrics?.coverage;
  const n = metrics?.workouts;
  return n >= 1 && n <= 2 && c?.totalOnAccount === n && c?.workoutsRead === n;
}

/** Seen ids for a language reload: the current joke is left out so it can come back. */
export const seenForReload = (seen, currentId) => seen.filter((id) => id !== currentId);

/** Codes without their own copy get a neutral message rather than blaming anyone. */
export const errorKey = (errors, code) => (Object.hasOwn(errors, code) ? code : 'unknown');

/** The period printed on the poster, so its numbers cannot read as lifetime totals. */
export function posterWindow(strings, metrics) {
  const template = metrics?.coverage?.complete ? strings.posterWindow : strings.posterWindowPartial;
  return template.replace('{days}', String(metrics?.windowDays ?? 90));
}

export const ART_KEYS = ['bench', 'incline', 'fly', 'curl', 'triceps', 'shoulder', 'lateral', 'row', 'pulldown', 'squat', 'legpress', 'legcurl', 'deadlift', 'calf', 'core', 'cardio', 'generic'];
export const artSrc = (key) => `/art/${ART_KEYS.includes(key) ? key : 'generic'}.webp`;

/** Only Hevy's own image host, which is also the only one the page's CSP allows. */
export const thumbSrc = (url) => (typeof url === 'string' && url.startsWith('https://pump-app.s3.eu-west-2.amazonaws.com/') ? url : null);

export const MOOD_FILE = { smug: 'smug', proud: 'proud', shocked: 'shocked', confused: 'confused', celebrating: 'celebrating', flex: 'flex', point: 'smug' };

export const locale = (lang) => (lang === 'es' ? 'es-AR' : 'en-US');
const LB = 2.2046226218;

/** A weight stored in kg, printed in the chosen unit. Pounds are rounded to one decimal. */
export function formatWeight(kg, lang, unit = 'kg', decimals = 1) {
  const value = unit === 'lb' ? kg * LB : kg;
  return `${new Intl.NumberFormat(locale(lang), { maximumFractionDigits: Math.abs(value) >= 1000 ? 0 : decimals }).format(value)} ${unit === 'lb' ? 'lb' : 'kg'}`;
}

/** Replaces the server's {kg:123} tokens. A unit written right after a token is not repeated. */
export const withUnits = (text, lang, unit) => String(text ?? '')
  .replace(/\{kg:(-?\d+(?:\.\d+)?)\}(?:\s?kg\b)?/g, (_, kg) => formatWeight(Number(kg), lang, unit));

/**
 * The older pinned lines write "6,480 kg" straight into the sentence. In pounds, those figures are converted too.
 */
export function plainWeights(text, lang, unit) {
  const value = withUnits(text, lang, unit);
  if (unit !== 'lb') return value;
  return value.replace(/(\d+(?:[.,]\d+)*)\s?kg\b/g, (_, n) => formatWeight(plainNumber(n, lang), lang, 'lb'));
}
const plainNumber = (n, lang) => Number(lang === 'es' ? n.replaceAll('.', '').replace(',', '.') : n.replaceAll(',', ''));

/** A headline figure such as {label: 'kg volume', value: '6,480'}. */
export function metricIn(metric, lang, unit) {
  if (!metric) return metric;
  const label = withUnits(metric.label, lang, unit);
  if (unit !== 'lb' || !/\bkg\b/.test(label)) return { label, value: plainWeights(metric.value, lang, unit) };
  const n = plainNumber(String(metric.value), lang);
  return { label: label.replace(/\bkg\b/, 'lb'), value: Number.isFinite(n) ? new Intl.NumberFormat(locale(lang), { maximumFractionDigits: 0 }).format(n * LB) : String(metric.value) };
}

/** hevy.com addresses workouts with its own short ids, not the API's UUIDs, so the button opens the home page. */
export const hevyWorkoutUrl = () => 'https://hevy.com/';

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

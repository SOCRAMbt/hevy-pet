/**
 * Joke library. Each `when(m)` must be true only if every claim in the copy is literally true.
 *
 * Template syntax (filled by humor.js):
 *   {key}            value from values(m); numbers are formatted per language
 *   {key|one|many}   picks a word by values(m)[key] === 1 (prints no number)
 *   {window}         "in the last 90 days", or "in the workouts I read from the last 90 days"
 *
 * `needsComplete` marks claims about absence or exact smallness: they are suppressed
 * when coverage is partial, because an unread workout could falsify them.
 */

/** @typedef {Record<string, any>} Metrics */
/** @typedef {{text:string, evidence:string, label:string}} Copy */
/**
 * @typedef {object} Joke
 * @property {string} id
 * @property {string} category
 * @property {'smug'|'proud'|'shocked'|'confused'|'celebrating'|'flex'|'point'} mood
 * @property {number} priority
 * @property {'none'|'low'|'normal'} minConfidence
 * @property {boolean} [needsComplete]
 * @property {boolean} [claimsNothing] fallback copy: no scope note, no metric
 * @property {(m:Metrics)=>boolean} when
 * @property {(m:Metrics, lang:'en'|'es')=>Record<string, any>} values `value` is the metric shown
 * @property {Copy} en
 * @property {Copy} es
 */

const num = (x) => typeof x === 'number' && Number.isFinite(x);
const atLeast = (x, min) => num(x) && x >= min;
const titled = (t) => Boolean(t) && typeof t.title === 'string' && t.title.trim() !== '';

/** Long custom titles are cut so headlines and share cards stay readable. */
export function shorten(title, max = 40) {
  const chars = Array.from(String(title).replace(/\s+/g, ' ').trim());
  return chars.length > max ? `${chars.slice(0, max - 1).join('').trimEnd()}…` : chars.join('');
}

const WEEKDAYS = {
  en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
  es: ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'],
};

const MUSCLES = {
  abdominals: ['abdominals', 'abdominales'], abductors: ['abductors', 'abductores'],
  adductors: ['adductors', 'aductores'], biceps: ['biceps', 'bíceps'], calves: ['calves', 'gemelos'],
  chest: ['chest', 'pecho'], forearms: ['forearms', 'antebrazos'], glutes: ['glutes', 'glúteos'],
  hamstrings: ['hamstrings', 'isquios'], lats: ['lats', 'dorsales'], lower_back: ['lower back', 'lumbares'],
  quadriceps: ['quads', 'cuádriceps'], shoulders: ['shoulders', 'hombros'], traps: ['traps', 'trapecios'],
  triceps: ['triceps', 'tríceps'], upper_back: ['upper back', 'espalda alta'], neck: ['neck', 'cuello'],
};

/** Named muscle groups only, biggest first. */
function muscles(m) {
  return Object.entries(m.muscleSets || {})
    .filter(([g, n]) => Object.hasOwn(MUSCLES, g) && atLeast(n, 1))
    .sort((a, b) => Number(b[1]) - Number(a[1]));
}
const muscleName = (group, lang) => MUSCLES[group][lang === 'es' ? 1 : 0];

/** False when an unnamed bucket (other, cardio, full body, unclassified) outnumbers the top named group. */
function topIsNamed(m) {
  const top = muscles(m)[0];
  if (!top) return false;
  const rest = [...Object.values(m.muscleSets), m.unclassifiedSets];
  return rest.every((n) => !num(n) || n <= Number(top[1]));
}

/** The whole account, not just the window, holds one or two workouts. */
function smallAccount(m) {
  const c = m.coverage;
  return atLeast(m.workouts, 1) && m.workouts <= 2 && c?.totalOnAccount === m.workouts && c.workoutsRead === m.workouts;
}

const count = (key) => (m) => ({ n: m[key], value: m[key] });
const of = (key, total) => (m) => ({ n: m[key], total: m[total], value: m[key] });

/** @returns {Joke} */
const joke = (id, category, mood, priority, minConfidence, when, values, en, es, extra = {}) => ({
  id, category, mood, priority, minConfidence, when, values,
  en: { text: en[0], evidence: en[1], label: en[2] },
  es: { text: es[0], evidence: es[1], label: es[2] },
  ...extra,
});

/** @type {Joke[]} */
export const JOKES = [
  // ---------------------------------------------------------------- frequency
  joke('freq-credits', 'frequency', 'flex', 70, 'low',
    (m) => atLeast(m.workouts, 2), count('workouts'),
    ['{n} workouts. I did every one of them. You were in charge of the typing.',
      '{n} workouts logged {window}.', 'workouts'],
    ['{n} entrenos. Los hice todos yo. Vos estuviste a cargo de tipear.',
      '{n} entrenos registrados {window}.', 'entrenos']),
  joke('freq-documentary', 'frequency', 'proud', 66, 'normal',
    (m) => atLeast(m.workouts, 20), count('workouts'),
    ['{n} workouts. The documentary about me writes itself. You may hold the boom mic.',
      '{n} workouts logged {window}.', 'workouts'],
    ['{n} entrenos. El documental sobre mí se escribe solo. Vos podés sostener el micrófono.',
      '{n} entrenos registrados {window}.', 'entrenos']),
  joke('freq-one', 'frequency', 'smug', 80, 'low',
    (m) => m.workouts === 1, count('workouts'),
    ['One workout. A pilot episode. I was magnificent and the network is interested.',
      'Exactly 1 workout logged {window}.', 'workouts'],
    ['Un entreno. Un episodio piloto. Estuve magnífico y el canal está interesado.',
      'Exactamente 1 entreno registrado {window}.', 'entrenos'],
    { needsComplete: true }),
  joke('freq-two', 'frequency', 'celebrating', 80, 'low',
    (m) => m.workouts === 2, count('workouts'),
    ['Two workouts. I call it my early period. Scholars will fight about it.',
      'Exactly 2 workouts logged {window}.', 'workouts'],
    ['Dos entrenos. Yo lo llamo mi primera etapa. Los expertos se van a pelear por esto.',
      'Exactamente 2 entrenos registrados {window}.', 'entrenos'],
    { needsComplete: true }),
  joke('freq-sets', 'frequency', 'flex', 55, 'low',
    (m) => atLeast(m.sets, 30), count('sets'),
    ['{n} working sets. Each one got a standing ovation. I did the standing. Also the ovation.',
      '{n} sets (warm-ups not counted) {window}.', 'sets'],
    ['{n} series efectivas. Cada una tuvo ovación de pie. El que se paró fui yo. El que ovacionó, también.',
      '{n} series (sin contar las de calentamiento) {window}.', 'series']),
  joke('freq-reps', 'frequency', 'shocked', 58, 'low',
    (m) => atLeast(m.reps, 300), count('reps'),
    ['{n} reps?! I have performed {n} reps. Somebody fan me. Not you, you have typing to do.',
      '{n} reps logged in working sets {window}.', 'reps'],
    ['¡¿{n} repeticiones?! Hice {n} repeticiones. Que alguien me abanique. Vos no, vos estás anotando.',
      '{n} repeticiones registradas en series efectivas {window}.', 'repeticiones']),

  // ---------------------------------------------------------------- repetition
  joke('rep-signature', 'repetition', 'point', 88, 'normal',
    (m) => titled(m.topExercise) && atLeast(m.topExercise.sessions, 5),
    (m) => ({ title: shorten(m.topExercise.title), n: m.topExercise.sessions, value: m.topExercise.sessions }),
    ['“{title}”, {n} times. That is no longer an exercise. That is my signature move.',
      '“{title}” appears in {n} workouts {window}.', 'sessions'],
    ['“{title}”, {n} veces. Eso ya no es un ejercicio. Es mi firma.',
      '“{title}” aparece en {n} entrenos {window}.', 'sesiones']),
  joke('rep-sequel', 'repetition', 'smug', 76, 'normal',
    (m) => titled(m.topExercise) && atLeast(m.topExercise.sessions, 3),
    (m) => ({ title: shorten(m.topExercise.title), n: m.topExercise.sessions, value: m.topExercise.sessions }),
    ['“{title}” is back for appearance number {n}. The audience demands it. The audience is me.',
      '“{title}” appears in {n} workouts {window}; no exercise with working sets appears in more.', 'sessions'],
    ['“{title}” vuelve para su función número {n}. El público la pide. El público soy yo.',
      '“{title}” aparece en {n} entrenos {window}; ningún ejercicio con series efectivas aparece en más.', 'sesiones']),
  joke('rep-loyal', 'repetition', 'proud', 82, 'normal',
    (m) => titled(m.topExercise) && atLeast(m.workouts, 6) && atLeast(m.topExercise.sessions, m.workouts * 0.6),
    (m) => ({ title: shorten(m.topExercise.title), n: m.topExercise.sessions, total: m.workouts, value: `${m.topExercise.sessions}/${m.workouts}` }),
    ['{n} of {total} workouts had “{title}” in them. It has better attendance than the lights.',
      '“{title}” appears in {n} of {total} workouts {window}.', 'attendance'],
    ['{n} de {total} entrenos tuvieron “{title}”. Tiene mejor asistencia que la luz del gimnasio.',
      '“{title}” aparece en {n} de {total} entrenos {window}.', 'asistencia']),
  joke('rep-sets', 'repetition', 'flex', 68, 'normal',
    (m) => titled(m.topExercise) && atLeast(m.topExercise.sets, 20),
    (m) => ({ title: shorten(m.topExercise.title), n: m.topExercise.sets, value: m.topExercise.sets }),
    ['{n} sets of “{title}”. I no longer rehearse it. I just arrive and people rise.',
      '{n} working sets of “{title}” {window}.', 'sets'],
    ['{n} series de “{title}”. Ya ni ensayo. Llego y la gente se levanta.',
      '{n} series efectivas de “{title}” {window}.', 'series']),

  // ---------------------------------------------------------------- logging
  joke('log-rpe', 'logging', 'smug', 60, 'low',
    (m) => atLeast(m.rpeSets, 10), count('rpeSets'),
    ['You rated the effort on {n} sets. Every rating was a review of my performance.',
      'RPE filled in on {n} sets {window}.', 'sets with RPE'],
    ['Puntuaste el esfuerzo en {n} series. Cada puntaje fue una crítica de mi actuación.',
      'RPE cargado en {n} series {window}.', 'series con RPE']),
  joke('log-notes', 'logging', 'confused', 64, 'low',
    (m) => atLeast(m.notedExercises, 3), count('notedExercises'),
    ['You left {n} exercise notes. I have checked every one for compliments. Still checking.',
      '{n} exercise entries have a note {window}.', 'notes'],
    ['Dejaste {n} notas en los ejercicios. Las revisé todas buscando elogios para mí. Sigo buscando.',
      '{n} ejercicios registrados tienen una nota {window}.', 'notas']),
  joke('log-diary', 'logging', 'proud', 63, 'low',
    (m) => atLeast(m.describedWorkouts, 3), count('describedWorkouts'),
    ['{n} workouts came with a written description. My biographer. Diligent. I approve every page without reading it.',
      '{n} workouts have a description {window}.', 'described'],
    ['{n} entrenos vinieron con descripción escrita. Mi biógrafo. Aplicado. Apruebo cada página sin leerla.',
      '{n} entrenos tienen descripción {window}.', 'con descripción']),
  joke('log-superset', 'logging', 'flex', 57, 'low',
    (m) => atLeast(m.supersetWorkouts, 2), count('supersetWorkouts'),
    ['Supersets in {n} workouts. Two exercises at once, because one could not contain me.',
      '{n} workouts include a superset {window}.', 'with supersets'],
    ['Superseries en {n} entrenos. Dos ejercicios a la vez, porque uno solo no me contenía.',
      '{n} entrenos incluyen una superserie {window}.', 'con superseries']),

  // ---------------------------------------------------------------- naming
  joke('name-default', 'naming', 'shocked', 84, 'normal',
    (m) => atLeast(m.defaultTitleCount, 3), count('defaultTitleCount'),
    ['{n} workouts still wear the factory name. I performed a masterpiece and you filed it as “Morning workout” or a cousin of it.',
      '{n} workouts kept a default title {window}.', 'default titles'],
    ['{n} entrenos siguen con el nombre de fábrica. Hice una obra maestra y la archivaste con el nombre que puso la app.',
      '{n} entrenos conservan el título por defecto {window}.', 'títulos de fábrica']),
  joke('name-all-default', 'naming', 'confused', 86, 'normal',
    (m) => atLeast(m.workouts, 5) && m.defaultTitleCount === m.workouts, of('defaultTitleCount', 'workouts'),
    ['{n} out of {total} workouts have the default name. Bold. Minimalist. Deeply disrespectful to my brand.',
      'All {total} workouts {window} kept a default title.', 'default titles'],
    ['{n} de {total} entrenos tienen el nombre por defecto. Audaz. Minimalista. Una falta de respeto a mi marca.',
      'Los {total} entrenos {window} conservan el título por defecto.', 'títulos de fábrica']),
  joke('name-favourite', 'naming', 'smug', 78, 'normal',
    (m) => titled(m.topTitle) && atLeast(m.topTitle.count, 4),
    (m) => ({ title: shorten(m.topTitle.title), n: m.topTitle.count, value: m.topTitle.count }),
    ['“{title}” ×{n}. A franchise. I demand top billing on the next one.',
      '{n} workouts are titled “{title}” {window}.', 'same title'],
    ['“{title}” ×{n}. Una saga. Exijo encabezar el afiche de la próxima.',
      '{n} entrenos se titulan “{title}” {window}.', 'mismo título']),
  joke('name-unique', 'naming', 'celebrating', 67, 'normal',
    (m) => atLeast(m.workouts, 6) && m.distinctTitles === m.workouts, of('distinctTitles', 'workouts'),
    ['{n} workouts, {n} different titles. You are running out of names for my greatness, and it shows courage.',
      'All {total} workouts {window} have a different title.', 'unique titles'],
    ['{n} entrenos, {n} títulos distintos. Te estás quedando sin nombres para mi grandeza, y seguís. Coraje.',
      'Los {total} entrenos {window} tienen títulos distintos.', 'títulos únicos']),
  joke('name-custom', 'naming', 'confused', 72, 'low',
    (m) => atLeast(m.customExercises, 1), count('customExercises'),
    ['{n} {n|exercise|exercises} of your own invention. You built {n|it|them}. I will be accepting the award.',
      '{n} custom {n|exercise|exercises} logged {window}.', 'custom'],
    ['{n} {n|ejercicio inventado|ejercicios inventados} por vos. El premio a la innovación lo paso a buscar yo.',
      '{n} {n|ejercicio personalizado registrado|ejercicios personalizados registrados} {window}.', 'propios']),

  // ---------------------------------------------------------------- consistency
  joke('con-streak', 'consistency', 'celebrating', 90, 'normal',
    (m) => atLeast(m.longestWeekStreak, 4), count('longestWeekStreak'),
    ['{n} weeks in a row. That is not a streak, that is my residency. Vegas has called.',
      'At least one workout in each of {n} consecutive weeks {window}.', 'weeks in a row'],
    ['{n} semanas seguidas. Eso no es una racha, es mi temporada en cartel. Ya me llamaron de calle Corrientes.',
      'Al menos un entreno en cada una de {n} semanas consecutivas {window}.', 'semanas seguidas']),
  joke('con-trilogy', 'consistency', 'proud', 62, 'normal',
    (m) => m.longestWeekStreak === 3 || m.longestWeekStreak === 2, count('longestWeekStreak'),
    ['A run of {n} weeks. Critics call it my finest arc. I am the critics.',
      'At least one workout in each of {n} consecutive weeks {window}.', 'weeks in a row'],
    ['Una seguidilla de {n} semanas. La crítica dice que es mi mejor arco. La crítica soy yo.',
      'Al menos un entreno en cada una de {n} semanas consecutivas {window}.', 'semanas seguidas']),
  joke('con-weeks', 'consistency', 'flex', 65, 'normal',
    (m) => atLeast(m.weeksActive, 6), count('weeksActive'),
    ['I showed up in {n} different weeks. You also happened to be there. What a coincidence.',
      'Workouts logged in {n} separate weeks {window}.', 'active weeks'],
    ['Aparecí en {n} semanas distintas. Vos justo también estabas. Qué coincidencia.',
      'Hay entrenos en {n} semanas distintas {window}.', 'semanas activas']),

  // ---------------------------------------------------------------- variety
  joke('var-repertoire', 'variety', 'proud', 74, 'normal',
    (m) => atLeast(m.allDistinctExercises, 25), count('allDistinctExercises'),
    ['{n} different exercises. I play every role in this production, and I am superb in all of them.',
      '{n} distinct exercises logged {window}.', 'exercises'],
    ['{n} ejercicios distintos. Hago todos los papeles de la obra y en todos estoy bárbaro.',
      '{n} ejercicios distintos registrados {window}.', 'ejercicios']),
  joke('var-setlist', 'variety', 'smug', 69, 'normal',
    // "On repeat" holds only if no exercise appeared in a single workout.
    (m) => atLeast(m.workouts, 6) && atLeast(m.allDistinctExercises, 1) && m.allDistinctExercises <= 8
      && m.onceOnlyExercises === 0,
    count('allDistinctExercises'),
    ['{n} {n|exercise|exercises}, played on repeat. Legends do not take requests.',
      'Only {n} distinct {n|exercise|exercises} {window}, {n|in|each in} 2 or more workouts.', 'exercises'],
    ['{n} {n|ejercicio|ejercicios} en repetición. Las leyendas no aceptan pedidos del público.',
      'Solo {n} {n|ejercicio distinto, en 2 entrenos o más|ejercicios distintos, cada uno en 2 entrenos o más} {window}.', 'ejercicios'],
    { needsComplete: true }),
  joke('var-cameo', 'variety', 'confused', 79, 'normal',
    (m) => atLeast(m.workouts, 3) && atLeast(m.onceOnlyExercises, 5), count('onceOnlyExercises'),
    ['{n} exercises got exactly one appearance. Cameos. I met them, I signed nothing, I left.',
      '{n} exercises appear in only one workout {window}.', 'one-time cameos'],
    ['{n} ejercicios aparecieron una sola vez. Cameos. Los saludé, no firmé nada y me fui.',
      '{n} ejercicios aparecen en un solo entreno {window}.', 'cameos']),
  joke('var-muscle', 'variety', 'flex', 61, 'normal',
    (m) => topIsNamed(m) && Number(muscles(m)[0][1]) >= 15,
    (m, lang) => ({ group: muscleName(muscles(m)[0][0], lang), n: muscles(m)[0][1], value: muscles(m)[0][1] }),
    ['{n} sets for {group}. Finally, a subject worthy of a close-up: me, working on {group}.',
      '{n} working sets with {group} as primary muscle {window}; no group has more.', 'sets'],
    ['{n} series de {group}. Por fin un tema digno de un primer plano: yo, trabajando {group}.',
      '{n} series efectivas con {group} como músculo principal {window}; ningún grupo tiene más.', 'series']),
  joke('var-tour', 'variety', 'celebrating', 59, 'normal',
    (m) => topIsNamed(m) && muscles(m).length >= 10,
    (m) => ({ n: muscles(m).length, value: muscles(m).length }),
    ['{n} muscle groups on the programme. A world tour. Every one of them got my autograph.',
      'Working sets cover {n} primary muscle groups {window}.', 'muscle groups'],
    ['{n} grupos musculares en cartelera. Una gira mundial. A todos les firmé un autógrafo.',
      'Las series efectivas cubren {n} grupos musculares principales {window}.', 'grupos']),

  // ---------------------------------------------------------------- duration
  joke('dur-epic', 'duration', 'shocked', 77, 'low',
    // A dropped over-6-hour session would make "longest" false.
    (m) => atLeast(m.longestDurationMin, 100) && !atLeast(m.longSessionsDropped, 1),
    (m) => ({ n: Math.round(m.longestDurationMin), value: `${Math.round(m.longestDurationMin)} min` }),
    ['{n} minutes in one session. That is a feature film, and I was in every scene.',
      'Longest timed workout (5 min to 6 h) {window}: {n} min.', 'longest'],
    ['{n} minutos en una sola sesión. Eso es un largometraje, y salgo en todas las escenas.',
      'El entreno cronometrado más largo (de 5 min a 6 h) {window} duró {n} min.', 'récord']),
  joke('dur-trailer', 'duration', 'point', 73, 'normal',
    (m) => atLeast(m.durationSamples, 3) && num(m.medianDurationMin) && m.medianDurationMin <= 40
      && !atLeast(m.longestDurationMin, 100) && !atLeast(m.longSessionsDropped, 1),
    (m) => ({ n: Math.round(m.medianDurationMin), value: `${Math.round(m.medianDurationMin)} min` }),
    ['{n} minutes, typically. In, devastating, out. I do not do extended cuts.',
      'Median timed workout: {n} min {window}.', 'median'],
    ['{n} minutos, en general. Entro, deslumbro, me voy. No hago versión extendida.',
      'La duración mediana de los entrenos cronometrados es {n} min {window}.', 'mediana']),

  // ---------------------------------------------------------------- timing
  joke('time-weekday', 'timing', 'point', 75, 'normal',
    (m) => Boolean(m.topWeekday) && atLeast(m.topWeekday.count, 4) && atLeast(m.workouts, 6)
      && m.topWeekday.count / m.workouts >= 0.3 && WEEKDAYS.en[m.topWeekday.day] !== undefined,
    (m, lang) => ({ day: WEEKDAYS[lang][m.topWeekday.day], n: m.topWeekday.count, value: m.topWeekday.count }),
    ['{n} workouts on a {day}. I have trademarked the day. Please stop using it without me.',
      '{n} workouts started on a {day} {window}; no weekday has more.', 'on that day'],
    ['{n} entrenos un {day}. Registré el día a mi nombre. No lo uses sin mí.',
      '{n} entrenos empezaron un {day} {window}; ningún día de la semana tiene más.', 'ese día']),
  joke('time-dawn', 'timing', 'proud', 81, 'low',
    (m) => atLeast(m.earlyCount, 3), count('earlyCount'),
    ['{n} workouts that started before 7 a.m. I was already posing. Take it up with the clock.',
      '{n} workouts started before 07:00 {window}.', 'before 7'],
    ['{n} entrenos empezaron antes de las 7. A esa hora yo ya estaba posando. Quejas, al reloj.',
      '{n} entrenos empezaron antes de las 07:00 {window}.', 'antes de las 7']),
  joke('time-night', 'timing', 'smug', 81, 'low',
    (m) => atLeast(m.lateCount, 3), count('lateCount'),
    ['{n} workouts starting at 10 p.m. or later. The night shift. I wear sunglasses to it anyway.',
      '{n} workouts started at 22:00 or later {window}.', 'late starts'],
    ['{n} entrenos arrancando a las 22 o más tarde. El turno noche. Igual voy con anteojos de sol.',
      '{n} entrenos empezaron a las 22:00 o más tarde {window}.', 'nocturnos']),

  // ---------------------------------------------------------------- set types
  joke('set-warmups', 'sets', 'smug', 71, 'low',
    (m) => atLeast(m.warmupSets, 10), count('warmupSets'),
    ['{n} warm-up sets. My opening act has its own opening act.',
      '{n} sets tagged as warm-up {window}.', 'warm-ups'],
    ['{n} series de calentamiento. Mi telonero tiene telonero.',
      '{n} series marcadas como calentamiento {window}.', 'calentamiento']),
  joke('set-no-warmups', 'sets', 'shocked', 74, 'normal',
    (m) => m.warmupSets === 0 && atLeast(m.workouts, 5) && atLeast(m.sets, 30), of('warmupSets', 'workouts'),
    ['Zero sets tagged warm-up in {total} workouts. Either you skip the tag or my presence heats the room. It is the second one.',
      '0 sets tagged as warm-up across {total} workouts {window}.', 'warm-up tags'],
    ['Cero series marcadas como calentamiento en {total} entrenos. O no usás la etiqueta o mi presencia calienta la sala. Es la segunda.',
      '0 series marcadas como calentamiento en {total} entrenos {window}.', 'etiquetadas'],
    { needsComplete: true }),
  joke('set-failure', 'sets', 'shocked', 83, 'low',
    (m) => atLeast(m.failureSets, 1), count('failureSets'),
    ['{n} {n|set|sets} logged as “failure”. I reject the term. Those were dramatic endings, and I bowed.',
      '{n} {n|set|sets} tagged failure {window}.', 'to failure'],
    ['{n} {n|serie anotada|series anotadas} como “fallo”. Rechazo el término. Fueron finales dramáticos, y saludé al público.',
      '{n} {n|serie marcada|series marcadas} al fallo {window}.', 'al fallo']),
  joke('set-drop', 'sets', 'celebrating', 66, 'low',
    (m) => atLeast(m.dropSets, 1), count('dropSets'),
    ['{n} drop {n|set|sets}. Like dropping the mic, except I pick up a smaller mic and keep going.',
      '{n} {n|set|sets} tagged as drop set {window}.', 'drop sets'],
    ['{n} {n|drop set|drop sets}. Como soltar el micrófono, pero agarro uno más chico y sigo.',
      '{n} {n|serie marcada|series marcadas} como drop set {window}.', 'drop sets']),

  // ---------------------------------------------------------------- volume
  joke('vol-moved', 'volume', 'flex', 85, 'low',
    (m) => atLeast(m.volumeKg, 1000),
    (m) => ({ n: Math.round(m.volumeKg), value: Math.round(m.volumeKg) }),
    ['{n} kg moved in working sets. I moved it. You supervised from very close, using your hands.',
      '{n} kg of volume in working sets (load × reps, assisted exercises excluded) {window}.', 'kg volume'],
    ['{n} kg movidos en series efectivas. Los moví yo. Vos supervisaste de muy cerca, usando las manos.',
      '{n} kg de volumen en series efectivas (carga × repeticiones, sin ejercicios asistidos) {window}.', 'kg de volumen']),
  joke('vol-tonnes', 'volume', 'celebrating', 87, 'normal',
    (m) => atLeast(m.volumeKg, 20000),
    (m) => ({ n: Math.floor(m.volumeKg / 1000) * 1000, value: Math.floor(m.volumeKg / 1000) * 1000 }),
    ['At least {n} kg in working sets. I am available for construction work, but only the photogenic kind.',
      'At least {n} kg of volume in working sets {window}.', 'kg volume'],
    ['Al menos {n} kg en series efectivas. Acepto trabajos en obras, pero solo los fotogénicos.',
      'Al menos {n} kg de volumen en series efectivas {window}.', 'kg de volumen']),

  // ---------------------------------------------------------------- new / quiet / empty
  joke('new-origin', 'onboarding', 'point', 92, 'low',
    smallAccount, count('workouts'),
    ['{n} {n|workout|workouts} so far. An origin story. Remember where you were when I began.',
      '{n} {n|workout|workouts} logged {window}.', 'workouts'],
    ['{n} {n|entreno|entrenos} hasta ahora. Una historia de origen. Acordate dónde estabas cuando empecé.',
      '{n} {n|entreno registrado|entrenos registrados} {window}.', 'entrenos'],
    { needsComplete: true }),
  joke('empty-account', 'onboarding', 'confused', 100, 'none',
    (m) => m.state === 'empty' && m.workouts === 0, () => ({ value: 0 }),
    ['No workouts yet. So I remain undefeated. Frame this moment.',
      'This account has no workouts.', 'workouts'],
    ['Todavía no hay entrenos. O sea que sigo invicto. Enmarcá este momento.',
      'Esta cuenta no tiene entrenos.', 'entrenos'],
    { needsComplete: true }),
  joke('quiet-window', 'onboarding', 'smug', 95, 'none',
    (m) => m.state !== 'empty' && m.workouts === 0, () => ({ value: 0 }),
    ['Nothing on the recent reel. I am between projects. Very selective right now.',
      'No workouts logged {window}.', 'recent workouts'],
    ['No hay material reciente. Estoy entre proyectos. Muy selectivo últimamente.',
      'No hay entrenos registrados {window}.', 'entrenos recientes'],
    { needsComplete: true }),

  // ---------------------------------------------------------------- fallbacks: claim nothing
  joke('fb-pencil', 'fallback', 'smug', 5, 'none',
    () => true, () => ({}),
    ['Every great workout needs two things: me, and someone to write it down.',
      'No statistic behind this one. Pure self-regard.', ''],
    ['Todo gran entreno necesita dos cosas: yo, y alguien que lo anote.',
      'Sin estadística detrás. Puro amor propio.', ''],
    { claimsNothing: true }),
  joke('fb-mirror', 'fallback', 'flex', 4, 'none',
    () => true, () => ({}),
    ['I would share the credit, but I looked at it and it suits me.',
      'No statistic behind this one. Pure self-regard.', ''],
    ['Compartiría el mérito, pero me lo probé y me queda pintado.',
      'Sin estadística detrás. Puro amor propio.', ''],
    { claimsNothing: true }),
];

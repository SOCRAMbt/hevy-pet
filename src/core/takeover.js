// The takeover: exercise art, his weekly chart and the Gorilla Report. Pure and deterministic.
// Weights travel as {kg:123} tokens so the interface can show them in kg or lb.
import { DEFAULT_TITLE, WINDOW_DAYS, formatterFor, localParts, text } from './analyze.js';
import { hash, workoutFacts } from './feed.js';
import { shorten } from './jokes.js';

const IMAGE_HOST = 'pump-app.s3.eu-west-2.amazonaws.com';

/** The template thumbnail, only when the page is allowed to load it (same host as the CSP). */
export function thumbUrl(value) {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    const safe = url.protocol === 'https:' && url.hostname === IMAGE_HOST && !url.port && !url.username && !url.password;
    return safe ? url.href : null;
  } catch {
    return null;
  }
}

export const ART_KEYS = ['bench', 'incline', 'fly', 'curl', 'triceps', 'shoulder', 'lateral', 'row', 'pulldown', 'squat',
  'legpress', 'legcurl', 'deadlift', 'calf', 'core', 'cardio', 'generic'];

// First match wins, so the specific movement comes before the word it shares with another. Titles are matched
// without accents.
const ART_RULES = /** @type {[string, RegExp][]} */ ([
  ['cardio', /treadmill|cinta|rowing machine|maquina de remo|bike|bicicleta|cycling|elliptical|eliptic|stair|escalador|running|correr|walking|caminata/],
  ['calf', /calf|calves|gemelo|pantorrilla|talon/],
  ['legcurl', /leg curl|hamstring|femoral|curl de pierna|nordic|nordico/],
  ['legpress', /leg press|prensa|leg extension|extension de (pierna|cuadricep)/],
  ['core', /plank|plancha|crunch|abdominal|sit ?up|leg raise|knee raise|elevacion(es)? de (pierna|rodilla)|russian twist|ab wheel|rueda abdominal/],
  ['deadlift', /deadlift|peso muerto/],
  ['squat', /squat|sentadilla|lunge|zancada|estocada/],
  ['triceps', /tricep|skull ?crusher|press frances|pushdown|\bdips?\b|fondos/],
  ['curl', /curl/],
  ['shoulder', /reverse fly|rear delt|face pull|pajaro|apertura(s)? (invertida|posterior)/],
  ['lateral', /lateral raise|elevacion(es)? lateral/],
  ['shoulder', /shoulder|hombro|overhead press|military|militar|arnold|front raise|elevacion(es)? frontal|upright row|remo al menton|shrug|encogimiento/],
  ['incline', /incline|inclinad/],
  ['fly', /\bfly\b|flye|apertura|crossover|cruce|pec deck|contractora/],
  ['pulldown', /pull ?down|jalon|pull ?up|chin ?up|dominada|pullover/],
  ['row', /\brow\b|\brows\b|remo/],
  ['bench', /bench|banca|chest press|press de pecho|push ?up|flexiones|lagartija/],
]);

const MUSCLE_ART = {
  abdominals: 'core', shoulders: 'shoulder', biceps: 'curl', triceps: 'triceps', forearms: 'curl', quadriceps: 'squat',
  hamstrings: 'legcurl', calves: 'calf', glutes: 'squat', abductors: 'legpress', adductors: 'legpress', lats: 'pulldown',
  upper_back: 'row', traps: 'shoulder', lower_back: 'deadlift', chest: 'bench', cardio: 'cardio',
};

export function artKey(title, muscle) {
  const plain = String(title ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
  return ART_RULES.find(([, pattern]) => pattern.test(plain))?.[0]
    ?? (Object.hasOwn(MUSCLE_ART, muscle) ? MUSCLE_ART[muscle] : 'generic');
}

/** User text inside a line must not be read as a weight token. */
const safe = (value) => shorten(value).replaceAll('{', '(').replaceAll('}', ')');
const kg = (value) => `{kg:${value}}`;
const both = (en, es = en) => ({ en, es });
const fmtNumber = (value) => ({ en: value.toLocaleString('en-US'), es: value.toLocaleString('es-AR') });
const total = (list, key) => list.reduce((sum, item) => sum + (item[key] ?? 0), 0);

// Each variant is used at most once, so a chart never says the same thing twice.
const EMPTY_WEEK = [
  both('Zero posts. The fans held a candlelight vigil. It was one candle.', 'Cero posteos. Los fans hicieron una vigilia. Era una vela.'),
  both('No bar here. My lawyers call it a "creative hiatus".', 'Acá no hay barra. Mis abogados le dicen "pausa creativa".'),
  both('Blank week. I was in talks with a streaming service. They hung up.', 'Semana en blanco. Estaba negociando con una plataforma. Me cortaron.'),
];

/** The one entry that beats every other on `key`, or null. */
function strictTop(list, key) {
  const [first, second] = [...list].sort((a, b) => b[key] - a[key]);
  return second && first[key] > second[key] ? first : null;
}

function annotate(weeks, allTimed) {
  const active = weeks.filter((w) => w.workouts);
  const enough = active.length >= 3;
  const mostSets = enough ? strictTop(active, 'sets') : null;
  const mostVolume = enough ? strictTop(active.map((w) => ({ week: w, v: w.volumeKg ?? 0 })), 'v')?.week : null;
  const longest = enough && allTimed ? strictTop(active, 'durationMin') : null;
  const used = new Set();
  let empty = 0;
  const once = (id, note) => (used.has(id) ? null : (used.add(id), note));

  return weeks.map((w, i) => {
    let note = null;
    let noteFor;
    if (i === weeks.length - 1) {
      note = both('This week is still airing. No spoilers.', 'Esta semana sigue al aire. Sin spoilers.');
    } else if (!w.workouts) {
      note = EMPTY_WEEK[empty++] ?? null;
    } else if (w === mostSets) {
      noteFor = 'sets';
      note = both(`My most sets on this chart: ${w.sets}. Please frame this bar.`,
        `Mi récord de series en este gráfico: ${w.sets}. Enmarquen esta barra.`);
    } else if (w === mostVolume) {
      noteFor = 'volumeKg';
      note = both(`${kg(w.volumeKg)}. Tallest volume bar. I climbed it to see my fans. Both of them.`,
        `${kg(w.volumeKg)}. La barra de volumen más alta. Me subí para ver a mis fans. A los dos.`);
    } else if (w === longest) {
      noteFor = 'durationMin';
      note = both(`${w.durationMin} minutes, the longest week here. The extended cut nobody asked for.`,
        `${w.durationMin} minutos, la semana más larga acá. La versión extendida que nadie pidió.`);
    } else if (w === active[0]) {
      note = once('origin', both('First bar with a post. My humble origin story. I had nothing but your workouts.',
        'Primera barra con posteos. Mis humildes comienzos. No tenía nada, solo tus entrenos.'));
    } else if (weeks[i - 1]?.workouts && weeks[i - 1].sets === w.sets && w.sets) {
      const one = w.sets === 1;
      note = once('copy', both(`${w.sets} ${one ? 'set' : 'sets'}, same as the week before. I copy my own homework.`,
        `${w.sets} ${one ? 'serie' : 'series'}, igual que la semana anterior. Me copio de mi propia tarea.`));
    }
    return noteFor ? { ...w, note, noteFor } : { ...w, note };
  });
}

/**
 * Monday weeks that fit whole in the window (plus the running one), oldest first. An older partial week would
 * understate its totals, and unread history would falsify them, so neither is charted.
 * @param {Parameters<typeof workoutFacts>[0]} input
 */
export function buildWeeks(input) {
  if (input.coverage?.complete !== true) return [];
  const list = workoutFacts(input);
  if (!list.length) return [];
  const today = localParts(formatterFor(input.timeZone), new Date(input.now ?? Date.now()).getTime()).day;
  const weekOf = (day) => Math.floor((day + 3) / 7); // 1970-01-01 was a Thursday
  const first = Math.ceil((today - (WINDOW_DAYS - 1) + 3) / 7);
  const weeks = [];
  for (let week = first; week <= weekOf(today); week++) {
    const mine = list.filter((w) => weekOf(w.day) === week);
    weeks.push({
      start: new Date((week * 7 - 3) * 86400000).toISOString().slice(0, 10),
      workouts: mine.length,
      durationMin: mine.every((w) => w.dur !== null) ? total(mine, 'dur') : null,
      volumeKg: mine.some((w) => w.volume !== null) ? total(mine, 'volume') : null,
      sets: total(mine, 'sets'),
    });
  }
  return annotate(weeks, list.every((w) => w.dur !== null));
}

/** @param {{ muscleSets: Record<string, number>, coverage: {complete: boolean} }} metrics */
export function buildMuscles({ muscleSets, coverage }) {
  if (!coverage.complete) return [];
  return Object.entries(muscleSets).map(([group, sets]) => ({ group, sets }))
    .sort((a, b) => b.sets - a.sets || a.group.localeCompare(b.group));
}

const WEEKDAYS = [
  both('Sundays', 'Domingos'), both('Mondays', 'Lunes'), both('Tuesdays', 'Martes'), both('Wednesdays', 'Miércoles'),
  both('Thursdays', 'Jueves'), both('Fridays', 'Viernes'), both('Saturdays', 'Sábados'),
];

const card = (id, mood, big, label, line) => ({ id, mood, big, label, line });

/** Stable until the newest workout changes, so the report is worth reopening after training. */
const pick = (seed, id, lines) => lines[hash(`${seed}:${id}`) % lines.length];

function heist(list, n, seed) {
  const minutes = total(list, 'dur');
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const time = h ? `${h} h ${m} min` : `${m} min`;
  const line = list.every((w) => w.dur !== null)
    ? pick(seed, 'heist', [
      both(`${time} of training, and I was sitting down for every second of it.`,
        `${time} de entreno, y yo estuve sentado cada segundo.`),
      both(`${time} of your life, now part of my legacy. Lovely doing business.`,
        `${time} de tu vida, ahora parte de mi legado. Un placer hacer negocios.`),
      both(`${time} of footage. In the director's cut it is all reaction shots of me.`,
        `${time} de material. En la versión del director son todas caras mías.`),
    ])
    : pick(seed, 'heist', [
      both('You did the work. I did the paperwork.', 'Vos hiciste el esfuerzo. Yo hice los trámites.'),
      both('Possession is nine tenths of the law. I possess the post.', 'La posesión vale más que el título. El posteo lo tengo yo.'),
    ]);
  return card('heist', 'smug', both(String(n)), both('workouts now under my name', 'entrenos ahora a mi nombre'), line);
}

function haul(metrics, seed) {
  if (metrics.volumeKg !== null) {
    return card('haul', 'flex', both(kg(metrics.volumeKg)), both('lifted. Legally, by me.', 'levantados. Legalmente, por mí.'),
      pick(seed, 'haul', [
        both('My part was holding the phone. Have you SEEN how heavy phones are getting?',
          'Mi parte fue sostener el teléfono. ¿VISTE lo pesados que vienen los teléfonos?'),
        both('I supervised every kilo from a safe distance: the future.', 'Supervisé cada kilo desde una distancia prudente: el futuro.'),
        both('Please address all applause to the account holder. Hi.', 'Todos los aplausos al titular de la cuenta. Hola.'),
      ]));
  }
  const label = metrics.sets === 1 ? both('set, filed under my name', 'serie, archivada a mi nombre')
    : both('sets, all filed under my name', 'series, todas archivadas a mi nombre');
  return card('sets', 'proud', fmtNumber(metrics.sets), label,
    both('I counted them on my fingers. Then my toes. Then I just read your log.',
      'Las conté con los dedos de las manos. Después con los de los pies. Después leí tu registro.'));
}

function obsession(metrics, seed) {
  const { title, sessions } = metrics.topExercise;
  const n = metrics.workouts;
  if (sessions >= 2) {
    const label = sessions === n
      ? both(`in all ${n} workouts. All. Of. Them.`, `en los ${n} entrenos. En. Todos.`)
      : both(`showed up in ${sessions} of ${n} workouts`, `apareció en ${sessions} de ${n} entrenos`);
    return card('obsession', 'shocked', both(safe(title)), label,
      pick(seed, 'obsession', [
        both('It\'s my signature move now. You just hold the pen.', 'Ya es mi firma. Vos solo me sostenés la lapicera.'),
        both('We have been seen together too often to deny it.', 'Ya nos vieron juntos demasiadas veces para negarlo.'),
        both('I am launching a fragrance with the same name.', 'Voy a lanzar un perfume con el mismo nombre.'),
      ]));
  }
  return card('variety', 'confused', fmtNumber(metrics.distinctExercises), both('different exercises', 'ejercicios distintos'),
    both('Fear of commitment? No. A diversified portfolio.', '¿Miedo al compromiso? No. Cartera diversificada.'));
}

function schedule(list) {
  const counts = WEEKDAYS.map((name, day) => ({ name, n: list.filter((w) => (w.day + 4) % 7 === day).length }));
  const top = strictTop(counts, 'n');
  if (top && top.n >= 2) {
    return card('weekday', 'proud', top.name, both(`${top.n} of ${list.length} workouts`, `${top.n} de ${list.length} entrenos`),
      both('My official day. Block your calendar. I wrote it on a banana.',
        'Mi día oficial. Anotalo en la agenda. Yo ya lo anoté en una banana.'));
  }
  const latest = list.reduce((a, b) => (b.clock > a.clock ? b : a));
  return card('clock', 'confused', both(latest.clock), both('my latest start by the clock', 'mi arranque más tarde según el reloj'),
    both('I call this primetime. I call everything I do primetime.',
      'Yo a esto le digo horario estelar. A todo lo que hago le digo horario estelar.'));
}

function brand(list, metrics) {
  const n = list.filter((w) => DEFAULT_TITLE.test(w.rawTitle)).length;
  if (n >= 2) {
    return card('title', 'celebrating', both(String(n)), both('workouts still wearing the automatic title', 'entrenos con el título automático'),
      both('Artists call that “Untitled”. I call it a collection and I\'m asking millions.',
        'Los artistas le dicen “Sin título”. Yo le digo colección y pido millones.'));
  }
  const titles = new Map();
  for (const w of list) {
    const key = text(w.rawTitle).toLowerCase();
    if (!key || w.defaultTitle) continue;
    titles.set(key, { title: w.rawTitle, n: (titles.get(key)?.n ?? 0) + 1 });
  }
  const top = [...titles.values()].sort((a, b) => b.n - a.n)[0];
  if (top?.n >= 2) {
    return card('title', 'smug', both(`“${safe(top.title)}”`), both(`${top.n} posts with this exact title`, `${top.n} posteos con este mismo título`),
      both('Critics call it repetitive. Critics have been blocked.', 'Los críticos dicen que es repetitivo. Críticos bloqueados.'));
  }
  if (metrics.longestWeekStreak >= 2) {
    return card('streak', 'celebrating', both(String(metrics.longestWeekStreak)), both('weeks in a row with a post', 'semanas seguidas con posteo'),
      both('My publicist calls it consistency. My publicist is also me.', 'Mi representante le dice constancia. Mi representante también soy yo.'));
  }
  return card('speech', 'proud', both(String(metrics.workouts)), both('limited editions released', 'ediciones limitadas publicadas'),
    both('I\'d like to thank my talent, my vision, and whoever keeps logging these.',
      'Quiero agradecer a mi talento, a mi visión y a quien sea que me carga estos entrenos.'));
}

/**
 * Five story cards about the window, or none when there is too little to say truthfully.
 * @param {Parameters<typeof workoutFacts>[0]} input
 * @param {ReturnType<typeof import('./analyze.js').analyze>} metrics of the same input
 */
export function buildReport(input, metrics) {
  if (!metrics.coverage.complete || metrics.workouts < 3 || !metrics.topExercise) return [];
  const list = workoutFacts(input);
  const seed = list[list.length - 1]?.id ?? '';
  return [heist(list, metrics.workouts, seed), haul(metrics, seed), obsession(metrics, seed), schedule(list), brand(list, metrics)];
}

/** A line about the whole account, from Hevy's own workout count. @param {{ coverage: {totalOnAccount: number|null} }} metrics */
export function buildAllTimeLine({ coverage }) {
  const n = coverage.totalOnAccount;
  if (n === null || !(n >= 100)) return null;
  const f = fmtNumber(n);
  return both(`${f.en} workouts on this account. I watched exactly one. I'm claiming all ${f.en}.`,
    `${f.es} entrenos en esta cuenta. Miré uno solo. Me adjudico los ${f.es}.`);
}

/**
 * The final card: what each side keeps. Real counts of the window, or null when they could be wrong.
 * @param {ReturnType<typeof import('./analyze.js').analyze>} metrics
 */
export function buildCustody({ coverage, workouts: n, sets, volumeKg }) {
  if (!coverage.complete || n < 2) return null;
  return {
    workouts: n,
    sets,
    volumeKg,
    title: both('CUSTODY AGREEMENT', 'ACUERDO DE CUSTODIA'),
    clauses: [
      both(`You keep: the ${n} workouts. He keeps: the credit for all ${n}.`,
        `Vos te quedás con los ${n} entrenos. Él se queda con el crédito de los ${n}.`),
      both('Visitation: you may look at your own profile.', 'Régimen de visitas: podés mirar tu propio perfil.'),
    ],
    sign: both('Sign', 'Firmar'),
    signed: both('Thanks. I didn\'t read it either.', 'Gracias. Yo tampoco lo leí.'),
  };
}

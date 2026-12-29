// The 404 toy: poke him and he takes the address. Everything is local; nothing is sent anywhere.
const TEXT = {
  en: {
    pageTitle: 'HEVY PET — Nothing here',
    awayTitle: 'He is still here.',
    title: 'Nothing here. He is claiming it anyway.',
    hint: 'Tap him. See what happens to your address.',
    poke: 'Poke him: he takes the address',
    who: 'The gorilla',
    when: 'Just now',
    postTitle: 'Workout not found',
    duration: 'Duration',
    sets: 'Sets',
    taken: 'Addresses taken',
    address: 'The page you asked for',
    stamp: 'HIS NOW',
    home: 'Back to start',
    back: 'Go back',
    reclaim: 'Take it back',
    legal: 'Independent project. Not affiliated with Hevy.',
    mine: 'MINE',
    start: 'I looked everywhere. Under the bench too. It is mine now.',
    returned: 'Fine. Have it. I am only looking at it.',
    lines: [
      'Thank you. I have put my name on your address.',
      'Again? It was already mine. Now it is very mine.',
      'You keep tapping. I keep owning. Good system.',
      'This is the most this page has ever been visited.',
      'I am not moving. “Back to start” is right there.',
    ],
  },
  es: {
    pageTitle: 'HEVY PET — Acá no hay nada',
    awayTitle: 'Él sigue acá.',
    title: 'Acá no hay nada. Él la reclama igual.',
    hint: 'Tocalo. Mirá qué le pasa a tu dirección.',
    poke: 'Tocalo: se queda con la dirección',
    who: 'El gorila',
    when: 'Recién',
    postTitle: 'Entrenamiento no encontrado',
    duration: 'Duración',
    sets: 'Series',
    taken: 'Direcciones tomadas',
    address: 'La página que pediste',
    stamp: 'ES DE ÉL',
    home: 'Volver al inicio',
    back: 'Volver atrás',
    reclaim: 'Recuperarla',
    legal: 'Proyecto independiente. Sin afiliación con Hevy.',
    mine: 'MÍO',
    start: 'Busqué por todos lados. Abajo del banco también. Ahora es mía.',
    returned: 'Bueno, tomá. Yo solo la miro.',
    lines: [
      'Gracias. Le puse mi nombre a tu dirección.',
      '¿Otra vez? Ya era mía. Ahora es muy mía.',
      'Vos seguís tocando. Yo sigo siendo el dueño. Buen sistema.',
      'Nunca visitaron tanto esta página.',
      'No me muevo. “Volver al inicio” está ahí.',
    ],
  },
};

const PREFIX = '/mine';
const KEY = 'hevypet.lang';
const $ = (id) => document.getElementById(id);
const art = /** @type {HTMLImageElement} */ ($('nf-art'));
const post = $('nf-post');
const still = window.matchMedia('(prefers-reduced-motion: reduce)');

function stored() {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

let lang = stored() || (navigator.language?.startsWith('es') ? 'es' : 'en');
if (lang !== 'es') lang = 'en';
let count = 0;
let taken = false;
let line = (t) => t.start;

// A reload after he took it must not stack the prefix.
const rest = location.search + location.hash;
const path = location.pathname.startsWith(`${PREFIX}/`) ? location.pathname.slice(PREFIX.length) : location.pathname;

function readable(value) {
  let text = value;
  try {
    text = decodeURIComponent(value);
  } catch {
    // A broken escape is shown as typed.
  }
  return text.length > 80 ? `${text.slice(0, 79)}…` : text;
}

function render() {
  const t = TEXT[lang];
  const other = lang === 'es' ? 'en' : 'es';
  document.documentElement.lang = lang;
  document.title = t.pageTitle;
  for (const node of /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll('[data-t]'))) node.textContent = t[node.dataset.t];
  $('nf-gorilla').setAttribute('aria-label', t.poke);
  $('nf-line').textContent = line(t);
  $('nf-count').textContent = String(count);
  $('nf-old').textContent = readable(path);
  $('nf-old').hidden = !taken;
  $('nf-path').textContent = readable(taken ? PREFIX + path : path);
  post.classList.toggle('nf-taken', taken);
  $('nf-reclaim').hidden = !taken;
  $('nf-other').textContent = TEXT[other].title;
  $('nf-other').lang = other;
  $('nf-lang').textContent = other === 'es' ? 'Español' : 'English';
  $('nf-lang').lang = other;
}

// The address bar really changes. The full origin keeps paths that start with "//" on this site.
function setAddress(value) {
  history.replaceState(history.state, '', location.origin + value + rest);
}

function burst() {
  if (still.matches) return;
  const box = $('nf-pops');
  const reach = box.clientWidth * 0.5;
  for (let i = 0; i < 6; i++) {
    const pop = document.createElement('span');
    const angle = (Math.PI * 2 * i) / 6 + Math.random() * 0.6;
    pop.className = 'nf-pop';
    pop.textContent = TEXT[lang].mine;
    pop.style.setProperty('--x', `${Math.cos(angle) * reach}px`);
    pop.style.setProperty('--y', `${Math.sin(angle) * reach}px`);
    pop.style.setProperty('--r', `${Math.round(Math.random() * 60 - 30)}deg`);
    pop.addEventListener('animationend', () => pop.remove());
    box.append(pop);
  }
  art.classList.remove('nf-squash');
  void art.offsetWidth; // restart the squash on quick taps
  art.classList.add('nf-squash');
}

function poke() {
  const step = count;
  count += 1;
  taken = true;
  line = (t) => t.lines[Math.min(step, t.lines.length - 1)];
  setAddress(PREFIX + path);
  post.classList.remove('nf-taken');
  void post.offsetWidth; // so the stamp lands again
  burst();
  render();
}

function reclaim() {
  taken = false;
  line = (t) => t.returned;
  setAddress(path);
  render();
  $('nf-gorilla').focus();
}

function fallback() {
  art.src = '/mascot/confused.webp';
}
art.addEventListener('error', fallback, { once: true });
if (art.complete && !art.naturalWidth) fallback();

$('nf-gorilla').addEventListener('click', poke);
$('nf-reclaim').addEventListener('click', reclaim);
$('nf-back').addEventListener('click', () => history.back());
$('nf-back').hidden = history.length < 2;
$('nf-lang').addEventListener('click', () => {
  lang = lang === 'es' ? 'en' : 'es';
  try {
    localStorage.setItem(KEY, lang);
  } catch {
    // Private mode: the choice lasts for this page only.
  }
  render();
});
$('nf-lang').hidden = false;
$('nf-hint').hidden = false;
document.addEventListener('visibilitychange', () => {
  document.title = document.hidden ? TEXT[lang].awayTitle : TEXT[lang].pageTitle;
});

render();

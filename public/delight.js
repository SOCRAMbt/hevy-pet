/**
 * The small things: bananas, confetti, typing dots, haptics, pokes, the peek, pull to check.
 * Motion only uses transform and opacity, respects prefers-reduced-motion, and nothing keeps running in a hidden tab.
 * Nothing here stores or sends anything.
 */

export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A short tap on phones that support it. Only call this from a click or a touch. */
/** @param {number|number[]} [pattern] */
export function buzz(pattern = 12) {
  if (calm() || !navigator.userActivation?.hasBeenActive) return;
  navigator.vibrate?.(pattern);
}

function node(tag, className, text) {
  const element = document.createElement(tag);
  element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

/** Restarts a CSS animation class. */
export function replay(element, className) {
  if (!element) return;
  element.classList.remove(className);
  void element.offsetWidth;
  element.classList.add(className);
}

// ---------------------------------------------------------------- toast

let toastTimer = 0;
/**
 * One message at a time, above any open dialog. `silent` is for text a screen reader already hears elsewhere.
 * @param {string} message @param {{silent?: boolean}} [options]
 */
export function toast(message, { silent = false } = {}) {
  clearTimeout(toastTimer);
  document.querySelector('.toast')?.remove();
  const box = node('p', 'toast', '');
  box.dataset.testid = 'toast';
  box.setAttribute(silent ? 'aria-hidden' : 'role', silent ? 'true' : 'status');
  (document.querySelector('dialog[open]') ?? document.body).append(box);
  requestAnimationFrame(() => { box.textContent = message; }); // a live region is only announced when its text changes
  toastTimer = window.setTimeout(() => box.remove(), 3200);
}

export function clearToast() {
  clearTimeout(toastTimer);
  document.querySelector('.toast')?.remove();
}

// ---------------------------------------------------------------- bananas and confetti

const BANANA = 'M4 5c0 8 6 14 15 13l2-2c-7 0-13-4-14-12z';
function banana() {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'fx-banana');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', BANANA);
  svg.append(path);
  return svg;
}

function layer() {
  const box = node('div', 'fx');
  box.setAttribute('aria-hidden', 'true');
  (document.querySelector('dialog[open]') ?? document.body).append(box);
  return box;
}

function fly(box, piece, frames, timing) {
  box.append(piece);
  const done = () => {
    piece.remove();
    if (!box.childElementCount) box.remove();
  };
  piece.animate(frames, { fill: 'both', ...timing }).finished.then(done, done);
}

/** A handful of bananas thrown from a button. */
export function burst(from, count = 9) {
  if (calm()) return;
  const rect = from.getBoundingClientRect();
  const x = rect.left + Math.min(rect.width / 2, 40);
  const y = rect.top + rect.height / 2;
  const box = layer();
  for (let i = 0; i < count; i++) {
    const angle = -Math.PI / 2 + (i / (count - 1) - 0.5) * 2.4;
    const reach = 60 + Math.random() * 70;
    const piece = banana();
    const at = (dx, dy, turn, scale) => `translate(${x + dx - 11}px, ${y + dy - 11}px) rotate(${turn}deg) scale(${scale})`;
    const spin = Math.random() * 360 - 180;
    fly(box, piece, [
      { transform: at(0, 0, 0, 0.4), opacity: 1 },
      { transform: at(Math.cos(angle) * reach, Math.sin(angle) * reach, spin, 1), opacity: 1, offset: 0.6 },
      { transform: at(Math.cos(angle) * reach * 1.3, Math.sin(angle) * reach + 50, spin * 1.6, 0.8), opacity: 0 },
    ], { duration: 800, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)' });
  }
}

const COLORS = ['#008cff', '#ffd23f', '#e5383b', '#0b6b42', '#191a1b'];
/** Falls once from the top. `bananas` swaps the paper for fruit. */
export function confetti({ count = 60, bananas = false } = {}) {
  if (calm()) return;
  const box = layer();
  const width = innerWidth;
  const height = innerHeight;
  for (let i = 0; i < count; i++) {
    const piece = bananas ? banana() : node('i', 'fx-paper');
    if (!bananas) piece.style.background = COLORS[i % COLORS.length];
    const x = Math.random() * width;
    const drift = Math.random() * 120 - 60;
    fly(box, piece, [
      { transform: `translate(${x}px, -30px) rotate(0deg)`, opacity: 1 },
      { transform: `translate(${x + drift}px, ${height * 0.85}px) rotate(${Math.random() * 720 - 360}deg)`, opacity: 1, offset: 0.85 },
      { transform: `translate(${x + drift}px, ${height}px) rotate(${Math.random() * 720}deg)`, opacity: 0 },
    ], { duration: 1500 + Math.random() * 900, delay: Math.random() * 350, easing: 'cubic-bezier(0.3, 0.2, 0.7, 1)' });
  }
}

// ---------------------------------------------------------------- he is typing

/** Holds his comeback behind three dots for a moment. */
export function typeBack(row) {
  if (calm()) return;
  const dots = node('div', 'typing');
  dots.setAttribute('aria-hidden', 'true');
  dots.dataset.testid = 'typing';
  dots.append(node('i', ''), node('i', ''), node('i', ''));
  row.hidden = true;
  row.before(dots);
  setTimeout(() => {
    dots.remove();
    row.hidden = false;
  }, 900);
}

// ---------------------------------------------------------------- numbers

/** Counts up to a figure already in the element, and gives up if anyone else writes there meanwhile. */
export function countUp(element, value, format) {
  if (calm() || document.hidden || !(value > 1)) return;
  let written = format(0);
  element.textContent = written;
  const began = performance.now();
  const tick = (now) => {
    if (element.textContent !== written) return;
    const k = Math.min(1, Math.max(0, (now - began) / 900));
    written = format(Math.round(value * (1 - (1 - k) ** 3)));
    element.textContent = written;
    if (k < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

// ---------------------------------------------------------------- loading lines

let lineTimer = 0;
/** Turns over his excuses while something loads. Stops the moment it is not needed. */
export function loadingLines(element, lines) {
  clearInterval(lineTimer);
  if (!lines) return;
  let index = 0;
  element.textContent = lines[0];
  lineTimer = window.setInterval(() => {
    if (document.hidden) return;
    element.textContent = lines[++index % lines.length];
    replay(element, 'swap');
  }, 2200);
}

// ---------------------------------------------------------------- send it to a friend

/** The site's address and nothing about the account. */
export async function invite(strings) {
  const data = { title: 'HEVY PET', text: strings.inviteText, url: `${location.origin}/` };
  if (navigator.share) {
    try {
      await navigator.share(data);
      return;
    } catch (error) {
      if (error.name === 'AbortError') return;
    }
  }
  try {
    await navigator.clipboard.writeText(`${data.text} ${data.url}`);
    toast(strings.inviteCopied);
    buzz();
  } catch {
    toast(`${strings.inviteFailed} ${data.url}`);
  }
}

// ---------------------------------------------------------------- pokes, double tap, secret word, peek, pull

/**
 * @param {{ strings: () => any, onRefresh: () => void }} options
 */
export function startDelight({ strings, onRefresh }) {
  pokes(strings);
  doubleTap();
  secretWord(strings);
  peek(strings);
  pull(strings, onRefresh);
  trophies();
}

function pokes(strings) {
  let count = 0;
  for (const button of document.querySelectorAll('.poke')) {
    button.addEventListener('click', () => {
      const lines = strings().pokes;
      count += 1;
      replay(button, 'wiggle');
      buzz(count % 7 ? 12 : [20, 40, 20]);
      if (count % 7) toast(lines[(count - 1) % lines.length]);
      else {
        toast(strings().pokeRain);
        confetti({ count: 40, bananas: true });
      }
    });
  }
}

/** A double tap on a stolen workout likes it, as on any feed. */
function doubleTap() {
  document.addEventListener('dblclick', (event) => {
    const target = /** @type {Element} */ (event.target);
    const card = target.closest('[data-testid="post"]');
    if (!card || target.closest('button, a, .bubble')) return;
    const like = /** @type {HTMLButtonElement} */ (card.querySelector('[data-testid="like"]'));
    if (like.getAttribute('aria-pressed') !== 'true') like.click();
    else burst(like);
    getSelection()?.removeAllRanges();
  });
  document.addEventListener('click', (event) => {
    const like = /** @type {Element} */ (event.target).closest?.('[data-testid="like"]');
    if (!like || like.getAttribute('aria-pressed') !== 'true') return;
    burst(like);
    buzz();
    replay(like.closest('[data-testid="post"]')?.querySelector('.post-head .avatar'), 'wiggle');
  });
}

function secretWord(strings) {
  let typed = '';
  document.addEventListener('keydown', (event) => {
    if (event.key.length !== 1 || event.ctrlKey || event.metaKey || event.altKey) return;
    typed = (typed + event.key.toLowerCase()).slice(-6);
    if (typed !== 'banana') return;
    typed = '';
    toast(strings().pokeRain);
    confetti({ count: 40, bananas: true });
  });
}

/** After a quiet half minute on the feed he looks in from the corner, once. */
function peek(strings) {
  const IDLE = 30_000;
  let timer = 0;
  let shown = false;
  const allowed = () => !shown && !document.hidden && document.body.dataset.screen === 'dashboard' && !document.querySelector('dialog[open]');
  const arm = () => {
    clearTimeout(timer);
    if (!shown && !document.hidden) timer = window.setTimeout(show, IDLE);
  };
  function show() {
    if (!allowed()) return arm();
    shown = true;
    const button = node('button', 'peek');
    button.type = 'button';
    button.dataset.testid = 'peek';
    button.setAttribute('aria-label', strings().peekLabel);
    const image = node('img', '');
    image.src = '/mascot/avatar.png';
    image.alt = '';
    button.append(image);
    const away = window.setTimeout(() => button.remove(), 8000);
    button.addEventListener('click', () => {
      clearTimeout(away);
      button.remove();
      toast(strings().peekLine);
      buzz();
    });
    document.body.append(button);
  }
  for (const type of ['pointerdown', 'keydown', 'scroll', 'visibilitychange']) addEventListener(type, arm, { passive: true });
  arm();
}

/** Pulling the top of the feed down checks for new workouts, like the app it borrows from. */
function pull(strings, onRefresh) {
  const FAR = 90;
  let start = null;
  let distance = 0;
  let box = null;
  const ready = () => scrollY <= 0 && document.body.dataset.screen === 'dashboard' && document.body.dataset.view === 'feed' && !document.querySelector('dialog[open]');
  const reset = () => {
    start = null;
    distance = 0;
    box?.remove();
    box = null;
  };
  addEventListener('touchstart', (event) => {
    reset();
    if (event.touches.length === 1 && ready()) start = event.touches[0].clientY;
  }, { passive: true });
  addEventListener('touchmove', (event) => {
    if (start === null) return;
    distance = event.touches[0].clientY - start;
    if (distance <= 10 || scrollY > 0) return;
    if (!box) {
      box = node('div', 'pull');
      box.dataset.testid = 'pull';
      box.setAttribute('aria-hidden', 'true');
      const image = node('img', '');
      image.src = '/mascot/avatar.png';
      image.alt = '';
      box.append(image, node('span', ''));
      document.body.append(box);
    }
    const y = Math.min(distance, FAR * 1.4) * 0.6;
    box.style.transform = `translate(-50%, ${y}px)`;
    box.lastElementChild.textContent = distance > FAR ? strings().pullRelease : strings().pullDown;
    box.classList.toggle('armed', distance > FAR);
  }, { passive: true });
  addEventListener('touchend', () => {
    const go = start !== null && distance > FAR && scrollY <= 0;
    reset();
    if (!go) return;
    buzz();
    onRefresh();
  });
  addEventListener('touchcancel', reset);
}

/** Record trophies pop the first time they are actually on screen. */
function trophies() {
  const seen = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add('pop');
      seen.unobserve(entry.target);
    }
  }, { threshold: 0.6 });
  // His newest post waves its answers at you, once, the first time you reach them.
  let nudged = false;
  const chips = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting || nudged) continue;
      nudged = true;
      entry.target.classList.add('nudge');
      chips.disconnect();
    }
  }, { threshold: 1 });
  new MutationObserver(() => {
    seen.disconnect();
    chips.disconnect();
    const first = document.querySelector('#feed .replies');
    if (first && !nudged) chips.observe(first);
    for (const item of document.querySelectorAll('.records:not(.pop), .trophies:not(.pop)')) seen.observe(item);
  }).observe(document.getElementById('main'), { childList: true, subtree: true });
}

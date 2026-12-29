/** The first time the feed opens: your name is crossed out, he takes the avatar, your workouts move to him. */

import { el } from './feed.js';

const DURATION = 3600;
const COUNT_FROM = 1900;
const COUNT_MS = 900;

/** @param {{ you: string, count: number, days: number, strings: any }} options */
export function playTakeover({ you, count, days, strings }) {
  const dialog = /** @type {HTMLDialogElement} */ (document.querySelector('#takeover'));
  if (dialog.open) return;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const number = el('b', { class: 'to-count', 'aria-hidden': 'true' }, String(still ? count : 0));
  const skip = el('button', { type: 'button', class: 'btn', 'data-testid': 'takeover-skip', autofocus: '' }, still ? strings.takeoverDone : strings.takeoverSkip);
  dialog.replaceChildren(
    el('h2', { id: 'takeover-title', class: 'sr' }, strings.takeoverTitle),
    el('div', { class: 'to-avatar', 'aria-hidden': 'true' },
      el('span', { class: 'to-you' }, (you || strings.you).slice(0, 1).toUpperCase()),
      el('img', { class: 'to-him', src: '/mascot/avatar.png', alt: '', width: '144', height: '144' })),
    el('p', { class: 'to-name' }, el('span', { class: 'to-struck' }, you || strings.you)),
    el('p', { class: 'to-gorilla' }, strings.gorilla),
    el('p', { class: 'to-counter' }, number, el('span', {}, strings.takeoverCount.replace('{n}', String(count)).replace('{days}', String(days)))),
    skip,
  );
  let frame = 0;
  let timer = 0;
  skip.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    dialog.replaceChildren();
  }, { once: true });
  dialog.showModal();
  if (still) return; // no timer either: nothing moves, and it stays until it is read
  const began = performance.now();
  const tick = (now) => {
    const k = Math.min(1, Math.max(0, (now - began - COUNT_FROM) / COUNT_MS));
    number.textContent = String(Math.round(count * (1 - (1 - k) ** 3)));
    if (k < 1) frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
  timer = window.setTimeout(() => dialog.close(), DURATION);
}

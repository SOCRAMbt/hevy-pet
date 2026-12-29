/** The Gorilla Report: a tap-through story. Each card is the 9:16 canvas itself, so what you see is what you save. */

import { el } from './feed.js';
import { buzz, confetti, toast } from './delight.js';
import { loadImage, downloadFile, shareFile } from './media.js';
import { drawReportCard } from './share.js';
import { MOOD_FILE, withUnits } from './logic.js';

const story = { index: 0, token: 0, /** @type {any} */ options: null, /** @type {File|null} */ file: null, finished: false, swipedAt: 0 };
const $ = (selector) => /** @type {any} */ (document.querySelector(selector));

/** The words of one card, in the chosen language and unit. */
export function cardText(card, lang, unit) {
  const read = (value) => withUnits(value?.[lang], lang, unit);
  return { big: read(card.big), label: read(card.label), line: read(card.line) };
}

async function render() {
  const token = ++story.token;
  const { cards, lang, unit, chrome, strings } = story.options;
  const card = cards[story.index];
  const words = cardText(card, lang, unit);
  const canvas = $('#report-canvas');
  story.file = null;
  $('#report-save').disabled = true;
  $('#report-share').hidden = true;
  $('#report-note').hidden = true;
  $('#report-hook').hidden = story.index !== cards.length - 1;
  $('#report-prev').disabled = story.index === 0;
  $('#report-next').disabled = story.index === cards.length - 1;
  $('#report-progress').replaceChildren(...cards.map((_, i) => el('span', i <= story.index ? { class: 'done' } : {})));
  const spoken = `${strings.reportStep.replace('{n}', String(story.index + 1)).replace('{total}', String(cards.length))} ${words.label.replace(/\.$/, '')}: ${words.big}. ${words.line}`;
  $('#report-text').textContent = spoken;
  canvas.setAttribute('aria-label', spoken);
  try {
    const [image, avatar] = await Promise.all([loadImage(`/mascot/${MOOD_FILE[card.mood] ?? 'smug'}.webp`), loadImage('/mascot/avatar.png'), document.fonts.ready]);
    if (token !== story.token) return;
    drawReportCard(canvas, { ...chrome, ...words, image, avatar, index: story.index, title: strings.reportTitle, window: story.options.windowNote });
    canvas.classList.remove('enter');
    void canvas.offsetWidth; // restart the entrance
    canvas.classList.add('enter');
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob || token !== story.token) return;
    story.file = new File([blob], `gorilla-report-${story.index + 1}.png`, { type: 'image/png' });
    $('#report-save').disabled = false;
    $('#report-share').hidden = !navigator.canShare?.({ files: [story.file] });
  } catch {
    if (token === story.token) note(strings.drawFailed);
  }
}

function note(message) {
  $('#report-note').textContent = message;
  $('#report-note').hidden = false;
}

function go(step) {
  const next = Math.min(story.options.cards.length - 1, Math.max(0, story.index + step));
  if (next === story.index) return;
  story.index = next;
  render();
  buzz(8);
  if (next === story.options.cards.length - 1 && !story.finished) {
    story.finished = true;
    confetti();
  }
  // A button that just became disabled drops focus to the page, and the arrow keys with it.
  const focused = /** @type {any} */ (document.activeElement);
  if (focused?.disabled || !$('#report-dialog').contains(focused)) $(next ? '#report-prev' : '#report-next').focus();
}

/** @param {{ cards: any[], lang: string, unit: string, strings: any, chrome: any, windowNote: string }} options */
export function openReport(options) {
  story.options = options;
  story.index = 0;
  story.finished = false;
  $('#report-dialog').showModal();
  render();
  $('#report-next').focus();
}

/** Everything read from the account leaves with the connection. */
export function clearReport() {
  story.token++;
  story.file = null;
  story.options = null;
  const canvas = $('#report-canvas');
  canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
  canvas.removeAttribute('aria-label');
  $('#report-text').textContent = '';
}

$('#report-prev').addEventListener('click', () => go(-1));
$('#report-next').addEventListener('click', () => go(1));
let from = null;
$('#report-canvas').addEventListener('pointerdown', (event) => { from = event.clientX; });
$('#report-canvas').addEventListener('pointerup', (event) => {
  const moved = from === null ? 0 : event.clientX - from;
  from = null;
  if (Math.abs(moved) < 50) return;
  story.swipedAt = event.timeStamp;
  go(moved < 0 ? 1 : -1);
});
$('#report-canvas').addEventListener('click', (event) => {
  if (story.swipedAt && event.timeStamp - story.swipedAt < 400) return;
  const box = event.target.getBoundingClientRect();
  go(event.clientX - box.left < box.width / 3 ? -1 : 1);
});
$('#report-dialog').addEventListener('keydown', (event) => {
  if (event.key === 'ArrowLeft') go(-1);
  if (event.key === 'ArrowRight') go(1);
});
$('#report-close').addEventListener('click', () => $('#report-dialog').close());
$('#report-save').addEventListener('click', () => {
  if (!story.file) return;
  downloadFile(story.file);
  buzz();
  toast(story.options.strings.savedToast);
});
$('#report-share').addEventListener('click', async () => {
  if (!story.file) return;
  try {
    await shareFile(story.file, story.options.strings.inviteText);
  } catch (error) {
    if (error.name !== 'AbortError') note(story.options.strings.shareFailed);
  }
});

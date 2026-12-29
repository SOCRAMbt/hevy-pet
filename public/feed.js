/** The stolen feed. Workout titles, exercise names and usernames are untrusted: text nodes only. */

import { burst, buzz, toast, typeBack } from './delight.js';
import { artSrc, formatWeight, hevyWorkoutUrl, locale, thumbSrc, withUnits } from './logic.js';

const AVATAR = '/mascot/avatar.png';
const ICONS = {
  like: 'M7 10v11H3V10zM7 10l4-7c2 0 3 1 3 3l-1 3h6a2 2 0 0 1 2 2.3l-1.5 8A2 2 0 0 1 17.5 21H7',
  comment: 'M21 11.5a8.5 8 0 0 1-12 7.3L3 21l1.7-5.2A8.5 8 0 1 1 21 11.5z',
  share: 'M12 15V3M7 8l5-5 5 5M5 13v7h14v-7',
  lift: 'M3 9v6M6.5 6v12M17.5 6v12M21 9v6M6.5 12h11',
  trophy: 'M8 4h8v6a4 4 0 0 1-8 0zM8 6H4v1a4 4 0 0 0 4 4M16 6h4v1a4 4 0 0 1-4 4M12 14v4M8 21h8M9 18h6',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
};

/**
 * @param {string} tag
 * @param {Record<string, string>} [attrs]
 * @param {...(Node|string)} children
 */
export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
  node.append(...children);
  return node;
}

export function icon(name) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', ICONS[name]);
  svg.append(path);
  return svg;
}

const avatar = (size = '') => el('img', { class: `avatar ${size}`.trim(), src: AVATAR, alt: '', width: size ? '30' : '44', height: size ? '30' : '44' });

/** "~~you~~ GORILLA", with words for screen readers, which do not announce a strike. */
export function fillWho(node, you, strings) {
  node.replaceChildren(
    el('span', { class: 'sr' }, `${strings.stolenFrom} `),
    el('s', {}, you || strings.you),
    el('span', { class: 'sr' }, ', '),
    el('span', {}, strings.gorilla),
  );
}

export const formatNumber = (value, lang) => new Intl.NumberFormat(locale(lang)).format(value);

export function formatDuration(minutes) {
  const total = Math.round(minutes);
  const h = Math.floor(total / 60);
  return h ? `${h}h ${total % 60}min` : `${total}min`;
}

/** "today", "yesterday", "3 days ago" within a week, then the date. Empty for an unreadable time. */
export function formatWhen(iso, lang, now = new Date()) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const day = (d) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  const ago = Math.round((day(now) - day(date)) / 86_400_000);
  if (ago >= 0 && ago < 7) return new Intl.RelativeTimeFormat(locale(lang), { numeric: 'auto' }).format(-ago, 'day');
  const year = date.getFullYear() === now.getFullYear() ? undefined : /** @type {const} */ ('numeric');
  return new Intl.DateTimeFormat(locale(lang), { day: 'numeric', month: 'short', year }).format(date);
}

/** Only the figures the workout actually has. @returns {[string, string][]} */
export function postStats(post, lang, strings, unit = 'kg') {
  /** @type {[string, string][]} */
  const stats = [];
  if (Number.isFinite(post.durationMin)) stats.push([strings.duration, formatDuration(post.durationMin)]);
  if (Number.isFinite(post.volumeKg)) stats.push([strings.volume, formatWeight(post.volumeKg, lang, unit, 0)]);
  if (Number.isFinite(post.sets)) stats.push([strings.sets, formatNumber(post.sets, lang)]);
  if (post.records?.length) stats.push([strings.records, formatNumber(post.records.length, lang)]);
  return stats;
}

export function exerciseLines(post, strings) {
  return (post.exercises ?? []).map((ex) => (ex.sets > 0
    ? (ex.sets === 1 ? strings.setsOne : strings.setsMany).replace('{n}', () => String(ex.sets)).replace('{name}', () => ex.title)
    : String(ex.title)));
}

export function moreLine(post, strings) {
  const n = post.moreExercises;
  if (!(n > 0)) return '';
  return n === 1 ? strings.moreOne : strings.moreMany.replace('{n}', String(n));
}

function comment(name, text, mine, extra = '') {
  const bubble = el('p', { class: 'bubble' }, el('b', {}, name), text);
  const row = el('div', { class: `comment ${mine ? 'mine' : 'him'} ${extra}`.trim() });
  row.append(...(mine ? [bubble] : [avatar('avatar-sm'), bubble]));
  return row;
}

/**
 * A round picture like Hevy's exercise rows, with his head photobombing it. Hevy's template picture first, then his
 * own drawing of the movement, then a plain dumbbell, so a missing file never leaves a broken image.
 */
function thumb(exercise, index) {
  const holder = el('span', { class: 'thumb' });
  const thumbUrl = thumbSrc(exercise.thumb);
  const sources = [...(thumbUrl ? [thumbUrl] : []), artSrc(exercise.art)];
  const img = el('img', { alt: '', width: '44', height: '44', loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer' });
  img.addEventListener('error', () => {
    const next = sources.shift();
    if (next) img.setAttribute('src', next);
    else img.replaceWith(icon('lift'));
  });
  img.setAttribute('src', sources.shift());
  holder.append(img, el('img', { class: `bomb bomb-${index % 3}`, src: AVATAR, alt: '', width: '22', height: '22' }));
  return holder;
}

const RECORDS_SHOWN = 3;
function recordList(post, { lang, strings, unit, days }) {
  const records = post.records ?? [];
  if (!records.length) return null;
  const list = el('ul', { class: 'records', 'data-testid': 'records' }, ...records.slice(0, RECORDS_SHOWN).map((r) => el('li', {}, icon('trophy'), el('span', {},
    el('b', {}, `${r.exercise}: ${formatWeight(r.weightKg, lang, unit)}. `),
    strings.recordClaim.replace('{days}', String(days))))));
  if (records.length > RECORDS_SHOWN) list.append(el('li', { class: 'muted' }, strings.recordMore.replace('{n}', String(records.length - RECORDS_SHOWN))));
  return list;
}

/**
 * Takes his comment to the real workout. The app stays read-only: it copies text and follows a link, and the person
 * pastes it. Invented demo workouts have no page on Hevy, so the demo only copies.
 */
function realHevy(post, text, { demo, strings }) {
  const status = el('span', { class: 'muted', role: 'status' });
  const control = demo
    ? el('button', { type: 'button', class: 'real', 'data-testid': 'copy-comment' }, icon('copy'), strings.copyComment)
    : el('a', { class: 'real', 'data-testid': 'post-real', href: hevyWorkoutUrl(), target: '_blank', rel: 'noopener noreferrer' }, icon('copy'), strings.postReal);
  control.addEventListener('click', () => {
    const failed = () => { status.textContent = strings.copyFailed; };
    if (!navigator.clipboard) return failed();
    navigator.clipboard.writeText(text).then(() => {
      status.textContent = demo ? strings.copied : strings.copiedPaste;
      toast(strings.copiedToast, { silent: true });
      buzz();
    }, failed);
  });
  return el('div', { class: 'real-row' }, control, status);
}

function exchange(reply, lang, strings, fresh, unit) {
  const extra = fresh ? 'fresh' : '';
  return [
    comment(strings.youName, withUnits(reply.you?.[lang], lang, unit), true, extra),
    comment(strings.gorilla, withUnits(reply.him?.[lang], lang, unit), false, extra),
  ];
}

function postCard(post, index, { you, lang, strings, liked, said, onShare, unit, demo, days, away, onArgument, onReply }) {
  const titleId = `post-title-${index}`;
  const card = el('article', { class: 'card', 'data-testid': 'post', 'aria-labelledby': titleId });

  if (post.id === away) {
    card.append(el('p', { class: 'away', 'data-testid': 'away' }, el('b', {}, strings.awayRibbon), el('span', {}, strings.awayLine)));
  }
  const who = el('p', { class: 'who' });
  fillWho(who, you, strings);
  const when = el('time', { class: 'when', datetime: String(post.startTime) }, formatWhen(post.startTime, lang));
  card.append(el('div', { class: 'post-head' }, avatar(), el('div', {}, who, when)));
  card.append(el('h3', { class: 'post-title', id: titleId }, post.title || strings.untitled));
  card.append(el('dl', { class: 'stats' }, ...postStats(post, lang, strings, unit)
    .map(([label, value]) => el('div', {}, el('dt', {}, label), label === strings.records
      ? el('dd', { class: 'rec' }, icon('trophy'), value)
      : el('dd', {}, value)))));

  const lines = exerciseLines(post, strings);
  if (lines.length) {
    card.append(el('ul', { class: 'exercises' }, ...lines.map((line, i) => el('li', {}, thumb(post.exercises[i], index + i), el('span', {}, line)))));
  }
  const more = moreLine(post, strings);
  if (more) card.append(el('p', { class: 'more' }, more));
  const records = recordList(post, { lang, strings, unit, days });
  if (records) card.append(records);

  const likedLine = el('span', { role: 'status' }, liked.has(post.id) ? strings.likedBoth : strings.likedSelf);
  card.append(el('p', { class: 'liked' }, avatar('avatar-sm'), likedLine));

  const like = el('button', { type: 'button', 'aria-pressed': String(liked.has(post.id)), 'data-testid': 'like' }, icon('like'), strings.like);
  like.addEventListener('click', () => {
    const on = !liked.has(post.id);
    if (on) liked.add(post.id);
    else liked.delete(post.id);
    like.setAttribute('aria-pressed', String(on));
    likedLine.textContent = on ? strings.likedBoth : strings.likedSelf;
  });
  const answer = el('button', { type: 'button' }, icon('comment'), strings.commentAction);
  const share = el('button', { type: 'button', 'data-testid': 'post-share', 'aria-haspopup': 'dialog' }, icon('share'), strings.shareAction);
  share.addEventListener('click', () => onShare(post));
  card.append(el('div', { class: 'bar' }, like, answer, share));

  const replies = post.replies ?? [];
  const sent = said.get(post.id) ?? [];
  const thread = el('div', { class: 'thread', 'aria-live': 'polite', tabindex: '-1' });
  const said0 = withUnits(post.comment?.[lang], lang, unit);
  thread.append(comment(strings.gorilla, said0, false));
  for (const id of sent) {
    const reply = replies.find((r) => r.id === id);
    if (reply) thread.append(...exchange(reply, lang, strings, false, unit));
  }
  card.append(thread);

  // The argument can be exported once there is one: his post, the latest thing you told him and his comeback.
  const argue = el('button', { type: 'button', class: 'real argue', 'data-testid': 'share-argument', 'aria-haspopup': 'dialog' }, icon('share'), strings.shareArgument);
  argue.hidden = !sent.some((id) => replies.some((r) => r.id === id));
  argue.addEventListener('click', () => {
    const reply = replies.find((r) => r.id === said.get(post.id)?.at(-1));
    if (reply) onArgument(post, reply);
  });

  const chips = el('div', { class: 'replies' }, el('span', { class: 'muted' }, strings.replyLabel));
  for (const reply of replies.filter((r) => !sent.includes(r.id))) {
    const chip = el('button', { type: 'button', class: 'reply', 'data-testid': 'reply' }, withUnits(reply.you?.[lang], lang, unit));
    chip.addEventListener('click', () => {
      said.set(post.id, [...(said.get(post.id) ?? []), reply.id]);
      const rows = exchange(reply, lang, strings, true, unit);
      thread.append(...rows);
      typeBack(rows[1]);
      buzz();
      burst(card.querySelector('.post-head .avatar'), 5);
      chip.remove();
      argue.hidden = false;
      onReply();
      const next = /** @type {HTMLElement|null} */ (chips.querySelector('button'));
      if (next) next.focus({ preventScroll: true });
      else {
        chips.hidden = true;
        spent.hidden = false;
        thread.focus({ preventScroll: true });
      }
    });
    chips.append(chip);
  }
  chips.hidden = !chips.querySelector('button');
  const spent = el('p', { class: 'spent', 'data-testid': 'spent' }, strings.spent);
  spent.hidden = !replies.length || !chips.hidden;
  answer.addEventListener('click', () => (chips.querySelector('button') ?? thread).focus());
  card.append(chips, spent, argue);
  if (said0) card.append(realHevy(post, said0, { demo, strings }));
  return card;
}

export function renderFeed(container, options) {
  container.replaceChildren(...options.posts.map((post, index) => postCard(post, index, options)));
}

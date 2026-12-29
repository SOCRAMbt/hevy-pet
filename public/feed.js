/** The stolen feed. Workout titles, exercise names and usernames are untrusted: text nodes only. */

const AVATAR = '/mascot/avatar.png';
const ICONS = {
  like: 'M7 10v11H3V10zM7 10l4-7c2 0 3 1 3 3l-1 3h6a2 2 0 0 1 2 2.3l-1.5 8A2 2 0 0 1 17.5 21H7',
  comment: 'M21 11.5a8.5 8 0 0 1-12 7.3L3 21l1.7-5.2A8.5 8 0 1 1 21 11.5z',
  share: 'M12 15V3M7 8l5-5 5 5M5 13v7h14v-7',
  lift: 'M3 9v6M6.5 6v12M17.5 6v12M21 9v6M6.5 12h11',
};

/**
 * @param {string} tag
 * @param {Record<string, string>} [attrs]
 * @param {...(Node|string)} children
 */
function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
  node.append(...children);
  return node;
}

function icon(name) {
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

const locale = (lang) => (lang === 'es' ? 'es-AR' : 'en-US');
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
export function postStats(post, lang, strings) {
  /** @type {[string, string][]} */
  const stats = [];
  if (Number.isFinite(post.durationMin)) stats.push([strings.duration, formatDuration(post.durationMin)]);
  if (Number.isFinite(post.volumeKg)) stats.push([strings.volume, `${formatNumber(post.volumeKg, lang)} kg`]);
  if (Number.isFinite(post.sets)) stats.push([strings.sets, formatNumber(post.sets, lang)]);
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

function exchange(reply, lang, strings, fresh) {
  const extra = fresh ? 'fresh' : '';
  return [
    comment(strings.youName, reply.you?.[lang] ?? '', true, extra),
    comment(strings.gorilla, reply.him?.[lang] ?? '', false, extra),
  ];
}

function postCard(post, index, { you, lang, strings, liked, said, onShare }) {
  const titleId = `post-title-${index}`;
  const card = el('article', { class: 'card', 'data-testid': 'post', 'aria-labelledby': titleId });

  const who = el('p', { class: 'who' });
  fillWho(who, you, strings);
  const when = el('time', { class: 'when', datetime: String(post.startTime) }, formatWhen(post.startTime, lang));
  card.append(el('div', { class: 'post-head' }, avatar(), el('div', {}, who, when)));
  card.append(el('h3', { class: 'post-title', id: titleId }, post.title || strings.untitled));
  card.append(el('dl', { class: 'stats' }, ...postStats(post, lang, strings)
    .map(([label, value]) => el('div', {}, el('dt', {}, label), el('dd', {}, value)))));

  const lines = exerciseLines(post, strings);
  if (lines.length) {
    card.append(el('ul', { class: 'exercises' }, ...lines.map((line) => el('li', {}, el('span', { class: 'thumb' }, icon('lift')), el('span', {}, line)))));
  }
  const more = moreLine(post, strings);
  if (more) card.append(el('p', { class: 'more' }, more));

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
  thread.append(comment(strings.gorilla, post.comment?.[lang] ?? '', false));
  for (const id of sent) {
    const reply = replies.find((r) => r.id === id);
    if (reply) thread.append(...exchange(reply, lang, strings, false));
  }
  card.append(thread);

  const chips = el('div', { class: 'replies' }, el('span', { class: 'muted' }, strings.replyLabel));
  for (const reply of replies.filter((r) => !sent.includes(r.id))) {
    const chip = el('button', { type: 'button', class: 'reply', 'data-testid': 'reply' }, reply.you?.[lang] ?? '');
    chip.addEventListener('click', () => {
      said.set(post.id, [...(said.get(post.id) ?? []), reply.id]);
      thread.append(...exchange(reply, lang, strings, true));
      chip.remove();
      const next = /** @type {HTMLElement|null} */ (chips.querySelector('button'));
      if (next) next.focus({ preventScroll: true });
      else {
        chips.hidden = true;
        thread.focus({ preventScroll: true });
      }
    });
    chips.append(chip);
  }
  chips.hidden = !chips.querySelector('button');
  answer.addEventListener('click', () => (chips.querySelector('button') ?? thread).focus());
  card.append(chips);
  return card;
}

export function renderFeed(container, options) {
  container.replaceChildren(...options.posts.map((post, index) => postCard(post, index, options)));
}

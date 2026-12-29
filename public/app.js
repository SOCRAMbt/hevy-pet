import { STRINGS } from './i18n.js';
import { drawPoster, drawStolenPost } from './share.js';
import { renderFeed, fillWho } from './feed.js';
import { errorKey, isSmallAccount, posterWindow, seenForReload } from './logic.js';

/** @returns {any} */
const $ = (selector) => document.querySelector(selector);
const SCREENS = ['landing', 'loading', 'dashboard', 'empty', 'error'];
const SEEN_MAX = 60;
const MOOD_FILE = { smug: 'smug', proud: 'proud', shocked: 'shocked', confused: 'confused', celebrating: 'celebrating', flex: 'flex', point: 'smug' };

/** Only the language and the ids of jokes already shown are persisted. Storage may be blocked. */
const store = {
  get(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  },
  set(key, value) {
    try { localStorage.setItem(key, value); } catch { /* private mode: keep in memory only */ }
  },
};

function readSeen() {
  try {
    const list = JSON.parse(store.get('hevypet.seen') || '[]');
    return Array.isArray(list) ? list.filter((id) => typeof id === 'string').slice(-SEEN_MAX) : [];
  } catch {
    return [];
  }
}

const state = {
  lang: store.get('hevypet.lang') || (navigator.language?.startsWith('es') ? 'es' : 'en'),
  seen: readSeen(),
  status: null,
  data: null,
  index: 0,
  screen: 'loading',
  errorCode: null,
  notice: false,
  request: 0,
  /** @type {AbortController|null} set while a roast request is in flight */
  inflight: null,
  /** @type {string[]} seen list behind the roasts on screen */
  sentSeen: [],
  /** Likes and replies live in the page only. @type {Set<string>} */
  liked: new Set(),
  /** @type {Map<string, string[]>} reply ids already sent, per post */
  said: new Map(),
};
if (state.lang !== 'es') state.lang = 'en';
const t = () => STRINGS[state.lang];

// ---------------------------------------------------------------- API

class ApiError extends Error {
  constructor(code, status) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

/**
 * @param {string} path
 * @param {{method?: string, body?: unknown, signal?: AbortSignal}} [options]
 */
async function api(path, { method = 'GET', body, signal } = {}) {
  let response;
  try {
    response = await fetch(path, {
      method,
      headers: method === 'POST' ? { 'content-type': 'application/json', 'x-csrf-token': state.status?.csrf ?? '' } : {},
      body: method === 'POST' ? JSON.stringify(body ?? {}) : undefined,
      credentials: 'same-origin',
      signal,
    });
  } catch {
    throw new ApiError('offline', 0);
  }
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(payload?.error ?? 'unknown', response.status);
  if (!payload) throw new ApiError('bad_response', response.status);
  return payload;
}

async function refreshStatus() {
  state.status = await api('/api/status');
  renderChrome();
}

/** POST with one retry after refreshing the CSRF token (the session may have been recycled). */
async function post(path, body) {
  try {
    return await api(path, { method: 'POST', body });
  } catch (error) {
    if (error.status !== 403) throw error;
    await refreshStatus();
    return api(path, { method: 'POST', body });
  }
}

// ---------------------------------------------------------------- rendering

function show(screen, { focus = true } = {}) {
  state.screen = screen;
  document.body.dataset.screen = screen;
  for (const name of SCREENS) $(`#screen-${name}`).hidden = name !== screen;
  renderChrome();
  if (!focus) return;
  const heading = $(`#screen-${screen} h1`);
  heading?.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

/** One Connect link, moved to wherever it is offered: the landing page, or a demo screen. */
function placeConnect() {
  const link = $('#connect');
  const demo = state.status?.mode === 'demo' && (state.screen === 'dashboard' || state.screen === 'empty');
  const slot = $(!demo ? '#screen-landing .actions' : state.screen === 'empty' ? '#screen-empty .actions' : '#pinned .actions');
  // In a demo it goes after the post's own buttons, elsewhere it leads.
  if (link.parentElement !== slot) slot[demo ? 'append' : 'prepend'](link);
  link.classList.toggle('btn-primary', !demo);
}

function renderChrome() {
  placeConnect();
  const connected = Boolean(state.status?.connected);
  $('#disconnect').hidden = !connected;
  $('[data-testid="demo-badge"]').hidden = !(connected && state.status.mode === 'demo');
  $('#connect').hidden = !state.status?.oauthConfigured;
  $('#oauth-missing').hidden = state.status?.oauthConfigured !== false;
  $('#key-connect').hidden = !state.status?.keyModeAvailable;
  const note = $('#landing-note');
  note.hidden = !state.notice;
  note.textContent = state.notice ? t().disconnected : '';
}

function applyLanguage() {
  const strings = t();
  document.documentElement.lang = state.lang;
  document.title = strings.title;
  for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = strings[el.getAttribute('data-i18n')];
  for (const el of document.querySelectorAll('[data-i18n-label]')) el.setAttribute('aria-label', strings[el.getAttribute('data-i18n-label')]);
  for (const el of document.querySelectorAll('[data-i18n-alt]')) el.setAttribute('alt', strings[el.getAttribute('data-i18n-alt')]);
  const toggle = $('#lang-toggle');
  toggle.textContent = strings.otherLang;
  toggle.lang = state.lang === 'es' ? 'en' : 'es';
  renderChrome();
}

const currentRoast = () => state.data?.roasts?.[state.index] ?? null;

function markSeen(id) {
  state.seen = [...state.seen.filter((x) => x !== id), id].slice(-SEEN_MAX);
  store.set('hevypet.seen', JSON.stringify(state.seen));
}

function renderRoast() {
  const roast = currentRoast();
  if (!roast) return;
  const mood = Object.hasOwn(MOOD_FILE, roast.mood) ? roast.mood : 'smug';
  const mascot = $('#mascot');
  mascot.src = `/mascot/${MOOD_FILE[mood]}.webp`;
  mascot.dataset.mood = mood;
  mascot.alt = t().altMascot.replace('{mood}', t().moods[mood]);

  const headline = $('#roast-text');
  headline.textContent = roast.text;
  headline.dataset.size = roast.text.length > 130 ? 'long' : roast.text.length > 80 ? 'medium' : 'short';
  $('#evidence').textContent = roast.evidence;

  markSeen(roast.id);
}

/** Up to three facts, only the ones the data actually has. */
function factList(metrics) {
  const strings = t();
  const n = (value) => new Intl.NumberFormat(locale()).format(value);
  const facts = [];
  if (metrics.topExercise?.title) facts.push([strings.factTop, `${metrics.topExercise.title} ×${n(metrics.topExercise.sessions)}`]);
  if (metrics.longestWeekStreak > 1) facts.push([strings.factStreak, n(metrics.longestWeekStreak)]);
  if (metrics.medianDurationMin > 0) facts.push([strings.factMedian, `${n(Math.round(metrics.medianDurationMin))} min`]);
  if (metrics.sets > 0) facts.push([strings.factSets, n(metrics.sets)]);
  return facts.slice(0, 3);
}

function renderFacts() {
  const metrics = state.data.metrics;
  const facts = factList(metrics);
  $('#facts-block').hidden = facts.length === 0;
  $('#facts-title').textContent = (metrics.coverage?.complete ? t().factsAll : t().factsPartial)
    .replace('{days}', String(metrics.windowDays ?? 90));
  $('#facts').replaceChildren(...facts.map(([label, value]) => {
    const row = document.createElement('div');
    const dt = document.createElement('dt');
    const dd = document.createElement('dd');
    dt.textContent = label;
    dd.textContent = value;
    row.append(dt, dd);
    return row;
  }));
}

function renderData(focus) {
  if (state.data.metrics?.state === 'empty') {
    const roast = currentRoast();
    $('#empty-title').textContent = roast?.text ?? '';
    $('#empty-evidence').textContent = roast?.evidence ?? '';
    if (roast) markSeen(roast.id);
    show('empty', { focus });
    return;
  }
  $('#new-banner').hidden = !isSmallAccount(state.data.metrics);
  renderIdentity();
  renderFacts();
  renderRoast();
  renderStolen();
  show('dashboard', { focus });
}

function renderIdentity() {
  for (const id of ['#pinned-who', '#profile-who']) fillWho($(id), state.data.you, t());
  $('#count-workouts').textContent = new Intl.NumberFormat(locale()).format(state.data.metrics.workouts ?? 0);
}

const locale = () => (state.lang === 'es' ? 'es-AR' : 'en-US');
const feedPosts = () => (Array.isArray(state.data?.feed) ? state.data.feed : []);

function renderStolen() {
  const posts = feedPosts();
  renderFeed($('#feed'), {
    posts,
    you: state.data.you,
    lang: state.lang,
    strings: t(),
    liked: state.liked,
    said: state.said,
    onShare: sharePost,
  });
  $('#feed-title').hidden = posts.length === 0;
  const note = $('#feed-note');
  note.hidden = !Array.isArray(state.data.feed) || posts.length > 0;
  note.textContent = t().feedNone;
}

function showError(code, { focus = true } = {}) {
  const strings = t();
  const known = errorKey(strings.errors, code);
  state.errorCode = known;
  const [title, body] = strings.errors[known];
  $('#error-title').textContent = title;
  $('#error-body').textContent = body;

  const primary = $('#error-primary');
  const secondary = $('#error-secondary');
  const oauth = Boolean(state.status?.oauthConfigured);
  const signIn = ['access_denied', 'invalid_state', 'exchange_failed', 'reauthorize', 'oauth_not_configured'].includes(known);

  if (!signIn) {
    primary.textContent = strings.retry;
    primary.onclick = () => (state.status?.connected ? loadRoasts() : start());
    secondary.textContent = strings.backStart;
    secondary.onclick = backToStart;
  } else {
    if (known === 'reauthorize' && state.status?.mode === 'key' && state.status.keyModeAvailable) {
      primary.textContent = strings.connectAgain;
      primary.onclick = () => connectWith('/api/key');
    } else if (oauth && known !== 'oauth_not_configured') {
      primary.textContent = strings.connectAgain;
      primary.onclick = () => { show('loading'); location.assign('/oauth/start'); };
    } else {
      primary.textContent = strings.demo;
      primary.onclick = () => connectWith('/api/demo', { scenario: 'regular' });
    }
    secondary.textContent = strings.backStart;
    secondary.onclick = backToStart;
  }
  show('error', { focus });
}

// ---------------------------------------------------------------- flows

async function loadRoasts({ focus = true, keepId = null } = {}) {
  const request = ++state.request;
  state.inflight?.abort();
  const controller = new AbortController();
  state.inflight = controller;
  if (!keepId) {
    state.sentSeen = [...state.seen];
    show('loading', { focus: false });
  }
  const query = new URLSearchParams({
    lang: state.lang,
    tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    seen: (keepId ? seenForReload(state.sentSeen, keepId) : state.sentSeen).join(','),
  });
  try {
    const data = await api(`/api/roasts?${query}`, { signal: controller.signal });
    if (request !== state.request) return;
    state.inflight = null;
    // "Another one" may have been pressed while this was on its way.
    const wanted = keepId && (currentRoast()?.id ?? keepId);
    if (!Array.isArray(data.roasts) || !data.roasts.length || !data.metrics) throw new ApiError('bad_response', 502);
    state.data = data;
    state.index = Math.max(0, data.roasts.findIndex((r) => r.id === wanted));
    renderData(focus);
  } catch (error) {
    if (request !== state.request) return;
    state.inflight = null;
    if (error.code === 'not_connected') {
      await backToStart();
      return;
    }
    if (error.code === 'reauthorize') clearPersonal(); // the connection is over
    showError(error.code);
  }
}

/** Hidden is not gone: everything read from the account leaves the DOM with the connection. */
function clearPersonal() {
  state.data = null;
  state.index = 0;
  state.liked.clear();
  state.said.clear();
  for (const id of ['#feed', '#facts', '#pinned-who', '#profile-who']) $(id).replaceChildren();
  for (const id of ['#count-workouts', '#facts-title', '#roast-text', '#evidence', '#feed-note', '#empty-title', '#empty-evidence']) $(id).textContent = '';
  for (const id of ['#mascot', '#share-canvas']) $(id).removeAttribute('aria-label');
  const mascot = $('#mascot');
  mascot.src = '/mascot/smug.webp';
  mascot.dataset.mood = 'smug';
  mascot.alt = '';
  poster.token++; // a drawing still under way must not come back
  poster.file = null;
  poster.source = null;
  const canvas = $('#share-canvas');
  canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
}

async function connectWith(path, body) {
  const buttons = document.querySelectorAll('#demo, #key-connect, #error-primary, #error-secondary');
  if (state.screen === 'loading') return;
  for (const b of buttons) b.setAttribute('disabled', '');
  state.notice = false;
  clearPersonal();
  show('loading');
  try {
    await post(path, body);
    await refreshStatus();
    await loadRoasts();
  } catch (error) {
    showError(error.code);
  } finally {
    for (const b of buttons) b.removeAttribute('disabled');
  }
}

function dropInflight() {
  state.request++;
  state.inflight?.abort();
  state.inflight = null;
}

async function backToStart() {
  dropInflight();
  try {
    if (!state.status) await refreshStatus();
    if (state.status.connected) {
      await post('/api/disconnect');
      await refreshStatus();
    }
  } catch (error) {
    showError(error.code);
    return;
  }
  clearPersonal();
  show('landing');
}

async function disconnect() {
  const confirm = $('#disconnect-confirm');
  confirm.disabled = true;
  $('#disconnect-error').hidden = true;
  try {
    await post('/api/disconnect');
    dropInflight();
    clearPersonal();
    state.notice = true;
    await refreshStatus();
    $('#disconnect-dialog').close();
    show('landing');
  } catch {
    $('#disconnect-error').hidden = false;
  } finally {
    confirm.disabled = false;
  }
}

async function start() {
  const params = new URLSearchParams(location.search);
  const error = params.get('error');
  if (location.search) history.replaceState(null, '', location.pathname);
  show('loading', { focus: false });
  try {
    await refreshStatus();
  } catch (e) {
    showError(e.code === 'offline' ? 'offline' : e.code, { focus: false });
    return;
  }
  if (error) showError(error, { focus: false });
  else if (state.status.connected) await loadRoasts({ focus: false });
  else show('landing', { focus: false });
}

// ---------------------------------------------------------------- share

const poster = { file: null, token: 0, story: false, /** @type {any} */ source: null };

async function loadImage(src) {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
}

/** What both kinds of card carry: whose name was crossed out, and whether the data is invented. */
const cardChrome = () => ({
  you: state.data.you || t().you,
  gorilla: t().gorilla,
  demo: state.data.mode === 'demo',
  demoStamp: t().demoStamp,
  tagline: t().tagline,
  disclaimer: t().disclaimer,
});

function sharePinned() {
  const roast = currentRoast();
  if (!roast) return;
  openShare(`HEVY PET: ${roast.text}`, async (canvas, current) => {
    const [image, avatar] = await Promise.all([loadImage(`/mascot/${MOOD_FILE[roast.mood] ?? 'smug'}.webp`), loadImage('/mascot/avatar.png')]);
    if (!current()) return;
    drawPoster(canvas, {
      ...cardChrome(),
      text: roast.text,
      metric: roast.metric,
      image,
      avatar,
      windowNote: posterWindow(t(), state.data.metrics),
    });
  });
}

function sharePost(post) {
  openShare(`HEVY PET: ${post.title || t().untitled}`, async (canvas, current) => {
    const mood = MOOD_FILE[post.mood] ?? 'smug';
    const [image, avatar] = await Promise.all([loadImage(`/mascot/${mood}.webp`), loadImage('/mascot/avatar.png')]);
    if (!current()) return;
    drawStolenPost(canvas, { ...cardChrome(), post, lang: state.lang, strings: t(), image, avatar });
  });
}

/** @param {string} label @param {(canvas: any, current: () => boolean) => Promise<void>} draw */
function openShare(label, draw) {
  poster.source = draw;
  poster.story = false;
  $('#share-canvas').setAttribute('aria-label', label);
  $('#share-dialog').showModal();
  renderPoster();
}

async function renderPoster() {
  const token = ++poster.token;
  const current = () => token === poster.token;
  poster.file = null;
  const canvas = $('#share-canvas');
  const download = $('#share-download');
  download.disabled = true;
  $('#share-native').hidden = true;
  $('#share-note').hidden = true;
  $('#format-post').setAttribute('aria-pressed', String(!poster.story));
  $('#format-story').setAttribute('aria-pressed', String(poster.story));
  canvas.height = poster.story ? 1920 : 1350; // also clears the previous drawing
  try {
    await poster.source(canvas, current);
    if (!current()) return;
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('no blob');
    if (!current()) return;
    poster.file = new File([blob], poster.story ? 'hevy-pet-story.png' : 'hevy-pet.png', { type: 'image/png' });
    download.disabled = false;
    // Built ahead of time so the share call happens directly inside the click.
    $('#share-native').hidden = !navigator.canShare?.({ files: [poster.file] });
  } catch {
    if (current()) showShareNote(t().drawFailed);
  }
}

function showShareNote(message) {
  const note = $('#share-note');
  note.textContent = message;
  note.hidden = false;
}

function downloadPoster() {
  if (!poster.file) return;
  const url = URL.createObjectURL(poster.file);
  const link = document.createElement('a');
  link.href = url;
  link.download = poster.file.name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

async function sharePoster() {
  if (!poster.file) return;
  try {
    await navigator.share({ files: [poster.file] });
  } catch (error) {
    if (error.name !== 'AbortError') showShareNote(t().shareFailed);
  }
}

// ---------------------------------------------------------------- events

$('#demo').addEventListener('click', () => connectWith('/api/demo', { scenario: 'regular' }));
$('#key-connect').addEventListener('click', () => connectWith('/api/key'));
$('#connect').addEventListener('click', (event) => {
  if (event.metaKey || event.ctrlKey || event.shiftKey) return;
  show('loading');
});
$('#next-roast').addEventListener('click', () => {
  if (!state.data) return;
  state.index = (state.index + 1) % state.data.roasts.length;
  renderRoast();
});
$('#empty-retry').addEventListener('click', () => loadRoasts());

$('#lang-toggle').addEventListener('click', () => {
  state.lang = state.lang === 'es' ? 'en' : 'es';
  store.set('hevypet.lang', state.lang);
  applyLanguage();
  if (state.screen === 'error') showError(state.errorCode, { focus: false });
  else if (state.screen === 'dashboard' || state.screen === 'empty') {
    loadRoasts({ focus: false, keepId: currentRoast()?.id ?? 'none' });
  } else if (state.screen === 'loading' && state.inflight) {
    loadRoasts({ focus: false }); // replace the request made in the old language
  }
});

$('#share-open').addEventListener('click', sharePinned);
$('#nav-share').addEventListener('click', () => (feedPosts().length ? sharePost(feedPosts()[0]) : sharePinned()));
$('#format-post').addEventListener('click', () => { poster.story = false; renderPoster(); });
$('#format-story').addEventListener('click', () => { poster.story = true; renderPoster(); });
$('#feed-refresh').addEventListener('click', () => loadRoasts({ focus: false, keepId: currentRoast()?.id ?? 'none' }));
$('#share-download').addEventListener('click', downloadPoster);
$('#share-native').addEventListener('click', sharePoster);
$('#share-close').addEventListener('click', () => $('#share-dialog').close());

$('#disconnect').addEventListener('click', () => {
  $('#disconnect-error').hidden = true;
  $('#disconnect-dialog').showModal();
});
$('#disconnect-confirm').addEventListener('click', disconnect);
$('#disconnect-cancel').addEventListener('click', () => $('#disconnect-dialog').close());

// Coming back with the browser's Back button from Hevy must not leave the loading screen stuck.
window.addEventListener('pageshow', (event) => {
  if (event.persisted) start();
});

applyLanguage();
start();

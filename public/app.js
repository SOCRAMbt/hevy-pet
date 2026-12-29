import { STRINGS } from './i18n.js';
import { UI_STRINGS } from './strings-ui.js';
import { closeOnBackdrop, goTo, resetHistory, watchHistory } from './history.js';
import { drawArgument, drawCustody, drawPoster, drawStolenPost } from './share.js';
import { loadImage, downloadFile, shareFile } from './media.js';
import { openReport, clearReport, cardText } from './report.js';
import { renderProfile } from './profile.js';
import { playTakeover } from './takeover.js';
import { renderFeed, fillWho } from './feed.js';
import { buzz, clearToast, confetti, countUp, invite, loadingLines, replay, startDelight, toast } from './delight.js';
import { MOOD_FILE, artSrc, errorKey, isSmallAccount, plainWeights, posterWindow, seenForReload, withUnits } from './logic.js';

/** @returns {any} */
const $ = (selector) => document.querySelector(selector);
const SCREENS = ['landing', 'loading', 'dashboard', 'empty', 'error'];
const SEEN_MAX = 60;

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
  unit: store.get('hevypet.unit') === 'lb' ? 'lb' : 'kg',
  view: 'feed',
  /** Id of a workout that arrived since the last visit, if any. */
  away: null,
  /** The agreement is offered once by itself. */
  offered: false,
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
const t = () => ({ ...STRINGS[state.lang], ...UI_STRINGS[state.lang] });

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
  loadingLines($('#loading-line'), screen === 'loading' ? t().loadingLines : null);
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
  // Without Connect Hevy the demo is the only way in, so it looks like it.
  $('#demo').classList.toggle('btn-primary', state.status?.oauthConfigured === false);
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
  renderUnit();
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
  const text = units(roast.text, roast);
  headline.textContent = text;
  headline.dataset.size = text.length > 130 ? 'long' : text.length > 80 ? 'medium' : 'short';
  $('#evidence').textContent = units(roast.evidence, roast);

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
    $('#empty-title').textContent = units(roast?.text, roast);
    $('#empty-evidence').textContent = units(roast?.evidence, roast);
    if (roast) markSeen(roast.id);
    show('empty', { focus });
    return;
  }
  $('#new-banner').hidden = !isSmallAccount(state.data.metrics);
  markAway();
  renderIdentity();
  renderFacts();
  renderRoast();
  renderStolen();
  renderExtras();
  show('dashboard', { focus });
  if (focus) countWorkouts();
  if (!store.get(stateKey('takeover'))) {
    store.set(stateKey('takeover'), '1');
    takeover();
  }
}

// Only the volume joke writes plain "kg"; every other line may quote a user's own title, which stays as typed.
const units = (text, roast) => (/\bkg\b/.test(roast?.metric?.label ?? '') ? plainWeights : withUnits)(text, state.lang, state.unit);
const reportCards = () => (Array.isArray(state.data?.report?.cards) ? state.data.report.cards : []);
const windowDays = () => state.data?.metrics?.windowDays ?? 90;

const stateKey = (name) => `hevypet.${name}${state.data?.mode === 'demo' ? '.demo' : ''}`;

/** Only the newest workout's id and time are remembered, to tell a later visit what is new. */
function markAway() {
  const newest = feedPosts()[0];
  if (!newest) return;
  let last = null;
  try { last = JSON.parse(store.get(stateKey('last')) || 'null'); } catch { /* unreadable: treat as a first visit */ }
  if (last?.id && newest.id !== last.id && Date.parse(newest.startTime) > last.at) state.away = newest.id;
  store.set(stateKey('last'), JSON.stringify({ id: newest.id, at: Date.parse(newest.startTime) }));
}

const CUSTODY_AFTER = 5;
const replyCount = () => [...state.said.values()].reduce((total, ids) => total + ids.length, 0);

function renderOffer() {
  $('#custody-offer').hidden = !state.data.custody || replyCount() < CUSTODY_AFTER;
}

function countReply() {
  renderOffer();
  if (!state.data.custody || replyCount() < CUSTODY_AFTER || state.offered) return;
  state.offered = true;
  // After his comeback has landed, and never on top of another dialog.
  setTimeout(() => { if (state.data && !document.querySelector('dialog[open]')) openCustody(); }, 1600);
}

/** The agreement's words come from the server, with the real counts already in them. */
const custodyText = (value) => units(value?.[state.lang]);
const custodyClauses = () => (state.data.custody?.clauses ?? []).map(custodyText);

function openCustody() {
  const { custody } = state.data;
  if (!custody) return;
  $('#custody-title').textContent = custodyText(custody.title);
  $('#custody-sign').textContent = custodyText(custody.sign);
  $('#custody-after').textContent = custodyText(custody.signed);
  $('#custody-clauses').replaceChildren(...custodyClauses().map((text) => {
    const item = document.createElement('li');
    item.textContent = text;
    return item;
  }));
  $('#custody-window').textContent = posterWindow(t(), state.data.metrics);
  $('#custody-after').hidden = true;
  $('#custody-sign').hidden = false;
  $('#custody-export').hidden = true;
  $('#custody-stamp').hidden = true;
  $('#custody-dialog').showModal();
}

function signCustody() {
  $('#custody-sign').hidden = true;
  $('#custody-after').hidden = false;
  $('#custody-export').hidden = false;
  $('#custody-export').focus();
  $('#custody-stamp').hidden = false;
  confetti();
  buzz([20, 40, 60]);
}

function shareCustody() {
  $('#custody-dialog').close();
  const title = custodyText(state.data.custody.title);
  openShare(`HEVY PET: ${title}`, async (canvas, current) => {
    const [image, avatar] = await Promise.all([loadImage('/mascot/celebrating.webp'), loadImage('/mascot/avatar.png')]);
    if (!current()) return;
    const signed = new Intl.DateTimeFormat(locale(), { dateStyle: 'long' }).format(new Date());
    drawCustody(canvas, {
      ...cardChrome(), heading: title, clauses: custodyClauses(), signed: t().custodySigned.replace('{date}', signed),
      stamp: t().custodyStamp, window: posterWindow(t(), state.data.metrics), image, avatar,
    });
  });
}

function shareArgument(post, reply) {
  openShare(`HEVY PET: ${reply.you?.[state.lang] ?? ''}`, async (canvas, current) => {
    const [image, avatar] = await Promise.all([loadImage(`/mascot/${MOOD_FILE[post.mood] ?? 'smug'}.webp`), loadImage('/mascot/avatar.png')]);
    if (!current()) return;
    drawArgument(canvas, { ...cardChrome(), post, reply, lang: state.lang, unit: state.unit, strings: t(), image, avatar });
  });
}

function takeover() {
  if (state.data.coverage?.complete === false || !(state.data.metrics.workouts > 1)) return;
  playTakeover({ you: state.data.you, count: state.data.metrics.workouts ?? 0, days: windowDays(), strings: t() });
}

/** The report entry points and his profile page. Each one is simply absent when its data is. */
function renderExtras() {
  const cards = reportCards();
  $('#report-card').hidden = cards.length === 0;
  $('#nav-report').hidden = cards.length === 0;
  const first = cards.length ? cardText(cards[0], state.lang, state.unit) : null;
  $('#report-teaser').textContent = first ? `${first.big} ${first.label}` : '';
  renderProfile($('#profile-page'), state.data, { lang: state.lang, unit: state.unit, strings: t() });
}

function setView(view) {
  const arrived = view === 'profile' && state.view !== 'profile';
  state.view = view;
  document.body.dataset.view = view;
  for (const link of document.querySelectorAll('.nav a[data-view]')) {
    if (link.getAttribute('data-view') === view) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  if (arrived && state.data) countWorkouts();
}

function renderUnit() {
  const button = $('#unit-toggle');
  button.textContent = state.unit;
  button.setAttribute('aria-label', t().unitLabel.replace('{unit}', state.unit).replace('{other}', state.unit === 'kg' ? 'lb' : 'kg'));
}

function showReport() {
  const cards = reportCards();
  if (!cards.length) return;
  openReport({ cards, lang: state.lang, unit: state.unit, strings: t(), chrome: cardChrome(), windowNote: posterWindow(t(), state.data.metrics) });
}

function renderIdentity() {
  for (const id of ['#pinned-who', '#profile-who']) fillWho($(id), state.data.you, t());
  $('#count-label').textContent = t().countLabel.replace('{days}', String(windowDays()));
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
    unit: state.unit,
    demo: state.data.mode === 'demo',
    days: windowDays(),
    away: state.away,
    onArgument: shareArgument,
    onReply: countReply,
  });
  renderOffer();
  $('#feed-title').hidden = posts.length === 0;
  const note = $('#feed-note');
  note.hidden = !Array.isArray(state.data.feed) || posts.length > 0;
  note.textContent = t().feedNone;
}

const countWorkouts = () => countUp($('#count-workouts'), state.data?.metrics?.workouts ?? 0, (n) => new Intl.NumberFormat(locale()).format(n));

/** Errors that mean the sign-in itself has to start again. Everything else is worth retrying. */
const SIGN_IN = ['access_denied', 'invalid_state', 'exchange_failed', 'reauthorize', 'oauth_not_configured'];

/** Attempts in a row that did not go through. He takes each one worse, up to the fourth. */
let failures = 0;

function fail(code, options) {
  if (!SIGN_IN.includes(errorKey(t().errors, code))) failures += 1;
  showError(code, options);
  replay($('#cry'), 'bump');
}

/** Something went through. If he had been crying, he pretends he had not. */
function recovered() {
  if (failures > 1) toast(t().recovered);
  failures = 0;
}

const CRY_ART = ['shocked', 'sad-2', 'sad-3', 'sad-4'];

/** All four are fetched while there is still a connection: offline is exactly when they are needed. */
function preloadCry() {
  const box = $('#cry');
  for (let stage = 2; stage <= CRY_ART.length; stage++) {
    const image = document.createElement('img');
    image.dataset.art = String(stage);
    image.dataset.testid = 'error-art';
    image.alt = '';
    image.hidden = true;
    // A missing drawing leaves the surprised one in its place.
    image.addEventListener('error', () => { image.dataset.missing = 'true'; if (!image.hidden) paintCry(Number($('#screen-error').dataset.stage)); });
    image.src = `/mascot/${CRY_ART[stage - 1]}.webp`;
    box.prepend(image);
  }
}

function paintCry(stage) {
  $('#screen-error').dataset.stage = String(stage);
  const images = /** @type {HTMLImageElement[]} */ ([...document.querySelectorAll('#cry img')]);
  const wanted = images.find((i) => i.dataset.art === String(stage) && !i.dataset.missing) ?? images.find((i) => i.dataset.art === '1');
  for (const image of images) {
    image.hidden = image !== wanted;
    image.alt = image === wanted ? t().cryAlt[Math.max(0, stage - 1)] : '';
  }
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
  const signIn = SIGN_IN.includes(known);
  const stage = signIn ? 0 : Math.min(CRY_ART.length, Math.max(1, failures));
  paintCry(stage);
  const cry = $('#cry-line');
  cry.hidden = signIn;
  cry.textContent = signIn ? '' : strings.cryLines[stage - 1];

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

async function loadRoasts({ focus = true, keepId = null, quiet = false } = {}) {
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
    recovered();
    renderData(focus);
  } catch (error) {
    if (request !== state.request) return;
    state.inflight = null;
    if (error.code === 'not_connected') {
      await backToStart();
      if (state.screen === 'landing') {
        $('#landing-note').textContent = t().sessionGone;
        $('#landing-note').hidden = false;
      }
      return;
    }
    if (error.code === 'reauthorize') clearPersonal(); // the connection is over
    else if (quiet && state.data) { toast(t().refreshFailed); return; } // keep what is already on screen
    fail(error.code);
  }
}

/** Hidden is not gone: everything read from the account leaves the DOM with the connection. */
function clearPersonal() {
  state.data = null;
  state.index = 0;
  state.liked.clear();
  clearReport();
  state.away = null;
  state.offered = false;
  $('#custody-dialog').close();
  $('#custody-offer').hidden = true;
  for (const id of ['#custody-title', '#custody-clauses', '#custody-window', '#custody-after']) $(id).replaceChildren();
  resetHistory();
  $('#takeover').close();
  $('#report-dialog').close();
  for (const id of ['#profile-page', '#report-teaser']) $(id).replaceChildren();
  for (const id of ['#report-card', '#nav-report']) $(id).hidden = true;
  state.said.clear();
  clearToast();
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
    fail(error.code);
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
    fail(error.code);
    return;
  }
  recovered();
  forgetNewest();
  clearPersonal();
  show('landing');
}

/** The newest workout's id and time, remembered for real and demo accounts alike. */
function forgetNewest() {
  try {
    for (const key of ['hevypet.last', 'hevypet.last.demo']) localStorage.removeItem(key);
  } catch { /* storage blocked: there is nothing to remove */ }
}

async function disconnect() {
  const confirm = $('#disconnect-confirm');
  confirm.disabled = true;
  $('#disconnect-error').hidden = true;
  try {
    await post('/api/disconnect');
    dropInflight();
    clearPersonal();
    forgetNewest();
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
    fail(e.code, { focus: false });
    return;
  }
  if (error) showError(error, { focus: false });
  else if (state.status.connected) await loadRoasts({ focus: false });
  else {
    recovered();
    show('landing', { focus: false });
  }
}

// ---------------------------------------------------------------- share

const poster = { file: null, token: 0, story: false, /** @type {any} */ source: null };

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
  openShare(`HEVY PET: ${units(roast.text, roast)}`, async (canvas, current) => {
    const [image, avatar] = await Promise.all([loadImage(`/mascot/${MOOD_FILE[roast.mood] ?? 'smug'}.webp`), loadImage('/mascot/avatar.png')]);
    if (!current()) return;
    drawPoster(canvas, {
      ...cardChrome(),
      text: units(roast.text, roast),
      image,
      avatar,
      windowNote: posterWindow(t(), state.data.metrics),
    });
  });
}

function sharePost(post) {
  openShare(`HEVY PET: ${post.title || t().untitled}`, async (canvas, current) => {
    const mood = MOOD_FILE[post.mood] ?? 'smug';
    const [image, avatar, ...arts] = await Promise.all([loadImage(`/mascot/${mood}.webp`), loadImage('/mascot/avatar.png'),
      ...(post.exercises ?? []).map((ex) => loadImage(artSrc(ex.art)).catch(() => null))]);
    if (!current()) return;
    drawStolenPost(canvas, { ...cardChrome(), post, lang: state.lang, unit: state.unit, strings: t(), image, avatar, arts });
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
  downloadFile(poster.file);
  saved($('#share-download'));
}

/** The button itself says it worked, then goes back to its own name. */
function saved(button) {
  button.textContent = t().savedShort;
  buzz();
  toast(t().savedToast);
  setTimeout(() => { button.textContent = t()[button.getAttribute('data-i18n')]; }, 1800);
}

async function sharePoster() {
  if (!poster.file) return;
  try {
    await shareFile(poster.file, t().inviteText);
  } catch (error) {
    if (error.name !== 'AbortError') showShareNote(t().shareFailed);
  }
}

// ---------------------------------------------------------------- events

$('#demo').addEventListener('click', () => connectWith('/api/demo', { scenario: 'regular' }));
$('#key-connect').addEventListener('click', () => connectWith('/api/key'));
$('#connect').addEventListener('click', (event) => {
  if (event.metaKey || event.ctrlKey || event.shiftKey) return;
  // Leaving for Hevy without a connection would land on the browser's own error page.
  if (!navigator.onLine) {
    event.preventDefault();
    fail('offline');
    return;
  }
  show('loading');
});
$('#next-roast').addEventListener('click', () => {
  if (!state.data) return;
  state.index = (state.index + 1) % state.data.roasts.length;
  renderRoast();
  replay($('#mascot'), 'hop');
  replay($('#roast-text'), 'swap');
  buzz();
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
$('#nav-report').addEventListener('click', showReport);
$('#report-open').addEventListener('click', showReport);
$('#takeover-replay').addEventListener('click', takeover);
for (const link of document.querySelectorAll('.nav a[data-view]')) {
  link.addEventListener('click', (event) => {
    event.preventDefault();
    goTo(link.getAttribute('data-view'));
  });
}
$('#custody-open').addEventListener('click', openCustody);
$('#custody-sign').addEventListener('click', signCustody);
$('#custody-export').addEventListener('click', shareCustody);
$('#custody-close').addEventListener('click', () => $('#custody-dialog').close());
$('#unit-toggle').addEventListener('click', () => {
  state.unit = state.unit === 'kg' ? 'lb' : 'kg';
  store.set('hevypet.unit', state.unit);
  renderUnit();
  if (state.screen === 'dashboard') {
    renderRoast();
    renderStolen();
    renderExtras();
  } else if (state.screen === 'empty') renderData(false);
});
$('#nav-share').addEventListener('click', () => (feedPosts().length ? sharePost(feedPosts()[0]) : sharePinned()));
$('#format-post').addEventListener('click', () => { poster.story = false; renderPoster(); });
$('#format-story').addEventListener('click', () => { poster.story = true; renderPoster(); });
$('#feed-refresh').addEventListener('click', async (event) => {
  const button = /** @type {HTMLButtonElement} */ (event.currentTarget);
  const known = () => (state.data ? JSON.stringify([state.data.metrics?.workouts, (state.data.feed ?? []).map((p) => p.id)]) : '');
  const before = known();
  button.disabled = true;
  await loadRoasts({ focus: false, keepId: currentRoast()?.id ?? 'none', quiet: true });
  button.disabled = false;
  if (state.screen === 'dashboard' && before === known() && !document.querySelector('.toast')) toast(t().nothingNew);
});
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

for (const id of ['#invite-feed', '#invite-foot']) $(id).addEventListener('click', () => invite(t()));

// Skipping to the content must not count as leaving the page you are on.
$('.skip').addEventListener('click', (event) => {
  event.preventDefault();
  $('#main').focus();
});

function connectivity() {
  $('#offline-pill').hidden = navigator.onLine;
}
window.addEventListener('offline', connectivity);
window.addEventListener('online', () => {
  connectivity();
  // On the crying screen, try again for them.
  if (state.screen === 'error' && state.errorCode === 'offline') $('#error-primary').click();
});

// The tab notices when you look away.
document.addEventListener('visibilitychange', () => {
  const away = document.hidden && Boolean(state.data);
  document.title = away ? t().awayTitle : t().title;
  $('link[rel="icon"]').href = away ? '/mascot/sad-2.webp' : '/mascot/avatar.png';
});

watchHistory(setView, () => Boolean(state.data));
for (const id of ['#share-dialog', '#report-dialog']) closeOnBackdrop($(id));
setView('feed');
applyLanguage();
connectivity();
startDelight({ strings: t, onRefresh: () => $('#feed-refresh').click() });
preloadCry();
start();

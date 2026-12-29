/** His profile page: weekly bars like Hevy's, annotated by him, and the muscle split. All numbers come from the server. */

import { el, formatDuration, formatNumber, formatWhen, icon } from './feed.js';
import { formatWeight, locale, withUnits } from './logic.js';

const METRICS = [['durationMin', 'duration'], ['volumeKg', 'volume'], ['sets', 'sets']];
const view = { metric: 'durationMin', week: -1 };

const weekName = (start, lang) => {
  const date = new Date(`${start}T12:00:00`);
  return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat(locale(lang), { day: 'numeric', month: 'short' }).format(date);
};

/** Hevy's muscle ids, as words. Unknown ids are shown as they come. */
const groupName = (group, strings) => strings.muscleNames[group] ?? String(group).replaceAll('_', ' ');

const setCount = (n, lang, strings) => (n === 1 ? strings.setCountOne : strings.setCount.replace('{n}', formatNumber(n, lang)));

function valueText(metric, value, lang, unit, strings) {
  if (value === null || value === undefined) return metric === 'durationMin' ? strings.noDuration : strings.noVolume;
  if (metric === 'durationMin') return formatDuration(value);
  if (metric === 'volumeKg') return formatWeight(value, lang, unit, 0);
  return setCount(value, lang, strings);
}

function chart(options) {
  const { weeks, lang, unit, strings } = options;
  const box = el('section', { class: 'card', 'data-testid': 'weekly-chart' }, el('h2', { class: 'section-title' }, strings.chartTitle));
  if (!weeks.length) {
    box.append(el('p', { class: 'muted' }, strings.chartNone));
    return box;
  }
  // The note sits under the chart: its length changes with the week, and the bars must not move under a finger.
  const readout = el('p', { class: 'readout', 'aria-live': 'polite' });
  const remark = el('div', { class: 'remark', 'aria-live': 'polite' });
  const top = el('span', { class: 'ymax muted', 'aria-hidden': 'true' });
  const bars = el('div', { class: 'bars' });
  const tabs = el('div', { class: 'formats', role: 'group', 'aria-label': strings.chartMetric });
  // Open on the latest week that has something in it: the running week is often still empty.
  if (view.week < 0 || view.week >= weeks.length) view.week = Math.max(0, weeks.findLastIndex((w) => w.workouts > 0));

  const draw = () => {
    const max = Math.max(1, ...weeks.map((w) => w[view.metric] || 0));
    [...bars.children].forEach((bar, i) => {
      const w = weeks[i];
      bar.setAttribute('aria-pressed', String(i === view.week));
      bar.setAttribute('aria-label', `${strings.weekOf} ${weekName(w.start, lang)}: ${valueText(view.metric, w[view.metric], lang, unit, strings)}`);
      /** @type {HTMLElement} */ (bar.firstChild).style.height = `${((w[view.metric] || 0) / max) * 100}%`;
    });
    const peak = Math.max(0, ...weeks.map((week) => week[view.metric] || 0));
    top.textContent = peak ? valueText(view.metric, peak, lang, unit, strings) : '';
    const w = weeks[view.week];
    const note = !w.noteFor || w.noteFor === view.metric ? withUnits(w.note?.[lang], lang, unit) : '';
    readout.replaceChildren(el('b', {}, valueText(view.metric, w[view.metric], lang, unit, strings)), ` ${strings.weekOf.toLowerCase()} ${weekName(w.start, lang)}`);
    remark.replaceChildren(...(note ? [el('div', { class: 'comment him' },
      el('img', { class: 'avatar avatar-sm', src: '/mascot/avatar.png', alt: '', width: '30', height: '30' }),
      el('p', { class: 'bubble' }, el('b', {}, strings.gorilla), note))] : []));
    for (const tab of tabs.children) tab.setAttribute('aria-pressed', String(tab.getAttribute('data-metric') === view.metric));
  };

  weeks.forEach((w, i) => {
    const bar = el('button', { type: 'button', class: w.note ? 'week noted' : 'week' }, el('span', {}));
    bar.style.setProperty('--i', String(i));
    bar.addEventListener('click', () => { view.week = i; draw(); });
    bars.append(bar);
  });
  for (const [metric, label] of METRICS) {
    const tab = el('button', { type: 'button', 'data-metric': metric }, strings[label]);
    tab.addEventListener('click', () => { view.metric = metric; draw(); });
    tabs.append(tab);
  }
  draw();
  box.append(readout, top, bars, el('p', { class: 'axis muted', 'aria-hidden': 'true' },
    el('span', {}, weekName(weeks[0].start, lang)), el('span', {}, weekName(weeks.at(-1).start, lang))), tabs, remark);
  return box;
}

function split({ muscles, lang, strings }) {
  if (!muscles.length) return null;
  const sorted = [...muscles].sort((a, b) => b.sets - a.sets);
  const max = Math.max(1, sorted[0].sets);
  return el('section', { class: 'card', 'data-testid': 'muscle-split' },
    el('h2', { class: 'section-title' }, strings.muscleTitle),
    el('ul', { class: 'muscles' }, ...sorted.map((m) => {
      const fill = el('span', {});
      fill.style.width = `${(m.sets / max) * 100}%`;
      return el('li', {}, el('span', { class: 'muscle-name' }, groupName(m.group, strings)), el('span', { class: 'track', 'aria-hidden': 'true' }, fill),
        el('span', { class: 'muscle-sets' }, setCount(m.sets, lang, strings)));
    })));
}

/** The records of the posts in the feed, newest first. Only those are known here, and the heading says so. */
function records({ posts, lang, unit, strings }) {
  const rows = posts.flatMap((post) => (post.records ?? []).map((record) => ({ ...record, when: post.startTime })));
  if (!rows.length) return null;
  return el('section', { class: 'card', 'data-testid': 'record-list' },
    el('h2', { class: 'section-title' }, strings.recordsTitle),
    el('p', { class: 'muted small' }, strings.recordsFrom),
    el('ul', { class: 'trophies' }, ...rows.map((row) => el('li', {}, icon('trophy'),
      el('span', { class: 'trophy-name' }, el('b', {}, row.exercise), el('span', { class: 'muted small' }, formatWhen(row.when, lang))),
      el('span', { class: 'trophy-weight' }, formatWeight(row.weightKg, lang, unit))))));
}

/** @param {HTMLElement} container */
export function renderProfile(container, data, { lang, unit, strings }) {
  const weeks = Array.isArray(data.weeks) ? data.weeks : [];
  const muscles = Array.isArray(data.muscles) ? data.muscles : [];
  const allTime = data.allTimeLine?.[lang];
  const claim = allTime && el('p', { class: 'notice', 'data-testid': 'all-time' }, el('b', {}, `${strings.gorilla}: `), withUnits(allTime, lang, unit));
  container.replaceChildren(...[claim, chart({ weeks, lang, unit, strings }), records({ posts: Array.isArray(data.feed) ? data.feed : [], lang, unit, strings }), split({ muscles, lang, strings })].filter(Boolean));
}

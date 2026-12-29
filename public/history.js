/**
 * Browser and Android Back: from his profile it returns to the feed where you left it, and with a dialog open it
 * closes the dialog. One history entry stands for "some dialog is open", so one dialog handing over to another is fine.
 */

/** Scroll position of each view. @type {Record<string, number>} */
const scrolls = {};
let current = 'feed';
let leaving = false;
/** @type {(view: string) => void} */
let show = () => {};

const anyOpen = () => document.querySelector('dialog[open]') !== null;

function sync() {
  if (leaving) return;
  if (anyOpen() && !history.state?.dialog) history.pushState({ view: current, dialog: true }, '');
  else if (!anyOpen() && history.state?.dialog) {
    leaving = true;
    history.back();
  }
}

/** @param {(view: string) => void} render draws a view; @param {() => boolean} hasData */
export function watchHistory(render, hasData) {
  show = render;
  history.scrollRestoration = 'manual';
  history.replaceState(null, '');
  const observer = new MutationObserver(sync);
  for (const dialog of document.querySelectorAll('dialog')) observer.observe(dialog, { attributes: true, attributeFilter: ['open'] });
  window.addEventListener('popstate', (event) => {
    if (leaving) {
      leaving = false;
      sync();
      return;
    }
    if (anyOpen() && !event.state?.dialog) for (const dialog of document.querySelectorAll('dialog[open]')) /** @type {HTMLDialogElement} */ (dialog).close();
    const view = hasData() ? event.state?.view ?? 'feed' : 'feed';
    if (view === current) return;
    current = view;
    show(view);
    window.scrollTo({ top: scrolls[view] ?? 0, behavior: 'instant' });
  });
}

/** A tap on the navigation. */
export function goTo(view) {
  if (view !== current) {
    scrolls[current] = window.scrollY;
    // Going back to the feed undoes the entry the profile added, so Back never ping-pongs between the two.
    if (view === 'feed' && history.state?.view === 'profile') return history.back();
    history.pushState({ view }, '');
    current = view;
  }
  show(view);
  window.scrollTo({ top: 0, behavior: 'instant' });
}

/** A new or ended connection starts on the feed. */
export function resetHistory() {
  current = 'feed';
  for (const view of Object.keys(scrolls)) delete scrolls[view];
  if (history.state?.view === 'profile') history.replaceState({ view: 'feed' }, '');
  show('feed');
}

/** A tap outside a dialog closes it. */
export function closeOnBackdrop(dialog) {
  let outside = false;
  const isOutside = (event) => {
    const box = dialog.getBoundingClientRect();
    return event.target === dialog && (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom);
  };
  // A drag that only ends outside is not a tap outside.
  dialog.addEventListener('pointerdown', (event) => { outside = isOutside(event); });
  dialog.addEventListener('click', (event) => { if (outside && isOutside(event)) dialog.close(); });
}

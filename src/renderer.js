import { mountControls } from './controls.jsx';
import { translate } from './i18n.cjs';

const get = (id) => document.getElementById(id);
const shell = get('shell');
const cover = get('cover');
const track = get('track');
const surface = new URLSearchParams(location.search).get('surface') === 'overlay' ? 'overlay' : 'desktop';
document.body.dataset.surface = surface;
const mac = window.songLens.platform === 'darwin';
if (mac) document.body.dataset.platform = 'mac';

const phaseDetails = {
  'model-unavailable': 'model-unavailableDetail',
  'lyrics-network': 'lyrics-networkDetail',
  'lyrics-model': mac ? 'lyrics-modelMac' : 'lyrics-modelWin',
  'lyrics-timeout': 'lyrics-timeoutDetail',
  silent: mac ? 'silentMac' : 'silentWin',
  'mac-audio': 'mac-audioDetail',
  device: 'deviceDetail',
  'no-match': 'no-matchDetail',
  'rate-limit': 'rate-limitDetail',
  network: 'networkDetail',
};

let phase;
let currentState = { phase: 'idle' };
let locale = 'en';
const busyPhases = new Set(['listening', 'extended', 'model-download', 'transcribing', 'lyrics', 'last-listen']);
let view = 'home';
let presented = false;
let preferences;
let requestPending = false;
let coverRequest = 0;
let textMotion;
let coverMotion;
let buttonMotion;
const media = get('media');
const artwork = get('artwork');
const systemMotion = matchMedia('(prefers-reduced-motion: reduce)');
const rotation = gsap.to('.record-label', {
  rotation: 360, duration: 7, repeat: -1, ease: 'none', paused: true, force3D: false,
}).timeScale(0);

const updateControls = mountControls(surface, runScanAction);

function updateRotation() {
  const running = view === 'home' && motionEnabled() && busyPhases.has(phase);
  if (running) rotation.paused(false);
  gsap.to(rotation, {
    timeScale: running ? 1 : 0, duration: motionEnabled() ? 0.65 : 0, overwrite: true, ease: 'power2.out',
    onComplete: () => { if (!running) rotation.pause(); },
  });
}

function motionEnabled() {
  return presented && !systemMotion.matches && !preferences?.settings.reduceMotion;
}

function revealText() {
  textMotion?.kill();
  const elements = view === 'settings'
    ? [get('settings-title')]
    : phase === 'match'
      ? [get('track-title'), get('track-artist'), get('track-actions')]
      : [get('status-title'), get('status-detail')];
  const visible = elements.filter((element) => !element.hidden);
  if (!motionEnabled()) {
    gsap.set(visible, { opacity: 1, y: 0, filter: 'blur(0px)' });
    return;
  }
  textMotion = gsap.fromTo(visible, {
    opacity: 0, y: 7, filter: 'blur(6px)',
  }, {
    opacity: 1, y: 0, filter: 'blur(0px)', duration: 0.58,
    stagger: 0.082, ease: 'power2.out', force3D: false,
  });
}

function revealCover() {
  coverMotion?.kill();
  if (!motionEnabled() || view !== 'home' || artwork.hidden) {
    gsap.set(artwork, { opacity: 1, xPercent: 0, clipPath: 'inset(0%)' });
    gsap.set(cover, { scale: 1, filter: 'blur(0px)' });
    return;
  }
  coverMotion = gsap.timeline({ defaults: { ease: 'power3.out', force3D: false } });
  coverMotion.fromTo(artwork, {
    xPercent: 7, opacity: 0, clipPath: 'inset(0% 0% 0% 32%)',
  }, {
    xPercent: 0, opacity: 1, clipPath: 'inset(0% 0% 0% 0%)', duration: 0.76,
  }).fromTo(cover, {
    scale: 1.09, filter: 'blur(8px)',
  }, {
    scale: 1, filter: 'blur(0px)', duration: 0.9,
  }, 0);
}

function clearCover() {
  coverRequest++;
  coverMotion?.kill();
  media.classList.remove('has-cover');
  artwork.hidden = true;
  cover.hidden = true;
  cover.removeAttribute('src');
}

function showTrack(song) {
  get('match-origin').hidden = song.source !== 'lyrics';
  get('track-title').textContent = song.title;
  get('track-artist').textContent = song.artist;
  get('track-artist').hidden = !song.artist;
  clearCover();
  if (!song.cover) return;
  const request = coverRequest;
  cover.src = song.cover;
  cover.decode().then(() => {
    if (request !== coverRequest) return;
    artwork.hidden = false;
    cover.hidden = false;
    media.classList.add('has-cover');
    revealCover();
  }).catch(() => {
    if (request === coverRequest) clearCover();
  });
}

function renderStatus(state) {
  get('status-title').textContent = translate(locale, state.phase) || translate(locale, 'error');
  const description = get('status-detail');
  const detail = state.phase === 'model-download'
    ? '574 MB · ' + (state.progress ?? 0) + '%'
    : translate(locale, phaseDetails[state.phase]);
  description.textContent = detail;
  description.hidden = !detail;
}

function renderRecognition(state) {
  currentState = state;
  if (state.phase === 'model-download') {
    renderStatus(state);
  }
  if (phase === state.phase) return;
  const oldButton = get('scan').getBoundingClientRect();
  buttonMotion?.cancel();
  phase = state.phase;
  document.body.dataset.phase = phase;
  const busy = busyPhases.has(phase);
  document.body.dataset.searching = String(busy);
  const matched = phase === 'match';
  updateControls({ busy, match: matched ? state.track : null });
  get('status').hidden = matched;
  track.hidden = !matched;
  get('track-actions').hidden = !matched;
  if (matched) {
    showTrack(state.track);
  } else {
    clearCover();
    renderStatus(state);
  }
  if (view === 'home') revealText();
  updateRotation();
  if (view === 'home' && motionEnabled()) {
    const scan = get('scan');
    const newButton = scan.getBoundingClientRect();
    const offset = `${oldButton.x - newButton.x}px ${oldButton.y - newButton.y}px`;
    buttonMotion = scan.animate([{ translate: offset }, { translate: '0px 0px' }], {
      duration: 360, easing: 'cubic-bezier(.2,.75,.2,1)',
    });
  }
}

function renderSettings(model) {
  preferences = model;
  locale = model.locale;
  document.documentElement.lang = locale;
  get('home').setAttribute('aria-label', translate(locale, 'searchView'));
  get('match-origin').textContent = translate(locale, 'lyricMatch');
  get('settings-title').textContent = translate(locale, 'settings');
  renderStatus(currentState);
  document.body.dataset.reduced = String(model.settings.reduceMotion);
  if (!motionEnabled()) {
    textMotion?.progress(1).kill();
    coverMotion?.progress(1).kill();
    buttonMotion?.cancel();
  }
  updateRotation();
  updateControls({ preferences: model });
}

function renderPresentation(state) {
  const changed = view !== state.view;
  const opening = state.visible && !presented;
  const closing = !state.visible && presented && surface === 'overlay';
  presented = state.visible;
  view = state.view;
  document.body.dataset.visible = String(presented);
  document.body.dataset.view = view;
  if (closing) {
    const transitions = shell.getAnimations().map((animation) => animation.finished);
    Promise.allSettled(transitions).then(() => {
      if (!presented) void window.songLens.dismissed(state.dismissal);
    });
  }
  const inSettings = view === 'settings';
  if (changed) updateControls({ view });
  get('home').hidden = inSettings;
  get('settings').hidden = !inSettings;
  if (presented && (changed || opening)) {
    if (changed) revealText();
    requestAnimationFrame(() => {
      get(view).focus({ preventScroll: true });
    });
  }
  updateRotation();
}

async function runScanAction() {
  if (requestPending) return;
  requestPending = true;
  try {
    if (busyPhases.has(phase)) await window.songLens.cancel();
    else await window.songLens.start();
  } catch {
    renderRecognition({ phase: 'error' });
  } finally {
    requestPending = false;
  }
}

systemMotion.addEventListener('change', () => {
  if (preferences) renderSettings(preferences);
});
document.addEventListener('keydown', (event) => {
  if (event.defaultPrevented || event.isComposing) return;
  if (event.key === 'Escape' && (event.target.closest('[role="listbox"], [role="option"]') || document.querySelector('[role="combobox"][aria-expanded="true"]'))) return;
  if (event.key === 'Escape' && (view === 'settings' || surface === 'overlay')) {
    event.preventDefault();
    if (view === 'settings') void window.songLens.view('home');
    else if (surface === 'overlay') void window.songLens.hide();
  } else if (event.key === 'Enter' && view === 'home' && !event.repeat
    && !event.target.closest('button, input, select')) {
    event.preventDefault();
    void runScanAction();
  }
});

window.songLens.onState(renderRecognition);
window.songLens.onPresentation(renderPresentation);
window.songLens.onSettings(renderSettings);
window.songLens.onUpdate((update) => updateControls({ update }));
window.songLens.model().then((model) => {
  updateControls({ update: model.update });
  renderSettings(model);
  renderPresentation(model);
  renderRecognition(model.recognition);
});

if (surface === 'overlay') {
  new ResizeObserver(() => {
    const gutter = parseFloat(getComputedStyle(document.body).paddingTop);
    void window.songLens.resize(Math.ceil(shell.offsetHeight + 2 * gutter));
  }).observe(shell);
}

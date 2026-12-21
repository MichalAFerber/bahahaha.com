// The big red button: five tiers of a recorded studio audience, with a matching buzz
// on phones that have one. A link with a number, /<n>/at/<phrase>, plays laugh n on
// every press instead. The link maker and the docs play their laughs through here too.
//
// The recordings are in public/sounds, and laugh-clips.js numbers them. They play
// through Web Audio (fetch, then decodeAudioData), so the policy in public/_headers
// needs no media-src: a same-origin fetch is connect-src 'self'. Nothing downloads
// before it is needed, except the first laugh a page will play, which is fetched once
// the page is idle so that the first press plays at once. A file is decoded on the
// press that needs it.
import { CLIPS } from './laugh-clips.js';
import { clipFromUrl } from './phrase.js';

// The usual escalation: set B, the laugh track, one clip per tier.
export const TIERS = [
  { n: 6, name: 'Polite Studio Titter', label: 'heh', buzz: [18] },
  { n: 7, name: 'Obligatory Dad-Joke Groan', label: 'HA', buzz: [22, 30, 28] },
  { n: 8, name: 'Prerecorded Sitcom Laugh', label: 'HAHA', buzz: [16, 24, 16, 24, 16, 24, 20] },
  {
    n: 9,
    name: 'Two-Drink-Minimum Comedy Club',
    label: 'AHAHA',
    buzz: [12, 16, 12, 16, 12, 16, 12, 16, 30],
  },
  { n: 10, name: 'Entire Studio Audience Loses It', label: 'BAHAHA', buzz: [40, 30, 40, 30, 50, 40, 80] },
];

// The clips are matched at -18 LUFS with peaks under -1.5 dBFS, so the limiter sits
// above them and only stops a stray peak from clipping. These are the settings the
// laughs were chosen by ear with.
const VOLUME = 1;

let ctx = null;
let master = null;
let playing = [];
let turn = 0; // the latest request to play; a slow file must not play over a newer one
let sound = true;
const downloads = new Map(); // file -> Promise<ArrayBuffer>, fetched ahead of a press
const decoded = new Map(); // file -> Promise<AudioBuffer>, decoded on a press

const clipNumbered = (n) => CLIPS.find((clip) => clip.n === n);

function ensureAudio() {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return false;
  if (!ctx) {
    // iOS mutes Web Audio with the ring/silent switch unless the page asks for
    // playback (Safari 17+). Someone who pressed the button wants to hear it.
    if (navigator.audioSession) navigator.audioSession.type = 'playback';
    ctx = new AudioCtx();
    master = ctx.createGain();
    master.gain.value = VOLUME;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -1;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.1;
    master.connect(limiter);
    limiter.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return true;
}

function stopPlaying() {
  turn += 1; // a file still on its way stays silent
  if (!ctx) return;
  const now = ctx.currentTime;
  for (const { source, gain } of playing) {
    gain.gain.cancelScheduledValues(now);
    gain.gain.setTargetAtTime(0.0001, now, 0.015);
    source.stop(now + 0.04);
  }
  playing = [];
}

function download(file) {
  if (!downloads.has(file)) {
    const pending = fetch(file).then((response) => {
      if (!response.ok) throw new Error(`${file}: ${response.status}`);
      return response.arrayBuffer();
    });
    pending.catch(() => downloads.delete(file)); // the next press tries again
    downloads.set(file, pending);
  }
  return downloads.get(file);
}

function decode(file) {
  if (!decoded.has(file)) {
    const pending = download(file).then((bytes) => ctx.decodeAudioData(bytes));
    // Decoding uses up the downloaded bytes, so a failure starts again from the fetch.
    downloads.delete(file);
    pending.catch(() => decoded.delete(file));
    decoded.set(file, pending);
  }
  return decoded.get(file);
}

/**
 * Starts the audio during a touch or a click, before the event that plays. iOS may not
 * count a picker's change event as a tap, and it starts sound only during one.
 */
export function wakeAudio() {
  if (sound) ensureAudio();
}

/** Downloads laugh n, without decoding it, so that the press that plays it starts at once. */
export function prefetchClip(n) {
  const clip = clipNumbered(n);
  if (clip && !decoded.has(clip.file)) download(clip.file);
}

/** Plays laugh n from the start, cutting off whatever was playing. Silent with Sound off. */
export async function playClip(n) {
  const clip = clipNumbered(n);
  if (!sound || !clip || !ensureAudio()) return;
  stopPlaying();
  const mine = turn;
  let buffer;
  try {
    buffer = await decode(clip.file);
  } catch {
    return; // offline, or the file is gone: this press is silent, and the next one tries again
  }
  if (mine !== turn) return;
  const source = ctx.createBufferSource();
  const gain = ctx.createGain();
  source.buffer = buffer;
  source.connect(gain).connect(master);
  const voice = { source, gain };
  source.addEventListener('ended', () => {
    playing = playing.filter((other) => other !== voice);
  });
  source.start();
  playing.push(voice);
}

/** Runs a task once the page has loaded and the browser has a moment. */
function whenIdle(task) {
  const later = () =>
    window.requestIdleCallback ? requestIdleCallback(task, { timeout: 2000 }) : setTimeout(task, 200);
  if (document.readyState === 'complete') later();
  else addEventListener('load', later, { once: true });
}

/** Every button on the page with a data-clip number plays that laugh. */
export function initClipButtons() {
  document.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-clip]');
    if (button) playClip(Number(button.dataset.clip));
  });
}

export function initLaughButton() {
  const button = document.getElementById('laugh-button');
  const caption = document.getElementById('tier-caption');
  const soundToggle = document.getElementById('mute-toggle');
  const fixed = clipNumbered(clipFromUrl(location.href));
  let taps = 0;
  let springTimer = 0;

  whenIdle(() => prefetchClip(fixed ? fixed.n : TIERS[0].n));

  button.addEventListener('click', () => {
    taps += 1;
    const index = fixed ? fixed.tier - 1 : Math.min(taps, TIERS.length) - 1;
    const tier = TIERS[index];
    button.dataset.tier = index + 1;
    button.textContent = tier.label;
    caption.textContent = fixed
      ? `Laugh #${fixed.n}: ${fixed.name}`
      : `Tier ${index + 1} of ${TIERS.length}: ${tier.name}`;

    button.classList.add('is-pressed');
    setTimeout(() => button.classList.remove('is-pressed'), 90);
    button.classList.remove('is-spring');
    void button.offsetWidth; // restarts the animation on a fast second tap
    button.classList.add('is-spring');
    clearTimeout(springTimer);
    springTimer = setTimeout(() => button.classList.remove('is-spring'), 430);

    if (!sound) return;
    navigator.vibrate?.(tier.buzz);
    playClip(fixed ? fixed.n : tier.n);
    if (!fixed && TIERS[index + 1]) prefetchClip(TIERS[index + 1].n);
  });

  soundToggle.addEventListener('click', () => {
    sound = !sound;
    soundToggle.setAttribute('aria-pressed', String(sound));
    if (!sound) {
      stopPlaying();
      navigator.vibrate?.(0);
    }
  });
}

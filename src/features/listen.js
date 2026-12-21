// The listen page: each candidate laugh plays on a tap, beside the five that the button
// synthesizes today, so a set can be chosen by ear. Nothing sounds or downloads until a tap.
//
// The clips go through Web Audio (fetch, then decodeAudioData), not an <audio> element, so
// the policy in public/_headers already allows them: a same-origin fetch is connect-src
// 'self', and there is no media-src to widen.

import { CLIPS } from './laugh-clips.js';

const CLIP_VOLUME = 1;

let ctx = null;
let master = null; // today's synthesized laughs, through laugh.js's own chain
let clipIn = null; // the recordings, through a limiter that only catches stray peaks
let playing = [];
let turn = 0; // which tap is the latest; a slow download must not play over a newer one
const buffers = new Map(); // file -> Promise<AudioBuffer>

function ensureAudio() {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return false;
  if (!ctx) {
    ctx = new AudioCtx();

    // Copied from ensureAudio() in laugh.js, so today's laughs sound as they do on the
    // home page. Keep the two in step until the chosen set replaces them.
    master = ctx.createGain();
    master.gain.value = 0.85;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -18;
    limiter.knee.value = 8;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.12;
    master.connect(limiter);
    limiter.connect(ctx.destination);

    // The clips are already matched in loudness, with peaks under -1.5 dBFS, so this
    // limiter sits above them and only stops a clip from ever clipping.
    clipIn = ctx.createGain();
    clipIn.gain.value = CLIP_VOLUME;
    const guard = ctx.createDynamicsCompressor();
    guard.threshold.value = -1;
    guard.knee.value = 0;
    guard.ratio.value = 20;
    guard.attack.value = 0.002;
    guard.release.value = 0.1;
    clipIn.connect(guard);
    guard.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return true;
}

// Copied from laugh.js.
function stopPlaying() {
  if (!ctx) return;
  const now = ctx.currentTime;
  for (const { source, gain } of playing) {
    gain.gain.cancelScheduledValues(now);
    gain.gain.setTargetAtTime(0.0001, now, 0.015);
    source.stop(now + 0.04);
  }
  playing = [];
}

// Copied from laugh.js: the five synthesized laughs.
function haBurst(start, duration, freq, volume, type) {
  const source = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  source.type = type;
  source.frequency.setValueAtTime(freq, start);
  source.frequency.exponentialRampToValueAtTime(Math.max(70, freq * 0.82), start + duration);
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(Math.min(1800, freq * 3.2), start);
  filter.Q.value = 2.4;
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.018);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  source.connect(filter).connect(gain).connect(master);
  source.start(start);
  source.stop(start + duration + 0.03);
  playing.push({ source, gain });
}

function noiseBurst(start, duration, volume, frequency) {
  const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  }
  const source = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  source.buffer = buffer;
  filter.type = 'bandpass';
  filter.frequency.value = frequency;
  filter.Q.value = 0.9;
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  source.connect(filter).connect(gain).connect(master);
  source.start(start);
  source.stop(start + duration + 0.02);
  playing.push({ source, gain });
}

const LAUGHS = [
  (t) => {
    haBurst(t, 0.11, 210, 0.18, 'triangle');
    haBurst(t + 0.16, 0.1, 198, 0.14, 'triangle');
  },
  (t) => {
    noiseBurst(t, 0.09, 0.22, 1400);
    haBurst(t + 0.05, 0.16, 260, 0.28, 'sawtooth');
    haBurst(t + 0.24, 0.12, 230, 0.2, 'square');
  },
  (t) => {
    [0, 0.16, 0.32, 0.5, 0.66].forEach((offset, i) => {
      haBurst(t + offset, 0.13, 240 + (i % 2) * 18, 0.26, 'sawtooth');
    });
  },
  (t) => {
    [0, 0.09, 0.18, 0.28, 0.37, 0.48, 0.58, 0.7].forEach((offset, i) => {
      haBurst(t + offset, 0.1, 280 + (i % 3) * 35, 0.24, 'square');
      if (i % 2 === 0) noiseBurst(t + offset, 0.05, 0.08, 1800);
    });
  },
  (t) => {
    haBurst(t, 0.28, 160, 0.3, 'sawtooth');
    haBurst(t + 0.3, 0.18, 190, 0.28, 'sawtooth');
    haBurst(t + 0.5, 0.16, 175, 0.26, 'square');
    haBurst(t + 0.7, 0.16, 200, 0.26, 'sawtooth');
    haBurst(t + 0.9, 0.22, 150, 0.3, 'sawtooth');
    haBurst(t + 1.16, 0.34, 130, 0.32, 'sawtooth');
    noiseBurst(t + 0.02, 0.12, 0.1, 900);
  },
];
// End of the copy from laugh.js.

function load(file) {
  if (!buffers.has(file)) {
    const pending = fetch(file)
      .then((response) => {
        if (!response.ok) throw new Error(`${file}: ${response.status}`);
        return response.arrayBuffer();
      })
      .then((bytes) => ctx.decodeAudioData(bytes));
    pending.catch(() => buffers.delete(file)); // the next tap tries again
    buffers.set(file, pending);
  }
  return buffers.get(file);
}

// Marks the button that is sounding and says so in its section's status line.
function mark(button, text) {
  for (const other of document.querySelectorAll('[data-playing]')) {
    if (other !== button) delete other.dataset.playing;
  }
  for (const status of document.querySelectorAll('.listen-set .card-status')) status.textContent = '';
  button.dataset.playing = '';
  button.closest('section').querySelector('.card-status').textContent = text;
}

function done(button, mine, text) {
  if (mine !== turn) return; // a newer tap owns the page now
  delete button.dataset.playing;
  button.closest('section').querySelector('.card-status').textContent = text;
}

async function playClip(button, clip) {
  const mine = ++turn;
  mark(button, `Loading #${clip.n}, ${clip.name}…`);
  let buffer;
  try {
    buffer = await load(clip.file);
  } catch {
    done(button, mine, `#${clip.n} did not load. Tap it to try again.`);
    return;
  }
  if (mine !== turn) return;
  const source = ctx.createBufferSource();
  const gain = ctx.createGain();
  source.buffer = buffer;
  source.connect(gain).connect(clipIn);
  const seconds = `${buffer.duration.toFixed(1)} seconds`;
  source.addEventListener('ended', () => done(button, mine, `#${clip.n}, ${clip.name}: ${seconds}.`));
  source.start();
  playing.push({ source, gain });
  mark(button, `Playing #${clip.n}, ${clip.name}: ${seconds}.`);
}

function playSynth(button, index) {
  const mine = ++turn;
  const first = playing.length;
  LAUGHS[index](ctx.currentTime + 0.01);
  mark(button, `Playing today’s tier ${index + 1}.`);
  const sources = playing.slice(first);
  let left = sources.length;
  for (const { source } of sources) {
    source.addEventListener('ended', () => {
      left -= 1;
      if (left === 0) done(button, mine, `Today’s tier ${index + 1}.`);
    });
  }
}

export function initListenPage() {
  // Safari 17 and later: play through the silent switch, as a media app does.
  if (navigator.audioSession) navigator.audioSession.type = 'playback';

  const clips = new Map(CLIPS.map((clip) => [clip.id, clip]));
  document.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-clip], button[data-synth]');
    if (!button || !ensureAudio()) return;
    stopPlaying();
    if (button.dataset.clip) playClip(button, clips.get(button.dataset.clip));
    else playSynth(button, Number(button.dataset.synth));
  });
}

// The big red button: five tiers of laugh, each synthesized in the browser, with
// a matching buzz on phones that have one.

const TIERS = [
  { name: 'Polite Corporate Chuckle', label: 'heh', buzz: [18] },
  { name: 'Genuine Snort', label: 'HA', buzz: [22, 30, 28] },
  { name: 'Sitcom Studio Laugh', label: 'HAHA', buzz: [16, 24, 16, 24, 16, 24, 20] },
  { name: 'Unhinged Cackle', label: 'AHAHA', buzz: [12, 16, 12, 16, 12, 16, 12, 16, 30] },
  {
    name: 'Full Supervillain Monologue Laugh',
    label: 'MWA',
    buzz: [40, 30, 40, 30, 50, 40, 80],
  },
];

const VOLUME = 0.85;

let ctx = null;
let master = null;
let playing = [];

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
    limiter.threshold.value = -18;
    limiter.knee.value = 8;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.12;
    master.connect(limiter);
    limiter.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return true;
}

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

export function initLaughButton() {
  const button = document.getElementById('laugh-button');
  const caption = document.getElementById('tier-caption');
  const soundToggle = document.getElementById('mute-toggle');
  let taps = 0;
  let sound = true;
  let springTimer = 0;

  button.addEventListener('click', () => {
    taps += 1;
    const index = Math.min(taps, TIERS.length) - 1;
    const tier = TIERS[index];
    button.dataset.tier = index + 1;
    button.textContent = tier.label;
    caption.textContent = `Tier ${index + 1} of ${TIERS.length}: ${tier.name}`;

    button.classList.add('is-pressed');
    setTimeout(() => button.classList.remove('is-pressed'), 90);
    button.classList.remove('is-spring');
    void button.offsetWidth; // restarts the animation on a fast second tap
    button.classList.add('is-spring');
    clearTimeout(springTimer);
    springTimer = setTimeout(() => button.classList.remove('is-spring'), 430);

    if (!sound) return;
    navigator.vibrate?.(tier.buzz);
    if (ensureAudio()) {
      stopPlaying();
      LAUGHS[index](ctx.currentTime + 0.01);
    }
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

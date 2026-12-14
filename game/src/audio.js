// Lantern Pond — synthesized WebAudio sounds. No audio files, ever.
// Everything is oscillators + filtered noise, created lazily on first input
// so browsers never block us for autoplaying.

let ctx = null;
let master = null;
let muted = false;

export function ensureAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
    startAmbience();
  } catch { ctx = null; }
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}
export const isMuted = () => muted;

function tone(freq, dur, type = 'sine', gain = 0.2, slideTo = null, delay = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(master);
  osc.start(t0); osc.stop(t0 + dur + 0.05);
}

function noise(dur, filterFreq, gain = 0.2, type = 'lowpass', delay = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, (ctx.sampleRate * dur) | 0);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buf;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = filterFreq;
  const g = ctx.createGain(); g.gain.value = gain;
  src.connect(f).connect(g).connect(master);
  src.start(t0);
}

export const sfx = {
  castWhoosh() { noise(0.35, 1400, 0.12, 'bandpass'); },
  splash(big = false) {
    noise(big ? 0.5 : 0.3, big ? 700 : 1000, big ? 0.35 : 0.22);
    tone(big ? 220 : 340, 0.25, 'sine', 0.12, 90);
    for (let i = 0; i < (big ? 7 : 4); i++) tone(600 + Math.random() * 700, 0.09, 'sine', 0.05, 300, 0.05 + i * 0.045);
  },
  plip() { tone(880, 0.12, 'sine', 0.16, 420); },                    // a nibble
  bite() { tone(1180, 0.16, 'triangle', 0.28, 520); noise(0.18, 900, 0.18); }, // the plunge!
  strike() { noise(0.22, 2000, 0.16, 'bandpass'); tone(300, 0.18, 'triangle', 0.14, 640); },
  reelClick() { tone(1900 + Math.random() * 500, 0.03, 'square', 0.035); },
  creak() { tone(140 + Math.random() * 60, 0.2, 'sawtooth', 0.045, 90); },
  snap() { noise(0.12, 3200, 0.3, 'highpass'); tone(1500, 0.3, 'sine', 0.14, 200, 0.02); },
  escape() { tone(520, 0.4, 'sine', 0.14, 240); noise(0.3, 800, 0.12); },
  catchFanfare(rarity = 0) {
    const base = [523, 587, 659, 784, 880][Math.min(4, rarity)];
    [0, 4, 7, 12].forEach((semi, i) =>
      tone(base * Math.pow(2, semi / 12), 0.34, 'triangle', 0.18, null, i * 0.11));
    if (rarity >= 3) [16, 19, 24].forEach((semi, i) =>
      tone(base * Math.pow(2, semi / 12), 0.5, 'sine', 0.14, null, 0.45 + i * 0.12));
  },
  coin() { tone(1320, 0.09, 'square', 0.07); tone(1760, 0.16, 'square', 0.07, null, 0.07); },
  buy() { sfx.coin(); tone(880, 0.2, 'triangle', 0.12, null, 0.14); },
  denied() { tone(196, 0.18, 'square', 0.08); tone(165, 0.24, 'square', 0.08, null, 0.13); },
  ui() { tone(740, 0.06, 'sine', 0.08); },
  dayEnd() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.6, 'triangle', 0.14, null, i * 0.28)); },
};

// Gentle looping pond ambience: slow filtered noise (lapping water) plus
// occasional synthesized birdsong / crickets, chosen by the caller via setMood.
let mood = 'day';
export function setMood(m) { mood = m; }

function startAmbience() {
  if (!ctx) return;
  const len = ctx.sampleRate * 3;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) { // pinkish noise
    const white = Math.random() * 2 - 1;
    last = last * 0.96 + white * 0.04;
    data[i] = last * 3.2;
  }
  const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420;
  const g = ctx.createGain(); g.gain.value = 0.055;
  const lfo = ctx.createOscillator(); lfo.frequency.value = 0.11;
  const lfoGain = ctx.createGain(); lfoGain.gain.value = 0.025;
  lfo.connect(lfoGain).connect(g.gain);
  src.connect(f).connect(g).connect(master);
  src.start(); lfo.start();

  const chirp = () => {
    if (!muted && ctx) {
      if (mood === 'day' && Math.random() < 0.75) {
        const f0 = 2400 + Math.random() * 1400;
        tone(f0, 0.12, 'sine', 0.035, f0 * 1.35);
        tone(f0 * 1.1, 0.1, 'sine', 0.03, f0 * 0.8, 0.16);
      } else if (mood === 'dusk') {
        for (let i = 0; i < 6; i++) tone(4300, 0.05, 'sine', 0.022, null, i * 0.09); // crickets
      }
    }
    setTimeout(chirp, 2600 + Math.random() * 5200);
  };
  setTimeout(chirp, 1800);
}

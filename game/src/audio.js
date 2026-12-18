// Synthesised table sounds: glass, felt and a little brass. No audio files,
// everything is oscillators and filtered noise, started on first interaction.

let ctx = null;
let muted = false;

export function setMuted(value) {
  muted = value;
}
export function isMuted() {
  return muted;
}

function ensureCtx() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  return ctx;
}

function tone(freq, { type = 'sine', dur = 0.18, gain = 0.12, slideTo = null, delay = 0 } = {}) {
  const ac = ensureCtx();
  if (!ac || muted) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  amp.gain.setValueAtTime(0, t0);
  amp.gain.linearRampToValueAtTime(gain, t0 + 0.012);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noiseBurst({ dur = 0.09, gain = 0.06, freq = 1800, delay = 0 } = {}) {
  const ac = ensureCtx();
  if (!ac || muted) return;
  const t0 = ac.currentTime + delay;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  const amp = ac.createGain();
  amp.gain.value = gain;
  src.connect(filter).connect(amp).connect(ac.destination);
  src.start(t0);
}

export const sfx = {
  flip() { noiseBurst({ freq: 2400, dur: 0.07 }); tone(620, { type: 'triangle', dur: 0.08, gain: 0.05, slideTo: 940 }); },
  play() { noiseBurst({ freq: 900, dur: 0.08, gain: 0.09 }); tone(210, { type: 'triangle', dur: 0.12, gain: 0.1, slideTo: 140 }); },
  select() { tone(880, { type: 'sine', dur: 0.06, gain: 0.04 }); },
  winTrick() { tone(659, { type: 'triangle', dur: 0.16, gain: 0.1 }); tone(988, { type: 'triangle', dur: 0.22, gain: 0.1, delay: 0.09 }); },
  loseTrick() { tone(330, { type: 'triangle', dur: 0.2, gain: 0.09, slideTo: 247 }); },
  hurt() { tone(140, { type: 'sawtooth', dur: 0.28, gain: 0.08, slideTo: 82 }); noiseBurst({ freq: 500, dur: 0.16, gain: 0.07 }); },
  shield() { tone(1180, { type: 'sine', dur: 0.3, gain: 0.07 }); tone(1760, { type: 'sine', dur: 0.24, gain: 0.045, delay: 0.05 }); },
  shard() { tone(1568, { type: 'sine', dur: 0.12, gain: 0.05 }); tone(2093, { type: 'sine', dur: 0.14, gain: 0.04, delay: 0.06 }); },
  victory() { [523, 659, 784, 1047].forEach((f, i) => tone(f, { type: 'triangle', dur: 0.34, gain: 0.11, delay: i * 0.13 })); },
  defeat() { [392, 330, 262, 196].forEach((f, i) => tone(f, { type: 'triangle', dur: 0.36, gain: 0.1, delay: i * 0.16 })); },
};

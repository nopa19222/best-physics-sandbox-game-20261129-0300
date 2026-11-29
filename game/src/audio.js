// audio.js — synthesized sound effects with WebAudio. No audio files,
// everything is generated: thuds, pops, booms and chimes.

let ac = null;
let master = null;
let muted = false;

export function ensureAudio() {
  if (!ac) {
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return;
    ac = new Ctor();
    master = ac.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ac.destination);
  }
  if (ac.state === 'suspended') ac.resume();
}

export function setMuted(m) {
  muted = m;
  if (master) master.gain.value = m ? 0 : 0.5;
}

export function isMuted() {
  return muted;
}

function tone(freq, dur, type, vol, slideTo) {
  if (!ac || !master) return;
  const t0 = ac.currentTime;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(g);
  g.connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noiseBurst(dur, vol, filterFreq) {
  if (!ac || !master) return;
  const t0 = ac.currentTime;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buf;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = filterFreq;
  const g = ac.createGain();
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  src.connect(filter);
  filter.connect(g);
  g.connect(master);
  src.start(t0);
}

export function playThud(strength) {
  const s = Math.max(0.05, Math.min(1, strength));
  tone(70 + s * 60, 0.12, 'sine', 0.15 + s * 0.35, 45);
  noiseBurst(0.06, 0.1 + s * 0.2, 500);
}

export function playPop() {
  tone(520, 0.09, 'triangle', 0.22, 920);
}

export function playBoom() {
  noiseBurst(0.5, 0.6, 320);
  tone(65, 0.45, 'sine', 0.5, 28);
}

export function playChime() {
  tone(880, 0.18, 'sine', 0.25);
  setTimeout(() => tone(1318, 0.25, 'sine', 0.22), 90);
  setTimeout(() => tone(1760, 0.3, 'sine', 0.15), 180);
}

export function playClick() {
  tone(700, 0.05, 'square', 0.1);
}

// Tumbleworks audio: every sound is synthesized with WebAudio oscillators
// and filtered noise. No audio files, no network.
let ctx = null;
let muted = false;

export function ensureAudio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

export function setMuted(m) { muted = !!m; }
export function isMuted() { return muted; }

function tone(freq, dur, type, vol, slideTo) {
  const ac = ensureAudio();
  if (!ac || muted) return;
  const t0 = ac.currentTime;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain);
  gain.connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noiseBurst(dur, vol, filterFreq, type) {
  const ac = ensureAudio();
  if (!ac || muted) return;
  const t0 = ac.currentTime;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buf;
  const filter = ac.createBiquadFilter();
  filter.type = type || 'lowpass';
  filter.frequency.value = filterFreq;
  const gain = ac.createGain();
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(ac.destination);
  src.start(t0);
}

// A wooden thud scaled by impact speed (0..1).
export function playThud(strength) {
  const s = Math.max(0.05, Math.min(1, strength));
  tone(90 + 60 * (1 - s), 0.12, 'sine', 0.25 + 0.45 * s, 45);
  noiseBurst(0.07, 0.12 * s, 500, 'lowpass');
}

export function playPop() {
  tone(520, 0.09, 'sine', 0.22, 880);
  noiseBurst(0.04, 0.08, 2400, 'bandpass');
}

export function playBoom() {
  tone(70, 0.55, 'sine', 0.7, 28);
  tone(48, 0.4, 'triangle', 0.4, 24);
  noiseBurst(0.5, 0.55, 900, 'lowpass');
}

export function playChime() {
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((f, i) => {
    setTimeout(() => tone(f, 0.5, 'sine', 0.2, null), i * 90);
  });
}

export function playClick() {
  tone(660, 0.05, 'square', 0.08, 520);
}

export function playErase() {
  noiseBurst(0.12, 0.15, 1800, 'bandpass');
}

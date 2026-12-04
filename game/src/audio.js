// audio.js: every sound is synthesized with WebAudio — no audio files, no
// network. A tiny helper builds short tones and sweeps; the game calls the named
// effects (scan ping, pickup blip, alarm, victory arpeggio).

/** Create the audio engine. Call resume() from a user gesture first. */
export function newAudio() {
  return { ctx: null, master: null, muted: false, thrustNodes: null };
}

function ensure(engine) {
  if (engine.ctx) return engine.ctx;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  engine.ctx = new Ctx();
  engine.master = engine.ctx.createGain();
  engine.master.gain.value = 0.5;
  engine.master.connect(engine.ctx.destination);
  return engine.ctx;
}

export function resumeAudio(engine) {
  const ctx = ensure(engine);
  if (ctx && ctx.state === 'suspended') ctx.resume();
}

export function setMuted(engine, muted) {
  engine.muted = muted;
  if (engine.master) engine.master.gain.value = muted ? 0 : 0.5;
}

/** One short tone: frequency, seconds, wave shape, volume, optional slide. */
function tone(engine, freq, dur, type = 'sine', vol = 0.2, slideTo = null, delay = 0) {
  if (engine.muted) return;
  const ctx = ensure(engine);
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(vol, t0 + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain);
  gain.connect(engine.master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

export function sfxScan(engine) {
  tone(engine, 880, 0.5, 'sine', 0.16, 1760);
  tone(engine, 1320, 0.35, 'sine', 0.08, 1980, 0.08);
}

export function sfxChart(engine) {
  tone(engine, 523, 0.14, 'triangle', 0.2);
  tone(engine, 659, 0.14, 'triangle', 0.2, null, 0.12);
  tone(engine, 784, 0.22, 'triangle', 0.2, null, 0.24);
}

export function sfxMine(engine) {
  tone(engine, 220, 0.12, 'square', 0.1, 330);
}

export function sfxRefuel(engine) {
  tone(engine, 330, 0.4, 'sine', 0.14, 660);
}

export function sfxAlarm(engine) {
  tone(engine, 196, 0.25, 'sawtooth', 0.16, 147);
  tone(engine, 196, 0.25, 'sawtooth', 0.16, 147, 0.3);
}

export function sfxWin(engine) {
  const notes = [523, 659, 784, 1047, 1319];
  notes.forEach((n, i) => tone(engine, n, 0.3, 'triangle', 0.18, null, i * 0.14));
}

export function sfxClick(engine) {
  tone(engine, 660, 0.06, 'sine', 0.12);
}

/** A soft engine hum while thrusting; call every frame, it starts/stops itself. */
export function thrustHum(engine, on) {
  if (engine.muted) on = false;
  const ctx = ensure(engine);
  if (!ctx) return;
  if (on && !engine.thrustNodes) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.value = 55;
    gain.gain.value = 0.0;
    gain.gain.linearRampToValueAtTime(0.05, ctx.currentTime + 0.1);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 220;
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(engine.master);
    osc.start();
    engine.thrustNodes = { osc, gain };
  } else if (!on && engine.thrustNodes) {
    const { osc, gain } = engine.thrustNodes;
    gain.gain.linearRampToValueAtTime(0.0, ctx.currentTime + 0.08);
    osc.stop(ctx.currentTime + 0.12);
    engine.thrustNodes = null;
  }
}

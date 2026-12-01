// Sound from oscillators only: no files, nothing fetched. The context is created on the
// first user gesture (browsers insist), every effect is a short enveloped tone or sweep,
// and a quiet two-note pad breathes under the action. M toggles mute.

export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;
  let padTimer = 0;
  let padStep = 0;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
      return true;
    } catch {
      return false;
    }
  }

  function tone(freq, dur, type, vol, slideTo, delay) {
    if (muted || !ensure()) return;
    const t0 = ctx.currentTime + (delay || 0);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(vol || 0.2, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  // A minor pentatonic ladder: the collect arpeggio climbs it as the chain grows.
  const LADDER = [440, 523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.5, 1567.98];

  return {
    unlock() { ensure(); },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    get muted() { return muted; },
    collect(chain) {
      const note = LADDER[Math.min(LADDER.length - 1, chain % LADDER.length)];
      tone(note, 0.16, 'triangle', 0.22);
      tone(note * 2, 0.1, 'sine', 0.08);
    },
    gold() {
      tone(1046.5, 0.14, 'triangle', 0.24);
      tone(1318.5, 0.16, 'triangle', 0.22, null, 0.05);
      tone(1567.98, 0.22, 'sine', 0.18, null, 0.1);
    },
    graze() { tone(1760, 0.09, 'sine', 0.14, 2349); },
    pulse() { tone(180, 0.3, 'sawtooth', 0.16, 720); tone(90, 0.34, 'sine', 0.24, 240); },
    banish() { tone(880, 0.2, 'square', 0.12, 110); tone(1320, 0.26, 'triangle', 0.16, 220, 0.02); },
    dash() { tone(300, 0.14, 'sine', 0.12, 900); },
    hit() { tone(160, 0.4, 'sawtooth', 0.3, 40); tone(80, 0.45, 'square', 0.2, 30); },
    waveClear() {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, 0.22, 'triangle', 0.2, null, i * 0.09));
    },
    gameOver() {
      [659.25, 523.25, 392, 261.63].forEach((f, i) => tone(f, 0.4, 'triangle', 0.22, null, i * 0.18));
    },
    start() {
      [392, 523.25, 659.25].forEach((f, i) => tone(f, 0.16, 'triangle', 0.18, null, i * 0.07));
    },
    /** Called once a frame while playing: keeps a soft pad breathing under the game. */
    tick(dt) {
      if (muted || !ctx) return;
      padTimer -= dt;
      if (padTimer > 0) return;
      padTimer = 2.4;
      const roots = [110, 87.31, 130.81, 98];
      const root = roots[padStep % roots.length];
      padStep++;
      tone(root, 2.3, 'sine', 0.05);
      tone(root * 1.5, 2.3, 'sine', 0.03);
      tone(root * 2, 2.3, 'triangle', 0.02);
    },
  };
}

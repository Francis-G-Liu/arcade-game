// All sound is synthesised with WebAudio — no audio files, nothing to load.
// Short oscillator and noise voices answer the world's events, and a small
// step-sequenced bass line runs underneath, gaining a layer as waves climb.
// Browsers only allow audio after a gesture, so unlock() is called on start.

export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;
  let musicOn = false;
  let stepIndex = 0;
  let stepT = 0;
  let intensity = 1;
  let shootAlt = false;

  function unlock() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
  }

  function tone(freq, endFreq, type, seconds, volume, delay) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + (delay || 0);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + seconds);
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + seconds);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.02);
  }

  function noise(seconds, volume, filterFreq, delay) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + (delay || 0);
    const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterFreq, t0);
    filter.frequency.exponentialRampToValueAtTime(90, t0 + seconds);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + seconds);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(t0);
  }

  function shoot() {
    shootAlt = !shootAlt;
    tone(shootAlt ? 880 : 760, 320, 'square', 0.07, 0.05);
  }
  function kill() {
    noise(0.22, 0.16, 2600);
    tone(300, 60, 'sawtooth', 0.18, 0.08);
  }
  function bigKill() {
    noise(0.5, 0.3, 1800);
    tone(160, 40, 'sawtooth', 0.45, 0.16);
    tone(90, 30, 'sine', 0.5, 0.2);
  }
  function gem(chain) {
    const step = Math.min(24, chain || 0);
    tone(620 * Math.pow(1.059, step % 12), null, 'sine', 0.09, 0.07);
  }
  function powerup() {
    tone(523, null, 'triangle', 0.1, 0.12);
    tone(659, null, 'triangle', 0.1, 0.12, 0.07);
    tone(784, null, 'triangle', 0.14, 0.12, 0.14);
    tone(1046, null, 'triangle', 0.2, 0.12, 0.21);
  }
  function playerHit() {
    noise(0.45, 0.32, 1400);
    tone(220, 40, 'sawtooth', 0.4, 0.18);
  }
  function shieldPop() {
    tone(1200, 300, 'sine', 0.25, 0.14);
    noise(0.15, 0.1, 3200);
  }
  function dash() {
    noise(0.14, 0.08, 2400);
    tone(300, 900, 'sine', 0.12, 0.05);
  }
  function nova() {
    tone(80, 1400, 'sawtooth', 0.4, 0.14);
    noise(0.55, 0.26, 3000);
    tone(60, 24, 'sine', 0.6, 0.24, 0.05);
  }
  function graze() {
    tone(1500, 1900, 'sine', 0.06, 0.05);
  }
  function waveClear() {
    tone(392, null, 'triangle', 0.12, 0.13);
    tone(523, null, 'triangle', 0.12, 0.13, 0.1);
    tone(659, null, 'triangle', 0.2, 0.13, 0.2);
  }
  function bossWarn() {
    tone(98, null, 'sawtooth', 0.3, 0.16);
    tone(98, null, 'sawtooth', 0.3, 0.16, 0.35);
    tone(147, null, 'sawtooth', 0.45, 0.16, 0.7);
  }
  function bossBurst() {
    tone(500, 180, 'square', 0.12, 0.06);
  }
  function gameOver() {
    tone(392, null, 'triangle', 0.25, 0.14);
    tone(330, null, 'triangle', 0.25, 0.14, 0.22);
    tone(262, null, 'triangle', 0.5, 0.14, 0.44);
    tone(196, 98, 'triangle', 0.8, 0.12, 0.7);
  }

  // A minor-key bass line, 16 steps. Intensity adds hats and a lead arp.
  const BASS = [55, 0, 55, 0, 65.4, 0, 55, 0, 49, 0, 49, 0, 73.4, 0, 82.4, 0];
  const ARP = [220, 261.6, 329.6, 440, 329.6, 261.6, 220, 196, 174.6, 220, 261.6, 329.6, 392, 329.6, 261.6, 220];

  function startMusic() {
    musicOn = true;
  }
  function stopMusic() {
    musicOn = false;
  }
  function setIntensity(wave) {
    intensity = wave >= 9 ? 3 : wave >= 5 ? 2 : 1;
  }

  function tick(dt) {
    if (!ctx || !musicOn || muted) return;
    stepT -= dt;
    if (stepT > 0) return;
    stepT = 0.145;
    const i = stepIndex % 16;
    stepIndex++;
    if (BASS[i]) tone(BASS[i], null, 'sawtooth', 0.13, 0.09);
    if (intensity >= 2 && i % 2 === 0) noise(0.03, 0.025, 6000);
    if (intensity >= 3) tone(ARP[i], null, 'square', 0.09, 0.03);
  }

  function toggleMute() {
    muted = !muted;
    if (master) master.gain.value = muted ? 0 : 0.5;
    return muted;
  }

  return {
    unlock, shoot, kill, bigKill, gem, powerup, playerHit, shieldPop, dash, nova,
    graze, waveClear, bossWarn, bossBurst, gameOver, startMusic, stopMusic, setIntensity, tick, toggleMute,
    get muted() { return muted; },
  };
}

// All sound is synthesised with WebAudio — no audio files, nothing to
// download. A puttering engine follows the player's speed, short blips
// mark countdown / pickup / boost / hits, a little fanfare plays at
// the finish, and a breezy two-bar loop (bass + plucked arpeggio)
// runs under the race. Everything starts on the first user gesture,
// as browsers require, and M mutes the lot.

export function createAudio() {
  let ctx = null;
  let master = null;
  let engineOsc = null;
  let engineGain = null;
  let engineFilter = null;
  let muted = false;
  let musicTimer = null;
  let beat = 0;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.9;
    master.connect(ctx.destination);

    // Engine: sawtooth through a low-pass, pitch set by speed.
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 62;
    const sub = ctx.createOscillator();
    sub.type = 'square';
    sub.frequency.value = 31;
    engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 520;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(engineFilter);
    sub.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(master);
    engineOsc.start();
    sub.start();
    engineOsc._sub = sub;
    return true;
  }

  function tone(freq, seconds, type = 'sine', gain = 0.22, when = 0, slideTo = 0) {
    if (!ctx) return;
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo > 0) osc.frequency.exponentialRampToValueAtTime(slideTo, t + seconds);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    osc.connect(g);
    g.connect(master);
    osc.start(t);
    osc.stop(t + seconds + 0.02);
  }

  function noise(seconds, gain = 0.25, filterFreq = 900, when = 0) {
    if (!ctx) return;
    const t = ctx.currentTime + when;
    const len = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(filter);
    filter.connect(g);
    g.connect(master);
    src.start(t);
  }

  // A sunny loop in C major: bass line + plucked arpeggio, 8th notes.
  const BASS = [130.81, 0, 196.0, 0, 146.83, 0, 220.0, 0, 174.61, 0, 261.63, 0, 196.0, 0, 246.94, 0];
  const ARP = [523.25, 659.25, 783.99, 659.25, 587.33, 739.99, 880.0, 739.99,
    698.46, 880.0, 1046.5, 880.0, 783.99, 659.25, 587.33, 659.25];

  function startMusic() {
    if (!ctx || musicTimer) return;
    beat = 0;
    musicTimer = window.setInterval(() => {
      if (!ctx || muted) return;
      const i = beat % 16;
      if (BASS[i]) tone(BASS[i], 0.24, 'triangle', 0.16);
      tone(ARP[i], 0.16, 'sine', 0.055);
      if (i % 4 === 2) noise(0.05, 0.03, 6000);
      beat += 1;
    }, 215);
  }

  function stopMusic() {
    if (musicTimer) window.clearInterval(musicTimer);
    musicTimer = null;
  }

  return {
    /** Call from a click / keypress handler. */
    unlock() {
      if (ensure()) startMusic();
    },
    setMuted(value) {
      muted = value;
      if (master) master.gain.value = muted ? 0 : 0.9;
      return muted;
    },
    toggleMuted() {
      return this.setMuted(!muted);
    },
    /** speed01: 0..1 of boost top speed; racing gates the volume. */
    engine(speed01, racing) {
      if (!ctx || !engineOsc) return;
      const t = ctx.currentTime;
      const freq = 58 + speed01 * 235;
      engineOsc.frequency.setTargetAtTime(freq, t, 0.06);
      if (engineOsc._sub) engineOsc._sub.frequency.setTargetAtTime(freq / 2, t, 0.06);
      engineFilter.frequency.setTargetAtTime(420 + speed01 * 1500, t, 0.08);
      engineGain.gain.setTargetAtTime(racing && !muted ? 0.045 + speed01 * 0.05 : 0, t, 0.09);
    },
    countdown(final) {
      if (!ensure()) return;
      tone(final ? 880 : 440, final ? 0.5 : 0.22, 'square', 0.16);
    },
    pickup() {
      if (!ensure()) return;
      tone(784, 0.12, 'sine', 0.2);
      tone(1047, 0.16, 'sine', 0.2, 0.09);
      tone(1319, 0.22, 'sine', 0.18, 0.18);
    },
    boost() {
      if (!ensure()) return;
      noise(0.55, 0.2, 1400);
      tone(320, 0.5, 'sawtooth', 0.1, 0, 980);
    },
    shield() {
      if (!ensure()) return;
      tone(520, 0.35, 'sine', 0.16, 0, 1040);
    },
    oil() {
      if (!ensure()) return;
      tone(300, 0.3, 'sine', 0.14, 0, 110);
    },
    rocket() {
      if (!ensure()) return;
      noise(0.7, 0.22, 2200);
      tone(500, 0.6, 'sawtooth', 0.08, 0, 1500);
    },
    spin() {
      if (!ensure()) return;
      tone(700, 0.55, 'square', 0.13, 0, 140);
      noise(0.35, 0.16, 700);
    },
    bump() {
      if (!ensure()) return;
      noise(0.12, 0.18, 300);
      tone(95, 0.14, 'sine', 0.22, 0, 55);
    },
    lap(final) {
      if (!ensure()) return;
      tone(final ? 659 : 587, 0.16, 'triangle', 0.2);
      tone(final ? 880 : 784, 0.24, 'triangle', 0.2, 0.14);
      if (final) tone(1047, 0.34, 'triangle', 0.2, 0.28);
    },
    fanfare(won) {
      if (!ensure()) return;
      const notes = won ? [523, 659, 784, 1047, 784, 1047] : [392, 494, 587, 784];
      notes.forEach((f, i) => tone(f, 0.34, 'triangle', 0.22, i * 0.17));
      noise(0.8, 0.05, 5000, 0.1);
    },
    stopMusic,
  };
}

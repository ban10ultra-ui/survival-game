// Tiny synthesised sounds, no audio files: a few oscillator blips through
// WebAudio, created on the first user gesture so the browser allows it.
// Every call is guarded, so the game plays silently where audio is refused.

export function createAudio() {
  let context = null;
  let enabled = false;

  function ensure() {
    if (context !== null) return context;
    try {
      const Ctor = window.AudioContext ?? window.webkitAudioContext;
      if (!Ctor) return null;
      context = new Ctor();
      enabled = true;
    } catch {
      context = null;
    }
    return context;
  }

  function tone(freq, dur, type, gain, slideTo) {
    if (!enabled) return;
    const ctx = ensure();
    if (!ctx || ctx.state === 'suspended') return;
    try {
      const osc = ctx.createOscillator();
      const amp = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
      amp.gain.setValueAtTime(gain, ctx.currentTime);
      amp.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
      osc.connect(amp).connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + dur);
    } catch {
      // Silence is fine.
    }
  }

  return {
    /** Call from any user gesture so the context is allowed to start. */
    unlock() {
      const ctx = ensure();
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    chop() { tone(180, 0.08, 'square', 0.08, 90); },
    pickup() { tone(660, 0.09, 'sine', 0.1, 990); },
    craft() { tone(392, 0.12, 'triangle', 0.12); tone(523, 0.16, 'triangle', 0.1); },
    eat() { tone(520, 0.1, 'sine', 0.1, 700); },
    hurt() { tone(140, 0.22, 'sawtooth', 0.14, 70); },
    wolfDie() { tone(320, 0.25, 'square', 0.1, 60); },
    howl() { tone(520, 0.7, 'sine', 0.06, 240); },
    dawn() { tone(523, 0.15, 'triangle', 0.1); tone(659, 0.15, 'triangle', 0.1); tone(784, 0.3, 'triangle', 0.1); },
    win() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.25, 'triangle', 0.12), i * 140)); },
    lose() { [330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.3, 'sawtooth', 0.09), i * 180)); },
  };
}

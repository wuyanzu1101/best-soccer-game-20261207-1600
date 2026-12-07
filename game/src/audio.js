// All sound is synthesized with WebAudio: no audio files, no network.
export function createAudio() {
  let ctx = null;
  let enabled = false;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      enabled = true;
      return ctx;
    } catch {
      return null;
    }
  }

  // Call from a user gesture so the browser lets audio start.
  function unlock() {
    const c = ensure();
    if (c && c.state === 'suspended') c.resume().catch(() => {});
  }

  function tone(freq, dur, type, gain, when = 0, slideTo = null) {
    const c = ensure();
    if (!c || !enabled) return;
    const t0 = c.currentTime + when;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  return {
    unlock,
    /** Short low thump when the ball is kicked. */
    kick(power = 0.5) {
      tone(140, 0.12, 'sine', 0.25 + 0.35 * power, 0, 55);
      tone(320, 0.06, 'triangle', 0.12, 0, 180);
    },
    /** Two-blast whistle for kickoff and full time. */
    whistle(long = false) {
      tone(2350, 0.16, 'square', 0.07);
      tone(2350, long ? 0.55 : 0.16, 'square', 0.07, 0.22);
      if (long) tone(2350, 0.4, 'square', 0.07, 0.85);
    },
    /** Rising jingle for a goal. */
    goal() {
      [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, 'triangle', 0.16, i * 0.09));
    },
    /** Soft tick when a tackle wins the ball. */
    tackle() {
      tone(220, 0.07, 'triangle', 0.1, 0, 140);
    },
  };
}

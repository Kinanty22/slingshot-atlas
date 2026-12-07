// Synthesised sound: no audio files, everything is an oscillator or filtered noise
// through WebAudio. Every call is guarded — silence is always acceptable.
export function createAudio() {
  let ctx = null;
  function ensure() {
    try {
      if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state === 'suspended') void ctx.resume();
      return ctx;
    } catch { return null; }
  }
  function tone(freq, dur, type = 'sine', gain = 0.08, slideTo = null) {
    const ac = ensure();
    if (!ac) return;
    try {
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = type; o.frequency.setValueAtTime(freq, ac.currentTime);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + dur);
      g.gain.setValueAtTime(gain, ac.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
      o.connect(g).connect(ac.destination);
      o.start(); o.stop(ac.currentTime + dur);
    } catch { /* silent */ }
  }
  function noise(dur, gain = 0.06, freq = 800) {
    const ac = ensure();
    if (!ac) return;
    try {
      const len = Math.floor(ac.sampleRate * dur);
      const buf = ac.createBuffer(1, len, ac.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = ac.createBufferSource(); src.buffer = buf;
      const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq;
      const g = ac.createGain(); g.gain.value = gain;
      src.connect(f).connect(g).connect(ac.destination);
      src.start();
    } catch { /* silent */ }
  }
  return {
    unlock() { ensure(); },
    capture() { tone(220, 0.18, 'sine', 0.09, 440); },
    release() { noise(0.35, 0.07, 1200); tone(330, 0.3, 'triangle', 0.06, 660); },
    land() { tone(523, 0.12, 'sine', 0.08); setTimeout(() => tone(659, 0.12, 'sine', 0.08), 110); setTimeout(() => tone(784, 0.22, 'sine', 0.09), 220); },
    anomaly() { tone(880, 0.4, 'sine', 0.05, 440); tone(1320, 0.4, 'sine', 0.03, 660); },
    storm() { tone(110, 0.5, 'sawtooth', 0.05, 55); },
    hit() { noise(0.2, 0.1, 300); },
    medal() { tone(1046, 0.15, 'sine', 0.07); setTimeout(() => tone(1318, 0.25, 'sine', 0.07), 130); },
    click() { tone(600, 0.05, 'square', 0.03); },
  };
}

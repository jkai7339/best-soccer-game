// All sound is synthesised with WebAudio — no audio files, no network. The context is
// created on the first user gesture, so the game stays silent until it is played.
export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;
  let cheerNodes = null;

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

  function tone(freq, dur, type, vol, when = 0, slideTo = null) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  function noise(dur, vol, filterFreq, when = 0, type = 'bandpass') {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + when;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = filterFreq;
    filter.Q.value = 0.8;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(t0);
    src.stop(t0 + dur);
  }

  return {
    unlock() {
      ensure();
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    isMuted() {
      return muted;
    },
    click() {
      if (!ensure()) return;
      tone(660, 0.07, 'triangle', 0.18);
    },
    kick(power = 0.5) {
      if (!ensure()) return;
      tone(150 + power * 60, 0.12, 'sine', 0.5, 0, 55);
      noise(0.08, 0.25 * (0.5 + power), 900);
    },
    bounce() {
      if (!ensure()) return;
      tone(220, 0.06, 'sine', 0.12, 0, 120);
    },
    tackle() {
      if (!ensure()) return;
      noise(0.12, 0.2, 500);
    },
    whistle(blasts = 1) {
      if (!ensure()) return;
      for (let i = 0; i < blasts; i += 1) {
        const t = i * 0.45;
        tone(2350, 0.32, 'square', 0.1, t);
        tone(2480, 0.32, 'square', 0.08, t);
        if (i === blasts - 1) tone(2350, 0.5, 'square', 0.1, t + 0.35);
      }
    },
    /** A rising crowd swell that lasts about two seconds. */
    cheer() {
      if (!ensure()) return;
      noise(2.2, 0.4, 1100);
      noise(1.6, 0.25, 1800, 0.1);
      tone(523, 0.16, 'triangle', 0.12, 0.05);
      tone(659, 0.16, 'triangle', 0.12, 0.2);
      tone(784, 0.3, 'triangle', 0.14, 0.35);
    },
    /** A short goal jingle. */
    goalJingle() {
      if (!ensure()) return;
      const notes = [523, 659, 784, 1047];
      notes.forEach((n, i) => tone(n, 0.22, 'triangle', 0.16, i * 0.11));
    },
    /** A low ambient crowd bed that loops quietly under play. */
    startCrowd() {
      if (!ensure() || cheerNodes) return;
      const len = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 700;
      filter.Q.value = 0.4;
      const gain = ctx.createGain();
      gain.gain.value = 0.035;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      src.start();
      cheerNodes = { src, gain };
    },
    stopCrowd() {
      if (cheerNodes) {
        try { cheerNodes.src.stop(); } catch { /* already stopped */ }
        cheerNodes = null;
      }
    },
  };
}

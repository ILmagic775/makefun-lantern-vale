// Synthesised sound: no audio files, everything is WebAudio oscillators and noise.
// Pickup chimes, a delivery fanfare, cart bells, footsteps and a soft ambient bed of
// wind and birdsong. Starts on first user interaction (browser autoplay rules).

export function createAudio() {
  let ctx = null;
  let master = null;
  let ambientGain = null;
  let enabled = true;
  let ambientOn = false;
  let birdTimer = 0;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = enabled ? 0.55 : 0;
    master.connect(ctx.destination);
    startAmbient();
    return true;
  }

  function tone(freq, { type = 'sine', dur = 0.25, gain = 0.18, delay = 0, slide = 0 } = {}) {
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(master);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
  }

  function noise({ dur = 0.2, gain = 0.08, delay = 0, freq = 800, q = 0.8 } = {}) {
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(); src.buffer = buffer;
    const filter = ctx.createBiquadFilter(); filter.type = 'bandpass';
    filter.frequency.value = freq; filter.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter).connect(g).connect(master);
    src.start(t0);
  }

  function startAmbient() {
    if (!ctx || ambientOn) return;
    ambientOn = true;
    // Wind: looped filtered noise with a slow breathing LFO.
    const len = ctx.sampleRate * 3;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i += 1) { last = last * 0.98 + (Math.random() * 2 - 1) * 0.02; data[i] = last * 6; }
    const src = ctx.createBufferSource(); src.buffer = buffer; src.loop = true;
    const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 420;
    ambientGain = ctx.createGain(); ambientGain.gain.value = 0.05;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain(); lfoGain.gain.value = 0.022;
    lfo.connect(lfoGain).connect(ambientGain.gain);
    src.connect(filter).connect(ambientGain).connect(master);
    src.start(); lfo.start();
  }

  return {
    unlock: ensure,
    get enabled() { return enabled; },
    toggle() {
      enabled = !enabled;
      if (master) master.gain.value = enabled ? 0.55 : 0;
      return enabled;
    },
    // Called each frame; schedules occasional birdsong while playing.
    update(dt, playing) {
      if (!ctx || !enabled || !playing) return;
      birdTimer -= dt;
      if (birdTimer <= 0) {
        birdTimer = 2.5 + Math.random() * 5;
        const base = 2100 + Math.random() * 1400;
        const notes = 2 + Math.floor(Math.random() * 3);
        for (let i = 0; i < notes; i += 1) {
          tone(base + Math.random() * 500, { type: 'sine', dur: 0.14, gain: 0.028, delay: i * 0.17, slide: 420 });
        }
      }
    },
    pickup() { tone(880, { dur: 0.16, gain: 0.14 }); tone(1318, { dur: 0.24, gain: 0.13, delay: 0.09 }); },
    deliver() {
      [523, 659, 784, 1046].forEach((f, i) => tone(f, { type: 'triangle', dur: 0.34, gain: 0.16, delay: i * 0.11 }));
      tone(1568, { dur: 0.5, gain: 0.1, delay: 0.46 });
      noise({ dur: 0.35, gain: 0.03, freq: 5200, q: 0.4, delay: 0.1 });
    },
    coin() { tone(1568, { type: 'square', dur: 0.09, gain: 0.05 }); tone(2093, { type: 'square', dur: 0.16, gain: 0.05, delay: 0.07 }); },
    bell() { tone(2093, { dur: 0.5, gain: 0.07 }); tone(2637, { dur: 0.4, gain: 0.04, delay: 0.02 }); },
    cartStart() { noise({ dur: 0.3, gain: 0.06, freq: 300 }); tone(392, { type: 'triangle', dur: 0.2, gain: 0.08 }); },
    step(sprint) { noise({ dur: 0.07, gain: sprint ? 0.035 : 0.02, freq: 500 + Math.random() * 300, q: 0.6 }); },
    splash() { noise({ dur: 0.25, gain: 0.07, freq: 900 }); },
    uiClick() { tone(740, { type: 'triangle', dur: 0.09, gain: 0.08 }); },
    fanfareWin() {
      [392, 523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) =>
        tone(f, { type: 'triangle', dur: 0.42, gain: 0.15, delay: i * 0.16 }));
      for (let i = 0; i < 5; i += 1) this.bell && tone(2093 + i * 220, { dur: 0.6, gain: 0.05, delay: 1.1 + i * 0.13 });
    },
  };
}

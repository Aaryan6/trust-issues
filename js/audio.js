// Trust Issues - every sound is synthesised, so there are no audio files.
(function () {
  let ac = null, out = null, noise = null, muted = false;

  function wake() {
    if (!ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ac = new AC();
      out = ac.createGain(); out.gain.value = muted ? 0 : 0.5; out.connect(ac.destination);
      noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ac.state === 'suspended') ac.resume().catch(() => {});
  }

  function env(vol, len, at) {
    const g = ac.createGain(), t = ac.currentTime + at;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + len);
    g.connect(out); return g;
  }
  function tone(type, from, to, len, vol, at = 0) {
    const o = ac.createOscillator(), t = ac.currentTime + at;
    o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
    o.connect(env(vol, len, at)); o.start(t); o.stop(t + len);
  }
  function hiss(kind, from, to, len, vol, at = 0) {
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), t = ac.currentTime + at;
    s.buffer = noise; s.loop = true; f.type = kind;
    f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + len);
    s.connect(f); f.connect(env(vol, len, at)); s.start(t, Math.random() * 0.5); s.stop(t + len);
  }

  const SOUNDS = {
    jump: () => tone('square', 230, 470, 0.11, 0.12),
    land: () => hiss('lowpass', 500, 140, 0.06, 0.22),
    die: () => { tone('sawtooth', 320, 45, 0.3, 0.28); hiss('lowpass', 2600, 200, 0.22, 0.4); },
    rumble: () => { hiss('lowpass', 260, 70, 0.4, 0.75); tone('sine', 85, 38, 0.32, 0.4); },
    spike: () => { hiss('highpass', 2500, 6500, 0.07, 0.22); tone('triangle', 1300, 520, 0.08, 0.2); },
    whoosh: () => hiss('bandpass', 420, 1700, 0.24, 0.45),
    thud: () => { tone('sine', 125, 34, 0.26, 0.75); hiss('lowpass', 900, 90, 0.14, 0.5); },
    spring: () => { tone('triangle', 190, 760, 0.18, 0.35); tone('triangle', 380, 1100, 0.14, 0.12, 0.04); },
    flip: () => tone('sine', 640, 190, 0.2, 0.28),
    win: () => [392, 523, 659].forEach((f, i) => tone('square', f, f * 1.003, 0.13, 0.1, i * 0.075)),
    nope: () => { tone('square', 150, 118, 0.1, 0.14); tone('square', 118, 95, 0.13, 0.14, 0.1); },
    end: () => [262, 330, 392, 523, 659, 784].forEach((f, i) => tone('square', f, f * 1.003, 0.2, 0.1, i * 0.12)),
  };

  window.Sound = {
    wake,
    play(name) { if (ac && !muted && SOUNDS[name]) SOUNDS[name](); },
    mute(on) { muted = on; if (out) out.gain.value = on ? 0 : 0.5; },
  };
})();

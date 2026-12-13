/**
 * ArcadeHub procedural audio — music + SFX via Web Audio API.
 * Load after /sdk/arcade-sdk.js (optional). Exposes window.ArcadeAudio.
 *
 * Parent play page can send:
 *   { type: "arcade:audio-set", musicVolume, sfxVolume, muted }
 * Games call:
 *   ArcadeAudio.unlock(); ArcadeAudio.startMusic("neon"); ArcadeAudio.play("click");
 */
(function (global) {
  const LS_KEY = "arcadehub-audio-v1";

  /** @type {AudioContext | null} */
  let ctx = null;
  /** @type {GainNode | null} */
  let master = null;
  /** @type {GainNode | null} */
  let musicGain = null;
  /** @type {GainNode | null} */
  let sfxGain = null;

  let musicVol = 0.7;
  let sfxVol = 0.8;
  let muted = false;
  let musicOn = true;
  let sfxOn = true;
  let unlocked = false;
  let musicTimer = 0;
  let musicTheme = "arcade";
  let step = 0;
  /** @type {number[]} */
  let scheduleIds = [];

  function loadLocal() {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (typeof data.musicVol === "number") musicVol = clamp01(data.musicVol);
      if (typeof data.sfxVol === "number") sfxVol = clamp01(data.sfxVol);
      if (typeof data.muted === "boolean") muted = data.muted;
      if (typeof data.musicOn === "boolean") musicOn = data.musicOn;
      if (typeof data.sfxOn === "boolean") sfxOn = data.sfxOn;
    } catch {
      /* ignore */
    }
  }

  function saveLocal() {
    try {
      localStorage.setItem(
        LS_KEY,
        JSON.stringify({ musicVol, sfxVol, muted, musicOn, sfxOn }),
      );
    } catch {
      /* ignore */
    }
  }

  function clamp01(v) {
    return Math.max(0, Math.min(1, v));
  }

  function ensureGraph() {
    if (ctx) return ctx;
    const AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    musicGain = ctx.createGain();
    sfxGain = ctx.createGain();
    musicGain.connect(master);
    sfxGain.connect(master);
    master.connect(ctx.destination);
    applyGains();
    return ctx;
  }

  function applyGains() {
    if (!master || !musicGain || !sfxGain || !ctx) return;
    const m = muted ? 0 : 1;
    master.gain.setTargetAtTime(m, ctx.currentTime, 0.02);
    musicGain.gain.setTargetAtTime(musicOn ? musicVol : 0, ctx.currentTime, 0.05);
    sfxGain.gain.setTargetAtTime(sfxOn ? sfxVol : 0, ctx.currentTime, 0.02);
  }

  async function unlock() {
    loadLocal();
    const c = ensureGraph();
    if (!c) return false;
    if (c.state === "suspended") {
      try {
        await c.resume();
      } catch {
        return false;
      }
    }
    unlocked = true;
    applyGains();
    return true;
  }

  function tone(freq, dur, type, gainNode, when, vol) {
    if (!ctx || !gainNode) return;
    const t0 = when != null ? when : ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type || "square";
    osc.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.001, vol || 0.12), t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(gainNode);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noiseBurst(dur, vol, when) {
    if (!ctx || !sfxGain) return;
    const t0 = when != null ? when : ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const g = ctx.createGain();
    const f = ctx.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = 1200;
    g.gain.setValueAtTime(vol || 0.08, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f);
    f.connect(g);
    g.connect(sfxGain);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  const SFX = {
    click() {
      tone(880, 0.05, "square", sfxGain, undefined, 0.06);
      tone(1320, 0.04, "square", sfxGain, ctx.currentTime + 0.03, 0.04);
    },
    place() {
      tone(420, 0.08, "triangle", sfxGain, undefined, 0.1);
      tone(560, 0.06, "triangle", sfxGain, ctx.currentTime + 0.05, 0.06);
    },
    deal() {
      noiseBurst(0.06, 0.05);
      tone(700, 0.05, "square", sfxGain, undefined, 0.04);
    },
    dice() {
      noiseBurst(0.1, 0.07);
      tone(180, 0.08, "square", sfxGain, undefined, 0.05);
    },
    boost() {
      tone(200, 0.15, "sawtooth", sfxGain, undefined, 0.08);
      tone(400, 0.2, "sawtooth", sfxGain, ctx.currentTime + 0.05, 0.07);
      tone(800, 0.18, "square", sfxGain, ctx.currentTime + 0.12, 0.05);
    },
    explode() {
      noiseBurst(0.25, 0.14);
      tone(90, 0.3, "sawtooth", sfxGain, undefined, 0.1);
    },
    win() {
      const now = ctx.currentTime;
      [523, 659, 784, 1046].forEach((f, i) => {
        tone(f, 0.22, "triangle", sfxGain, now + i * 0.12, 0.09);
      });
    },
    lose() {
      const now = ctx.currentTime;
      [392, 349, 311, 262].forEach((f, i) => {
        tone(f, 0.28, "sawtooth", sfxGain, now + i * 0.14, 0.08);
      });
    },
    score() {
      tone(660, 0.08, "square", sfxGain, undefined, 0.07);
      tone(990, 0.1, "square", sfxGain, ctx.currentTime + 0.07, 0.06);
    },
    move() {
      tone(320, 0.04, "triangle", sfxGain, undefined, 0.05);
    },
    notify() {
      tone(1040, 0.1, "sine", sfxGain, undefined, 0.06);
    },
    launch() {
      tone(150, 0.25, "sawtooth", sfxGain, undefined, 0.08);
      tone(600, 0.2, "square", sfxGain, ctx.currentTime + 0.1, 0.05);
    },
  };

  const THEMES = {
    arcade: {
      bpm: 110,
      bass: [98, 98, 110, 98, 87, 87, 98, 110],
      lead: [392, 0, 440, 392, 349, 0, 330, 392],
    },
    neon: {
      bpm: 128,
      bass: [82, 82, 98, 82, 73, 73, 82, 98],
      lead: [659, 0, 784, 659, 587, 0, 523, 659],
    },
    chill: {
      bpm: 84,
      bass: [110, 0, 123, 110, 98, 0, 87, 98],
      lead: [330, 349, 392, 0, 349, 330, 294, 0],
    },
    battle: {
      bpm: 140,
      bass: [73, 73, 82, 73, 65, 65, 73, 82],
      lead: [440, 466, 494, 440, 392, 440, 494, 523],
    },
    puzzle: {
      bpm: 96,
      bass: [130, 0, 146, 130, 116, 0, 130, 146],
      lead: [523, 0, 587, 523, 466, 0, 440, 523],
    },
  };

  function clearMusic() {
    for (const id of scheduleIds) global.clearTimeout(id);
    scheduleIds = [];
    if (musicTimer) {
      global.clearInterval(musicTimer);
      musicTimer = 0;
    }
    step = 0;
  }

  function scheduleBar() {
    if (!ctx || !musicGain || muted || !musicOn || musicVol <= 0.001) return;
    const theme = THEMES[musicTheme] || THEMES.arcade;
    const beat = 60 / theme.bpm;
    const t0 = ctx.currentTime + 0.05;
    for (let i = 0; i < 8; i += 1) {
      const when = t0 + i * beat * 0.5;
      const b = theme.bass[i];
      const l = theme.lead[i];
      if (b) tone(b, beat * 0.45, "triangle", musicGain, when, 0.07);
      if (l) tone(l, beat * 0.35, "square", musicGain, when, 0.035);
      // soft hat
      noiseBurst(0.03, i % 2 === 0 ? 0.02 : 0.01, when);
    }
  }

  function startMusic(theme) {
    if (theme && THEMES[theme]) musicTheme = theme;
    clearMusic();
    if (!unlocked) return;
    scheduleBar();
    const themeCfg = THEMES[musicTheme] || THEMES.arcade;
    const barMs = (60 / themeCfg.bpm) * 4 * 1000;
    musicTimer = global.setInterval(() => {
      scheduleBar();
      step += 1;
    }, barMs);
  }

  function stopMusic() {
    clearMusic();
  }

  function play(name) {
    if (!unlocked || muted || !sfxOn || sfxVol <= 0.001 || !ctx) return;
    const fn = SFX[name];
    if (fn) fn();
  }

  function setVolumes(opts) {
    if (typeof opts.musicVolume === "number") musicVol = clamp01(opts.musicVolume / 100);
    if (typeof opts.sfxVolume === "number") sfxVol = clamp01(opts.sfxVolume / 100);
    if (typeof opts.musicVol === "number") musicVol = clamp01(opts.musicVol);
    if (typeof opts.sfxVol === "number") sfxVol = clamp01(opts.sfxVol);
    if (typeof opts.muted === "boolean") muted = opts.muted;
    if (typeof opts.musicOn === "boolean") musicOn = opts.musicOn;
    if (typeof opts.sfxOn === "boolean") sfxOn = opts.sfxOn;
    applyGains();
    saveLocal();
    if (musicOn && !muted && unlocked && !musicTimer) startMusic(musicTheme);
    if ((!musicOn || muted) && musicTimer) clearMusic();
  }

  function getState() {
    return {
      musicVolume: Math.round(musicVol * 100),
      sfxVolume: Math.round(sfxVol * 100),
      muted,
      musicOn,
      sfxOn,
      unlocked,
      theme: musicTheme,
    };
  }

  function guessTheme() {
    const path = (global.location && global.location.pathname) || "";
    if (/neon-kart|neon-brawl|wonder|mosaic/i.test(path)) return "neon";
    if (/outbreak|crypt|tide|dragon|barrel/i.test(path)) return "battle";
    if (/word-signal|rails|harbor|chess|checkers|connect|card|uno|go-fish|pool/i.test(path))
      return "puzzle";
    if (/quest|nest|bowling|tennis|soccer/i.test(path)) return "chill";
    return "arcade";
  }

  function bindUiSfx() {
    global.document?.addEventListener(
      "pointerdown",
      (e) => {
        const t = e.target;
        if (!(t instanceof Element)) return;
        if (t.closest("button, [role='button'], .action, .btn, a.menu")) {
          play("click");
        }
      },
      true,
    );
  }

  function autoBoot() {
    loadLocal();
    const theme = guessTheme();
    musicTheme = theme;

    const kick = async () => {
      global.removeEventListener("pointerdown", kick);
      global.removeEventListener("keydown", kick);
      await unlock();
      if (musicOn && !muted) startMusic(theme);
    };
    global.addEventListener("pointerdown", kick, { once: true });
    global.addEventListener("keydown", kick, { once: true });
    bindUiSfx();

    global.addEventListener("message", (event) => {
      const data = event.data;
      if (!data || typeof data !== "object") return;
      if (data.type === "arcade:audio-set") {
        setVolumes(data);
        if (data.theme && THEMES[data.theme]) {
          musicTheme = data.theme;
          if (musicTimer) startMusic(musicTheme);
        }
      }
      if (data.type === "arcade:pause") {
        if (ctx && ctx.state === "running") ctx.suspend().catch(() => undefined);
      }
      if (data.type === "arcade:resume") {
        if (ctx && ctx.state === "suspended") ctx.resume().catch(() => undefined);
      }
      if (data.type === "arcade:hello" && data.player && data.player.prefs) {
        const p = data.player.prefs;
        if (typeof p.sfxVolume === "number") sfxVol = clamp01(p.sfxVolume / 100);
        if (typeof p.musicVolume === "number") musicVol = clamp01(p.musicVolume / 100);
        applyGains();
      }
    });

    // If ArcadeSDK already initialized, pull volumes when available.
    void (async () => {
      try {
        if (global.ArcadeSDK && typeof global.ArcadeSDK.init === "function") {
          /* games usually call init themselves — we just listen for hello copies via parent */
        }
      } catch {
        /* ignore */
      }
    })();
  }

  global.ArcadeAudio = {
    unlock,
    play,
    startMusic,
    stopMusic,
    setVolumes,
    getState,
    themes: Object.keys(THEMES),
  };

  if (global.document && global.document.readyState === "loading") {
    global.document.addEventListener("DOMContentLoaded", autoBoot);
  } else {
    autoBoot();
  }
})(typeof window !== "undefined" ? window : globalThis);

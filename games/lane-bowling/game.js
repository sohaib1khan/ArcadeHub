/* global ArcadeSDK */
(async function () {
  const canvas = document.getElementById("board");
  const ctx = canvas.getContext("2d");
  const hud = document.getElementById("hud");
  const status = document.getElementById("status");
  const overlay = document.getElementById("overlay");
  const overlayMsg = document.getElementById("overlayMsg");
  const howPanel = document.getElementById("howPanel");
  const menuBtn = document.getElementById("menuBtn");
  const resumeBtn = document.getElementById("resumeBtn");
  const newBtn = document.getElementById("newBtn");
  const howBtn = document.getElementById("howBtn");
  const exitBtn = document.getElementById("exitBtn");

  let arcade = null;
  try {
    arcade = await ArcadeSDK.init();
    status.textContent = `Let's bowl, ${arcade.player.displayName}!`;
  } catch {
    status.textContent = "Open from ArcadeHub Play.";
  }

  const W = 540;
  const H = 800;
  canvas.width = W;
  canvas.height = H;
  const NEAR_Y = H - 108;
  const FAR_Y = 148;
  const NEAR_HW = 198;
  const FAR_HW = 52;
  const MAX_THROWS = 5;
  const keys = {};

  const ball = { lx: 0, t: 0, vl: 0, vt: 0, rolling: false };
  let pins = [];
  let aimX = 0;
  let power = 0.45;
  let spin = 0;
  let throwN = 1;
  let framePins = [];
  let totalScore = 0;
  let phase = "aim";
  let paused = false;
  let submitted = false;
  let pull = null;
  let pinsBeforeRoll = 10;

  const lerp = (a, b, u) => a + (b - a) * u;
  const laneY = (t) => lerp(NEAR_Y, FAR_Y, t);
  const laneHW = (t) => lerp(NEAR_HW, FAR_HW, t);
  const depthS = (t) => lerp(1, 0.34, Math.min(1, t));
  const toScr = (lx, t) => ({ x: W / 2 + lx * laneHW(t), y: laneY(t), s: depthS(t) });

  function buildPins() {
    pins = [];
    const baseT = 0.86;
    for (let r = 0; r < 4; r += 1) {
      const n = r + 1;
      const span = (n - 1) * 0.11;
      for (let i = 0; i < n; i += 1) {
        const lx = -span / 2 + i * 0.11;
        const t = baseT + r * 0.016;
        pins.push({ lx, t, hx: lx, ht: t, vl: 0, vt: 0, ang: 0, av: 0, up: true, cleared: false });
      }
    }
  }

  function standing() {
    return pins.filter((p) => p.up).length;
  }

  function resetBall() {
    ball.lx = aimX * 0.55;
    ball.t = 0;
    ball.vl = ball.vt = 0;
    ball.rolling = false;
    power = 0.45;
    phase = "aim";
  }

  function updateHud() {
    const frames = framePins.map((n) => (n === 10 ? "X" : String(n))).join(" · ");
    const line = frames ? `Frames ${frames}` : "Frames —";
    hud.innerHTML = `${line}<br>Pins ${standing()} · Roll ${throwN}/${MAX_THROWS} · Score ${totalScore}`;
  }

  function settle() {
    if (ball.rolling) return false;
    return !pins.some((p) => !p.up && (Math.hypot(p.vl, p.vt) > 0.004 || Math.abs(p.av) > 0.02));
  }

  function endGame(cleared) {
    phase = "over";
    status.textContent = cleared
      ? `Strike lane! Final score ${totalScore}.`
      : `Game over — ${totalScore} pts (${10 - standing()}/10 pins).`;
    openMenu(status.textContent);
    if (!submitted && arcade) {
      submitted = true;
      arcade.submitScore(totalScore).catch(() => undefined);
    }
  }

  function afterThrow() {
    const knockedThis = Math.max(0, pinsBeforeRoll - standing());
    framePins.push(knockedThis);
    const fallen = 10 - standing();
    totalScore = fallen * 10 + (fallen === 10 ? 50 : 0);
    updateHud();
    if (!standing()) {
      endGame(true);
      return;
    }
    throwN += 1;
    if (throwN > MAX_THROWS) {
      endGame(false);
      return;
    }
    // Clear fallen pins off the deck (real bowling rack cleanup).
    for (const p of pins) {
      if (!p.up) {
        p.cleared = true;
        p.vl = p.vt = p.av = 0;
      } else {
        p.lx = p.hx;
        p.t = p.ht;
        p.vl = p.vt = p.ang = p.av = 0;
        p.cleared = false;
      }
    }
    resetBall();
    status.textContent = `${standing()} pins standing.`;
  }

  function roll() {
    if (phase !== "aim" || paused) return;
    ball.vt = 0.014 + power * 0.032;
    ball.vl = aimX * 0.0032 + spin * 0.0045;
    pinsBeforeRoll = standing();
    ball.rolling = true;
    phase = "roll";
  }

  function pinHit(b, p) {
    const dw = laneHW((b.t + p.t) * 0.5);
    const dx = (b.lx - p.lx) * dw;
    const dy = (b.t - p.t) * (NEAR_Y - FAR_Y);
    const d = Math.hypot(dx, dy);
    const br = 14 * depthS(b.t);
    const pr = 10 * depthS(p.t);
    if (d > br + pr) return;
    const nx = dx / (d || 1);
    const ny = dy / (d || 1);
    const rel = b.vl * nx + b.vt * ny * 0.7;
    if (rel > 0) {
      b.vl -= rel * nx * 0.6;
      b.vt -= rel * ny * 0.5;
      p.vl += rel * nx * 1.4;
      p.vt += rel * ny * 1.2;
    }
    const push = (br + pr - d) / dw;
    p.lx += nx * push * 0.35 / dw * laneHW(p.t);
    p.t += ny * push * 0.0008;
    const spd = Math.hypot(b.vl, b.vt) + Math.hypot(p.vl, p.vt);
    if (spd > 0.002 || !p.up) {
      p.up = false;
      p.cleared = false;
      p.av = (Math.random() - 0.5) * 0.18 + b.vl * 10;
      p.vl += (Math.random() - 0.5) * 0.01;
      p.vt += 0.004 + Math.random() * 0.006;
    }
  }

  function step() {
    if (paused || phase === "over") return;
    if (keys.a || keys.arrowleft) aimX = Math.max(-1, aimX - 0.045);
    if (keys.d || keys.arrowright) aimX = Math.min(1, aimX + 0.045);
    if (keys.w) power = Math.min(1, power + 0.028);
    if (keys.s) power = Math.max(0.12, power - 0.028);
    if (keys.q) spin = Math.max(-1, spin - 0.035);
    if (keys.e) spin = Math.min(1, spin + 0.035);
    if (phase === "aim") {
      ball.lx = aimX * 0.55;
      return;
    }
    if (ball.rolling) {
      ball.t += ball.vt;
      ball.lx += ball.vl;
      ball.vl = ball.vl * 0.992 + spin * 0.00035;
      ball.vt *= 0.9985;
      if (Math.abs(ball.lx) > 1.02 && ball.t > 0.08) {
        ball.rolling = false;
        ball.vt *= 0.2;
        status.textContent = "Gutter ball!";
        phase = "settle";
      }
      for (const p of pins) {
        if (!p.cleared) pinHit(ball, p);
      }
      if (ball.t >= 0.98 || ball.vt < 0.002) {
        ball.rolling = false;
        phase = "settle";
      }
    }
    for (const p of pins) {
      if (p.up || p.cleared) continue;
      p.lx += p.vl;
      p.t += p.vt;
      p.vl *= 0.9;
      p.vt *= 0.9;
      p.ang += p.av;
      p.av *= 0.94;
      // Sweep fallen pins off the far end / gutters so they leave the deck.
      if (p.t > 1.05 || Math.abs(p.lx) > 1.35) {
        p.cleared = true;
        p.vl = p.vt = p.av = 0;
        continue;
      }
      for (const q of pins) {
        if (!q.up || q === p || q.cleared) continue;
        const d = Math.hypot((q.lx - p.lx) * laneHW(p.t), (q.t - p.t) * 0.4);
        if (d < 0.09) {
          q.up = false;
          q.vl += p.vl * 0.6;
          q.vt += p.vt * 0.6;
          q.av = (Math.random() - 0.5) * 0.12;
        }
      }
    }
    if (phase === "settle" && settle()) afterThrow();
  }

  function drawLights() {
    for (let i = 0; i < 5; i += 1) {
      const x = W * (0.18 + i * 0.16);
      const g = ctx.createRadialGradient(x, 42, 2, x, 80, 90);
      g.addColorStop(0, "rgba(255,230,160,0.55)");
      g.addColorStop(1, "rgba(255,180,80,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, 160);
      ctx.fillStyle = "#2a2418";
      ctx.fillRect(x - 18, 28, 36, 10);
      ctx.fillStyle = "#ffe8a8";
      ctx.fillRect(x - 12, 32, 24, 4);
    }
  }

  function drawLane() {
    const tl = toScr(-1.12, 1);
    const tr = toScr(1.12, 1);
    const bl = toScr(-1.12, 0);
    const br = toScr(1.12, 0);
    ctx.fillStyle = "#0c0a08";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(W, 0);
    ctx.lineTo(tr.x + 40, tr.y);
    ctx.lineTo(br.x + 70, H);
    ctx.lineTo(0, H);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(W, 0);
    ctx.lineTo(W, H);
    ctx.lineTo(bl.x - 70, H);
    ctx.lineTo(tl.x - 40, tl.y);
    ctx.fill();
    ctx.fillStyle = "#151008";
    ctx.fillRect(0, FAR_Y - 30, W, 70);
    ctx.fillStyle = "#3d3428";
    ctx.fillRect(W * 0.08, FAR_Y - 8, W * 0.84, 56);
    const lg = ctx.createLinearGradient(0, FAR_Y, 0, NEAR_Y);
    lg.addColorStop(0, "#c9a066");
    lg.addColorStop(0.35, "#a87840");
    lg.addColorStop(1, "#8b6235");
    ctx.beginPath();
    ctx.moveTo(tl.x, tl.y);
    ctx.lineTo(tr.x, tr.y);
    ctx.lineTo(br.x, br.y);
    ctx.lineTo(bl.x, bl.y);
    ctx.closePath();
    ctx.fillStyle = lg;
    ctx.fill();
    const gl = ctx.createLinearGradient(bl.x, bl.y, br.x, br.y);
    gl.addColorStop(0, "#2a1810");
    gl.addColorStop(0.08, "#6b4423");
    gl.addColorStop(0.92, "#6b4423");
    gl.addColorStop(1, "#2a1810");
    ctx.strokeStyle = gl;
    ctx.lineWidth = 14;
    ctx.stroke();
    ctx.strokeStyle = "rgba(0,0,0,0.25)";
    ctx.lineWidth = 2;
    for (let i = 1; i < 12; i += 1) {
      const u = i / 12;
      const y = laneY(u);
      const hw = laneHW(u);
      ctx.beginPath();
      ctx.moveTo(W / 2 - hw * 0.95, y);
      ctx.lineTo(W / 2 + hw * 0.95, y);
      ctx.stroke();
    }
    ctx.fillStyle = "rgba(60,40,24,0.45)";
    for (const a of [0.35, 0.42, 0.5, 0.58, 0.65]) {
      const p = toScr(0, a);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - 8 * p.s);
      ctx.lineTo(p.x - 10 * p.s, p.y + 14 * p.s);
      ctx.lineTo(p.x + 10 * p.s, p.y + 14 * p.s);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = "#1e1610";
    ctx.fillRect(W * 0.1, NEAR_Y + 36, W * 0.8, H - NEAR_Y - 36);
    ctx.fillStyle = "#12100c";
    ctx.fillRect(W * 0.22, NEAR_Y + 52, W * 0.56, 40);
  }

  function drawPin(px, py, s, ang, up) {
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(up ? 0 : ang);
    const h = 34 * s;
    const w = 12 * s;
    const grd = ctx.createLinearGradient(-w, 0, w, 0);
    grd.addColorStop(0, "#ddd5c8");
    grd.addColorStop(0.45, "#fffef8");
    grd.addColorStop(1, "#b8aea0");
    ctx.fillStyle = grd;
    ctx.beginPath();
    ctx.moveTo(0, -h * 0.92);
    ctx.bezierCurveTo(w * 1.1, -h * 0.5, w * 1.2, h * 0.15, w * 0.55, h * 0.45);
    ctx.lineTo(w * 0.35, h * 0.55);
    ctx.lineTo(-w * 0.35, h * 0.55);
    ctx.lineTo(-w * 0.55, h * 0.45);
    ctx.bezierCurveTo(-w * 1.2, h * 0.15, -w * 1.1, -h * 0.5, 0, -h * 0.92);
    ctx.fill();
    ctx.fillStyle = "#c41e24";
    ctx.fillRect(-w * 0.55, h * 0.05, w * 1.1, 3 * s);
    ctx.fillRect(-w * 0.5, h * 0.18, w, 2.5 * s);
    ctx.fillStyle = "#f4eee4";
    ctx.fillRect(-w * 0.28, -h * 0.35, w * 0.56, h * 0.22);
    ctx.fillStyle = "#e8ddd0";
    ctx.beginPath();
    ctx.ellipse(0, -h * 0.82, w * 0.45, h * 0.12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawBall(scr) {
    const r = 16 * scr.s;
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.beginPath();
    ctx.ellipse(scr.x, scr.y + r * 0.35, r * 1.1, r * 0.35, 0, 0, Math.PI * 2);
    ctx.fill();
    const g = ctx.createRadialGradient(scr.x - r * 0.35, scr.y - r * 0.4, r * 0.1, scr.x, scr.y, r);
    g.addColorStop(0, "#9b7fd8");
    g.addColorStop(0.45, "#4a2f8a");
    g.addColorStop(1, "#1a0c32");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(scr.x, scr.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.beginPath();
    ctx.ellipse(scr.x - r * 0.25, scr.y - r * 0.35, r * 0.22, r * 0.14, -0.5, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawHudCanvas() {
    if (phase !== "aim") return;
    const b = toScr(ball.lx, ball.t);
    ctx.strokeStyle = "rgba(255,220,100,0.75)";
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(b.x, b.y);
    const tip = toScr(aimX * 0.35 + spin * 0.2, Math.min(0.75, 0.2 + power * 0.55));
    ctx.lineTo(tip.x, tip.y);
    ctx.stroke();
    ctx.setLineDash([]);
    const mx = W * 0.18;
    const my = H - 32;
    const mw = W * 0.64;
    ctx.fillStyle = "#2a2018";
    ctx.fillRect(mx, my, mw, 10);
    ctx.fillStyle = "#ffb347";
    ctx.fillRect(mx, my, mw * power, 10);
    ctx.strokeStyle = "rgba(255,225,77,0.4)";
    ctx.strokeRect(mx, my, mw, 10);
    ctx.fillStyle = "#dccbb0";
    ctx.font = "600 11px system-ui,sans-serif";
    ctx.fillText("POWER", mx, my - 4);
  }

  function draw() {
    ctx.fillStyle = "#08080a";
    ctx.fillRect(0, 0, W, H);
    drawLights();
    drawLane();
    const sorted = [...pins].filter((p) => !p.cleared).sort((a, b) => b.t - a.t);
    for (const p of sorted) {
      const s = toScr(p.lx, p.t);
      drawPin(s.x, s.y, s.s, p.ang, p.up);
    }
    const bs = toScr(ball.lx, ball.t);
    drawBall(bs);
    drawHudCanvas();
  }

  function openMenu(msg) {
    paused = true;
    overlay.classList.remove("hidden");
    overlayMsg.textContent = msg || "";
    howPanel.classList.add("hidden");
  }

  function closeMenu() {
    if (phase === "over") return;
    paused = false;
    overlay.classList.add("hidden");
    howPanel.classList.add("hidden");
  }

  function newGame() {
    totalScore = 0;
    framePins = [];
    throwN = 1;
    aimX = spin = 0;
    submitted = false;
    phase = "aim";
    paused = false;
    overlay.classList.add("hidden");
    howPanel.classList.add("hidden");
    buildPins();
    resetBall();
    updateHud();
    status.textContent = "Clear all 10 pins in 5 rolls.";
  }
  newGame();

  function loop() {
    step();
    draw();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  window.addEventListener("keydown", (e) => {
    const k = e.key.toLowerCase();
    keys[k] = true;
    if (k === "escape") openMenu();
    if (k === " " && phase === "aim" && !paused) {
      e.preventDefault();
      roll();
    }
    if (k === "r" && !paused) newGame();
  });
  window.addEventListener("keyup", (e) => {
    keys[e.key.toLowerCase()] = false;
  });

  canvas.addEventListener("pointerdown", (e) => {
    if (paused || phase !== "aim") return;
    canvas.setPointerCapture(e.pointerId);
    const r = canvas.getBoundingClientRect();
    pull = { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
    aimPtr(e);
  });
  function aimPtr(e) {
    const r = canvas.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W;
    const y = ((e.clientY - r.top) / r.height) * H;
    aimX = Math.max(-1, Math.min(1, (x - W / 2) / (W * 0.32)));
    if (pull) {
      power = Math.min(1, Math.max(0.12, (pull.y - y) / 130));
      spin = Math.max(-1, Math.min(1, (x - pull.x) / 75));
    }
  }
  canvas.addEventListener("pointermove", (e) => {
    if (pull) aimPtr(e);
  });
  canvas.addEventListener("pointerup", () => {
    if (pull && phase === "aim" && !paused) roll();
    pull = null;
  });

  menuBtn.addEventListener("click", () => openMenu());
  resumeBtn.addEventListener("click", closeMenu);
  newBtn.addEventListener("click", newGame);
  document.getElementById("restartLiveBtn")?.addEventListener("click", newGame);
  howBtn.addEventListener("click", () => howPanel.classList.toggle("hidden"));
  exitBtn.addEventListener("click", () => arcade?.exit());
})();
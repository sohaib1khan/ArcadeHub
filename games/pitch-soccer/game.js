/* global ArcadeSDK */
(function () {
  const canvas = document.getElementById("board");
  const ctx = canvas.getContext("2d");
  const hud = document.getElementById("hud");
  const status = document.getElementById("status");
  const newBtn = document.getElementById("newBtn");
  const exitBtn = document.getElementById("exitBtn");
  const kickBtn = document.getElementById("kickBtn");
  const boostBtn = document.getElementById("boostBtn");
  const touchPad = document.getElementById("touchPad");
  const stick = document.getElementById("stick");

  let arcade = null;
  const W = canvas.width;
  const H = canvas.height;
  const GOAL_W = 150;
  const MATCH_SEC = 90;
  const WIN_GOALS = 3;

  const you = { x: W / 2, y: H * 0.72, r: 16, speed: 4.6 };
  const ball = { x: W / 2, y: H / 2, vx: 0, vy: 0, r: 10 };
  const keeper = { x: W / 2, y: 42, r: 14, speed: 3.8 };
  const defender = { x: W / 2, y: H * 0.4, r: 15, speed: 3.2 };

  let scoreYou = 0;
  let scoreAi = 0;
  let timeLeft = MATCH_SEC;
  let over = false;
  let submitted = false;
  const keys = Object.create(null);
  const joy = { active: false, dx: 0, dy: 0 };
  let pauseGoal = 0;
  let aiKickCd = 0;

  /** Boost meter 0–100; explode hit when boosting into ball/AI. */
  let boost = 100;
  let boosting = false;
  let boostFlash = 0;
  /** @type {{x:number,y:number,vx:number,vy:number,life:number,hue:number}[]} */
  const sparks = [];

  function formatTime(t) {
    const m = Math.floor(t / 60);
    const s = Math.floor(t % 60);
    return `${m}:${s < 10 ? "0" : ""}${s}`;
  }

  function updateHud() {
    hud.textContent = `You ${scoreYou} — ${scoreAi} AI · ${formatTime(timeLeft)} · BOOST ${Math.floor(boost)}%`;
  }

  function resetKickoff(toYou) {
    ball.x = W / 2;
    ball.y = H / 2;
    ball.vx = (Math.random() - 0.5) * 1.2;
    ball.vy = toYou ? 2.2 : -2.2;
    you.x = W / 2;
    you.y = H * 0.72;
    defender.x = W / 2 + (Math.random() - 0.5) * 80;
    defender.y = H * 0.38;
    keeper.x = W / 2;
    pauseGoal = 45;
    aiKickCd = 30;
    boost = Math.min(100, boost + 25);
  }

  function endMatch(msg) {
    over = true;
    status.textContent = msg;
    const pts = scoreYou * 120 + Math.max(0, Math.floor(timeLeft)) + Math.floor(boost);
    if (!submitted && arcade) {
      submitted = true;
      arcade.submitScore(pts).catch(() => undefined);
    }
  }

  function spawnBurst(x, y, n, hue) {
    for (let i = 0; i < n; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const sp = 2 + Math.random() * 6;
      sparks.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: 18 + Math.random() * 22,
        hue: hue + Math.random() * 30,
      });
    }
  }

  function explodeHit(target, power) {
    const dx = target.x - you.x;
    const dy = target.y - you.y;
    const dist = Math.hypot(dx, dy) || 1;
    const nx = dx / dist;
    const ny = dy / dist;
    target.vx = (target.vx || 0) + nx * power;
    target.vy = (target.vy || 0) + ny * power;
    if (target === ball) {
      ball.x += nx * 10;
      ball.y += ny * 10;
    } else {
      target.x += nx * 14;
      target.y += ny * 14;
    }
    spawnBurst(target.x, target.y, 28, 25);
    boostFlash = 18;
    boosting = false;
    boost = Math.max(0, boost - 35);
    status.textContent = "BOOM hit!";
    try { window.ArcadeAudio?.play("explode"); } catch {}
    updateHud();
  }

  function tryKick() {
    const d = Math.hypot(ball.x - you.x, ball.y - you.y);
    if (d > you.r + ball.r + 18) {
      status.textContent = "Get closer to the ball, then Kick / Space.";
      return;
    }
    if (boosting && boost > 20) {
      explodeHit(ball, 18);
      return;
    }
    const ang = Math.atan2(ball.y - you.y, ball.x - you.x);
    const towardGoal = -Math.PI / 2;
    const blend = 0.55;
    const aim = ang * (1 - blend) + towardGoal * blend;
    const pow = keys.shift || keys.ShiftLeft || keys.ShiftRight ? 12 : 9;
    ball.vx = Math.cos(aim) * pow + (ball.x - you.x) * 0.12;
    ball.vy = Math.sin(aim) * pow;
    ball.x += Math.cos(aim) * 6;
    ball.y += Math.sin(aim) * 6;
    status.textContent = "Shot!";
  }

  function tryBoost() {
    if (boost < 15 || over || pauseGoal > 0) {
      status.textContent = boost < 15 ? "Boost recharging…" : "";
      return;
    }
    boosting = true;
    boostFlash = 10;
    try { window.ArcadeAudio?.play("boost"); } catch {}
    status.textContent = "BOOST! Smash the ball or an AI for an explode hit.";
  }

  function moveEntity(e, tx, ty, sp) {
    const dx = tx - e.x;
    const dy = ty - e.y;
    const len = Math.hypot(dx, dy) || 1;
    e.x += (dx / len) * sp;
    e.y += (dy / len) * sp;
    e.x = Math.max(e.r + 8, Math.min(W - e.r - 8, e.x));
    e.y = Math.max(e.r + 8, Math.min(H - e.r - 8, e.y));
  }

  function bump(a, b, push) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy) || 1;
    const minD = a.r + b.r;
    if (dist >= minD) return false;
    const nx = dx / dist;
    const ny = dy / dist;
    const overlap = minD - dist;
    b.x += nx * overlap * 0.6;
    b.y += ny * overlap * 0.6;
    b.vx += nx * push;
    b.vy += ny * push;
    return true;
  }

  function step() {
    if (over) return;
    if (pauseGoal > 0) {
      pauseGoal -= 1;
      return;
    }

    // recharge boost slowly; drain while boosting
    if (boosting) {
      boost = Math.max(0, boost - 1.1);
      if (boost <= 0) boosting = false;
    } else {
      boost = Math.min(100, boost + 0.18);
    }
    if (boostFlash > 0) boostFlash -= 1;

    let mx = 0;
    let my = 0;
    if (keys.w || keys.arrowup || keys.ArrowUp) my -= 1;
    if (keys.s || keys.arrowdown || keys.ArrowDown) my += 1;
    if (keys.a || keys.arrowleft || keys.ArrowLeft) mx -= 1;
    if (keys.d || keys.arrowright || keys.ArrowRight) mx += 1;
    if (joy.active) {
      mx = joy.dx;
      my = joy.dy;
    }
    const sprint =
      boosting || keys.shift || keys.ShiftLeft || keys.ShiftRight ? (boosting ? 2.05 : 1.4) : 1;
    if (mx || my) {
      const len = Math.hypot(mx, my) || 1;
      you.x += (mx / len) * you.speed * sprint;
      you.y += (my / len) * you.speed * sprint;
    }
    you.x = Math.max(you.r + 6, Math.min(W - you.r - 6, you.x));
    you.y = Math.max(you.r + 20, Math.min(H - you.r - 6, you.y));

    const targetK = Math.max(GOAL_W / 2 + 24, Math.min(W - GOAL_W / 2 - 24, ball.x));
    moveEntity(keeper, targetK, 42, keeper.speed);
    if (ball.y < H * 0.65) moveEntity(defender, ball.x, ball.y + 18, defender.speed);
    else moveEntity(defender, W / 2, H * 0.4, defender.speed * 0.7);

    aiKickCd = Math.max(0, aiKickCd - 1);
    const dDef = Math.hypot(ball.x - defender.x, ball.y - defender.y);
    if (aiKickCd === 0 && dDef < defender.r + ball.r + 12) {
      ball.vx += (ball.x - defender.x) * 0.15;
      ball.vy += 7.5;
      aiKickCd = 50;
    }
    const dKeep = Math.hypot(ball.x - keeper.x, ball.y - keeper.y);
    if (aiKickCd < 10 && dKeep < keeper.r + ball.r + 8) {
      ball.vx += (Math.random() - 0.5) * 4;
      ball.vy += 6;
      aiKickCd = 40;
    }

    ball.vx *= 0.986;
    ball.vy *= 0.986;
    if (Math.abs(ball.vx) < 0.02) ball.vx = 0;
    if (Math.abs(ball.vy) < 0.02) ball.vy = 0;
    ball.x += ball.vx;
    ball.y += ball.vy;

    if (ball.x < ball.r + 10) {
      ball.x = ball.r + 10;
      ball.vx *= -0.75;
    }
    if (ball.x > W - ball.r - 10) {
      ball.x = W - ball.r - 10;
      ball.vx *= -0.75;
    }

    const gx0 = W / 2 - GOAL_W / 2;
    const gx1 = W / 2 + GOAL_W / 2;

    if (ball.y < ball.r + 4 && ball.x > gx0 && ball.x < gx1) {
      scoreYou += 1;
      updateHud();
      status.textContent = "GOAL! Kickoff…";
      try { window.ArcadeAudio?.play("score"); } catch {}
      if (scoreYou >= WIN_GOALS) endMatch(`You win ${scoreYou}–${scoreAi}!`);
      else resetKickoff(false);
      return;
    }
    if (ball.y > H - ball.r - 4 && ball.x > gx0 && ball.x < gx1) {
      scoreAi += 1;
      updateHud();
      status.textContent = "AI scored! Kickoff…";
      try { window.ArcadeAudio?.play("lose"); } catch {}
      if (scoreAi >= WIN_GOALS) endMatch(`AI wins ${scoreAi}–${scoreYou}.`);
      else resetKickoff(true);
      return;
    }

    if (ball.y < ball.r + 2) {
      ball.y = ball.r + 6;
      ball.vy *= -0.65;
    }
    if (ball.y > H - ball.r - 2) {
      ball.y = H - ball.r - 6;
      ball.vy *= -0.65;
    }

    // Boost explode on contact
    if (boosting && boost > 8) {
      if (Math.hypot(ball.x - you.x, ball.y - you.y) < you.r + ball.r + 6) {
        explodeHit(ball, 16);
      } else if (Math.hypot(defender.x - you.x, defender.y - you.y) < you.r + defender.r + 4) {
        explodeHit(defender, 10);
        defender.vx = defender.vx || 0;
        defender.vy = defender.vy || 0;
      } else if (Math.hypot(keeper.x - you.x, keeper.y - you.y) < you.r + keeper.r + 4) {
        explodeHit(keeper, 9);
      }
    }

    // soft drift for AI after explode
    if (defender.vx) {
      defender.x += defender.vx;
      defender.vx *= 0.85;
      if (Math.abs(defender.vx) < 0.05) defender.vx = 0;
    }
    if (defender.vy) {
      defender.y += defender.vy;
      defender.vy *= 0.85;
      if (Math.abs(defender.vy) < 0.05) defender.vy = 0;
    }
    if (keeper.vx) {
      keeper.x += keeper.vx;
      keeper.vx *= 0.85;
      if (Math.abs(keeper.vx) < 0.05) keeper.vx = 0;
    }
    if (keeper.vy) {
      keeper.y += keeper.vy;
      keeper.vy *= 0.85;
      if (Math.abs(keeper.vy) < 0.05) keeper.vy = 0;
    }
    defender.x = Math.max(defender.r + 8, Math.min(W - defender.r - 8, defender.x));
    defender.y = Math.max(defender.r + 8, Math.min(H - defender.r - 8, defender.y));
    keeper.x = Math.max(keeper.r + 8, Math.min(W - keeper.r - 8, keeper.x));
    keeper.y = Math.max(28, Math.min(70, keeper.y));

    bump(you, ball, boosting ? 4.5 : 2.4);
    bump(defender, ball, 2.6);
    bump(keeper, ball, 3);

    for (let i = sparks.length - 1; i >= 0; i -= 1) {
      const s = sparks[i];
      s.x += s.vx;
      s.y += s.vy;
      s.life -= 1;
      if (s.life <= 0) sparks.splice(i, 1);
    }

    if (Math.floor(timeLeft * 10) % 5 === 0) updateHud();
  }

  let lastTick = performance.now();
  function tickTimer(now) {
    const dt = (now - lastTick) / 1000;
    lastTick = now;
    if (!over && pauseGoal <= 0) {
      timeLeft -= dt;
      if (timeLeft <= 0) {
        timeLeft = 0;
        updateHud();
        if (scoreYou > scoreAi) endMatch(`Time! You win ${scoreYou}–${scoreAi}.`);
        else if (scoreAi > scoreYou) endMatch(`Time! AI wins ${scoreAi}–${scoreYou}.`);
        else endMatch(`Draw ${scoreYou}–${scoreAi}.`);
      } else updateHud();
    }
    requestAnimationFrame(tickTimer);
  }

  function drawPitch() {
    ctx.fillStyle = "#1a5c32";
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "rgba(255,255,255,0.03)";
    for (let y = 0; y < H; y += 40) ctx.fillRect(0, y, W, 20);
    ctx.strokeStyle = "rgba(232,244,234,0.8)";
    ctx.lineWidth = 3;
    ctx.strokeRect(14, 14, W - 28, H - 28);
    ctx.beginPath();
    ctx.moveTo(14, H / 2);
    ctx.lineTo(W - 14, H / 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(W / 2, H / 2, 52, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeRect(W / 2 - GOAL_W / 2 - 4, 6, GOAL_W + 8, 40);
    ctx.strokeRect(W / 2 - GOAL_W / 2 - 4, H - 46, GOAL_W + 8, 40);
    ctx.fillStyle = "rgba(0,0,0,0.28)";
    ctx.fillRect(W / 2 - GOAL_W / 2, 0, GOAL_W, 10);
    ctx.fillRect(W / 2 - GOAL_W / 2, H - 10, GOAL_W, 10);
  }

  function drawDisc(e, fill, outline) {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = outline;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  function draw() {
    drawPitch();
    drawDisc(defender, "#c62828", "#5c1010");
    drawDisc(keeper, "#ffc107", "#6d4c00");

    if (boosting || boostFlash > 0) {
      ctx.save();
      ctx.shadowColor = "#ff6b00";
      ctx.shadowBlur = 22;
      drawDisc(you, "#ff9100", "#ffea00");
      ctx.restore();
      ctx.strokeStyle = `rgba(255,140,0,${0.35 + (boostFlash / 18) * 0.5})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(you.x, you.y, you.r + 8 + (boostFlash % 6), 0, Math.PI * 2);
      ctx.stroke();
    } else {
      drawDisc(you, "#42a5f5", "#0d3d6b");
    }

    ctx.fillStyle = "#fafafa";
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#333";
    ctx.stroke();

    for (const s of sparks) {
      ctx.globalAlpha = Math.min(1, s.life / 20);
      ctx.fillStyle = `hsl(${s.hue},100%,55%)`;
      ctx.fillRect(s.x, s.y, 3, 3);
    }
    ctx.globalAlpha = 1;

    // boost bar
    ctx.fillStyle = "rgba(0,0,0,0.45)";
    ctx.fillRect(W / 2 - 60, H - 18, 120, 8);
    ctx.fillStyle = boosting ? "#ff6b00" : "#ffe14d";
    ctx.fillRect(W / 2 - 60, H - 18, 120 * (boost / 100), 8);

    if (pauseGoal > 0 && !over) {
      ctx.fillStyle = "rgba(255,225,77,0.9)";
      ctx.font = "bold 22px Segoe UI,system-ui,sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("Kickoff!", W / 2, H / 2 - 60);
      ctx.textAlign = "left";
    }
    if (over) {
      ctx.fillStyle = "rgba(0,0,0,0.55)";
      ctx.fillRect(0, 0, W, H);
    }
  }

  function newMatch() {
    scoreYou = 0;
    scoreAi = 0;
    timeLeft = MATCH_SEC;
    over = false;
    submitted = false;
    boost = 100;
    boosting = false;
    sparks.length = 0;
    resetKickoff(true);
    updateHud();
    status.textContent = "WASD move · Space Kick · B / Boost for explode hits.";
    arcade?.setStatus("Pitch Soccer");
    canvas.focus();
  }

  function loop() {
    step();
    draw();
    requestAnimationFrame(loop);
  }

  touchPad.style.display = "block";
  kickBtn.style.display = "block";
  if (boostBtn) boostBtn.style.display = "block";
  touchPad.setAttribute("aria-hidden", "false");

  canvas.tabIndex = 0;
  canvas.addEventListener("pointerdown", () => canvas.focus());

  window.addEventListener("keydown", (e) => {
    keys[e.key.toLowerCase()] = true;
    keys[e.key] = true;
    if (e.code) keys[e.code] = true;
    if (e.key === " " || e.key.toLowerCase() === "j") {
      e.preventDefault();
      tryKick();
    }
    if (e.key.toLowerCase() === "b" || e.code === "KeyB") {
      e.preventDefault();
      tryBoost();
    }
  });
  window.addEventListener("keyup", (e) => {
    keys[e.key.toLowerCase()] = false;
    keys[e.key] = false;
    if (e.code) keys[e.code] = false;
    if (e.key.toLowerCase() === "b" || e.code === "KeyB") boosting = false;
  });

  kickBtn.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    tryKick();
  });
  if (boostBtn) {
    boostBtn.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      tryBoost();
    });
    boostBtn.addEventListener("pointerup", () => {
      boosting = false;
    });
    boostBtn.addEventListener("pointerleave", () => {
      boosting = false;
    });
  }

  let padId = null;
  touchPad.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    padId = e.pointerId;
    try {
      touchPad.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    joy.active = true;
    moveStick(e);
  });
  touchPad.addEventListener("pointermove", (e) => {
    if (e.pointerId === padId) moveStick(e);
  });
  function endPad() {
    joy.active = false;
    joy.dx = 0;
    joy.dy = 0;
    stick.style.transform = "translate(0,0)";
    padId = null;
  }
  touchPad.addEventListener("pointerup", endPad);
  touchPad.addEventListener("pointercancel", endPad);
  touchPad.addEventListener("lostpointercapture", endPad);

  function moveStick(e) {
    const rect = touchPad.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = e.clientX - cx;
    let dy = e.clientY - cy;
    const max = 36;
    const len = Math.hypot(dx, dy) || 1;
    if (len > max) {
      dx = (dx / len) * max;
      dy = (dy / len) * max;
    }
    stick.style.transform = `translate(${dx}px,${dy}px)`;
    joy.dx = dx / max;
    joy.dy = dy / max;
  }

  newBtn.addEventListener("click", newMatch);
  exitBtn.addEventListener("click", () => arcade?.exit());

  newMatch();
  requestAnimationFrame(loop);
  requestAnimationFrame(tickTimer);
  status.textContent = "Stick + Kick · hold Boost / B for explode hits.";

  void (async () => {
    try {
      arcade = await ArcadeSDK.init();
      if (!over) status.textContent = `Match on, ${arcade.player.displayName}! Boost smash → explode hit.`;
    } catch {
      /* standalone ok */
    }
  })();
})();

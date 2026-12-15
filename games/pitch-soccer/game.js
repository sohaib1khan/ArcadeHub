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
  const GOAL_W = 190;
  const MATCH_SEC = 90;
  const WIN_GOALS = 3;
  const PAD = 16;

  const you = {
    x: W / 2,
    y: H * 0.72,
    r: 18,
    speed: 4.9,
    facing: -Math.PI / 2,
    kickT: 0,
    name: "Ace",
    kit: "blue",
  };
  const ball = { x: W / 2, y: H / 2, vx: 0, vy: 0, r: 11, spin: 0, trail: [] };
  const keeper = {
    x: W / 2,
    y: 48,
    r: 16,
    speed: 3.9,
    facing: Math.PI / 2,
    kickT: 0,
    vx: 0,
    vy: 0,
    name: "Wall",
    kit: "keeper",
  };
  const defender = {
    x: W / 2,
    y: H * 0.4,
    r: 17,
    speed: 3.35,
    facing: Math.PI / 2,
    kickT: 0,
    vx: 0,
    vy: 0,
    name: "Blitz",
    kit: "red",
  };

  let scoreYou = 0;
  let scoreAi = 0;
  let timeLeft = MATCH_SEC;
  let over = false;
  let submitted = false;
  const keys = Object.create(null);
  const joy = { active: false, dx: 0, dy: 0 };
  let pauseGoal = 0;
  let aiKickCd = 0;
  let shake = 0;
  let time = 0;

  let boost = 100;
  let boosting = false;
  let boostFlash = 0;
  /** @type {{x:number,y:number,vx:number,vy:number,life:number,hue:number,size?:number}[]} */
  const sparks = [];
  /** @type {{x:number,y:number,r:number,life:number,max:number,color:string}[]} */
  const rings = [];
  /** Super kick wind-up / blast */
  let powerKick = null;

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
    ball.vy = toYou ? 2.4 : -2.4;
    ball.trail.length = 0;
    you.x = W / 2;
    you.y = H * 0.74;
    you.facing = -Math.PI / 2;
    you.kickT = 0;
    defender.x = W / 2 + (Math.random() - 0.5) * 100;
    defender.y = H * 0.38;
    defender.vx = defender.vy = 0;
    keeper.x = W / 2;
    keeper.vx = keeper.vy = 0;
    pauseGoal = 50;
    aiKickCd = 35;
    boost = Math.min(100, boost + 25);
    powerKick = null;
    shake = 0;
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
      const sp = 2 + Math.random() * 7;
      sparks.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: 16 + Math.random() * 24,
        hue: hue + Math.random() * 40,
        size: 2 + Math.random() * 3,
      });
    }
  }

  function spawnRing(x, y, color) {
    rings.push({ x, y, r: 8, life: 1, max: 1, color });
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
      ball.x += nx * 12;
      ball.y += ny * 12;
      ball.spin += 0.8;
    } else {
      target.x += nx * 16;
      target.y += ny * 16;
    }
    spawnBurst(target.x, target.y, 32, 25);
    spawnRing(target.x, target.y, "rgba(255,140,40,0.7)");
    boostFlash = 20;
    boosting = false;
    boost = Math.max(0, boost - 35);
    shake = 8;
    status.textContent = "BOOM smash!";
    try {
      window.ArcadeAudio?.play("explode");
    } catch {
      /* optional */
    }
    updateHud();
  }

  function firePowerKick(aim, pow) {
    ball.vx = Math.cos(aim) * pow;
    ball.vy = Math.sin(aim) * pow;
    ball.x += Math.cos(aim) * 10;
    ball.y += Math.sin(aim) * 10;
    ball.spin += 1.4;
    ball.trail.length = 0;
    you.kickT = 0.35;
    powerKick = { t: 0, x: you.x, y: you.y, ang: aim, power: true };
    spawnBurst(ball.x, ball.y, 22, 45);
    spawnRing(you.x, you.y, "rgba(255,220,80,0.85)");
    shake = 10;
    status.textContent = "SUPER KICK!!!";
    try {
      window.ArcadeAudio?.play("launch");
    } catch {
      /* optional */
    }
  }

  function tryKick() {
    if (over || pauseGoal > 0 || powerKick) return;
    const d = Math.hypot(ball.x - you.x, ball.y - you.y);
    if (d > you.r + ball.r + 22) {
      status.textContent = "Get closer to the ball, then Kick / Space.";
      return;
    }
    const ang = Math.atan2(ball.y - you.y, ball.x - you.x);
    const towardGoal = -Math.PI / 2;
    const blend = 0.55;
    const aim = ang * (1 - blend) + towardGoal * blend;
    you.facing = aim;

    // Super power kick: boost active OR Shift held with enough boost
    const wantPower =
      (boosting && boost > 18) ||
      ((keys.shift || keys.ShiftLeft || keys.ShiftRight) && boost > 28);
    if (wantPower) {
      firePowerKick(aim, 16 + Math.min(6, boost / 20));
      boost = Math.max(0, boost - 28);
      boosting = false;
      updateHud();
      return;
    }

    const pow = keys.shift || keys.ShiftLeft || keys.ShiftRight ? 11.5 : 9.2;
    ball.vx = Math.cos(aim) * pow + (ball.x - you.x) * 0.1;
    ball.vy = Math.sin(aim) * pow;
    ball.x += Math.cos(aim) * 7;
    ball.y += Math.sin(aim) * 7;
    ball.spin += 0.45;
    you.kickT = 0.22;
    powerKick = { t: 0, x: you.x, y: you.y, ang: aim, power: false };
    spawnBurst(ball.x, ball.y, 10, 50);
    status.textContent = "Shot!";
    try {
      window.ArcadeAudio?.play("hit");
    } catch {
      /* optional */
    }
  }

  function tryBoost() {
    if (boost < 15 || over || pauseGoal > 0) {
      status.textContent = boost < 15 ? "Boost recharging…" : "";
      return;
    }
    boosting = true;
    boostFlash = 12;
    try {
      window.ArcadeAudio?.play("boost");
    } catch {
      /* optional */
    }
    status.textContent = "BOOST! Smash ball/AI, or Kick for a SUPER shot.";
  }

  function moveEntity(e, tx, ty, sp) {
    const dx = tx - e.x;
    const dy = ty - e.y;
    const len = Math.hypot(dx, dy) || 1;
    e.x += (dx / len) * sp;
    e.y += (dy / len) * sp;
    if (len > 1) e.facing = Math.atan2(dy, dx);
    e.x = Math.max(e.r + PAD, Math.min(W - e.r - PAD, e.x));
    e.y = Math.max(e.r + PAD, Math.min(H - e.r - PAD, e.y));
  }

  function bump(a, b, push) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy) || 1;
    const minD = a.r + b.r;
    if (dist >= minD) return false;
    const nx = dx / dist;
    const ny = dy / dist;
    const overlap = minD - dist + 0.5;
    a.x -= nx * overlap * 0.45;
    a.y -= ny * overlap * 0.45;
    b.x += nx * overlap * 0.55;
    b.y += ny * overlap * 0.55;
    b.vx = (b.vx || 0) + nx * push;
    b.vy = (b.vy || 0) + ny * push;
    return true;
  }

  function clampBall() {
    const minX = ball.r + PAD;
    const maxX = W - ball.r - PAD;
    const minY = ball.r + 4;
    const maxY = H - ball.r - 4;
    if (ball.x < minX) {
      ball.x = minX;
      ball.vx = Math.abs(ball.vx) * 0.72;
    } else if (ball.x > maxX) {
      ball.x = maxX;
      ball.vx = -Math.abs(ball.vx) * 0.72;
    }
    if (ball.y < minY) {
      ball.y = minY + 2;
      ball.vy = Math.abs(ball.vy) * 0.65;
    } else if (ball.y > maxY) {
      ball.y = maxY - 2;
      ball.vy = -Math.abs(ball.vy) * 0.65;
    }
  }

  /** Prevent endless corner traps (player pinning ball into the wall). */
  function unstickBall() {
    const edge = ball.r + PAD + 10;
    const nearL = ball.x < edge;
    const nearR = ball.x > W - edge;
    const nearT = ball.y < edge;
    const nearB = ball.y > H - edge;
    const cornered = (nearL || nearR) && (nearT || nearB);
    const slow = Math.hypot(ball.vx, ball.vy) < 1.8;
    const pinned = Math.hypot(ball.x - you.x, ball.y - you.y) < you.r + ball.r + 6;
    if (cornered && (slow || pinned)) {
      const cx = W / 2 - ball.x;
      const cy = H / 2 - ball.y;
      const len = Math.hypot(cx, cy) || 1;
      ball.vx += (cx / len) * 2.4;
      ball.vy += (cy / len) * 2.4;
      ball.x += (cx / len) * 4;
      ball.y += (cy / len) * 4;
    } else if ((nearL || nearR || nearT || nearB) && slow && pinned) {
      ball.vx += (ball.x - you.x) * 0.08;
      ball.vy += (ball.y - you.y) * 0.08;
    }
  }

  function step() {
    time += 0.016;
    if (shake > 0) shake *= 0.86;
    if (you.kickT > 0) you.kickT -= 0.016;
    if (powerKick) {
      powerKick.t += 0.016;
      if (powerKick.t > 0.45) powerKick = null;
    }

    if (over) return;
    if (pauseGoal > 0) {
      pauseGoal -= 1;
      return;
    }

    if (boosting) {
      boost = Math.max(0, boost - 1.05);
      if (boost <= 0) boosting = false;
    } else {
      boost = Math.min(100, boost + 0.2);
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
    const sprint = boosting ? 2.1 : keys.shift || keys.ShiftLeft || keys.ShiftRight ? 1.4 : 1;
    if (mx || my) {
      const len = Math.hypot(mx, my) || 1;
      you.x += (mx / len) * you.speed * sprint;
      you.y += (my / len) * you.speed * sprint;
      you.facing = Math.atan2(my, mx);
    }
    you.x = Math.max(you.r + PAD, Math.min(W - you.r - PAD, you.x));
    you.y = Math.max(you.r + 24, Math.min(H - you.r - PAD, you.y));

    const targetK = Math.max(GOAL_W / 2 + 28, Math.min(W - GOAL_W / 2 - 28, ball.x));
    moveEntity(keeper, targetK, 48, keeper.speed);
    if (ball.y < H * 0.68) moveEntity(defender, ball.x, Math.min(ball.y + 22, H * 0.55), defender.speed);
    else moveEntity(defender, W / 2, H * 0.4, defender.speed * 0.7);

    aiKickCd = Math.max(0, aiKickCd - 1);
    const dDef = Math.hypot(ball.x - defender.x, ball.y - defender.y);
    if (aiKickCd === 0 && dDef < defender.r + ball.r + 14) {
      ball.vx += (ball.x - defender.x) * 0.14;
      ball.vy += 8;
      defender.kickT = 0.2;
      defender.facing = Math.atan2(ball.y - defender.y, ball.x - defender.x);
      aiKickCd = 48;
    }
    const dKeep = Math.hypot(ball.x - keeper.x, ball.y - keeper.y);
    if (aiKickCd < 10 && dKeep < keeper.r + ball.r + 10) {
      ball.vx += (Math.random() - 0.5) * 4.5;
      ball.vy += 6.5;
      keeper.kickT = 0.18;
      aiKickCd = 38;
    }
    if (defender.kickT > 0) defender.kickT -= 0.016;
    if (keeper.kickT > 0) keeper.kickT -= 0.016;

    ball.trail.push({ x: ball.x, y: ball.y });
    if (ball.trail.length > 10) ball.trail.shift();
    ball.vx *= 0.987;
    ball.vy *= 0.987;
    if (Math.abs(ball.vx) < 0.02) ball.vx = 0;
    if (Math.abs(ball.vy) < 0.02) ball.vy = 0;
    ball.x += ball.vx;
    ball.y += ball.vy;
    ball.spin += Math.hypot(ball.vx, ball.vy) * 0.04;

    const gx0 = W / 2 - GOAL_W / 2;
    const gx1 = W / 2 + GOAL_W / 2;

    if (ball.y < ball.r + 6 && ball.x > gx0 && ball.x < gx1) {
      scoreYou += 1;
      updateHud();
      status.textContent = "GOAL! Kickoff…";
      spawnBurst(ball.x, ball.y, 40, 55);
      shake = 12;
      try {
        window.ArcadeAudio?.play("score");
      } catch {
        /* optional */
      }
      if (scoreYou >= WIN_GOALS) endMatch(`You win ${scoreYou}–${scoreAi}!`);
      else resetKickoff(false);
      return;
    }
    if (ball.y > H - ball.r - 6 && ball.x > gx0 && ball.x < gx1) {
      scoreAi += 1;
      updateHud();
      status.textContent = "AI scored! Kickoff…";
      try {
        window.ArcadeAudio?.play("lose");
      } catch {
        /* optional */
      }
      if (scoreAi >= WIN_GOALS) endMatch(`AI wins ${scoreAi}–${scoreYou}.`);
      else resetKickoff(true);
      return;
    }

    clampBall();
    unstickBall();
    clampBall();

    if (boosting && boost > 8) {
      if (Math.hypot(ball.x - you.x, ball.y - you.y) < you.r + ball.r + 8) explodeHit(ball, 17);
      else if (Math.hypot(defender.x - you.x, defender.y - you.y) < you.r + defender.r + 5) explodeHit(defender, 11);
      else if (Math.hypot(keeper.x - you.x, keeper.y - you.y) < you.r + keeper.r + 5) explodeHit(keeper, 10);
    }

    for (const e of [defender, keeper]) {
      if (e.vx) {
        e.x += e.vx;
        e.vx *= 0.84;
        if (Math.abs(e.vx) < 0.05) e.vx = 0;
      }
      if (e.vy) {
        e.y += e.vy;
        e.vy *= 0.84;
        if (Math.abs(e.vy) < 0.05) e.vy = 0;
      }
    }
    defender.x = Math.max(defender.r + PAD, Math.min(W - defender.r - PAD, defender.x));
    defender.y = Math.max(defender.r + PAD, Math.min(H - defender.r - PAD, defender.y));
    keeper.x = Math.max(keeper.r + PAD, Math.min(W - keeper.r - PAD, keeper.x));
    keeper.y = Math.max(32, Math.min(78, keeper.y));

    bump(you, ball, boosting ? 4.8 : 2.5);
    bump(defender, ball, 2.7);
    bump(keeper, ball, 3.1);
    // Keep player out of sticky wall pin with ball
    you.x = Math.max(you.r + PAD, Math.min(W - you.r - PAD, you.x));
    you.y = Math.max(you.r + 24, Math.min(H - you.r - PAD, you.y));
    clampBall();

    for (let i = sparks.length - 1; i >= 0; i -= 1) {
      const s = sparks[i];
      s.x += s.vx;
      s.y += s.vy;
      s.life -= 1;
      if (s.life <= 0) sparks.splice(i, 1);
    }
    for (let i = rings.length - 1; i >= 0; i -= 1) {
      const r = rings[i];
      r.life -= 0.045;
      r.r += 4.5;
      if (r.life <= 0) rings.splice(i, 1);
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
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#1f7a3d");
    g.addColorStop(1, "#145a2c");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "rgba(255,255,255,0.035)";
    for (let y = 0; y < H; y += 36) ctx.fillRect(0, y, W, 18);
    ctx.strokeStyle = "rgba(232,244,234,0.85)";
    ctx.lineWidth = 3;
    ctx.strokeRect(PAD, PAD, W - PAD * 2, H - PAD * 2);
    ctx.beginPath();
    ctx.moveTo(PAD, H / 2);
    ctx.lineTo(W - PAD, H / 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(W / 2, H / 2, 64, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(W / 2, H / 2, 4, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(232,244,234,0.9)";
    ctx.fill();
    // Penalty boxes
    ctx.strokeRect(W / 2 - GOAL_W / 2 - 36, PAD, GOAL_W + 72, 70);
    ctx.strokeRect(W / 2 - GOAL_W / 2 - 36, H - PAD - 70, GOAL_W + 72, 70);
    ctx.strokeRect(W / 2 - GOAL_W / 2 - 8, 4, GOAL_W + 16, 42);
    ctx.strokeRect(W / 2 - GOAL_W / 2 - 8, H - 46, GOAL_W + 16, 42);
    ctx.fillStyle = "rgba(0,0,0,0.32)";
    ctx.fillRect(W / 2 - GOAL_W / 2, 0, GOAL_W, 12);
    ctx.fillRect(W / 2 - GOAL_W / 2, H - 12, GOAL_W, 12);
  }

  function drawCharacter(e, opts) {
    const kick = Math.max(0, e.kickT || 0);
    const scale = 1 + kick * 0.35;
    const facing = e.facing || 0;
    ctx.save();
    ctx.translate(e.x, e.y);
    // Soft shadow
    ctx.fillStyle = "rgba(0,0,0,0.28)";
    ctx.beginPath();
    ctx.ellipse(0, e.r * 0.85, e.r * 0.95, e.r * 0.35, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(facing + Math.PI / 2);
    ctx.scale(scale, scale);

    const kit = opts.kit || "blue";
    const jersey =
      kit === "red" ? "#e53935" : kit === "keeper" ? "#ffca28" : kit === "blue" ? "#1e88e5" : "#43a047";
    const shorts = kit === "keeper" ? "#37474f" : "#111827";
    const skin = "#f1c27d";

    // Legs
    ctx.fillStyle = shorts;
    ctx.fillRect(-7, 2, 6, 12);
    ctx.fillRect(1, 2 + kick * 10, 6, 12);
    // Body / jersey
    ctx.fillStyle = jersey;
    ctx.beginPath();
    ctx.roundRect(-10, -12, 20, 18, 5);
    ctx.fill();
    // Number
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    ctx.font = "bold 9px Trebuchet MS,sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(String(opts.num || 9), 0, 1);
    // Head
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.arc(0, -16, 7.5, 0, Math.PI * 2);
    ctx.fill();
    // Hair / hairband
    ctx.fillStyle = opts.hair || "#3e2723";
    ctx.beginPath();
    ctx.arc(0, -18, 7.2, Math.PI, 0);
    ctx.fill();
    // Eyes
    ctx.fillStyle = "#111";
    ctx.beginPath();
    ctx.arc(-2.5, -16, 1.1, 0, Math.PI * 2);
    ctx.arc(2.5, -16, 1.1, 0, Math.PI * 2);
    ctx.fill();
    // Boots
    ctx.fillStyle = "#0d0d0d";
    ctx.fillRect(-8, 12, 7, 3.5);
    ctx.fillRect(1, 12 + kick * 10, 7, 3.5);

    // Kick flash boot
    if (kick > 0.05) {
      ctx.fillStyle = `rgba(255,230,120,${kick * 2})`;
      ctx.beginPath();
      ctx.arc(4, 10 + kick * 8, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    // Name plate
    ctx.fillStyle = "rgba(0,0,0,0.45)";
    ctx.font = "bold 10px Trebuchet MS,sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(opts.name || "", e.x, e.y + e.r + 12);
    ctx.textAlign = "left";
  }

  function drawBall() {
    // Motion trail on powered shots
    if (ball.trail.length > 2 && Math.hypot(ball.vx, ball.vy) > 6) {
      for (let i = 0; i < ball.trail.length; i += 1) {
        const t = ball.trail[i];
        const a = (i + 1) / ball.trail.length;
        ctx.globalAlpha = a * 0.35;
        ctx.fillStyle = powerKick && powerKick.power ? "#ffb347" : "#fff";
        ctx.beginPath();
        ctx.arc(t.x, t.y, ball.r * (0.4 + a * 0.5), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    ctx.save();
    ctx.translate(ball.x, ball.y);
    ctx.rotate(ball.spin);
    const g = ctx.createRadialGradient(-3, -4, 2, 0, 0, ball.r);
    g.addColorStop(0, "#ffffff");
    g.addColorStop(0.55, "#f0f0f0");
    g.addColorStop(1, "#9e9e9e");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, ball.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#2a2a2a";
    ctx.lineWidth = 1.1;
    ctx.stroke();
    // Classic panel wedges (not a slash — avoids looking like a ban icon)
    ctx.fillStyle = "#1a1a1a";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, ball.r * 0.42, -0.6, 0.6);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(40,40,40,0.85)";
    ctx.beginPath();
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * Math.PI * 2;
      ctx.moveTo(Math.cos(a) * ball.r * 0.2, Math.sin(a) * ball.r * 0.2);
      ctx.lineTo(Math.cos(a) * ball.r * 0.85, Math.sin(a) * ball.r * 0.85);
    }
    ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.beginPath();
    ctx.arc(-ball.r * 0.3, -ball.r * 0.35, ball.r * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function draw() {
    ctx.save();
    if (shake > 0.4) {
      ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    }
    drawPitch();

    drawCharacter(defender, { kit: "red", name: defender.name, num: 4, hair: "#1a1a1a" });
    drawCharacter(keeper, { kit: "keeper", name: keeper.name, num: 1, hair: "#4e342e" });

    if (boosting || boostFlash > 0) {
      ctx.save();
      ctx.shadowColor = "#ff6b00";
      ctx.shadowBlur = 24;
      drawCharacter(you, { kit: "blue", name: you.name, num: 10, hair: "#5d4037" });
      ctx.restore();
      ctx.strokeStyle = `rgba(255,140,0,${0.4 + (boostFlash / 18) * 0.5})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(you.x, you.y, you.r + 10 + (boostFlash % 7), 0, Math.PI * 2);
      ctx.stroke();
    } else {
      drawCharacter(you, { kit: "blue", name: you.name, num: 10, hair: "#5d4037" });
    }

    // Super kick shockwave
    if (powerKick) {
      const u = Math.min(1, powerKick.t / 0.35);
      const r = 20 + u * 70;
      ctx.strokeStyle = powerKick.power
        ? `rgba(255,200,60,${1 - u})`
        : `rgba(180,220,255,${0.7 - u * 0.7})`;
      ctx.lineWidth = powerKick.power ? 5 : 3;
      ctx.beginPath();
      ctx.arc(powerKick.x, powerKick.y, r, 0, Math.PI * 2);
      ctx.stroke();
      if (powerKick.power) {
        ctx.strokeStyle = `rgba(255,80,0,${0.8 - u})`;
        ctx.beginPath();
        ctx.moveTo(powerKick.x, powerKick.y);
        ctx.lineTo(
          powerKick.x + Math.cos(powerKick.ang) * (40 + u * 90),
          powerKick.y + Math.sin(powerKick.ang) * (40 + u * 90),
        );
        ctx.stroke();
      }
    }

    drawBall();

    for (const r of rings) {
      ctx.globalAlpha = Math.max(0, r.life);
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (const s of sparks) {
      ctx.globalAlpha = Math.min(1, s.life / 18);
      ctx.fillStyle = `hsl(${s.hue},100%,58%)`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.size || 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Boost bar
    ctx.fillStyle = "rgba(0,0,0,0.5)";
    ctx.fillRect(W / 2 - 70, H - 22, 140, 10);
    ctx.fillStyle = boosting ? "#ff6b00" : "#ffe14d";
    ctx.fillRect(W / 2 - 70, H - 22, 140 * (boost / 100), 10);
    ctx.strokeStyle = "rgba(255,255,255,0.35)";
    ctx.strokeRect(W / 2 - 70, H - 22, 140, 10);

    if (pauseGoal > 0 && !over) {
      ctx.fillStyle = "rgba(255,225,77,0.95)";
      ctx.font = "bold 26px Trebuchet MS,sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("Kickoff!", W / 2, H / 2 - 70);
      ctx.textAlign = "left";
    }
    if (over) {
      ctx.fillStyle = "rgba(0,0,0,0.55)";
      ctx.fillRect(0, 0, W, H);
    }
    ctx.restore();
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
    rings.length = 0;
    powerKick = null;
    resetKickoff(true);
    updateHud();
    status.textContent = "WASD · Space Kick · hold B Boost · Shift+Kick = SUPER.";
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
    const max = 40;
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

  // roundRect polyfill for older canvases
  if (!CanvasRenderingContext2D.prototype.roundRect) {
    CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
      const rr = Math.min(r, w / 2, h / 2);
      this.moveTo(x + rr, y);
      this.arcTo(x + w, y, x + w, y + h, rr);
      this.arcTo(x + w, y + h, x, y + h, rr);
      this.arcTo(x, y + h, x, y, rr);
      this.arcTo(x, y, x + w, y, rr);
      this.closePath();
    };
  }

  newMatch();
  requestAnimationFrame(loop);
  requestAnimationFrame(tickTimer);
  status.textContent = "Stick + Kick · Boost smash · Shift+Kick SUPER shot.";

  void (async () => {
    try {
      arcade = await ArcadeSDK.init();
      if (!over) status.textContent = `Match on, ${arcade.player.displayName}! Super kicks ready.`;
    } catch {
      /* standalone ok */
    }
  })();
})();

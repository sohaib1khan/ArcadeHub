/* global ArcadeSDK */
(function () {
  const canvas = document.getElementById("tower");
  const ctx = canvas.getContext("2d");
  const W = canvas.width;
  const H = canvas.height;

  const statusEl = document.getElementById("status");
  const hudEl = document.getElementById("hud");
  const hudScore = document.getElementById("hudScore");
  const hudLives = document.getElementById("hudLives");
  const hudStage = document.getElementById("hudStage");
  const hudHigh = document.getElementById("hudHigh");
  const overlay = document.getElementById("overlay");
  const touchLayer = document.getElementById("touch");

  const screenMenu = document.getElementById("screenMenu");
  const screenHow = document.getElementById("screenHow");
  const screenPause = document.getElementById("screenPause");
  const screenResult = document.getElementById("screenResult");

  const HS_KEY = "barrel-ascent-hi";

  /** @type {import('/sdk/arcade-sdk.js').default extends { init: () => Promise<infer C> } ? C : null} */
  let arcade = null;

  function readHighScore() {
    try {
      return Number(localStorage.getItem(HS_KEY)) || 0;
    } catch {
      // Opaque sandbox iframes block storage access.
      return 0;
    }
  }

  function writeHighScore(value) {
    try {
      localStorage.setItem(HS_KEY, String(value));
    } catch {
      /* ignore */
    }
  }

  let highScore = readHighScore();

  const input = {
    left: false,
    right: false,
    up: false,
    down: false,
    jump: false,
    jumpQueued: false,
  };

  /** Classic staggered tower layout */
  const GIRDERS = [
    { y: 600, x1: 32, x2: W - 32, roll: 1 },
    { y: 498, x1: 200, x2: W - 32, roll: -1 },
    { y: 396, x1: 32, x2: W - 200, roll: 1 },
    { y: 294, x1: 200, x2: W - 32, roll: -1 },
    { y: 192, x1: 32, x2: W - 200, roll: 1 },
    { y: 90, x1: 120, x2: W - 120, roll: -1 },
  ];

  const GIRDER_H = 14;

  const LADDERS = [
    { x: 72, y1: 498, y2: 600 },
    { x: W - 88, y1: 396, y2: 498 },
    { x: 72, y1: 294, y2: 396 },
    { x: W - 88, y1: 192, y2: 294 },
    { x: 72, y1: 90, y2: 192 },
    { x: W / 2 - 14, y1: 90, y2: 192 },
  ];

  const LADDER_W = 28;

  const state = {
    mode: "menu",
    stage: 1,
    score: 0,
    lives: 3,
    submitted: false,
    spawnTimer: 0,
    spawnInterval: 2100,
    bossDir: 1,
    bossX: W / 2,
    hammerFloor: 2,
    floorReached: 0,
    flashMsg: "",
    flashT: 0,
    invulnT: 0,
    sparks: /** @type {{x:number,y:number,vx:number,vy:number,life:number,hue:number}[]} */ ([]),
    particles: /** @type {{x:number,y:number,vx:number,vy:number,life:number,color:string}[]} */ ([]),
    time: 0,
  };

  const player = {
    x: 80,
    y: 560,
    w: 20,
    h: 26,
    vx: 0,
    vy: 0,
    onGround: false,
    onLadder: false,
    climbing: false,
    face: 1,
    hammerT: 0,
    anim: 0,
  };

  const rescue = { x: W / 2 - 16, y: 58, w: 32, h: 36, pulse: 0 };

  /** @type {{x:number,y:number,r:number,vx:number,vy:number,onGround:boolean,spin:number}[]} */
  let barrels = [];

  /** @type {null | {x:number,y:number,w:number,h:number,floor:number}} */
  let hammerPickup = null;

  function onGirder(entity, footY) {
    for (let i = 0; i < GIRDERS.length; i += 1) {
      const g = GIRDERS[i];
      if (
        entity.x + entity.w > g.x1 &&
        entity.x < g.x2 &&
        footY >= g.y - 2 &&
        footY <= g.y + GIRDER_H + 4 &&
        entity.vy >= 0
      ) {
        return { g, i };
      }
    }
    return null;
  }

  function ladderTouch(px, py, pw, ph) {
    const cx = px + pw / 2;
    const foot = py + ph;
    for (const lad of LADDERS) {
      if (cx < lad.x || cx > lad.x + LADDER_W) continue;
      if (foot < lad.y1 - 8 || py > lad.y2 + 8) continue;
      return lad;
    }
    return null;
  }

  function resetPlayer() {
    player.x = GIRDERS[0].x1 + 40;
    player.y = GIRDERS[0].y - player.h - 2;
    player.vx = 0;
    player.vy = 0;
    player.onGround = true;
    player.onLadder = false;
    player.climbing = false;
    player.hammerT = 0;
    state.invulnT = 90;
  }

  function resetStage(stage) {
    state.stage = stage;
    state.spawnInterval = stage === 1 ? 2100 : 1300;
    state.spawnTimer = 800;
    state.bossX = W / 2;
    state.bossDir = 1;
    state.hammerFloor = stage === 1 ? 2 : 3;
    state.floorReached = 0;
    barrels = [];
    placeHammer();
    resetPlayer();
    updateHud();
  }

  function placeHammer() {
    const g = GIRDERS[state.hammerFloor];
    hammerPickup = {
      x: (g.x1 + g.x2) / 2 - 14,
      y: g.y - 22,
      w: 28,
      h: 22,
      floor: state.hammerFloor,
    };
  }

  function startGame(stage) {
    state.mode = "play";
    state.score = stage === 1 ? 0 : state.score;
    if (stage === 1) state.lives = 3;
    state.submitted = false;
    hideAllPanels();
    overlay.classList.remove("active");
    overlay.hidden = true;
    hudEl.hidden = false;
    if (touchLayer) touchLayer.hidden = false;
    touchLayer?.setAttribute("aria-hidden", "false");
    resetStage(stage);
    statusEl.textContent = `Stage ${stage} — rescue Kit! ←→ move · Space jump`;
    arcade?.setStatus(`Barrel Ascent STG ${stage}`);
    canvas.tabIndex = 0;
    canvas.focus();
  }

  function showMenu() {
    state.mode = "menu";
    barrels = [];
    hammerPickup = null;
    hideAllPanels();
    screenMenu.hidden = false;
    overlay.hidden = false;
    overlay.classList.add("active");
    hudEl.hidden = true;
    if (touchLayer) touchLayer.hidden = true;
    statusEl.textContent = arcade ? `Hi, ${arcade.player.displayName}.` : "Arcade solo climb.";
  }

  function hideAllPanels() {
    screenMenu.hidden = true;
    screenHow.hidden = true;
    screenPause.hidden = true;
    screenResult.hidden = true;
  }

  function pauseGame() {
    if (state.mode !== "play") return;
    state.mode = "pause";
    hideAllPanels();
    screenPause.hidden = false;
    overlay.hidden = false;
    overlay.classList.add("active");
  }

  function resumeGame() {
    if (state.mode !== "pause") return;
    state.mode = "play";
    hideAllPanels();
    overlay.hidden = true;
    overlay.classList.remove("active");
  }

  function updateHud() {
    hudScore.textContent = `SCORE ${String(state.score).padStart(5, "0")}`;
    hudLives.textContent = "♥".repeat(Math.max(0, state.lives)) || "—";
    hudStage.textContent = `STG ${state.stage}`;
    hudHigh.textContent = `HI ${String(highScore).padStart(5, "0")}`;
  }

  function addScore(n) {
    const mult = state.stage === 2 ? 1.5 : 1;
    state.score += Math.round(n * mult);
    if (state.score > highScore) {
      highScore = state.score;
      writeHighScore(highScore);
      if (arcade && state.mode === "play") {
        arcade.submitScore(highScore).catch(() => undefined);
      }
    }
    updateHud();
    arcade?.setStatus(`Barrel Ascent ${state.score}`);
  }

  function spawnBarrel() {
    const topG = GIRDERS[GIRDERS.length - 1];
    const x = state.bossX;
    barrels.push({
      x: x - 12,
      y: topG.y - 28,
      r: 12,
      vx: 2.4 * state.bossDir,
      vy: -1.2,
      onGround: false,
      spin: 0,
    });
    for (let i = 0; i < 6; i += 1) {
      state.sparks.push({
        x: x + (Math.random() - 0.5) * 20,
        y: 62,
        vx: (Math.random() - 0.5) * 3,
        vy: Math.random() * 2,
        life: 20 + Math.random() * 15,
        hue: 35 + Math.random() * 25,
      });
    }
  }

  function breakBarrel(b, idx) {
    for (let i = 0; i < 14; i += 1) {
      state.particles.push({
        x: b.x,
        y: b.y,
        vx: (Math.random() - 0.5) * 5,
        vy: (Math.random() - 0.5) * 5 - 2,
        life: 30 + Math.random() * 20,
        color: i % 2 ? "#8b5a2b" : "#c47a3a",
      });
    }
    barrels.splice(idx, 1);
    addScore(300);
    state.flashMsg = "SMASH!";
    state.flashT = 45;
  }

  function hurtPlayer() {
    if (state.invulnT > 0 || player.hammerT > 0) return;
    state.lives -= 1;
    updateHud();
    state.invulnT = 120;
    if (state.lives <= 0) {
      gameOver();
    } else {
      resetPlayer();
      state.flashMsg = "Ouch!";
      state.flashT = 40;
    }
  }

  function gameOver() {
    state.mode = "over";
    hideAllPanels();
    document.getElementById("resultTitle").textContent = "Game over";
    try { window.ArcadeAudio?.play("lose"); } catch {}
    document.getElementById("resultSub").textContent = `Score ${state.score} · Rook wins this shift.`;
    document.getElementById("nextBtn").hidden = true;
    screenResult.hidden = false;
    overlay.hidden = false;
    overlay.classList.add("active");
    if (touchLayer) touchLayer.hidden = true;
    if (!state.submitted && arcade) {
      state.submitted = true;
      arcade.submitScore(state.score).catch(() => undefined);
    }
  }

  function stageClear() {
    addScore(2000);
    addScore(Math.max(0, 600 - Math.floor(state.time / 60)));
    if (state.stage === 1) {
      state.mode = "clear";
      hideAllPanels();
      document.getElementById("resultTitle").textContent = "Kit rescued!";
      try { window.ArcadeAudio?.play("score"); } catch {}
      document.getElementById("resultSub").textContent = `Stage 1 clear — ${state.score} pts. Brave the summit in Stage 2?`;
      document.getElementById("nextBtn").hidden = false;
      screenResult.hidden = false;
      overlay.hidden = false;
      overlay.classList.add("active");
      if (touchLayer) touchLayer.hidden = true;
      if (!state.submitted && arcade) {
        state.submitted = true;
        arcade.submitScore(state.score).catch(() => undefined);
      }
    } else {
      state.mode = "win";
      hideAllPanels();
      document.getElementById("resultTitle").textContent = "Tower secured!";
      try { window.ArcadeAudio?.play("win"); } catch {}
      document.getElementById("resultSub").textContent = `Both stages cleared — final score ${state.score}.`;
      document.getElementById("nextBtn").hidden = true;
      screenResult.hidden = false;
      overlay.hidden = false;
      overlay.classList.add("active");
      if (touchLayer) touchLayer.hidden = true;
      if (!state.submitted && arcade) {
        state.submitted = true;
        arcade.submitScore(state.score).catch(() => undefined);
      }
    }
  }

  function updateBoss(dt) {
    const topG = GIRDERS[GIRDERS.length - 1];
    const minX = topG.x1 + 40;
    const maxX = topG.x2 - 40;
    const pace = state.stage === 1 ? 1.4 : 2;
    state.bossX += state.bossDir * pace * (dt / 16);
    if (state.bossX <= minX) {
      state.bossX = minX;
      state.bossDir = 1;
    }
    if (state.bossX >= maxX) {
      state.bossX = maxX;
      state.bossDir = -1;
    }
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      spawnBarrel();
      const jitter = (Math.random() - 0.5) * 400;
      state.spawnTimer = state.spawnInterval + jitter;
    }
  }

  function updateBarrels(dt) {
    const scale = dt / 16;
    for (let i = barrels.length - 1; i >= 0; i -= 1) {
      const b = barrels[i];
      b.vy += 0.28 * scale;
      b.x += b.vx * scale;
      b.y += b.vy * scale;
      b.spin += b.vx * 0.08;

      const plat = onGirder({ x: b.x - b.r, w: b.r * 2, vy: b.vy }, b.y + b.r);
      if (plat && b.vy > 0) {
        const onSpan = b.x >= plat.g.x1 + b.r && b.x <= plat.g.x2 - b.r;
        if (onSpan) {
          b.y = plat.g.y - b.r;
          b.vy = 0;
          b.onGround = true;
          const speed = state.stage === 1 ? 2.6 : 3.4;
          b.vx = plat.g.roll * speed;
        } else {
          b.onGround = false;
        }
      } else if (b.vy > 0) {
        b.onGround = false;
      }

      if (b.x - b.r < 4) {
        b.x = b.r + 4;
        b.vx = Math.abs(b.vx);
      }
      if (b.x + b.r > W - 4) {
        b.x = W - b.r - 4;
        b.vx = -Math.abs(b.vx);
      }

      if (b.y > H + 40) {
        barrels.splice(i, 1);
        continue;
      }

      if (player.hammerT > 0 && circleRect(b.x, b.y, b.r, player.x, player.y, player.w, player.h)) {
        breakBarrel(b, i);
        continue;
      }

      if (circleRect(b.x, b.y, b.r, player.x, player.y, player.w, player.h)) {
        hurtPlayer();
      }
    }
  }

  function circleRect(cx, cy, cr, rx, ry, rw, rh) {
    const nx = Math.max(rx, Math.min(cx, rx + rw));
    const ny = Math.max(ry, Math.min(cy, ry + rh));
    const dx = cx - nx;
    const dy = cy - ny;
    return dx * dx + dy * dy < cr * cr;
  }

  function updatePlayer(dt) {
    const scale = dt / 16;
    player.anim += scale;
    if (player.hammerT > 0) player.hammerT -= dt;
    if (state.invulnT > 0) state.invulnT -= dt;

    const lad = ladderTouch(player.x, player.y, player.w, player.h);
    const wantClimb = lad && (input.up || input.down);

    if (wantClimb) {
      player.onLadder = true;
      player.climbing = true;
      player.vx = 0;
      player.vy = 0;
      if (input.up) player.y -= 2.3 * scale;
      if (input.down) player.y += 2.3 * scale;
      player.y = Math.max(lad.y1 - player.h, Math.min(lad.y2 - player.h + 4, player.y));
      player.x = lad.x + LADDER_W / 2 - player.w / 2;
    } else {
      player.onLadder = false;
      player.climbing = false;
      const run = 2.65;
      if (input.left) {
        player.vx = -run;
        player.face = -1;
      } else if (input.right) {
        player.vx = run;
        player.face = 1;
      } else if (player.onGround) {
        player.vx *= 0.65;
      } else {
        player.vx *= 0.92;
      }

      if (!player.onGround) player.vy += 0.38 * scale;
      else player.vy = 0;

      player.x += player.vx * scale;
      player.y += player.vy * scale;

      if (input.jumpQueued && player.onGround && !player.climbing) {
        player.vy = -7.8;
        player.onGround = false;
        input.jumpQueued = false;
      }
    }

    player.x = Math.max(8, Math.min(W - player.w - 8, player.x));

    const foot = player.y + player.h;
    const stand = onGirder(player, foot);
    if (stand && player.vy >= 0 && !player.climbing) {
      player.y = stand.g.y - player.h;
      player.vy = 0;
      player.onGround = true;
      if (stand.i > state.floorReached) {
        state.floorReached = stand.i;
        addScore(100);
      }
    } else if (!player.climbing) {
      player.onGround = false;
    }

    if (player.y > H + 20) hurtPlayer();

    if (
      hammerPickup &&
      rectOverlap(player.x, player.y, player.w, player.h, hammerPickup.x, hammerPickup.y, hammerPickup.w, hammerPickup.h)
    ) {
      player.hammerT = 10000;
      hammerPickup = null;
      addScore(50);
      state.flashMsg = "HAMMER!";
      state.flashT = 50;
    }

    if (
      rectOverlap(player.x, player.y, player.w, player.h, rescue.x, rescue.y, rescue.w, rescue.h) &&
      state.floorReached >= GIRDERS.length - 2
    ) {
      stageClear();
    }
  }

  function rectOverlap(ax, ay, aw, ah, bx, by, bw, bh) {
    return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
  }

  function updateFX(dt) {
    state.time += dt;
    if (state.flashT > 0) state.flashT -= dt * 0.06;
    rescue.pulse += dt * 0.004;
    const tick = (arr) => {
      for (let i = arr.length - 1; i >= 0; i -= 1) {
        const p = arr[i];
        p.life -= dt * 0.06;
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.12;
        if (p.life <= 0) arr.splice(i, 1);
      }
    };
    tick(state.sparks);
    tick(state.particles);
  }

  function step(dt) {
    if (state.mode !== "play") return;
    updateBoss(dt);
    updatePlayer(dt);
    updateBarrels(dt);
    updateFX(dt);
  }

  function drawSkyline() {
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, "#0c1422");
    grad.addColorStop(0.45, "#141c28");
    grad.addColorStop(1, "#080a0e");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = "rgba(255, 140, 40, 0.06)";
    for (let i = 0; i < 5; i += 1) {
      ctx.fillRect(40 + i * 130, 20, 60, H);
    }

    ctx.fillStyle = "#1a2230";
    for (let bx = 0; bx < W; bx += 90) {
      const bh = 80 + (bx % 120);
      ctx.fillRect(bx, H - bh, 70, bh);
    }

    for (const s of state.sparks) {
      ctx.globalAlpha = Math.min(1, s.life / 20);
      ctx.fillStyle = `hsl(${s.hue}, 90%, 65%)`;
      ctx.fillRect(s.x, s.y, 2, 2);
    }
    ctx.globalAlpha = 1;
  }

  function drawGirder(g) {
    const h = GIRDER_H;
    ctx.fillStyle = "#4a5e72";
    ctx.fillRect(g.x1, g.y, g.x2 - g.x1, h);
    ctx.strokeStyle = "#2a3540";
    ctx.lineWidth = 2;
    ctx.strokeRect(g.x1, g.y, g.x2 - g.x1, h);
    ctx.fillStyle = "#6a7f94";
    ctx.fillRect(g.x1, g.y, g.x2 - g.x1, 4);
    for (let rx = g.x1 + 18; rx < g.x2; rx += 36) {
      ctx.fillStyle = "#9aa8b8";
      ctx.beginPath();
      ctx.arc(rx, g.y + h / 2, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawLadder(lad) {
    ctx.fillStyle = "#c45c2a";
    ctx.fillRect(lad.x, lad.y1, 4, lad.y2 - lad.y1);
    ctx.fillRect(lad.x + LADDER_W - 4, lad.y1, 4, lad.y2 - lad.y1);
    for (let ry = lad.y1 + 10; ry < lad.y2; ry += 18) {
      ctx.fillRect(lad.x, ry, LADDER_W, 3);
    }
  }

  function drawBoss() {
    const x = state.bossX;
    const y = 36;
    const sway = Math.sin(state.time * 0.003) * 3;
    ctx.save();
    ctx.translate(x + sway, y);

    ctx.fillStyle = "#3d2914";
    ctx.beginPath();
    ctx.ellipse(0, 22, 36, 30, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#5a3d1e";
    ctx.beginPath();
    ctx.arc(-4, -8, 26, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#2a1808";
    ctx.beginPath();
    ctx.arc(8, -18, 14, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#1a0c04";
    ctx.fillRect(-28, 8, 12, 22);
    ctx.fillRect(16, 8, 12, 22);

    const eyeX = -10 + state.bossDir * 4;
    ctx.fillStyle = "#ff3344";
    ctx.beginPath();
    ctx.arc(eyeX, -12, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.arc(eyeX + 1, -13, 2, 0, Math.PI * 2);
    ctx.fill();

    const mouth = Math.sin(state.time * 0.02) * 2;
    ctx.strokeStyle = "#1a0800";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(-2, 2 + mouth, 12, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();

    if (Math.sin(state.time * 0.015) > 0.6) {
      ctx.fillStyle = "rgba(255,200,80,0.85)";
      ctx.beginPath();
      ctx.ellipse(28, 18, 10, 14, 0.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    ctx.fillStyle = "rgba(255, 201, 61, 0.9)";
    ctx.font = "bold 11px Trebuchet MS, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("ROOK", x, 92);
  }

  function drawRescue() {
    const bob = Math.sin(rescue.pulse) * 3;
    const rx = rescue.x;
    const ry = rescue.y + bob;
    ctx.fillStyle = "#ffe14d";
    ctx.fillRect(rx + 10, ry, 12, 28);
    ctx.fillStyle = "#ff6a4a";
    ctx.beginPath();
    ctx.arc(rx + 16, ry - 4, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.font = "bold 10px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("KIT", rx + 16, ry + 46);
    ctx.strokeStyle = "rgba(61,232,255,0.6)";
    ctx.strokeRect(rx, ry - 8, rescue.w, rescue.h + 8);
  }

  function drawPlayer() {
    if (state.invulnT > 0 && Math.floor(state.invulnT / 6) % 2 === 0) ctx.globalAlpha = 0.45;
    const { x, y, w, h, face, hammerT } = player;
    ctx.fillStyle = "#22a8ff";
    ctx.fillRect(x + 4, y + 10, w - 8, h - 10);
    ctx.fillStyle = "#ffc9a0";
    ctx.fillRect(x + 5, y, w - 10, 12);
    ctx.fillStyle = "#1e5fa0";
    ctx.fillRect(x, y + 12, w, 6);
    const legOff = player.onGround && Math.abs(player.vx) > 0.5 ? Math.sin(player.anim * 0.35) * 4 : 0;
    ctx.fillStyle = "#184a7a";
    ctx.fillRect(x + 3, y + h - 8, 6, 8 + legOff);
    ctx.fillRect(x + w - 9, y + h - 8, 6, 8 - legOff);

    if (hammerT > 0) {
      ctx.save();
      ctx.translate(x + w / 2 + face * 14, y + 14);
      ctx.rotate(face * (0.4 + Math.sin(state.time * 0.02) * 0.3));
      ctx.fillStyle = "#888";
      ctx.fillRect(-2, -16, 4, 20);
      ctx.fillStyle = "#555";
      ctx.fillRect(-8, 2, 16, 8);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#9cf";
    ctx.font = "9px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("SCOUT", x + w / 2, y - 4);
  }

  function drawBarrel(b) {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.spin);
    ctx.fillStyle = "#6b3f1f";
    ctx.beginPath();
    ctx.arc(0, 0, b.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#3d2510";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-b.r, 0);
    ctx.lineTo(b.r, 0);
    ctx.stroke();
    ctx.fillStyle = "#8b5a30";
    ctx.fillRect(-b.r, -4, b.r * 2, 8);
    ctx.restore();
  }

  function drawHammerPickup() {
    if (!hammerPickup) return;
    const hp = hammerPickup;
    const glow = 0.5 + Math.sin(state.time * 0.008) * 0.3;
    ctx.globalAlpha = glow;
    ctx.fillStyle = "#ff9a2a";
    ctx.fillRect(hp.x - 4, hp.y - 4, hp.w + 8, hp.h + 8);
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#ccc";
    ctx.fillRect(hp.x + 10, hp.y, 4, 16);
    ctx.fillStyle = "#666";
    ctx.fillRect(hp.x + 2, hp.y + 14, 20, 8);
  }

  function drawParticles() {
    for (const p of state.particles) {
      ctx.globalAlpha = Math.min(1, p.life / 25);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x, p.y, 4, 4);
    }
    ctx.globalAlpha = 1;
  }

  function drawHudCanvas() {
    if (state.flashT > 0) {
      ctx.fillStyle = `rgba(255, 220, 100, ${Math.min(1, state.flashT)})`;
      ctx.font = "bold 28px Trebuchet MS, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(state.flashMsg, W / 2, H / 2 - 40);
    }
    if (player.hammerT > 0) {
      const pct = Math.min(1, player.hammerT / 10000);
      ctx.fillStyle = "rgba(0,0,0,0.5)";
      ctx.fillRect(W / 2 - 60, 8, 120, 8);
      ctx.fillStyle = "#ff9a2a";
      ctx.fillRect(W / 2 - 60, 8, 120 * pct, 8);
      ctx.fillStyle = "#fff";
      ctx.font = "9px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("HAMMER", W / 2, 6);
    }
  }

  function draw() {
    drawSkyline();
    for (const g of GIRDERS) drawGirder(g);
    for (const lad of LADDERS) drawLadder(lad);
    drawRescue();
    drawBoss();
    drawHammerPickup();
    for (const b of barrels) drawBarrel(b);
    if (state.mode === "play" || state.mode === "pause") drawPlayer();
    drawParticles();
    drawHudCanvas();
  }

  let last = performance.now();
  function loop(now) {
    const dt = Math.min(48, now - last);
    last = now;
    step(dt);
    draw();
    requestAnimationFrame(loop);
  }

  function bindInput() {
    const setKey = (key, down) => {
      if (key === "arrowleft" || key === "a") input.left = down;
      if (key === "arrowright" || key === "d") input.right = down;
      if (key === "arrowup" || key === "w") input.up = down;
      if (key === "arrowdown" || key === "s") input.down = down;
      if ((key === " " || key === "spacebar") && down) input.jumpQueued = true;
    };
    window.addEventListener("keydown", (e) => {
      const k = e.key.toLowerCase();
      if (k === "p" && state.mode === "play") {
        e.preventDefault();
        pauseGame();
        return;
      }
      if (k === "escape" && state.mode === "play") pauseGame();
      setKey(k, true);
      if (k === " " || k === "spacebar") e.preventDefault();
    });
    window.addEventListener("keyup", (e) => setKey(e.key.toLowerCase(), false));

    if (!touchLayer) return;
    for (const btn of touchLayer.querySelectorAll("[data-act]")) {
      const act = btn.getAttribute("data-act");
      const press = (on) => {
        if (act === "left") input.left = on;
        if (act === "right") input.right = on;
        if (act === "up") input.up = on;
        if (act === "down") input.down = on;
        if (act === "jump" && on) input.jumpQueued = true;
      };
      btn.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        press(true);
      });
      btn.addEventListener("pointerup", () => press(false));
      btn.addEventListener("pointercancel", () => press(false));
      btn.addEventListener("pointerleave", () => press(false));
    }
  }

  function bindUI() {
    const on = (id, fn) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        fn();
      });
    };
    on("playBtn", () => startGame(1));
    on("howBtn", () => {
      screenMenu.hidden = true;
      screenHow.hidden = false;
    });
    on("howBackBtn", () => {
      screenHow.hidden = true;
      screenMenu.hidden = false;
    });
    on("exitBtn", () => arcade?.exit());
    on("resumeBtn", resumeGame);
    on("restartBtn", () => startGame(1));
    on("restartBtnPause", () => startGame(1));
    on("pauseMenuBtn", showMenu);
    on("nextBtn", () => startGame(2));
    on("againBtn", () => startGame(1));
    on("resultExitBtn", () => arcade?.exit());
  }

  function boot() {
    try {
      bindInput();
      bindUI();
      updateHud();
      showMenu();
      overlay.hidden = false;
      overlay.classList.add("active");
      statusEl.textContent = "Tap Play to climb.";
      // Always expose touch pads — iframe keyboard focus is unreliable.
      if (touchLayer) {
        touchLayer.hidden = false;
        touchLayer.setAttribute("aria-hidden", "false");
      }
      requestAnimationFrame(loop);
    } catch (err) {
      console.error("[barrel-ascent] boot failed", err);
      statusEl.textContent = "Tap Play to climb.";
      try {
        bindUI();
        showMenu();
        overlay.hidden = false;
        overlay.classList.add("active");
      } catch {
        /* ignore */
      }
    }

    void (async () => {
      try {
        arcade = await ArcadeSDK.init();
        if (state.mode === "menu") {
          statusEl.textContent = `Hi, ${arcade.player.displayName} — tap Play.`;
        }
      } catch {
        if (state.mode === "menu") {
          statusEl.textContent = "Tap Play to climb.";
        }
      }
    })();
  }

  boot();
})();
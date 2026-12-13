/* global ArcadeSDK */
(function () {
  const cv = document.getElementById("table");
  const ctx = cv.getContext("2d");
  const statusEl = document.getElementById("status");
  const hudEl = document.getElementById("hud");
  const whoLabel = document.getElementById("whoLabel");
  const turnCard = document.getElementById("turnCard");
  const hintEl = document.getElementById("hint");
  const modeBtn = document.getElementById("modeBtn");
  const resetBtn = document.getElementById("resetBtn");
  const exitBtn = document.getElementById("exitBtn");
  const sensEl = document.getElementById("sens");
  const cueSel = document.getElementById("cueSel");
  const feltSel = document.getElementById("feltSel");
  const rackSel = document.getElementById("rackSel");

  const W = cv.width;
  const H = cv.height;
  const R = 11;
  const PAD = 28;
  const POCKET_R = 22;
  const FRICTION = 0.988;
  const MIN_V = 0.08;

  const COLORS = [
    "#f5f5f5",
    "#e63946", "#457b9d", "#f4a261", "#2a9d8f", "#9b5de5",
    "#e9c46a", "#06d6a0", "#ff006e", "#3a86ff", "#8338ec",
    "#fb5607", "#ffbe0b", "#00bbf9", "#80ed99",
  ];
  const CUE_STYLES = {
    maple: { shaft: "#c4a574", tip: "#222", wrap: "#8b4513" },
    ebony: { shaft: "#2a2a2a", tip: "#111", wrap: "#555" },
    neon: { shaft: "#22e4ff", tip: "#0b0d12", wrap: "#ffe14d" },
    gold: { shaft: "#d4a017", tip: "#fff8e0", wrap: "#8a7010" },
  };

  let arcade = null;
  let mode = "solo";
  let playerTurn = true;
  let balls = [];
  let pockets = [];
  let aiming = false;
  let aimOx = 0;
  let aimOy = 0;
  let dragX = 0;
  let dragY = 0;
  let sunkThisTurn = false;
  let wasMoving = false;
  let youScore = 0;
  let botScore = 0;

  void (async () => {
    try {
      arcade = await ArcadeSDK.init();
      statusEl.textContent = `Hi ${arcade.player.displayName}. Open Table options to customize.`;
      arcade.setStatus("Table Pool");
    } catch {
      statusEl.textContent = "Preview — drag cue to shoot.";
    }
  })();

  exitBtn.addEventListener("click", () => arcade?.exit());
  modeBtn.addEventListener("click", () => {
    mode = mode === "solo" ? "ai" : "solo";
    modeBtn.textContent = `Mode: ${mode === "solo" ? "Solo" : "VS Bot"}`;
    youScore = botScore = 0;
    resetRack();
  });
  resetBtn.addEventListener("click", () => resetRack());
  rackSel.addEventListener("change", () => resetRack());
  feltSel.addEventListener("change", () => {});
  cueSel.addEventListener("change", () => {});
  sensEl.addEventListener("input", () => {
    hintEl.textContent = `Sensitivity ${sensEl.value}× — drag from the cue ball.`;
  });

  function makePockets() {
    return [
      [PAD, PAD],
      [W / 2, PAD - 4],
      [W - PAD, PAD],
      [PAD, H - PAD],
      [W / 2, H - PAD + 4],
      [W - PAD, H - PAD],
    ].map(([x, y]) => ({ x, y }));
  }

  function resetRack() {
    pockets = makePockets();
    playerTurn = true;
    sunkThisTurn = false;
    balls = [];
    balls.push({
      x: W * 0.25,
      y: H / 2,
      vx: 0,
      vy: 0,
      r: R,
      id: 0,
      color: COLORS[0],
      pocketed: false,
      number: 0,
    });
    const count = Math.max(3, Math.min(15, Number(rackSel.value) || 15));
    const startX = W * 0.58;
    const startY = H / 2;
    let n = 1;
    let row = 0;
    while (n <= count) {
      for (let col = 0; col <= row && n <= count; col += 1) {
        balls.push({
          x: startX + row * (R * 1.85),
          y: startY + (col - row / 2) * (R * 2.05),
          vx: 0,
          vy: 0,
          r: R,
          id: n,
          color: COLORS[(n % (COLORS.length - 1)) + 1],
          pocketed: false,
          number: n,
        });
        n += 1;
      }
      row += 1;
    }
    updateHud();
    statusEl.textContent = mode === "ai" ? "Your break — sink a ball to keep shooting." : "Clear the rack.";
    hintEl.textContent = "Drag from the cue ball to aim and set power.";
  }

  function cue() {
    return balls.find((b) => b.id === 0 && !b.pocketed);
  }

  function activeCount() {
    return balls.filter((b) => b.id > 0 && !b.pocketed).length;
  }

  function updateHud() {
    const left = activeCount();
    if (mode === "solo") {
      whoLabel.textContent = "You";
      turnCard.classList.remove("bot");
      hudEl.textContent = `Solo · Balls left ${left} · Pocketed ${youScore}`;
    } else if (playerTurn) {
      whoLabel.textContent = "Your turn";
      turnCard.classList.remove("bot");
      hudEl.textContent = `You ${youScore} — Bot ${botScore} · Balls ${left}`;
    } else {
      whoLabel.textContent = "Bot turn";
      turnCard.classList.add("bot");
      hudEl.textContent = `You ${youScore} — Bot ${botScore} · Balls ${left}`;
    }
  }

  function allStopped() {
    return balls.every((b) => b.pocketed || Math.hypot(b.vx, b.vy) < MIN_V);
  }

  function clampKitchen(b) {
    b.x = Math.max(PAD + R + 10, Math.min(W * 0.38, b.x));
    b.y = Math.max(PAD + R, Math.min(H - PAD - R, b.y));
    b.vx = b.vy = 0;
  }

  function resolveBallBall(a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy) || 0.01;
    if (dist > a.r + b.r) return;
    const nx = dx / dist;
    const ny = dy / dist;
    const overlap = a.r + b.r - dist;
    a.x -= nx * overlap * 0.5;
    a.y -= ny * overlap * 0.5;
    b.x += nx * overlap * 0.5;
    b.y += ny * overlap * 0.5;
    const dvx = a.vx - b.vx;
    const dvy = a.vy - b.vy;
    const dn = dvx * nx + dvy * ny;
    if (dn < 0) return;
    a.vx -= dn * nx;
    a.vy -= dn * ny;
    b.vx += dn * nx;
    b.vy += dn * ny;
  }

  function wallBounce(b) {
    const minX = PAD + R;
    const maxX = W - PAD - R;
    const minY = PAD + R;
    const maxY = H - PAD - R;
    if (b.x < minX) {
      b.x = minX;
      b.vx = Math.abs(b.vx) * 0.85;
    }
    if (b.x > maxX) {
      b.x = maxX;
      b.vx = -Math.abs(b.vx) * 0.85;
    }
    if (b.y < minY) {
      b.y = minY;
      b.vy = Math.abs(b.vy) * 0.85;
    }
    if (b.y > maxY) {
      b.y = maxY;
      b.vy = -Math.abs(b.vy) * 0.85;
    }
  }

  function checkPockets() {
    for (const b of balls) {
      if (b.pocketed) continue;
      for (const p of pockets) {
        if (Math.hypot(b.x - p.x, b.y - p.y) < POCKET_R - 2) {
          if (b.id === 0) {
            clampKitchen(b);
            statusEl.textContent = "Scratch — cue reset to the kitchen.";
            sunkThisTurn = false;
          } else {
            b.pocketed = true;
            b.vx = b.vy = 0;
            sunkThisTurn = true;
            if (mode === "ai") {
              if (playerTurn) youScore += 1;
              else botScore += 1;
            } else {
              youScore += 1;
            }
          }
          break;
        }
      }
    }
  }

  function stepPhysics() {
    for (const b of balls) {
      if (b.pocketed) continue;
      b.x += b.vx;
      b.y += b.vy;
      b.vx *= FRICTION;
      b.vy *= FRICTION;
      if (Math.hypot(b.vx, b.vy) < MIN_V) {
        b.vx = 0;
        b.vy = 0;
      }
      wallBounce(b);
    }
    for (let i = 0; i < balls.length; i += 1) {
      for (let j = i + 1; j < balls.length; j += 1) {
        if (balls[i].pocketed || balls[j].pocketed) continue;
        resolveBallBall(balls[i], balls[j]);
      }
    }
    checkPockets();
  }

  function shoot(dx, dy, power) {
    const c = cue();
    if (!c) return;
    const sens = Number(sensEl.value) || 1;
    const len = Math.hypot(dx, dy) || 1;
    const cap = Math.min(power * sens, 22);
    c.vx = (dx / len) * cap * 0.55;
    c.vy = (dy / len) * cap * 0.55;
  }

  function canvasPos(e) {
    const rect = cv.getBoundingClientRect();
    const t = e.touches ? e.touches[0] : e;
    return {
      x: ((t.clientX - rect.left) / rect.width) * W,
      y: ((t.clientY - rect.top) / rect.height) * H,
    };
  }

  function onDown(e) {
    if (!allStopped() || (mode === "ai" && !playerTurn)) return;
    const c = cue();
    if (!c) return;
    const p = canvasPos(e);
    if (Math.hypot(p.x - c.x, p.y - c.y) > R * 3.5) return;
    aiming = true;
    aimOx = c.x;
    aimOy = c.y;
    dragX = p.x;
    dragY = p.y;
    e.preventDefault();
  }

  function onMove(e) {
    if (!aiming) return;
    const p = canvasPos(e);
    dragX = p.x;
    dragY = p.y;
    e.preventDefault();
  }

  function onUp(e) {
    if (!aiming) return;
    aiming = false;
    const dx = aimOx - dragX;
    const dy = aimOy - dragY;
    const power = Math.min(22, Math.hypot(dx, dy) / 8);
    if (power > 0.4) {
      sunkThisTurn = false;
      shoot(dx, dy, power);
      statusEl.textContent = playerTurn || mode === "solo" ? "Nice stroke…" : "Bot shooting…";
    }
    e.preventDefault();
  }

  cv.addEventListener("mousedown", onDown);
  cv.addEventListener("mousemove", onMove);
  window.addEventListener("mouseup", onUp);
  cv.addEventListener("touchstart", onDown, { passive: false });
  cv.addEventListener("touchmove", onMove, { passive: false });
  cv.addEventListener("touchend", onUp);

  function botShot() {
    const c = cue();
    const targets = balls.filter((b) => !b.pocketed && b.id > 0);
    if (!c || !targets.length) return;
    const t = targets[(Math.random() * targets.length) | 0];
    let bestP = pockets[0];
    let bestD = Infinity;
    for (const p of pockets) {
      const d = Math.hypot(p.x - t.x, p.y - t.y);
      if (d < bestD) {
        bestD = d;
        bestP = p;
      }
    }
    const dx = t.x - c.x + (bestP.x - t.x) * 0.2;
    const dy = t.y - c.y + (bestP.y - t.y) * 0.2;
    sunkThisTurn = false;
    shoot(dx, dy, 11 + Math.random() * 5);
    statusEl.textContent = "Rack Bot lines up a shot…";
  }

  function afterStop() {
    updateHud();
    const left = activeCount();
    if (left === 0) {
      const youWin = mode === "solo" || youScore >= botScore;
      statusEl.textContent = youWin ? "Table cleared — you win!" : "Bot cleared the table.";
      hintEl.textContent = "Reset for another rack.";
      if (youWin) void arcade?.submitScore(youScore * 10 + 50).catch(() => {});
      return;
    }
    if (mode === "ai") {
      if (!sunkThisTurn) playerTurn = !playerTurn;
      sunkThisTurn = false;
      updateHud();
      statusEl.textContent = playerTurn ? "Your turn." : "Bot's turn…";
      if (!playerTurn) setTimeout(botShot, 650);
    }
  }

  function drawCueStick(c, dx, dy) {
    const style = CUE_STYLES[cueSel.value] || CUE_STYLES.maple;
    const len = Math.min(140, Math.hypot(dx, dy) || 40);
    const ang = Math.atan2(dy, dx);
    const back = len + 36;
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(ang + Math.PI);
    ctx.fillStyle = style.shaft;
    ctx.fillRect(R + 4, -3, back, 6);
    ctx.fillStyle = style.wrap;
    ctx.fillRect(R + 18, -4, 22, 8);
    ctx.fillStyle = style.tip;
    ctx.fillRect(R + 2, -2.5, 8, 5);
    ctx.restore();
  }

  function draw() {
    ctx.fillStyle = "#2d1b0e";
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = feltSel.value || "#1a6b45";
    ctx.fillRect(PAD - 6, PAD - 6, W - PAD * 2 + 12, H - PAD * 2 + 12);
    ctx.strokeStyle = "rgba(255,255,255,0.08)";
    ctx.strokeRect(PAD + 8, PAD + 8, W - PAD * 2 - 16, H - PAD * 2 - 16);
    for (const p of pockets) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, POCKET_R, 0, Math.PI * 2);
      ctx.fillStyle = "#0a0a0a";
      ctx.fill();
    }
    for (const b of balls) {
      if (b.pocketed) continue;
      const g = ctx.createRadialGradient(b.x - 3, b.y - 3, 2, b.x, b.y, b.r);
      g.addColorStop(0, "#fff");
      g.addColorStop(1, b.color);
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,0.35)";
      ctx.stroke();
      if (b.number > 0) {
        ctx.fillStyle = b.number > 8 ? "#fff" : "#111";
        ctx.beginPath();
        ctx.arc(b.x, b.y, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = b.number > 8 ? "#111" : "#fff";
        ctx.font = "bold 7px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(String(b.number), b.x, b.y + 0.5);
      }
    }
    const c = cue();
    if (aiming && c) {
      const dx = aimOx - dragX;
      const dy = aimOy - dragY;
      drawCueStick(c, dx, dy);
      const len = Math.min(120, Math.hypot(dx, dy));
      const nx = (dx / (Math.hypot(dx, dy) || 1)) * len;
      const ny = (dy / (Math.hypot(dx, dy) || 1)) * len;
      ctx.strokeStyle = "rgba(255, 225, 77, 0.85)";
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(c.x, c.y);
      ctx.lineTo(c.x + nx, c.y + ny);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (c && allStopped() && (mode === "solo" || playerTurn)) {
      drawCueStick(c, 40, 0);
    }

    const moving = !allStopped();
    if (wasMoving && !moving) afterStop();
    if (moving) stepPhysics();
    wasMoving = moving;
    requestAnimationFrame(draw);
  }

  resetRack();
  draw();
})();

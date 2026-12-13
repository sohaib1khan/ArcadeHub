/* global ArcadeSDK */
(function () {
  const canvas = document.getElementById("field");
  const ctx = canvas.getContext("2d");
  const W = canvas.width;
  const H = canvas.height;
  const statusEl = document.getElementById("status");
  const hudScore = document.getElementById("hudScore");
  const hudBirds = document.getElementById("hudBirds");
  const hudStage = document.getElementById("hudStage");
  const overlay = document.getElementById("overlay");
  const screenMenu = document.getElementById("screenMenu");
  const screenHow = document.getElementById("screenHow");
  const screenResult = document.getElementById("screenResult");

  let arcade = null;
  const GRAV = 0.28;
  const GROUND = H - 64;
  const SLING = { x: 140, y: GROUND - 90 };

  /** @type {'menu'|'aim'|'fly'|'settle'|'clear'|'fail'} */
  let mode = "menu";
  let stage = 1;
  let score = 0;
  let birdsLeft = 0;
  let submitted = false;
  let settleT = 0;
  let pull = null; // {x,y} while aiming
  let bird = null;
  let specialUsed = false;
  /** @type {any[]} */
  let blocks = [];
  /** @type {any[]} */
  let grubs = [];
  /** @type {any[]} */
  let parts = [];
  let flock = [];

  const LEVELS = [
    {
      birds: ["red", "red", "yellow"],
      blocks: [
        { x: 620, y: GROUND - 40, w: 28, h: 80, hp: 28, kind: "wood" },
        { x: 700, y: GROUND - 40, w: 28, h: 80, hp: 28, kind: "wood" },
        { x: 620, y: GROUND - 100, w: 110, h: 22, hp: 22, kind: "wood" },
        { x: 655, y: GROUND - 130, w: 36, h: 36, hp: 16, kind: "glass" },
      ],
      grubs: [{ x: 660, y: GROUND - 22, r: 16 }],
    },
    {
      birds: ["red", "yellow", "red", "yellow"],
      blocks: [
        { x: 580, y: GROUND - 50, w: 24, h: 100, hp: 34, kind: "wood" },
        { x: 640, y: GROUND - 50, w: 24, h: 100, hp: 34, kind: "wood" },
        { x: 700, y: GROUND - 50, w: 24, h: 100, hp: 34, kind: "wood" },
        { x: 580, y: GROUND - 120, w: 150, h: 20, hp: 26, kind: "wood" },
        { x: 610, y: GROUND - 160, w: 24, h: 70, hp: 40, kind: "stone" },
        { x: 670, y: GROUND - 160, w: 24, h: 70, hp: 40, kind: "stone" },
        { x: 610, y: GROUND - 200, w: 90, h: 18, hp: 18, kind: "glass" },
      ],
      grubs: [
        { x: 640, y: GROUND - 22, r: 15 },
        { x: 640, y: GROUND - 145, r: 14 },
      ],
    },
    {
      birds: ["yellow", "red", "yellow", "red", "yellow"],
      blocks: [
        { x: 560, y: GROUND - 45, w: 30, h: 90, hp: 30, kind: "wood" },
        { x: 620, y: GROUND - 45, w: 30, h: 90, hp: 30, kind: "wood" },
        { x: 680, y: GROUND - 45, w: 30, h: 90, hp: 30, kind: "wood" },
        { x: 740, y: GROUND - 45, w: 30, h: 90, hp: 30, kind: "wood" },
        { x: 560, y: GROUND - 110, w: 220, h: 20, hp: 28, kind: "wood" },
        { x: 590, y: GROUND - 150, w: 26, h: 70, hp: 45, kind: "stone" },
        { x: 650, y: GROUND - 150, w: 26, h: 70, hp: 45, kind: "stone" },
        { x: 710, y: GROUND - 150, w: 26, h: 70, hp: 45, kind: "stone" },
        { x: 590, y: GROUND - 190, w: 160, h: 18, hp: 20, kind: "glass" },
        { x: 640, y: GROUND - 230, w: 50, h: 50, hp: 22, kind: "glass" },
      ],
      grubs: [
        { x: 600, y: GROUND - 22, r: 14 },
        { x: 700, y: GROUND - 22, r: 14 },
        { x: 650, y: GROUND - 215, r: 15 },
      ],
    },
  ];

  function hidePanels() {
    screenMenu.hidden = true;
    screenHow.hidden = true;
    screenResult.hidden = true;
  }

  function showMenu() {
    mode = "menu";
    hidePanels();
    screenMenu.hidden = false;
    overlay.hidden = false;
    overlay.classList.add("active");
    statusEl.textContent = arcade
      ? `Hi, ${arcade.player.displayName} — pull and fling.`
      : "Pull the slingshot. Flatten the grubs.";
  }

  function updateHud() {
    hudScore.textContent = `SCORE ${score}`;
    hudBirds.textContent = `BIRDS ${birdsLeft}`;
    hudStage.textContent = `STG ${stage}`;
  }

  function makeBlock(b) {
    return {
      x: b.x,
      y: b.y,
      w: b.w,
      h: b.h,
      vx: 0,
      vy: 0,
      hp: b.hp,
      maxHp: b.hp,
      kind: b.kind,
      alive: true,
    };
  }

  function makeGrub(g) {
    return { x: g.x, y: g.y, r: g.r, vx: 0, vy: 0, alive: true, hurt: 0 };
  }

  function loadStage(n) {
    stage = n;
    const L = LEVELS[Math.min(LEVELS.length, n) - 1];
    flock = L.birds.slice();
    birdsLeft = flock.length;
    blocks = L.blocks.map(makeBlock);
    grubs = L.grubs.map(makeGrub);
    bird = null;
    pull = null;
    parts.length = 0;
    specialUsed = false;
    settleT = 0;
    submitted = false;
    updateHud();
    readyNextBird();
  }

  function readyNextBird() {
    if (flock.length === 0) {
      bird = null;
      mode = "settle";
      settleT = 90;
      return;
    }
    const kind = flock.shift();
    birdsLeft = flock.length + 1;
    bird = {
      x: SLING.x,
      y: SLING.y,
      r: kind === "yellow" ? 13 : 15,
      vx: 0,
      vy: 0,
      kind,
      flying: false,
      spent: false,
    };
    specialUsed = false;
    mode = "aim";
    pull = null;
    updateHud();
    statusEl.textContent =
      kind === "yellow"
        ? "Yellow dart ready — release to launch, Space/tap for turbo."
        : "Pull back and release to launch.";
  }

  function startGame() {
    score = 0;
    hidePanels();
    overlay.hidden = true;
    loadStage(1);
    arcade?.setStatus("Nest Siege STG 1");
  }

  function launch() {
    try { window.ArcadeAudio?.play("launch"); } catch {}
    if (!bird || !pull || mode !== "aim") return;
    const dx = SLING.x - pull.x;
    const dy = SLING.y - pull.y;
    const power = Math.min(18, Math.hypot(dx, dy) / 8);
    const ang = Math.atan2(dy, dx);
    bird.vx = Math.cos(ang) * power * 1.15;
    bird.vy = Math.sin(ang) * power * 1.15;
    bird.flying = true;
    bird.x = SLING.x;
    bird.y = SLING.y;
    mode = "fly";
    pull = null;
    birdsLeft = flock.length;
    updateHud();
  }

  function burst(x, y, n, color) {
    for (let i = 0; i < n; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const s = 1 + Math.random() * 4;
      parts.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s - 1,
        life: 20 + Math.random() * 20,
        color,
      });
    }
  }

  function damageBlock(b, amount, nx, ny) {
    if (!b.alive) return;
    const resist = b.kind === "stone" ? 0.55 : b.kind === "glass" ? 1.4 : 1;
    b.hp -= amount * resist;
    b.vx += nx * amount * 0.15;
    b.vy += ny * amount * 0.12 - 0.4;
    if (b.hp <= 0) {
      b.alive = false;
      score += b.kind === "stone" ? 80 : b.kind === "glass" ? 40 : 55;
      burst(b.x + b.w / 2, b.y + b.h / 2, 12, b.kind === "glass" ? "#9ad8ff" : "#c48a3a");
      updateHud();
    }
  }

  function crushGrub(g, force) {
    if (!g.alive) return;
    g.hurt += force;
    g.vx += (Math.random() - 0.5) * force * 0.2;
    g.vy -= force * 0.08;
    if (g.hurt > 12 || force > 9) {
      g.alive = false;
      score += 500;
      burst(g.x, g.y, 20, "#6bcf4a");
      statusEl.textContent = "Grub flattened!";
      updateHud();
    }
  }

  function circleRect(cx, cy, cr, b) {
    const nx = Math.max(b.x, Math.min(cx, b.x + b.w));
    const ny = Math.max(b.y, Math.min(cy, b.y + b.h));
    const dx = cx - nx;
    const dy = cy - ny;
    return dx * dx + dy * dy <= cr * cr;
  }

  function stepPhysics() {
    // bird
    if (bird && bird.flying && !bird.spent) {
      bird.vy += GRAV;
      bird.x += bird.vx;
      bird.y += bird.vy;
      bird.vx *= 0.998;
      if (bird.y + bird.r > GROUND) {
        bird.y = GROUND - bird.r;
        bird.vy *= -0.35;
        bird.vx *= 0.7;
        if (Math.abs(bird.vy) < 1.2 && Math.abs(bird.vx) < 1.2) {
          bird.spent = true;
          mode = "settle";
          settleT = 70;
        }
      }
      if (bird.x > W + 80 || bird.x < -80 || bird.y > H + 80) {
        bird.spent = true;
        mode = "settle";
        settleT = 50;
      }

      for (const b of blocks) {
        if (!b.alive) continue;
        if (!circleRect(bird.x, bird.y, bird.r, b)) continue;
        const speed = Math.hypot(bird.vx, bird.vy);
        const cx = b.x + b.w / 2;
        const cy = b.y + b.h / 2;
        const nx = bird.x - cx;
        const ny = bird.y - cy;
        const len = Math.hypot(nx, ny) || 1;
        damageBlock(b, speed * 1.8, nx / len, ny / len);
        bird.vx *= -0.35;
        bird.vy *= -0.25;
        bird.x += (nx / len) * 6;
        bird.y += (ny / len) * 6;
        if (speed < 3) {
          bird.spent = true;
          mode = "settle";
          settleT = 60;
        }
      }
      for (const g of grubs) {
        if (!g.alive) continue;
        if (Math.hypot(g.x - bird.x, g.y - bird.y) < g.r + bird.r) {
          crushGrub(g, Math.hypot(bird.vx, bird.vy) * 1.4);
          bird.vx *= 0.5;
          bird.vy *= 0.5;
        }
      }
    }

    // blocks
    for (const b of blocks) {
      if (!b.alive) continue;
      b.vy += GRAV * 0.9;
      b.x += b.vx;
      b.y += b.vy;
      b.vx *= 0.98;
      b.vy *= 0.98;
      if (b.y + b.h > GROUND) {
        b.y = GROUND - b.h;
        if (Math.abs(b.vy) > 4) {
          // impact damage from fall
          b.hp -= Math.abs(b.vy) * 1.5;
          if (b.hp <= 0) {
            b.alive = false;
            score += 30;
            burst(b.x + b.w / 2, b.y + b.h / 2, 8, "#c48a3a");
          }
        }
        b.vy *= -0.25;
        b.vx *= 0.7;
      }
      if (b.x < 400) {
        b.x = 400;
        b.vx *= -0.4;
      }
      if (b.x + b.w > W - 20) {
        b.x = W - 20 - b.w;
        b.vx *= -0.4;
      }
    }

    // block-block soft push
    for (let i = 0; i < blocks.length; i += 1) {
      for (let j = i + 1; j < blocks.length; j += 1) {
        const a = blocks[i];
        const b = blocks[j];
        if (!a.alive || !b.alive) continue;
        if (a.x + a.w < b.x || b.x + b.w < a.x || a.y + a.h < b.y || b.y + b.h < a.y) continue;
        const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
        const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
        if (ox < oy) {
          const push = ox / 2;
          if (a.x < b.x) {
            a.x -= push;
            b.x += push;
          } else {
            a.x += push;
            b.x -= push;
          }
          const impact = Math.abs(a.vx - b.vx);
          if (impact > 2) {
            damageBlock(a, impact, -1, 0);
            damageBlock(b, impact, 1, 0);
          }
          const tmp = a.vx;
          a.vx = b.vx * 0.6;
          b.vx = tmp * 0.6;
        } else {
          const push = oy / 2;
          if (a.y < b.y) {
            a.y -= push;
            b.y += push;
          } else {
            a.y += push;
            b.y -= push;
          }
          const impact = Math.abs(a.vy - b.vy);
          if (impact > 2.5) {
            damageBlock(a, impact * 1.2, 0, -1);
            damageBlock(b, impact * 1.2, 0, 1);
          }
          const tmp = a.vy;
          a.vy = b.vy * 0.5;
          b.vy = tmp * 0.5;
        }
      }
    }

    // grubs
    for (const g of grubs) {
      if (!g.alive) continue;
      g.vy += GRAV;
      g.x += g.vx;
      g.y += g.vy;
      g.vx *= 0.96;
      if (g.y + g.r > GROUND) {
        if (g.vy > 6) crushGrub(g, g.vy);
        g.y = GROUND - g.r;
        g.vy *= -0.2;
        g.vx *= 0.7;
      }
      for (const b of blocks) {
        if (!b.alive) continue;
        if (!circleRect(g.x, g.y, g.r, b)) continue;
        // resting on block
        if (g.y < b.y + 8) {
          g.y = b.y - g.r;
          g.vy = 0;
          g.x += b.vx * 0.5;
          if (Math.hypot(b.vx, b.vy) > 3) crushGrub(g, Math.hypot(b.vx, b.vy));
        } else {
          const cx = b.x + b.w / 2;
          g.vx += g.x < cx ? -1.2 : 1.2;
        }
      }
    }

    for (let i = parts.length - 1; i >= 0; i -= 1) {
      const p = parts[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.12;
      p.life -= 1;
      if (p.life <= 0) parts.splice(i, 1);
    }
  }

  function checkEnd() {
    const aliveGrubs = grubs.some((g) => g.alive);
    if (!aliveGrubs) {
      mode = "clear";
      const bonus = flock.length * 300 + (bird && !bird.spent && !bird.flying ? 300 : 0);
      score += bonus + 200;
      updateHud();
      hidePanels();
      document.getElementById("resultTitle").textContent = "Stage clear!";
      try { window.ArcadeAudio?.play("win"); } catch {}
      document.getElementById("resultSub").textContent =
        `All grubs gone — score ${score}` + (bonus ? ` (+${bonus} bird bonus)` : "");
      document.getElementById("nextBtn").hidden = stage >= LEVELS.length;
      document.getElementById("nextBtn").textContent =
        stage >= LEVELS.length ? "Done" : "Next stage";
      screenResult.hidden = false;
      overlay.hidden = false;
      if (!submitted && arcade) {
        submitted = true;
        arcade.submitScore(score).catch(() => undefined);
      }
      return;
    }
    if (mode === "settle") {
      settleT -= 1;
      const moving =
        (bird && bird.flying && !bird.spent && (Math.abs(bird.vx) > 0.8 || Math.abs(bird.vy) > 0.8)) ||
        blocks.some((b) => b.alive && (Math.abs(b.vx) > 0.6 || Math.abs(b.vy) > 0.6));
      if (settleT <= 0 && !moving) {
        if (flock.length > 0 || (bird && !bird.flying && !bird.spent)) {
          readyNextBird();
        } else if (birdsLeft <= 0 || (bird && bird.spent && flock.length === 0)) {
          mode = "fail";
          hidePanels();
          document.getElementById("resultTitle").textContent = "Out of birds";
          try { window.ArcadeAudio?.play("lose"); } catch {}
          document.getElementById("resultSub").textContent = `Grubs remain. Score ${score}.`;
          document.getElementById("nextBtn").hidden = true;
          screenResult.hidden = false;
          overlay.hidden = false;
          if (!submitted && arcade) {
            submitted = true;
            arcade.submitScore(score).catch(() => undefined);
          }
        }
      }
    }
  }

  function drawSky() {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#6eb6ef");
    g.addColorStop(0.55, "#b8dcf5");
    g.addColorStop(1, "#d9ecfa");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // hills
    ctx.fillStyle = "#5aa05a";
    ctx.beginPath();
    ctx.moveTo(0, GROUND + 10);
    ctx.quadraticCurveTo(200, GROUND - 40, 420, GROUND + 5);
    ctx.quadraticCurveTo(700, GROUND - 55, W, GROUND);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.fill();
    ctx.fillStyle = "#3d7a3d";
    ctx.fillRect(0, GROUND, W, H - GROUND);
    ctx.fillStyle = "#2f5f2f";
    ctx.fillRect(0, GROUND, W, 6);
  }

  function drawSling() {
    ctx.strokeStyle = "#4a3020";
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(SLING.x - 18, GROUND);
    ctx.lineTo(SLING.x - 10, SLING.y - 10);
    ctx.lineTo(SLING.x + 10, SLING.y - 10);
    ctx.lineTo(SLING.x + 18, GROUND);
    ctx.stroke();
    ctx.fillStyle = "#6b4428";
    ctx.fillRect(SLING.x - 6, SLING.y - 14, 12, 50);

    const anchorL = { x: SLING.x - 16, y: SLING.y - 8 };
    const anchorR = { x: SLING.x + 16, y: SLING.y - 8 };
    const hold = pull || (bird && !bird.flying ? { x: bird.x, y: bird.y } : null);
    if (hold) {
      ctx.strokeStyle = "#2a1810";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(anchorL.x, anchorL.y);
      ctx.lineTo(hold.x, hold.y);
      ctx.lineTo(anchorR.x, anchorR.y);
      ctx.stroke();
    }
  }

  function drawBird(b) {
    if (!b) return;
    ctx.save();
    ctx.translate(b.x, b.y);
    if (b.kind === "yellow") {
      ctx.fillStyle = "#ffd400";
      ctx.beginPath();
      ctx.ellipse(0, 0, b.r, b.r * 0.85, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ff9a00";
      ctx.beginPath();
      ctx.moveTo(b.r - 2, 0);
      ctx.lineTo(b.r + 10, -4);
      ctx.lineTo(b.r + 10, 4);
      ctx.fill();
    } else {
      ctx.fillStyle = "#e53935";
      ctx.beginPath();
      ctx.arc(0, 0, b.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#b71c1c";
      ctx.beginPath();
      ctx.arc(-4, -2, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.arc(4, -3, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#111";
    ctx.beginPath();
    ctx.arc(5, -3, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawBlock(b) {
    if (!b.alive) return;
    const colors = {
      wood: ["#c49a6c", "#8b5a2b"],
      stone: ["#9aa3ad", "#5c6670"],
      glass: ["rgba(160,220,255,0.55)", "#7eb6d9"],
    };
    const c = colors[b.kind] || colors.wood;
    ctx.fillStyle = c[0];
    ctx.strokeStyle = c[1];
    ctx.lineWidth = 2;
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.strokeRect(b.x, b.y, b.w, b.h);
    // hp crack
    if (b.hp < b.maxHp * 0.5) {
      ctx.strokeStyle = "rgba(0,0,0,0.35)";
      ctx.beginPath();
      ctx.moveTo(b.x + 4, b.y + 4);
      ctx.lineTo(b.x + b.w - 4, b.y + b.h - 4);
      ctx.stroke();
    }
  }

  function drawGrub(g) {
    if (!g.alive) return;
    ctx.fillStyle = "#5bbd3a";
    ctx.beginPath();
    ctx.ellipse(g.x, g.y, g.r * 1.1, g.r, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#2e7a18";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "#111";
    ctx.beginPath();
    ctx.arc(g.x - 4, g.y - 2, 2.5, 0, Math.PI * 2);
    ctx.arc(g.x + 5, g.y - 2, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff59d";
    ctx.beginPath();
    ctx.arc(g.x - 7, g.y + 2, 3, 0, Math.PI * 2);
    ctx.arc(g.x + 8, g.y + 2, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  function draw() {
    drawSky();
    drawSling();
    for (const b of blocks) drawBlock(b);
    for (const g of grubs) drawGrub(g);
    if (bird && (mode === "aim" || mode === "fly" || (mode === "settle" && !bird.spent))) {
      if (mode === "aim" && pull) {
        bird.x = pull.x;
        bird.y = pull.y;
      }
      drawBird(bird);
    }
    // waiting flock icons
    flock.forEach((kind, i) => {
      drawBird({
        x: 36 + i * 28,
        y: GROUND + 28,
        r: 10,
        kind,
        flying: false,
        spent: false,
        vx: 0,
        vy: 0,
      });
    });
    for (const p of parts) {
      ctx.globalAlpha = Math.min(1, p.life / 18);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x, p.y, 4, 4);
    }
    ctx.globalAlpha = 1;

    if (mode === "aim") {
      ctx.fillStyle = "rgba(20,30,40,0.75)";
      ctx.font = "13px Trebuchet MS,sans-serif";
      ctx.fillText("Drag from the slingshot · release to fling", 16, 28);
    }
  }

  function loop() {
    if (mode === "fly" || mode === "settle" || mode === "aim") {
      if (mode !== "aim") stepPhysics();
      if (mode === "fly" || mode === "settle") checkEnd();
    }
    draw();
    requestAnimationFrame(loop);
  }

  function canvasPos(e) {
    const rect = canvas.getBoundingClientRect();
    const sx = canvas.width / rect.width;
    const sy = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * sx,
      y: (e.clientY - rect.top) * sy,
    };
  }

  function nearSling(p) {
    return Math.hypot(p.x - (bird ? bird.x : SLING.x), p.y - (bird ? bird.y : SLING.y)) < 55;
  }

  canvas.addEventListener("pointerdown", (e) => {
    if (mode !== "aim" || !bird) {
      if (mode === "fly" && bird && bird.kind === "yellow" && !specialUsed && bird.flying) {
        specialUsed = true;
        const sp = Math.hypot(bird.vx, bird.vy) || 1;
        bird.vx = (bird.vx / sp) * 22;
        bird.vy = (bird.vy / sp) * 22;
        burst(bird.x, bird.y, 10, "#ffd400");
        statusEl.textContent = "Turbo dart!";
      }
      return;
    }
    const p = canvasPos(e);
    if (!nearSling(p)) return;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    pull = {
      x: Math.max(SLING.x - 120, Math.min(SLING.x + 20, p.x)),
      y: Math.max(SLING.y - 20, Math.min(SLING.y + 110, p.y)),
    };
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!pull || mode !== "aim") return;
    const p = canvasPos(e);
    pull.x = Math.max(SLING.x - 130, Math.min(SLING.x + 30, p.x));
    pull.y = Math.max(SLING.y - 30, Math.min(SLING.y + 120, p.y));
  });
  canvas.addEventListener("pointerup", () => {
    if (pull && mode === "aim") launch();
  });
  canvas.addEventListener("pointercancel", () => {
    pull = null;
  });

  window.addEventListener("keydown", (e) => {
    if (e.code === "Space" && mode === "fly" && bird && bird.kind === "yellow" && !specialUsed) {
      e.preventDefault();
      specialUsed = true;
      const sp = Math.hypot(bird.vx, bird.vy) || 1;
      bird.vx = (bird.vx / sp) * 22;
      bird.vy = (bird.vy / sp) * 22;
      burst(bird.x, bird.y, 10, "#ffd400");
    }
  });

  document.getElementById("playBtn").addEventListener("click", startGame);
  document.getElementById("howBtn").addEventListener("click", () => {
    screenMenu.hidden = true;
    screenHow.hidden = false;
  });
  document.getElementById("howBackBtn").addEventListener("click", () => {
    screenHow.hidden = true;
    screenMenu.hidden = false;
  });
  document.getElementById("exitBtn").addEventListener("click", () => arcade?.exit());
  document.getElementById("resultExitBtn").addEventListener("click", () => arcade?.exit());
  document.getElementById("againBtn").addEventListener("click", () => {
    hidePanels();
    overlay.hidden = true;
    loadStage(stage);
  });
  document.getElementById("nextBtn").addEventListener("click", () => {
    if (stage >= LEVELS.length) {
      showMenu();
      return;
    }
    hidePanels();
    overlay.hidden = true;
    loadStage(stage + 1);
    arcade?.setStatus(`Nest Siege STG ${stage}`);
  });

  showMenu();
  requestAnimationFrame(loop);

  void (async () => {
    try {
      arcade = await ArcadeSDK.init();
      if (mode === "menu") statusEl.textContent = `Hi, ${arcade.player.displayName} — ready to siege.`;
    } catch {
      /* ok */
    }
  })();
})();

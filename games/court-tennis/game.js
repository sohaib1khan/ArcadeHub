/* global ArcadeSDK */
(async function () {
  const canvas = document.getElementById("board");
  const ctx = canvas.getContext("2d");
  const status = document.getElementById("status");
  const youScoreEl = document.getElementById("youScore");
  const cpuScoreEl = document.getElementById("cpuScore");
  const serveBtn = document.getElementById("serveBtn");
  const newBtn = document.getElementById("newBtn");
  const exitBtn = document.getElementById("exitBtn");

  let arcade = null;
  try {
    arcade = await ArcadeSDK.init();
    status.textContent = `${arcade.player.displayName} — drag or A/D, Space to serve.`;
  } catch {
    status.textContent = "Open from ArcadeHub Play.";
  }

  const W = canvas.width;
  const H = canvas.height;
  const WIN = 7;
  const paddleW = 88;
  const paddleH = 12;

  const you = { x: W / 2 - paddleW / 2, y: H - 36, w: paddleW, h: paddleH, speed: 7 };
  const cpu = { x: W / 2 - paddleW / 2, y: 28, w: paddleW, h: paddleH, speed: 4.8 };
  const ball = { x: W / 2, y: H - 52, vx: 0, vy: 0, r: 7, trail: [] };
  let scoreYou = 0;
  let scoreCpu = 0;
  let server = "you";
  let live = false;
  let over = false;
  let submitted = false;
  let rally = 0;
  let left = false;
  let right = false;

  function updateHud() {
    youScoreEl.textContent = String(scoreYou);
    cpuScoreEl.textContent = String(scoreCpu);
  }

  function attachServe(who) {
    live = false;
    server = who;
    rally = 0;
    if (who === "you") {
      ball.x = you.x + you.w / 2;
      ball.y = you.y - ball.r - 2;
      ball.vx = 0;
      ball.vy = 0;
      status.textContent = "Your serve — Space or Serve.";
    } else {
      ball.x = cpu.x + cpu.w / 2;
      ball.y = cpu.y + cpu.h + ball.r + 2;
      ball.vx = 0;
      ball.vy = 0;
      status.textContent = "CPU serving…";
      setTimeout(cpuServe, 500);
    }
  }

  function cpuServe() {
    if (over || live || server !== "cpu") return;
    ball.vy = 5.5 + Math.random() * 2;
    ball.vx = (Math.random() - 0.5) * 4;
    live = true;
    status.textContent = "Rally!";
  }

  function youServe() {
    if (over || live || server !== "you") return;
    ball.vy = -6.5 - Math.random() * 1.5;
    ball.vx = (ball.x - (you.x + you.w / 2)) * 0.12;
    live = true;
    status.textContent = "Rally!";
  }

  function pointTo(winner) {
    live = false;
    if (winner === "you") scoreYou += 1;
    else scoreCpu += 1;
    updateHud();
    const lead = Math.abs(scoreYou - scoreCpu);
  if (
      (scoreYou >= WIN || scoreCpu >= WIN) &&
      (lead >= 1 || scoreYou >= WIN + 1 || scoreCpu >= WIN + 1)
    ) {
      over = true;
      const won = scoreYou > scoreCpu;
      status.textContent = won ? `You win ${scoreYou}–${scoreCpu}!` : `CPU wins ${scoreCpu}–${scoreYou}.`;
      if (!submitted && arcade) {
        submitted = true;
        arcade.submitScore(scoreYou * 100 + (won ? 50 : 0)).catch(() => undefined);
      }
      return;
    }
    attachServe(winner);
  }

  function newMatch() {
    scoreYou = 0;
    scoreCpu = 0;
    over = false;
    submitted = false;
    updateHud();
    attachServe("you");
    arcade?.setStatus("Court Tennis");
  }
  newMatch();

  function step() {
    if (over) return;
    if (left) you.x -= you.speed;
    if (right) you.x += you.speed;
    you.x = Math.max(12, Math.min(W - you.w - 12, you.x));

    if (!live && server === "you") {
      ball.x = you.x + you.w / 2;
      ball.y = you.y - ball.r - 2;
    }

    if (live) {
      const target = ball.x - cpu.w / 2;
      const dx = target - cpu.x;
      cpu.x += Math.sign(dx) * Math.min(cpu.speed + rally * 0.08, Math.abs(dx));
      cpu.x = Math.max(12, Math.min(W - cpu.w - 12, cpu.x));

      ball.trail.push({ x: ball.x, y: ball.y });
      if (ball.trail.length > 8) ball.trail.shift();

      ball.x += ball.vx;
      ball.y += ball.vy;
      const sp = 5.2 + rally * 0.12;
      ball.vx = Math.max(-sp, Math.min(sp, ball.vx));
      ball.vy = Math.max(-sp, Math.min(sp, ball.vy));

      if (ball.x < ball.r + 8) {
        ball.x = ball.r + 8;
        ball.vx *= -1;
      }
      if (ball.x > W - ball.r - 8) {
        ball.x = W - ball.r - 8;
        ball.vx *= -1;
      }

      // Bottom paddle (you): ball arrives with vy > 0. Top paddle (cpu): vy < 0.
      const hitPad = (p, isBottom) => {
        const inX = ball.x >= p.x - 6 && ball.x <= p.x + p.w + 6;
        if (!inX) return;
        if (isBottom) {
          if (ball.vy > 0 && ball.y + ball.r >= p.y && ball.y < p.y + p.h + 8) {
            ball.vy = -Math.abs(ball.vy) * 1.05;
            const hit = (ball.x - (p.x + p.w / 2)) / (p.w / 2);
            ball.vx += hit * 2.4;
            ball.y = p.y - ball.r - 1;
            rally += 1;
          }
        } else if (ball.vy < 0 && ball.y - ball.r <= p.y + p.h && ball.y > p.y - 8) {
          ball.vy = Math.abs(ball.vy) * 1.05;
          const hit = (ball.x - (p.x + p.w / 2)) / (p.w / 2);
          ball.vx += hit * 2.4;
          ball.y = p.y + p.h + ball.r + 1;
          rally += 1;
        }
      };
      hitPad(you, true);
      hitPad(cpu, false);

      if (ball.y > H + 12) pointTo("cpu");
      else if (ball.y < -12) pointTo("you");
    }
  }

  function drawCourt() {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#1e7a55");
    g.addColorStop(0.5, "#2a9f6a");
    g.addColorStop(1, "#176644");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "rgba(255,255,255,0.04)";
    for (let y = 24; y < H; y += 28) ctx.fillRect(24, y, W - 48, 14);
    ctx.strokeStyle = "rgba(255,255,255,0.85)";
    ctx.lineWidth = 3;
    ctx.strokeRect(20, 20, W - 40, H - 40);
    ctx.beginPath();
    ctx.moveTo(20, H / 2);
    ctx.lineTo(W - 20, H / 2);
    ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,0.35)";
    ctx.fillRect(24, H / 2 - 3, W - 48, 6);
    ctx.setLineDash([6, 10]);
    ctx.strokeStyle = "rgba(255,225,120,0.5)";
    ctx.lineWidth = 2;
    ctx.strokeRect(20, H / 2 - 52, W - 40, 104);
    ctx.setLineDash([]);
  }

  function draw() {
    drawCourt();
    for (let i = 0; i < ball.trail.length; i += 1) {
      const t = ball.trail[i];
      ctx.fillStyle = `rgba(232,255,77,${0.15 + i * 0.08})`;
      ctx.beginPath();
      ctx.arc(t.x, t.y, ball.r * 0.65, 0, Math.PI * 2);
      ctx.fill();
    }
    // paddles with depth
    ctx.fillStyle = "#dfe7ec";
    ctx.fillRect(cpu.x, cpu.y, cpu.w, cpu.h);
    ctx.fillStyle = "rgba(0,0,0,0.25)";
    ctx.fillRect(cpu.x, cpu.y + cpu.h - 3, cpu.w, 3);
    ctx.fillStyle = "#ffe14d";
    ctx.fillRect(you.x, you.y, you.w, you.h);
    ctx.fillStyle = "rgba(0,0,0,0.25)";
    ctx.fillRect(you.x, you.y + you.h - 3, you.w, 3);
    const bg = ctx.createRadialGradient(ball.x - 2, ball.y - 2, 1, ball.x, ball.y, ball.r);
    bg.addColorStop(0, "#fffef0");
    bg.addColorStop(1, "#e8ff4d");
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
    ctx.fill();
    if (over) {
      ctx.fillStyle = "rgba(0,0,0,0.55)";
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = scoreYou > scoreCpu ? "#ffe14d" : "#ff8c5a";
      ctx.font = "bold 42px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(scoreYou > scoreCpu ? "YOU WIN" : "CPU WINS", W / 2, H / 2);
      ctx.textAlign = "left";
    }
  }

  function loop() {
    step();
    draw();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  window.addEventListener("keydown", (e) => {
    const k = e.key.toLowerCase();
    if (k === "a" || k === "arrowleft") left = true;
    if (k === "d" || k === "arrowright") right = true;
    if (k === " ") {
      e.preventDefault();
      youServe();
    }
  });
  window.addEventListener("keyup", (e) => {
    const k = e.key.toLowerCase();
    if (k === "a" || k === "arrowleft") left = false;
    if (k === "d" || k === "arrowright") right = false;
  });

  function paddleFromX(clientX) {
    const rect = canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * W;
    you.x = Math.max(12, Math.min(W - you.w - 12, x - you.w / 2));
  }
  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    paddleFromX(e.clientX);
  });
  canvas.addEventListener("pointermove", (e) => {
    paddleFromX(e.clientX);
  });

  serveBtn.addEventListener("click", youServe);
  newBtn.addEventListener("click", newMatch);
  exitBtn.addEventListener("click", () => arcade?.exit());
})();
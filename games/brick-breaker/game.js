/* global ArcadeSDK */
(async function () {
  const canvas = document.getElementById("board");
  const ctx = canvas.getContext("2d");
  const hud = document.getElementById("hud");
  const status = document.getElementById("status");
  const pauseBtn = document.getElementById("pauseBtn");
  const restartBtn = document.getElementById("restartBtn");
  const exitBtn = document.getElementById("exitBtn");

  let arcade = null;
  try {
    arcade = await ArcadeSDK.init();
    status.textContent = `Hi ${arcade.player.displayName}. Drag or use arrows.`;
  } catch {
    status.textContent = "Open this game from ArcadeHub Play.";
  }

  const W = canvas.width;
  const H = canvas.height;
  const paddle = { w: 96, h: 14, x: W / 2 - 48, y: H - 36, speed: 7 };
  const ball = { x: W / 2, y: H - 60, r: 7, vx: 3.2, vy: -3.6, launched: false };
  let bricks = [];
  let score = 0;
  let lives = 3;
  let paused = false;
  let over = false;
  let submitted = false;
  let left = false;
  let right = false;

  function buildBricks() {
    bricks = [];
    const rows = 5;
    const cols = 10;
    const gap = 4;
    const bw = (W - gap * (cols + 1)) / cols;
    const bh = 16;
    const colors = ["#ffe14d", "#22e4ff", "#ff5ad9", "#7cff9a", "#ff8f5a"];
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        bricks.push({
          x: gap + c * (bw + gap),
          y: 40 + r * (bh + gap),
          w: bw,
          h: bh,
          alive: true,
          color: colors[r],
        });
      }
    }
  }
  buildBricks();

  function resetGame() {
    score = 0;
    lives = 3;
    paused = false;
    over = false;
    submitted = false;
    left = false;
    right = false;
    paddle.x = W / 2 - paddle.w / 2;
    buildBricks();
    resetBall();
    updateHud();
    pauseBtn.textContent = "Pause";
    status.textContent = "Restarted — drag or arrows, click to launch.";
  }

  function resetBall() {
    ball.x = paddle.x + paddle.w / 2;
    ball.y = paddle.y - ball.r - 2;
    ball.vx = 3.2 * (Math.random() > 0.5 ? 1 : -1);
    ball.vy = -3.6;
    ball.launched = false;
  }

  function updateHud() {
    hud.textContent = `Score ${score} · Lives ${lives}`;
  }

  function finish() {
    over = true;
    status.textContent = `Game over — score ${score}`;
    if (!submitted && arcade) {
      submitted = true;
      arcade.submitScore(score).catch(() => undefined);
    }
  }

  function launch() {
    if (!over && !ball.launched) ball.launched = true;
  }

  function step() {
    if (paused || over) return;
    if (left) paddle.x -= paddle.speed;
    if (right) paddle.x += paddle.speed;
    paddle.x = Math.max(0, Math.min(W - paddle.w, paddle.x));

    if (!ball.launched) {
      ball.x = paddle.x + paddle.w / 2;
      ball.y = paddle.y - ball.r - 2;
      return;
    }

    ball.x += ball.vx;
    ball.y += ball.vy;

    if (ball.x < ball.r || ball.x > W - ball.r) ball.vx *= -1;
    if (ball.y < ball.r) ball.vy *= -1;

    if (
      ball.y + ball.r >= paddle.y &&
      ball.y - ball.r <= paddle.y + paddle.h &&
      ball.x >= paddle.x &&
      ball.x <= paddle.x + paddle.w &&
      ball.vy > 0
    ) {
      ball.vy *= -1;
      const hit = (ball.x - (paddle.x + paddle.w / 2)) / (paddle.w / 2);
      ball.vx = 4 * hit;
      ball.y = paddle.y - ball.r - 1;
    }

    for (const brick of bricks) {
      if (!brick.alive) continue;
      if (
        ball.x + ball.r > brick.x &&
        ball.x - ball.r < brick.x + brick.w &&
        ball.y + ball.r > brick.y &&
        ball.y - ball.r < brick.y + brick.h
      ) {
        brick.alive = false;
        ball.vy *= -1;
        score += 25;
        updateHud();
        arcade?.setStatus(`Brick Breaker ${score}`);
        break;
      }
    }

    if (bricks.every((b) => !b.alive)) {
      score += 100;
      updateHud();
      buildBricks();
      ball.vx *= 1.08;
      ball.vy *= 1.08;
      resetBall();
      status.textContent = "Next wave!";
    }

    if (ball.y - ball.r > H) {
      lives -= 1;
      updateHud();
      if (lives <= 0) finish();
      else resetBall();
    }
  }

  function draw() {
    ctx.fillStyle = "#151925";
    ctx.fillRect(0, 0, W, H);
    for (const brick of bricks) {
      if (!brick.alive) continue;
      ctx.fillStyle = brick.color;
      ctx.fillRect(brick.x, brick.y, brick.w, brick.h);
    }
    ctx.fillStyle = "#22e4ff";
    ctx.fillRect(paddle.x, paddle.y, paddle.w, paddle.h);
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
    ctx.fillStyle = "#ffe14d";
    ctx.fill();
  }

  function loop() {
    step();
    draw();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  window.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();
    if (key === "arrowleft" || key === "a") left = true;
    if (key === "arrowright" || key === "d") right = true;
    if (key === " " || key === "spacebar") {
      event.preventDefault();
      if (paused) {
        paused = false;
        pauseBtn.textContent = "Pause";
      } else launch();
    }
    if (key === "p") {
      paused = !paused;
      pauseBtn.textContent = paused ? "Resume" : "Pause";
    }
  });
  window.addEventListener("keyup", (event) => {
    const key = event.key.toLowerCase();
    if (key === "arrowleft" || key === "a") left = false;
    if (key === "arrowright" || key === "d") right = false;
  });

  function pointerToPaddle(clientX) {
    const rect = canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * W;
    paddle.x = Math.max(0, Math.min(W - paddle.w, x - paddle.w / 2));
  }

  canvas.addEventListener("pointerdown", (event) => {
    canvas.setPointerCapture(event.pointerId);
    pointerToPaddle(event.clientX);
    launch();
  });
  canvas.addEventListener("pointermove", (event) => {
    if (event.buttons || event.pressure > 0) pointerToPaddle(event.clientX);
  });

  pauseBtn.addEventListener("click", () => {
    paused = !paused;
    pauseBtn.textContent = paused ? "Resume" : "Pause";
  });
  restartBtn.addEventListener("click", resetGame);
  exitBtn.addEventListener("click", () => arcade?.exit());
})();

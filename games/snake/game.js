/* global ArcadeSDK */
(async function () {
  const canvas = document.getElementById("board");
  const ctx = canvas.getContext("2d");
  const hud = document.getElementById("hud");
  const status = document.getElementById("status");
  const pauseBtn = document.getElementById("pauseBtn");
  const restartBtn = document.getElementById("restartBtn");
  const exitBtn = document.getElementById("exitBtn");

  const CELL = 24;
  const COLS = 20;
  const ROWS = 20;
  canvas.width = COLS * CELL;
  canvas.height = ROWS * CELL;

  let arcade = null;
  try {
    arcade = await ArcadeSDK.init();
    status.textContent = `Hi ${arcade.player.displayName}. Swipe or use arrows.`;
  } catch (err) {
    status.textContent = "Open this game from ArcadeHub Play.";
  }

  let snake = [
    { x: 8, y: 10 },
    { x: 7, y: 10 },
    { x: 6, y: 10 },
  ];
  let dir = { x: 1, y: 0 };
  let pending = null;
  let food = spawnFood();
  let score = 0;
  let alive = true;
  let paused = false;
  let submitted = false;
  let tickMs = 140;
  let last = 0;
  let touchStart = null;

  function spawnFood() {
    while (true) {
      const spot = {
        x: Math.floor(Math.random() * COLS),
        y: Math.floor(Math.random() * ROWS),
      };
      if (!snake.some((s) => s.x === spot.x && s.y === spot.y)) return spot;
    }
  }

  function setDir(nx, ny) {
    const cur = pending || dir;
    if (cur.x + nx === 0 && cur.y + ny === 0) return;
    pending = { x: nx, y: ny };
  }

  function resetGame() {
    snake = [
      { x: 8, y: 10 },
      { x: 7, y: 10 },
      { x: 6, y: 10 },
    ];
    dir = { x: 1, y: 0 };
    pending = null;
    food = spawnFood();
    score = 0;
    alive = true;
    paused = false;
    submitted = false;
    tickMs = 140;
    last = 0;
    hud.textContent = "Score 0";
    pauseBtn.textContent = "Pause";
    status.textContent = arcade ? `Restarted — go, ${arcade.player.displayName}!` : "Restarted.";
  }

  function gameOver() {
    alive = false;
    status.textContent = `Game over — score ${score}`;
    if (!submitted && arcade) {
      submitted = true;
      arcade.submitScore(score).catch(() => undefined);
    }
  }

  function step() {
    if (!alive || paused) return;
    if (pending) {
      dir = pending;
      pending = null;
    }
    const head = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };
    if (head.x < 0 || head.y < 0 || head.x >= COLS || head.y >= ROWS) {
      gameOver();
      return;
    }
    if (snake.some((s) => s.x === head.x && s.y === head.y)) {
      gameOver();
      return;
    }
    snake.unshift(head);
    if (head.x === food.x && head.y === food.y) {
      score += 10;
      hud.textContent = `Score ${score}`;
      food = spawnFood();
      tickMs = Math.max(70, tickMs - 2);
      arcade?.setStatus(`Snake score ${score}`);
    } else {
      snake.pop();
    }
  }

  function draw() {
    ctx.fillStyle = "#151925";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#ffe14d";
    ctx.fillRect(food.x * CELL, food.y * CELL, CELL - 1, CELL - 1);
    snake.forEach((part, i) => {
      ctx.fillStyle = i === 0 ? "#22e4ff" : "#1bb6cc";
      ctx.fillRect(part.x * CELL, part.y * CELL, CELL - 1, CELL - 1);
    });
  }

  function loop(ts) {
    if (!last) last = ts;
    if (ts - last >= tickMs) {
      step();
      last = ts;
    }
    draw();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  window.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();
    if (key === "arrowup" || key === "w") setDir(0, -1);
    if (key === "arrowdown" || key === "s") setDir(0, 1);
    if (key === "arrowleft" || key === "a") setDir(-1, 0);
    if (key === "arrowright" || key === "d") setDir(1, 0);
    if (key === "p" || key === " ") {
      event.preventDefault();
      paused = !paused;
      pauseBtn.textContent = paused ? "Resume" : "Pause";
    }
  });

  document.querySelectorAll(".pad-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const dirName = btn.getAttribute("data-dir");
      if (dirName === "up") setDir(0, -1);
      if (dirName === "down") setDir(0, 1);
      if (dirName === "left") setDir(-1, 0);
      if (dirName === "right") setDir(1, 0);
    });
  });

  canvas.addEventListener(
    "touchstart",
    (event) => {
      const t = event.changedTouches[0];
      touchStart = { x: t.clientX, y: t.clientY };
    },
    { passive: true },
  );
  canvas.addEventListener(
    "touchend",
    (event) => {
      if (!touchStart) return;
      const t = event.changedTouches[0];
      const dx = t.clientX - touchStart.x;
      const dy = t.clientY - touchStart.y;
      if (Math.abs(dx) < 20 && Math.abs(dy) < 20) return;
      if (Math.abs(dx) > Math.abs(dy)) setDir(dx > 0 ? 1 : -1, 0);
      else setDir(0, dy > 0 ? 1 : -1);
      touchStart = null;
    },
    { passive: true },
  );

  pauseBtn.addEventListener("click", () => {
    paused = !paused;
    pauseBtn.textContent = paused ? "Resume" : "Pause";
  });
  restartBtn.addEventListener("click", resetGame);
  exitBtn.addEventListener("click", () => arcade?.exit());
})();

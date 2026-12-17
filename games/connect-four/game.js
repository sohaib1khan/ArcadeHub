/* global ArcadeSDK */
(async function () {
  const COLS = 7;
  const ROWS = 6;
  const status = document.getElementById("status");
  const menu = document.getElementById("menu");
  const roomMeta = document.getElementById("roomMeta");
  const readyRow = document.getElementById("readyRow");
  const readyBtn = document.getElementById("readyBtn");
  const resignBtn = document.getElementById("resignBtn");
  const restartBtn = document.getElementById("restartBtn");
  const exitBtn = document.getElementById("exitBtn");
  const canvas = document.getElementById("board");
  const ctx = canvas.getContext("2d");
  const codeInput = document.getElementById("codeInput");

  let arcade = null;
  let mode = "menu"; // menu | ai | online
  let board = emptyBoard();
  let turn = 1;
  let seat = 1;
  let started = false;
  let finished = false;
  let myUserId = "";
  let hoverCol = -1;

  try {
    arcade = await ArcadeSDK.init();
    myUserId = arcade.player.id;
    status.textContent = `Hi ${arcade.player.displayName}. Pick a mode.`;
    arcade.onRoomEvent(onRoomEvent);
  } catch {
    status.textContent = "Open this game from ArcadeHub Play.";
  }

  const hash = new URLSearchParams(location.hash.replace(/^#/, ""));
  const hashMode = hash.get("mode");
  const hashCode = hash.get("code");
  if (hashMode === "ai") startAi();
  else if (hashMode === "quick" || hashMode === "private" || hashMode === "join") {
    void startOnline(hashMode === "join" ? "join" : hashMode, hashCode || undefined);
  }

  menu.addEventListener("click", (event) => {
    const btn = event.target.closest("button[data-mode]");
    if (!btn) return;
    const m = btn.getAttribute("data-mode");
    if (m === "ai") startAi();
    else if (m === "join") void startOnline("join", codeInput.value.trim());
    else void startOnline(m);
  });

  readyBtn.addEventListener("click", () => arcade?.sendToRoom("ready"));
  resignBtn.addEventListener("click", () => arcade?.sendToRoom("resign"));
  restartBtn.addEventListener("click", () => {
    if (mode === "ai") startAi();
    else status.textContent = "Restart works in vs Computer. Online matches use a new room.";
  });
  exitBtn.addEventListener("click", () => arcade?.exit());

  canvas.addEventListener("pointermove", (event) => {
    hoverCol = colFromEvent(event);
    draw();
  });
  canvas.addEventListener("pointerleave", () => {
    hoverCol = -1;
    draw();
  });
  canvas.addEventListener("click", (event) => {
    const col = colFromEvent(event);
    if (col < 0) return;
    if (mode === "ai") {
      if (finished || turn !== 1) return;
      const next = drop(board, col, 1);
      if (!next) return;
      board = next;
      if (endCheck(1)) {
        draw();
        return;
      }
      turn = 2;
      draw();
      window.setTimeout(aiMove, 280);
      return;
    }
    if (mode === "online" && started && !finished && seat === turn) {
      arcade?.sendToRoom("move", { col });
    }
  });

  function emptyBoard() {
    return Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => 0));
  }

  function drop(b, col, player) {
    if (col < 0 || col >= COLS) return null;
    for (let r = ROWS - 1; r >= 0; r -= 1) {
      if (b[r][col] === 0) {
        const next = b.map((row) => row.slice());
        next[r][col] = player;
        return next;
      }
    }
    return null;
  }

  function legal(b) {
    const out = [];
    for (let c = 0; c < COLS; c += 1) if (b[0][c] === 0) out.push(c);
    return out;
  }

  function winner(b) {
    const dirs = [
      [0, 1],
      [1, 0],
      [1, 1],
      [1, -1],
    ];
    for (let r = 0; r < ROWS; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        const cell = b[r][c];
        if (!cell) continue;
        for (const [dr, dc] of dirs) {
          let n = 1;
          for (let i = 1; i < 4; i += 1) {
            const rr = r + dr * i;
            const cc = c + dc * i;
            if (rr < 0 || cc < 0 || rr >= ROWS || cc >= COLS || b[rr][cc] !== cell) break;
            n += 1;
          }
          if (n >= 4) return cell;
        }
      }
    }
    return 0;
  }

  function chooseAi(b) {
    const cols = legal(b);
    for (const col of cols) {
      const n = drop(b, col, 2);
      if (n && winner(n) === 2) return col;
    }
    for (const col of cols) {
      const n = drop(b, col, 1);
      if (n && winner(n) === 1) return col;
    }
    const order = [3, 2, 4, 1, 5, 0, 6].filter((c) => cols.includes(c));
    return order[0] ?? cols[0] ?? 0;
  }

  function endCheck(lastPlayer) {
    const w = winner(board);
    if (w) {
      finished = true;
      status.textContent = w === 1 ? "You win!" : "Computer wins.";
      return true;
    }
    if (legal(board).length === 0) {
      finished = true;
      status.textContent = "Draw.";
      return true;
    }
    void lastPlayer;
    return false;
  }

  function aiMove() {
    if (finished || turn !== 2) return;
    const col = chooseAi(board);
    const next = drop(board, col, 2);
    if (!next) return;
    board = next;
    if (!endCheck(2)) {
      turn = 1;
      status.textContent = "Your turn.";
    }
    draw();
  }

  function startAi() {
    mode = "ai";
    menu.hidden = true;
    readyRow.hidden = true;
    board = emptyBoard();
    turn = 1;
    finished = false;
    status.textContent = "vs Computer — your turn (yellow).";
    arcade?.setStatus("Playing Connect Four vs AI");
    draw();
  }

  async function startOnline(onlineMode, code) {
    if (!arcade) return;
    mode = "online";
    menu.hidden = true;
    readyRow.hidden = false;
    status.textContent = "Joining match…";
    try {
      const joined = await arcade.joinMatch({
        roomName: "connect_four",
        mode: onlineMode,
        code,
      });
      if (!joined.roomId) throw new Error("Could not join room.");
      roomMeta.hidden = false;
      roomMeta.textContent = `Room ${joined.roomId}${joined.code ? ` · code ${joined.code}` : ""}`;
      arcade.setStatus("In Connect Four lobby");
      status.textContent = "Waiting for players — press Ready when both are here.";
    } catch (err) {
      status.textContent = err instanceof Error ? err.message : "Matchmaking failed.";
      menu.hidden = false;
      readyRow.hidden = true;
      mode = "menu";
    }
  }

  function onRoomEvent(event, payload) {
    if (event !== "state" || !payload || typeof payload !== "object") return;
    const state = payload;
    board = state.board || board;
    turn = state.turn || 1;
    started = Boolean(state.started);
    finished = Boolean(state.finished);
    const seats = state.seats || [];
    const mine = seats.find((s) => s.userId === myUserId);
    if (mine) seat = mine.seat;
    if (state.code) {
      roomMeta.hidden = false;
      roomMeta.textContent = `Code ${state.code}`;
    }
    resignBtn.hidden = !started || finished;
    readyBtn.hidden = started;
    if (finished) {
      if (state.draw) status.textContent = "Draw.";
      else if (state.winner === seat) status.textContent = "You win!";
      else if (state.winner) status.textContent = "You lose.";
      else status.textContent = "Match over.";
      arcade?.setStatus("Connect Four finished");
    } else if (!started) {
      const readyCount = seats.filter((s) => s.ready).length;
      status.textContent = `Lobby ${seats.length}/2 · ready ${readyCount}/2`;
    } else {
      status.textContent = turn === seat ? "Your turn." : "Opponent's turn.";
      arcade?.setStatus("Playing Connect Four");
    }
    draw();
  }

  function colFromEvent(event) {
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * canvas.width;
    return Math.floor(x / (canvas.width / COLS));
  }

  function draw() {
    const w = canvas.width;
    const h = canvas.height;
    const cw = w / COLS;
    const rh = h / ROWS;
    ctx.fillStyle = "#151925";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#1e3a8a";
    ctx.fillRect(0, 0, w, h);
    for (let r = 0; r < ROWS; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        const cx = c * cw + cw / 2;
        const cy = r * rh + rh / 2;
        const cell = board[r][c];
        ctx.beginPath();
        ctx.arc(cx, cy, Math.min(cw, rh) * 0.38, 0, Math.PI * 2);
        if (cell === 1) ctx.fillStyle = "#ffe14d";
        else if (cell === 2) ctx.fillStyle = "#ff4d6d";
        else ctx.fillStyle = "#0b0d12";
        ctx.fill();
      }
    }
    if (hoverCol >= 0 && hoverCol < COLS && ((mode === "ai" && turn === 1 && !finished) || (mode === "online" && started && !finished && turn === seat))) {
      ctx.fillStyle = "rgba(255,225,77,0.25)";
      ctx.fillRect(hoverCol * cw, 0, cw, h);
    }
  }

  draw();
})();

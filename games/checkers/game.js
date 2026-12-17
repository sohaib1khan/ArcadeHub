/* global ArcadeSDK */
(async function () {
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
  let mode = "menu";
  let board = createBoard();
  let redTurn = true;
  let iAmRed = true;
  let started = false;
  let finished = false;
  let myUserId = "";
  let selected = null;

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
    else status.textContent = "Restart works in vs Computer. Online matches use Resign.";
  });
  exitBtn.addEventListener("click", () => arcade?.exit());
  canvas.addEventListener("click", onClick);

  function createBoard() {
    const b = Array.from({ length: 8 }, () => Array.from({ length: 8 }, () => "."));
    for (let r = 0; r < 3; r += 1) {
      for (let c = 0; c < 8; c += 1) if ((r + c) % 2 === 1) b[r][c] = "b";
    }
    for (let r = 5; r < 8; r += 1) {
      for (let c = 0; c < 8; c += 1) if ((r + c) % 2 === 1) b[r][c] = "r";
    }
    return b;
  }

  function isRed(p) {
    return p === "r" || p === "R";
  }
  function isBlack(p) {
    return p === "b" || p === "B";
  }
  function dirsFor(piece) {
    if (piece === "r") return [[-1, -1], [-1, 1]];
    if (piece === "b") return [[1, -1], [1, 1]];
    return [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  }

  function listMoves(b, red) {
    const moves = [];
    const jumps = [];
    for (let r = 0; r < 8; r += 1) {
      for (let c = 0; c < 8; c += 1) {
        const piece = b[r][c];
        if (piece === ".") continue;
        if (red && !isRed(piece)) continue;
        if (!red && !isBlack(piece)) continue;
        for (const [dr, dc] of dirsFor(piece)) {
          const r1 = r + dr;
          const c1 = c + dc;
          if (r1 < 0 || c1 < 0 || r1 > 7 || c1 > 7) continue;
          if (b[r1][c1] === ".") {
            moves.push({ from: [r, c], to: [r1, c1], captures: [] });
            continue;
          }
          const mid = b[r1][c1];
          const enemy = red ? isBlack(mid) : isRed(mid);
          if (!enemy) continue;
          const r2 = r + dr * 2;
          const c2 = c + dc * 2;
          if (r2 < 0 || c2 < 0 || r2 > 7 || c2 > 7 || b[r2][c2] !== ".") continue;
          jumps.push({ from: [r, c], to: [r2, c2], captures: [[r1, c1]] });
        }
      }
    }
    return jumps.length ? jumps : moves;
  }

  function applyMove(b, move) {
    const next = b.map((row) => row.slice());
    let piece = next[move.from[0]][move.from[1]];
    next[move.from[0]][move.from[1]] = ".";
    for (const [cr, cc] of move.captures) next[cr][cc] = ".";
    if (piece === "r" && move.to[0] === 0) piece = "R";
    if (piece === "b" && move.to[0] === 7) piece = "B";
    next[move.to[0]][move.to[1]] = piece;
    return next;
  }

  function count(b) {
    let red = 0;
    let black = 0;
    for (const row of b) for (const p of row) {
      if (isRed(p)) red += 1;
      if (isBlack(p)) black += 1;
    }
    return { red, black };
  }

  function startAi() {
    mode = "ai";
    menu.hidden = true;
    readyRow.hidden = true;
    board = createBoard();
    redTurn = true;
    iAmRed = true;
    finished = false;
    selected = null;
    status.textContent = "vs Computer — you are red. Your turn.";
    arcade?.setStatus("Playing Checkers vs AI");
    draw();
  }

  async function startOnline(onlineMode, code) {
    if (!arcade) return;
    mode = "online";
    menu.hidden = true;
    readyRow.hidden = false;
    status.textContent = "Joining match…";
    try {
      const joined = await arcade.joinMatch({ roomName: "checkers", mode: onlineMode, code });
      if (!joined.roomId) throw new Error("Could not join room.");
      roomMeta.hidden = false;
      roomMeta.textContent = `Room ${joined.roomId}${joined.code ? ` · code ${joined.code}` : ""}`;
      arcade.setStatus("In Checkers lobby");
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
    board = payload.board || board;
    redTurn = Boolean(payload.redTurn);
    started = Boolean(payload.started);
    finished = Boolean(payload.finished);
    const seats = payload.seats || [];
    const mine = seats.find((s) => s.userId === myUserId);
    if (mine) iAmRed = Boolean(mine.red);
    if (payload.code) {
      roomMeta.hidden = false;
      roomMeta.textContent = `Code ${payload.code}`;
    }
    resignBtn.hidden = !started || finished;
    readyBtn.hidden = started;
    selected = null;
    if (finished) {
      const win = payload.winnerIsRed === iAmRed;
      status.textContent = win ? "You win!" : "You lose.";
      arcade?.setStatus("Checkers finished");
    } else if (!started) {
      status.textContent = `Lobby ${seats.length}/2 · ready ${seats.filter((s) => s.ready).length}/2`;
    } else {
      const myTurn = redTurn === iAmRed;
      status.textContent = myTurn ? "Your turn." : "Opponent's turn.";
      arcade?.setStatus("Playing Checkers");
    }
    draw();
  }

  function myTurnLocal() {
    if (mode === "ai") return redTurn && !finished;
    return mode === "online" && started && !finished && redTurn === iAmRed;
  }

  function onClick(event) {
    if (!myTurnLocal()) return;
    const rect = canvas.getBoundingClientRect();
    const cell = canvas.width / 8;
    const c = Math.floor(((event.clientX - rect.left) / rect.width) * 8);
    const r = Math.floor(((event.clientY - rect.top) / rect.height) * 8);
    if (r < 0 || c < 0 || r > 7 || c > 7) return;
    const moves = listMoves(board, redTurn);
    if (!selected) {
      if (moves.some((m) => m.from[0] === r && m.from[1] === c)) {
        selected = [r, c];
        draw();
      }
      return;
    }
    const match = moves.find(
      (m) => m.from[0] === selected[0] && m.from[1] === selected[1] && m.to[0] === r && m.to[1] === c,
    );
    if (!match) {
      selected = moves.some((m) => m.from[0] === r && m.from[1] === c) ? [r, c] : null;
      draw();
      return;
    }
    if (mode === "online") {
      arcade?.sendToRoom("move", match);
      selected = null;
      return;
    }
    board = applyMove(board, match);
    selected = null;
    const counts = count(board);
    const nextMoves = listMoves(board, !redTurn);
    if (counts.red === 0 || counts.black === 0 || nextMoves.length === 0) {
      finished = true;
      const redWins = counts.black === 0 || (nextMoves.length === 0 && !redTurn);
      status.textContent = redWins ? "You win!" : "Computer wins.";
      draw();
      return;
    }
    redTurn = !redTurn;
    draw();
    window.setTimeout(aiMove, 280);
  }

  function aiMove() {
    if (finished || redTurn) return;
    const moves = listMoves(board, false);
    if (!moves.length) {
      finished = true;
      status.textContent = "You win!";
      draw();
      return;
    }
    const jumps = moves.filter((m) => m.captures.length);
    const pick = (jumps.length ? jumps : moves)[Math.floor(Math.random() * (jumps.length ? jumps.length : moves.length))];
    board = applyMove(board, pick);
    const counts = count(board);
    const nextMoves = listMoves(board, true);
    if (counts.red === 0 || counts.black === 0 || nextMoves.length === 0) {
      finished = true;
      status.textContent = counts.red === 0 || (nextMoves.length === 0 && redTurn) ? "Computer wins." : "You win!";
      draw();
      return;
    }
    redTurn = true;
    status.textContent = "Your turn.";
    draw();
  }

  function draw() {
    const cell = canvas.width / 8;
    const moves = selected
      ? listMoves(board, redTurn).filter((m) => m.from[0] === selected[0] && m.from[1] === selected[1])
      : [];
    for (let r = 0; r < 8; r += 1) {
      for (let c = 0; c < 8; c += 1) {
        ctx.fillStyle = (r + c) % 2 === 0 ? "#e8d5b5" : "#5b3a29";
        ctx.fillRect(c * cell, r * cell, cell, cell);
        if (selected && selected[0] === r && selected[1] === c) {
          ctx.fillStyle = "rgba(232,184,74,0.45)";
          ctx.fillRect(c * cell, r * cell, cell, cell);
        }
        if (moves.some((m) => m.to[0] === r && m.to[1] === c)) {
          ctx.beginPath();
          ctx.fillStyle = "rgba(80,200,100,0.4)";
          ctx.arc(c * cell + cell / 2, r * cell + cell / 2, cell * 0.14, 0, Math.PI * 2);
          ctx.fill();
        }
        const p = board[r][c];
        if (p === ".") continue;
        const cx = c * cell + cell / 2;
        const cy = r * cell + cell / 2;
        const rad = cell * 0.36;
        ctx.beginPath();
        ctx.arc(cx, cy, rad, 0, Math.PI * 2);
        ctx.fillStyle = isRed(p) ? "#d62839" : "#1c1410";
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = isRed(p) ? "#ffd28a" : "#c9a066";
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx, cy - rad * 0.12, rad * 0.72, 0, Math.PI * 2);
        ctx.strokeStyle = isRed(p) ? "rgba(255,220,180,0.35)" : "rgba(255,230,180,0.2)";
        ctx.lineWidth = 2;
        ctx.stroke();
        if (p === "R" || p === "B") {
          ctx.beginPath();
          ctx.arc(cx, cy, rad * 0.42, 0, Math.PI * 2);
          ctx.strokeStyle = "#ffe14d";
          ctx.lineWidth = 3;
          ctx.stroke();
          ctx.fillStyle = "#ffe14d";
          ctx.font = `700 ${cell * 0.28}px sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText("♔", cx, cy + 1);
        }
      }
    }
  }

  draw();
})();

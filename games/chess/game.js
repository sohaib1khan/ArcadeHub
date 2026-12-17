/* global ArcadeSDK */
(async function () {
  const GLYPHS = {
    K: "♔",
    Q: "♕",
    R: "♖",
    B: "♗",
    N: "♘",
    P: "♙",
    k: "♚",
    q: "♛",
    r: "♜",
    b: "♝",
    n: "♞",
    p: "♟",
  };
  const START = ["rnbqkbnr", "pppppppp", "........", "........", "........", "........", "PPPPPPPP", "RNBQKBNR"];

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
  let whiteTurn = true;
  let iAmWhite = true;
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
    return START.map((row) => row.split(""));
  }

  function isWhite(p) {
    return p !== "." && p === p.toUpperCase();
  }
  function isBlack(p) {
    return p !== "." && p === p.toLowerCase();
  }
  function onBoard(r, c) {
    return r >= 0 && c >= 0 && r < 8 && c < 8;
  }

  function ray(b, r, c, dirs, white) {
    const out = [];
    for (const [dr, dc] of dirs) {
      let rr = r + dr;
      let cc = c + dc;
      while (onBoard(rr, cc)) {
        const t = b[rr][cc];
        if (t === ".") out.push({ from: [r, c], to: [rr, cc] });
        else {
          if (white ? isBlack(t) : isWhite(t)) out.push({ from: [r, c], to: [rr, cc] });
          break;
        }
        rr += dr;
        cc += dc;
      }
    }
    return out;
  }

  function listMoves(b, white) {
    const moves = [];
    for (let r = 0; r < 8; r += 1) {
      for (let c = 0; c < 8; c += 1) {
        const p = b[r][c];
        if (p === ".") continue;
        if (white && !isWhite(p)) continue;
        if (!white && !isBlack(p)) continue;
        const lower = p.toLowerCase();
        if (lower === "p") {
          const dir = white ? -1 : 1;
          const start = white ? 6 : 1;
          const r1 = r + dir;
          if (onBoard(r1, c) && b[r1][c] === ".") {
            moves.push({ from: [r, c], to: [r1, c] });
            const r2 = r + dir * 2;
            if (r === start && b[r2][c] === ".") moves.push({ from: [r, c], to: [r2, c] });
          }
          for (const dc of [-1, 1]) {
            const cc = c + dc;
            if (!onBoard(r1, cc)) continue;
            const t = b[r1][cc];
            if (t !== "." && (white ? isBlack(t) : isWhite(t))) moves.push({ from: [r, c], to: [r1, cc] });
          }
        } else if (lower === "n") {
          for (const [dr, dc] of [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]]) {
            const rr = r + dr;
            const cc = c + dc;
            if (!onBoard(rr, cc)) continue;
            const t = b[rr][cc];
            if (t === "." || (white ? isBlack(t) : isWhite(t))) moves.push({ from: [r, c], to: [rr, cc] });
          }
        } else if (lower === "b") {
          moves.push(...ray(b, r, c, [[-1, -1], [-1, 1], [1, -1], [1, 1]], white));
        } else if (lower === "r") {
          moves.push(...ray(b, r, c, [[-1, 0], [1, 0], [0, -1], [0, 1]], white));
        } else if (lower === "q") {
          moves.push(...ray(b, r, c, [[-1, -1], [-1, 1], [1, -1], [1, 1], [-1, 0], [1, 0], [0, -1], [0, 1]], white));
        } else if (lower === "k") {
          for (let dr = -1; dr <= 1; dr += 1) {
            for (let dc = -1; dc <= 1; dc += 1) {
              if (!dr && !dc) continue;
              const rr = r + dr;
              const cc = c + dc;
              if (!onBoard(rr, cc)) continue;
              const t = b[rr][cc];
              if (t === "." || (white ? isBlack(t) : isWhite(t))) moves.push({ from: [r, c], to: [rr, cc] });
            }
          }
        }
      }
    }
    return moves;
  }

  function applyMove(b, move) {
    const next = b.map((row) => row.slice());
    let piece = next[move.from[0]][move.from[1]];
    next[move.from[0]][move.from[1]] = ".";
    if (piece === "P" && move.to[0] === 0) piece = "Q";
    if (piece === "p" && move.to[0] === 7) piece = "q";
    next[move.to[0]][move.to[1]] = piece;
    return next;
  }

  function findKing(b, white) {
    const target = white ? "K" : "k";
    for (let r = 0; r < 8; r += 1) {
      for (let c = 0; c < 8; c += 1) if (b[r][c] === target) return [r, c];
    }
    return null;
  }

  function startAi() {
    mode = "ai";
    menu.hidden = true;
    readyRow.hidden = true;
    board = createBoard();
    whiteTurn = true;
    iAmWhite = true;
    finished = false;
    selected = null;
    status.textContent = "vs Computer — you are white.";
    arcade?.setStatus("Playing Chess vs AI");
    draw();
  }

  async function startOnline(onlineMode, code) {
    if (!arcade) return;
    mode = "online";
    menu.hidden = true;
    readyRow.hidden = false;
    status.textContent = "Joining match…";
    try {
      const joined = await arcade.joinMatch({ roomName: "chess", mode: onlineMode, code });
      if (!joined.roomId) throw new Error("Could not join room.");
      roomMeta.hidden = false;
      roomMeta.textContent = `Room ${joined.roomId}${joined.code ? ` · code ${joined.code}` : ""}`;
      arcade.setStatus("In Chess lobby");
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
    whiteTurn = Boolean(payload.whiteTurn);
    started = Boolean(payload.started);
    finished = Boolean(payload.finished);
    const seats = payload.seats || [];
    const mine = seats.find((s) => s.userId === myUserId);
    if (mine) iAmWhite = Boolean(mine.white);
    if (payload.code) {
      roomMeta.hidden = false;
      roomMeta.textContent = `Code ${payload.code}`;
    }
    resignBtn.hidden = !started || finished;
    readyBtn.hidden = started;
    selected = null;
    if (finished) {
      status.textContent = payload.winnerIsWhite === iAmWhite ? "You win!" : "You lose.";
      arcade?.setStatus("Chess finished");
    } else if (!started) {
      status.textContent = `Lobby ${seats.length}/2 · ready ${seats.filter((s) => s.ready).length}/2`;
    } else {
      status.textContent = whiteTurn === iAmWhite ? "Your turn." : "Opponent's turn.";
      arcade?.setStatus("Playing Chess");
    }
    draw();
  }

  function myTurnLocal() {
    if (mode === "ai") return whiteTurn && !finished;
    return mode === "online" && started && !finished && whiteTurn === iAmWhite;
  }

  function onClick(event) {
    if (!myTurnLocal()) return;
    const rect = canvas.getBoundingClientRect();
    const c = Math.floor(((event.clientX - rect.left) / rect.width) * 8);
    const r = Math.floor(((event.clientY - rect.top) / rect.height) * 8);
    if (!onBoard(r, c)) return;
    const moves = listMoves(board, whiteTurn);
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
    const next = listMoves(board, !whiteTurn);
    const king = findKing(board, !whiteTurn);
    if (!king || next.length === 0) {
      finished = true;
      status.textContent = "You win!";
      draw();
      return;
    }
    whiteTurn = false;
    draw();
    window.setTimeout(aiMove, 280);
  }

  function aiMove() {
    if (finished || whiteTurn) return;
    const moves = listMoves(board, false);
    if (!moves.length) {
      finished = true;
      status.textContent = "You win!";
      draw();
      return;
    }
    const caps = moves.filter((m) => board[m.to[0]][m.to[1]] !== ".");
    const pool = caps.length && Math.random() < 0.7 ? caps : moves;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    board = applyMove(board, pick);
    const next = listMoves(board, true);
    const king = findKing(board, true);
    if (!king || next.length === 0) {
      finished = true;
      status.textContent = "Computer wins.";
      draw();
      return;
    }
    whiteTurn = true;
    status.textContent = "Your turn.";
    draw();
  }

  function draw() {
    const cell = canvas.width / 8;
    const moves = selected ? listMoves(board, whiteTurn).filter((m) => m.from[0] === selected[0] && m.from[1] === selected[1]) : [];
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let r = 0; r < 8; r += 1) {
      for (let c = 0; c < 8; c += 1) {
        const light = (r + c) % 2 === 0;
        ctx.fillStyle = light ? "#f0d9b5" : "#b58863";
        ctx.fillRect(c * cell, r * cell, cell, cell);
        if (selected && selected[0] === r && selected[1] === c) {
          ctx.fillStyle = "rgba(232,184,74,0.45)";
          ctx.fillRect(c * cell, r * cell, cell, cell);
        }
        if (moves.some((m) => m.to[0] === r && m.to[1] === c)) {
          ctx.beginPath();
          ctx.fillStyle = board[r][c] === "." ? "rgba(40,120,60,0.35)" : "rgba(180,40,40,0.4)";
          ctx.arc(c * cell + cell / 2, r * cell + cell / 2, board[r][c] === "." ? cell * 0.14 : cell * 0.42, 0, Math.PI * 2);
          ctx.fill();
        }
        const p = board[r][c];
        if (p === ".") continue;
        const x = c * cell + cell / 2;
        const y = r * cell + cell / 2 + cell * 0.04;
        const glyph = GLYPHS[p] || p;
        ctx.font = `700 ${cell * 0.72}px "Segoe UI Symbol","Apple Color Emoji","Noto Sans Symbols",serif`;
        // Shadow + outline so light pieces read on light squares.
        ctx.lineWidth = Math.max(3, cell * 0.06);
        ctx.strokeStyle = isWhite(p) ? "#2a1a0c" : "#f6ecd8";
        ctx.fillStyle = isWhite(p) ? "#fff8ea" : "#1a120c";
        ctx.strokeText(glyph, x, y);
        ctx.fillText(glyph, x, y);
        if (isWhite(p)) {
          ctx.lineWidth = 1.5;
          ctx.strokeStyle = "rgba(120,80,30,0.55)";
          ctx.strokeText(glyph, x, y);
        }
      }
    }
  }

  draw();
})();

/** Minimal chess rules for ArcadeHub (no castling/en passant/underpromotion). */

export type ChessPiece =
  | "."
  | "P"
  | "N"
  | "B"
  | "R"
  | "Q"
  | "K"
  | "p"
  | "n"
  | "b"
  | "r"
  | "q"
  | "k";
export type ChessBoard = ChessPiece[][];
export type ChessMove = { from: [number, number]; to: [number, number] };

const START = [
  "rnbqkbnr",
  "pppppppp",
  "........",
  "........",
  "........",
  "........",
  "PPPPPPPP",
  "RNBQKBNR",
];

export function createChessBoard(): ChessBoard {
  return START.map((row) => row.split("") as ChessPiece[]);
}

function clone(board: ChessBoard): ChessBoard {
  return board.map((row) => row.slice() as ChessPiece[]);
}

function isWhite(p: ChessPiece): boolean {
  return p !== "." && p === p.toUpperCase();
}
function isBlack(p: ChessPiece): boolean {
  return p !== "." && p === p.toLowerCase();
}

function onBoard(r: number, c: number): boolean {
  return r >= 0 && c >= 0 && r < 8 && c < 8;
}

function rayMoves(
  board: ChessBoard,
  r: number,
  c: number,
  dirs: Array<[number, number]>,
  white: boolean,
): ChessMove[] {
  const out: ChessMove[] = [];
  for (const [dr, dc] of dirs) {
    let rr = r + dr;
    let cc = c + dc;
    while (onBoard(rr, cc)) {
      const t = board[rr]![cc]!;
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

export function listMoves(board: ChessBoard, whiteTurn: boolean): ChessMove[] {
  const moves: ChessMove[] = [];
  for (let r = 0; r < 8; r += 1) {
    for (let c = 0; c < 8; c += 1) {
      const p = board[r]![c]!;
      if (p === ".") continue;
      if (whiteTurn && !isWhite(p)) continue;
      if (!whiteTurn && !isBlack(p)) continue;
      const lower = p.toLowerCase();

      if (lower === "p") {
        const dir = whiteTurn ? -1 : 1;
        const start = whiteTurn ? 6 : 1;
        const r1 = r + dir;
        if (onBoard(r1, c) && board[r1]![c] === ".") {
          moves.push({ from: [r, c], to: [r1, c] });
          const r2 = r + dir * 2;
          if (r === start && board[r2]![c] === ".") moves.push({ from: [r, c], to: [r2, c] });
        }
        for (const dc of [-1, 1]) {
          const cc = c + dc;
          if (!onBoard(r1, cc)) continue;
          const t = board[r1]![cc]!;
          if (t !== "." && (whiteTurn ? isBlack(t) : isWhite(t))) {
            moves.push({ from: [r, c], to: [r1, cc] });
          }
        }
      } else if (lower === "n") {
        for (const [dr, dc] of [
          [-2, -1],
          [-2, 1],
          [-1, -2],
          [-1, 2],
          [1, -2],
          [1, 2],
          [2, -1],
          [2, 1],
        ] as Array<[number, number]>) {
          const rr = r + dr;
          const cc = c + dc;
          if (!onBoard(rr, cc)) continue;
          const t = board[rr]![cc]!;
          if (t === "." || (whiteTurn ? isBlack(t) : isWhite(t))) {
            moves.push({ from: [r, c], to: [rr, cc] });
          }
        }
      } else if (lower === "b") {
        moves.push(...rayMoves(board, r, c, [[-1, -1], [-1, 1], [1, -1], [1, 1]], whiteTurn));
      } else if (lower === "r") {
        moves.push(...rayMoves(board, r, c, [[-1, 0], [1, 0], [0, -1], [0, 1]], whiteTurn));
      } else if (lower === "q") {
        moves.push(
          ...rayMoves(
            board,
            r,
            c,
            [
              [-1, -1],
              [-1, 1],
              [1, -1],
              [1, 1],
              [-1, 0],
              [1, 0],
              [0, -1],
              [0, 1],
            ],
            whiteTurn,
          ),
        );
      } else if (lower === "k") {
        for (let dr = -1; dr <= 1; dr += 1) {
          for (let dc = -1; dc <= 1; dc += 1) {
            if (dr === 0 && dc === 0) continue;
            const rr = r + dr;
            const cc = c + dc;
            if (!onBoard(rr, cc)) continue;
            const t = board[rr]![cc]!;
            if (t === "." || (whiteTurn ? isBlack(t) : isWhite(t))) {
              moves.push({ from: [r, c], to: [rr, cc] });
            }
          }
        }
      }
    }
  }
  return moves;
}

export function applyMove(board: ChessBoard, move: ChessMove): ChessBoard {
  const next = clone(board);
  const [fr, fc] = move.from;
  const [tr, tc] = move.to;
  let piece = next[fr]![fc]!;
  next[fr]![fc] = ".";
  if (piece === "P" && tr === 0) piece = "Q";
  if (piece === "p" && tr === 7) piece = "q";
  next[tr]![tc] = piece;
  return next;
}

export function findKing(board: ChessBoard, white: boolean): [number, number] | null {
  const target = white ? "K" : "k";
  for (let r = 0; r < 8; r += 1) {
    for (let c = 0; c < 8; c += 1) {
      if (board[r]![c] === target) return [r, c];
    }
  }
  return null;
}

export function chooseAiMove(board: ChessBoard, whiteTurn: boolean): ChessMove | null {
  const moves = listMoves(board, whiteTurn);
  if (moves.length === 0) return null;
  const caps = moves.filter((m) => board[m.to[0]]![m.to[1]] !== ".");
  const pool = caps.length > 0 && Math.random() < 0.7 ? caps : moves;
  return pool[Math.floor(Math.random() * pool.length)]!;
}

/** Simplified English draughts on an 8×8 board. Dark squares only. */

export type ChPiece = "." | "r" | "R" | "b" | "B";
export type ChBoard = ChPiece[][];

export type ChMove = { from: [number, number]; to: [number, number]; captures: Array<[number, number]> };

export function createCheckersBoard(): ChBoard {
  const board: ChBoard = Array.from({ length: 8 }, () => Array.from({ length: 8 }, () => "." as ChPiece));
  for (let r = 0; r < 3; r += 1) {
    for (let c = 0; c < 8; c += 1) {
      if ((r + c) % 2 === 1) board[r]![c] = "b";
    }
  }
  for (let r = 5; r < 8; r += 1) {
    for (let c = 0; c < 8; c += 1) {
      if ((r + c) % 2 === 1) board[r]![c] = "r";
    }
  }
  return board;
}

function clone(board: ChBoard): ChBoard {
  return board.map((row) => row.slice() as ChPiece[]);
}

function isRed(p: ChPiece): boolean {
  return p === "r" || p === "R";
}
function isBlack(p: ChPiece): boolean {
  return p === "b" || p === "B";
}
function isKing(p: ChPiece): boolean {
  return p === "R" || p === "B";
}

function dirsFor(piece: ChPiece): Array<[number, number]> {
  if (piece === "r") return [[-1, -1], [-1, 1]];
  if (piece === "b") return [[1, -1], [1, 1]];
  return [[-1, -1], [-1, 1], [1, -1], [1, 1]];
}

export function listMoves(board: ChBoard, redTurn: boolean): ChMove[] {
  const moves: ChMove[] = [];
  const jumps: ChMove[] = [];

  for (let r = 0; r < 8; r += 1) {
    for (let c = 0; c < 8; c += 1) {
      const piece = board[r]![c]!;
      if (piece === ".") continue;
      if (redTurn && !isRed(piece)) continue;
      if (!redTurn && !isBlack(piece)) continue;

      for (const [dr, dc] of dirsFor(piece)) {
        const r1 = r + dr;
        const c1 = c + dc;
        if (r1 < 0 || c1 < 0 || r1 > 7 || c1 > 7) continue;
        if (board[r1]![c1] === ".") {
          moves.push({ from: [r, c], to: [r1, c1], captures: [] });
          continue;
        }
        const mid = board[r1]![c1]!;
        const enemy = redTurn ? isBlack(mid) : isRed(mid);
        if (!enemy) continue;
        const r2 = r + dr * 2;
        const c2 = c + dc * 2;
        if (r2 < 0 || c2 < 0 || r2 > 7 || c2 > 7) continue;
        if (board[r2]![c2] !== ".") continue;
        jumps.push({ from: [r, c], to: [r2, c2], captures: [[r1, c1]] });
      }
    }
  }

  // Forced captures when any jump exists.
  return jumps.length > 0 ? jumps : moves;
}

export function applyMove(board: ChBoard, move: ChMove): ChBoard {
  const next = clone(board);
  const [fr, fc] = move.from;
  const [tr, tc] = move.to;
  let piece = next[fr]![fc]!;
  next[fr]![fc] = ".";
  for (const [cr, cc] of move.captures) next[cr]![cc] = ".";
  if (piece === "r" && tr === 0) piece = "R";
  if (piece === "b" && tr === 7) piece = "B";
  next[tr]![tc] = piece;
  return next;
}

export function countPieces(board: ChBoard): { red: number; black: number } {
  let red = 0;
  let black = 0;
  for (const row of board) {
    for (const p of row) {
      if (isRed(p)) red += 1;
      if (isBlack(p)) black += 1;
    }
  }
  return { red, black };
}

export function chooseAiMove(board: ChBoard, redTurn: boolean): ChMove | null {
  const moves = listMoves(board, redTurn);
  if (moves.length === 0) return null;
  const jumps = moves.filter((m) => m.captures.length > 0);
  const pool = jumps.length > 0 ? jumps : moves;
  return pool[Math.floor(Math.random() * pool.length)]!;
}

/** Pure Connect Four rules — shared by Colyseus and the browser UI. */

export const CF_COLS = 7;
export const CF_ROWS = 6;

export type CfCell = 0 | 1 | 2;
export type CfBoard = CfCell[][]; // [row][col], row 0 is top

export function createEmptyBoard(): CfBoard {
  return Array.from({ length: CF_ROWS }, () => Array.from({ length: CF_COLS }, () => 0 as CfCell));
}

export function cloneBoard(board: CfBoard): CfBoard {
  return board.map((row) => row.slice() as CfCell[]);
}

/** Drop a disc for player 1 or 2. Returns null if the column is full. */
export function dropDisc(board: CfBoard, col: number, player: 1 | 2): CfBoard | null {
  if (col < 0 || col >= CF_COLS) return null;
  for (let row = CF_ROWS - 1; row >= 0; row -= 1) {
    if (board[row]![col] === 0) {
      const next = cloneBoard(board);
      next[row]![col] = player;
      return next;
    }
  }
  return null;
}

export function legalColumns(board: CfBoard): number[] {
  const cols: number[] = [];
  for (let c = 0; c < CF_COLS; c += 1) {
    if (board[0]![c] === 0) cols.push(c);
  }
  return cols;
}

export function checkWinner(board: CfBoard): 0 | 1 | 2 {
  const dirs: Array<[number, number]> = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ];
  for (let r = 0; r < CF_ROWS; r += 1) {
    for (let c = 0; c < CF_COLS; c += 1) {
      const cell = board[r]![c]!;
      if (cell === 0) continue;
      for (const [dr, dc] of dirs) {
        let n = 1;
        for (let i = 1; i < 4; i += 1) {
          const rr = r + dr * i;
          const cc = c + dc * i;
          if (rr < 0 || cc < 0 || rr >= CF_ROWS || cc >= CF_COLS) break;
          if (board[rr]![cc] !== cell) break;
          n += 1;
        }
        if (n >= 4) return cell;
      }
    }
  }
  return 0;
}

export function isDraw(board: CfBoard): boolean {
  return legalColumns(board).length === 0 && checkWinner(board) === 0;
}

/** Tiny AI: win if possible, block if needed, else prefer center columns. */
export function chooseAiColumn(board: CfBoard, player: 1 | 2, difficulty: "easy" | "medium" | "hard"): number {
  const legal = legalColumns(board);
  if (legal.length === 0) return 0;
  const opponent = (player === 1 ? 2 : 1) as 1 | 2;

  if (difficulty !== "easy") {
    for (const col of legal) {
      const next = dropDisc(board, col, player)!;
      if (checkWinner(next) === player) return col;
    }
    for (const col of legal) {
      const next = dropDisc(board, col, opponent)!;
      if (checkWinner(next) === opponent) return col;
    }
  }

  if (difficulty === "hard") {
    const order = [3, 2, 4, 1, 5, 0, 6].filter((c) => legal.includes(c));
    return order[0] ?? legal[0]!;
  }

  if (difficulty === "medium" && Math.random() < 0.55) {
    const order = [3, 2, 4, 1, 5, 0, 6].filter((c) => legal.includes(c));
    return order[0] ?? legal[0]!;
  }

  return legal[Math.floor(Math.random() * legal.length)]!;
}

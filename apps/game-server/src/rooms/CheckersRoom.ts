import { Room, type Client } from "@colyseus/core";
import { checkers, type GameTokenPayload } from "@arcadehub/shared";
import { verifyGameToken } from "../auth.js";
import { reportMatchResult } from "../internal-api.js";

type Seat = {
  sessionId: string;
  userId: string;
  displayName: string;
  ready: boolean;
  red: boolean;
};

export class CheckersRoom extends Room {
  maxClients = 2;
  private seats: Seat[] = [];
  private board = checkers.createCheckersBoard();
  private redTurn = true;
  private started = false;
  private finished = false;
  private code = "";

  async onAuth(_client: Client, options: { token?: string }) {
    if (!options?.token) throw new Error("missing token");
    const auth = await verifyGameToken(options.token);
    if (auth.gameSlug !== "checkers") throw new Error("wrong game token");
    return auth;
  }

  onCreate(options: { private?: boolean; code?: string }) {
    this.code = options?.code || Math.random().toString(36).slice(2, 8).toUpperCase();
    this.setMetadata({ game: "checkers", code: this.code, private: Boolean(options?.private) });

    this.onMessage("ready", (client: Client) => {
      const seat = this.seats.find((s) => s.sessionId === client.sessionId);
      if (!seat || this.started) return;
      seat.ready = true;
      this.sync();
      if (this.seats.length === 2 && this.seats.every((s) => s.ready)) {
        this.started = true;
        this.sync();
      }
    });

    this.onMessage("move", (client: Client, payload: checkers.ChMove) => {
      if (!this.started || this.finished) return;
      const seat = this.seats.find((s) => s.sessionId === client.sessionId);
      if (!seat || seat.red !== this.redTurn) return;
      const legal = checkers.listMoves(this.board, this.redTurn);
      const match = legal.find(
        (m) =>
          m.from[0] === payload.from?.[0] &&
          m.from[1] === payload.from?.[1] &&
          m.to[0] === payload.to?.[0] &&
          m.to[1] === payload.to?.[1],
      );
      if (!match) return;
      this.board = checkers.applyMove(this.board, match);
      const counts = checkers.countPieces(this.board);
      const nextMoves = checkers.listMoves(this.board, !this.redTurn);
      if (counts.red === 0 || counts.black === 0 || nextMoves.length === 0) {
        this.finished = true;
        const redWins =
          counts.black === 0 || (nextMoves.length === 0 && this.redTurn === false);
        // If no moves for the player about to move, the other wins.
        const winnerIsRed = nextMoves.length === 0 ? this.redTurn : counts.black === 0;
        this.sync({ winnerIsRed });
        void this.report(winnerIsRed);
        void redWins;
        return;
      }
      this.redTurn = !this.redTurn;
      this.sync();
    });

    this.onMessage("resign", (client: Client) => {
      if (!this.started || this.finished) return;
      const seat = this.seats.find((s) => s.sessionId === client.sessionId);
      if (!seat) return;
      this.finished = true;
      const winnerIsRed = !seat.red;
      this.sync({ winnerIsRed, resigned: seat.userId });
      void this.report(winnerIsRed);
    });
  }

  onJoin(client: Client, _options: unknown, auth: GameTokenPayload) {
    const existing = this.seats.find((s) => s.userId === auth.userId);
    if (existing) {
      existing.sessionId = client.sessionId;
      this.sync();
      return;
    }
    if (this.seats.length >= 2) throw new Error("room full");
    this.seats.push({
      sessionId: client.sessionId,
      userId: auth.userId,
      displayName: auth.displayName,
      ready: false,
      red: this.seats.length === 0,
    });
    this.sync();
  }

  async onLeave(client: Client) {
    try {
      await this.allowReconnection(client, 60);
    } catch {
      this.seats = this.seats.filter((s) => s.sessionId !== client.sessionId);
      this.sync();
    }
  }

  private sync(extra: Record<string, unknown> = {}) {
    this.broadcast("state", {
      code: this.code,
      board: this.board,
      redTurn: this.redTurn,
      started: this.started,
      finished: this.finished,
      seats: this.seats.map((s) => ({
        userId: s.userId,
        displayName: s.displayName,
        ready: s.ready,
        red: s.red,
      })),
      ...extra,
    });
  }

  private async report(winnerIsRed: boolean) {
    if (this.seats.length < 2) return;
    const red = this.seats.find((s) => s.red)!;
    const black = this.seats.find((s) => !s.red)!;
    await reportMatchResult({
      gameSlug: "checkers",
      roomId: this.roomId,
      players: [
        { userId: red.userId, outcome: winnerIsRed ? "win" : "loss" },
        { userId: black.userId, outcome: winnerIsRed ? "loss" : "win" },
      ],
    }).catch((error) => console.error(error));
  }
}

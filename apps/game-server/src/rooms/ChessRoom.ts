import { Room, type Client } from "@colyseus/core";
import { chess, type GameTokenPayload } from "@arcadehub/shared";
import { verifyGameToken } from "../auth.js";
import { reportMatchResult } from "../internal-api.js";

type Seat = {
  sessionId: string;
  userId: string;
  displayName: string;
  ready: boolean;
  white: boolean;
};

export class ChessRoom extends Room {
  maxClients = 2;
  private seats: Seat[] = [];
  private board = chess.createChessBoard();
  private whiteTurn = true;
  private started = false;
  private finished = false;
  private code = "";

  async onAuth(_client: Client, options: { token?: string }) {
    if (!options?.token) throw new Error("missing token");
    const auth = await verifyGameToken(options.token);
    if (auth.gameSlug !== "chess") throw new Error("wrong game token");
    return auth;
  }

  onCreate(options: { private?: boolean; code?: string }) {
    this.code = options?.code || Math.random().toString(36).slice(2, 8).toUpperCase();
    this.setMetadata({ game: "chess", code: this.code, private: Boolean(options?.private) });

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

    this.onMessage("move", (client: Client, payload: chess.ChessMove) => {
      if (!this.started || this.finished) return;
      const seat = this.seats.find((s) => s.sessionId === client.sessionId);
      if (!seat || seat.white !== this.whiteTurn) return;
      const legal = chess.listMoves(this.board, this.whiteTurn);
      const match = legal.find(
        (m) =>
          m.from[0] === payload.from?.[0] &&
          m.from[1] === payload.from?.[1] &&
          m.to[0] === payload.to?.[0] &&
          m.to[1] === payload.to?.[1],
      );
      if (!match) return;
      this.board = chess.applyMove(this.board, match);
      const next = chess.listMoves(this.board, !this.whiteTurn);
      const king = chess.findKing(this.board, !this.whiteTurn);
      if (!king || next.length === 0) {
        this.finished = true;
        const whiteWins = Boolean(king) ? this.whiteTurn : this.whiteTurn;
        // Side that just moved wins if opponent has no moves / no king.
        const winnerIsWhite = this.whiteTurn;
        this.sync({ winnerIsWhite });
        void this.report(winnerIsWhite);
        void whiteWins;
        return;
      }
      this.whiteTurn = !this.whiteTurn;
      this.sync();
    });

    this.onMessage("resign", (client: Client) => {
      if (!this.started || this.finished) return;
      const seat = this.seats.find((s) => s.sessionId === client.sessionId);
      if (!seat) return;
      this.finished = true;
      const winnerIsWhite = !seat.white;
      this.sync({ winnerIsWhite, resigned: seat.userId });
      void this.report(winnerIsWhite);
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
      white: this.seats.length === 0,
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
      whiteTurn: this.whiteTurn,
      started: this.started,
      finished: this.finished,
      seats: this.seats.map((s) => ({
        userId: s.userId,
        displayName: s.displayName,
        ready: s.ready,
        white: s.white,
      })),
      ...extra,
    });
  }

  private async report(winnerIsWhite: boolean) {
    if (this.seats.length < 2) return;
    const white = this.seats.find((s) => s.white)!;
    const black = this.seats.find((s) => !s.white)!;
    await reportMatchResult({
      gameSlug: "chess",
      roomId: this.roomId,
      players: [
        { userId: white.userId, outcome: winnerIsWhite ? "win" : "loss" },
        { userId: black.userId, outcome: winnerIsWhite ? "loss" : "win" },
      ],
    }).catch((error) => console.error(error));
  }
}

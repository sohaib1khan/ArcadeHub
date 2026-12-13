import { Room, type Client } from "@colyseus/core";
import {
  connectFour,
  type GameTokenPayload,
} from "@arcadehub/shared";
import { verifyGameToken } from "../auth.js";
import { reportMatchResult } from "../internal-api.js";

type Seat = {
  sessionId: string;
  userId: string;
  displayName: string;
  ready: boolean;
  seat: 1 | 2;
};

export class ConnectFourRoom extends Room {
  maxClients = 2;
  private seats: Seat[] = [];
  private board = connectFour.createEmptyBoard();
  private turn: 1 | 2 = 1;
  private started = false;
  private finished = false;
  private code = "";
  private chat: Array<{ displayName: string; body: string; createdAt: string }> = [];

  async onAuth(_client: Client, options: { token?: string }) {
    if (!options?.token) throw new Error("missing token");
    const auth = await verifyGameToken(options.token);
    if (auth.gameSlug !== "connect-four") throw new Error("wrong game token");
    return auth;
  }

  onCreate(options: { private?: boolean; code?: string }) {
    this.code = options?.code || Math.random().toString(36).slice(2, 8).toUpperCase();
    this.setMetadata({
      game: "connect-four",
      code: this.code,
      private: Boolean(options?.private),
    });
    this.autoDispose = true;

    this.onMessage("ready", (client: Client) => {
      const seat = this.seats.find((s) => s.sessionId === client.sessionId);
      if (!seat || this.started) return;
      seat.ready = true;
      this.sync();
      if (this.seats.length === 2 && this.seats.every((s) => s.ready)) {
        this.started = true;
        this.turn = 1;
        this.sync();
      }
    });

    this.onMessage("move", (client: Client, payload: { col?: number }) => {
      if (!this.started || this.finished) return;
      const seat = this.seats.find((s) => s.sessionId === client.sessionId);
      if (!seat || seat.seat !== this.turn) return;
      const col = Number(payload?.col);
      const next = connectFour.dropDisc(this.board, col, seat.seat);
      if (!next) return;
      this.board = next;
      const winner = connectFour.checkWinner(this.board);
      if (winner) {
        this.finished = true;
        this.sync({ winner });
        void this.report(winner);
        return;
      }
      if (connectFour.isDraw(this.board)) {
        this.finished = true;
        this.sync({ winner: 0, draw: true });
        void this.report(0);
        return;
      }
      this.turn = this.turn === 1 ? 2 : 1;
      this.sync();
    });

    this.onMessage("chat", (client: Client, payload: { body?: string }) => {
      const seat = this.seats.find((s) => s.sessionId === client.sessionId);
      if (!seat) return;
      const body = String(payload?.body ?? "").trim().slice(0, 500);
      if (!body) return;
      const msg = {
        displayName: seat.displayName,
        body,
        createdAt: new Date().toISOString(),
      };
      this.chat.push(msg);
      this.broadcast("room-chat", msg);
    });

    this.onMessage("resign", (client: Client) => {
      if (!this.started || this.finished) return;
      const seat = this.seats.find((s) => s.sessionId === client.sessionId);
      if (!seat) return;
      this.finished = true;
      const winner = seat.seat === 1 ? 2 : 1;
      this.sync({ winner, resigned: seat.userId });
      void this.report(winner as 1 | 2);
    });
  }

  onJoin(client: Client, _options: unknown, auth: GameTokenPayload) {
    if (this.seats.some((s) => s.userId === auth.userId)) {
      // Reconnect: reclaim seat.
      const seat = this.seats.find((s) => s.userId === auth.userId)!;
      seat.sessionId = client.sessionId;
      this.sync();
      return;
    }
    if (this.seats.length >= 2) throw new Error("room full");
    const seatNum = (this.seats.length === 0 ? 1 : 2) as 1 | 2;
    this.seats.push({
      sessionId: client.sessionId,
      userId: auth.userId,
      displayName: auth.displayName,
      ready: false,
      seat: seatNum,
    });
    this.sync();
  }

  async onLeave(client: Client) {
    const seat = this.seats.find((s) => s.sessionId === client.sessionId);
    if (!seat) return;
    try {
      await this.allowReconnection(client, 60);
      // Reconnected — sessionId updated in onJoin.
    } catch {
      // Timed out — drop seat if match never finished.
      if (!this.finished) {
        this.seats = this.seats.filter((s) => s.sessionId !== client.sessionId);
        if (this.started && this.seats.length === 1) {
          this.finished = true;
          const winner = this.seats[0]!.seat;
          this.sync({ winner, forfeit: true });
          void this.report(winner);
        } else {
          this.sync();
        }
      }
    }
  }

  private sync(extra: Record<string, unknown> = {}) {
    this.broadcast("state", {
      code: this.code,
      board: this.board,
      turn: this.turn,
      started: this.started,
      finished: this.finished,
      seats: this.seats.map((s) => ({
        userId: s.userId,
        displayName: s.displayName,
        ready: s.ready,
        seat: s.seat,
      })),
      chat: this.chat.slice(-40),
      ...extra,
    });
  }

  private async report(winner: 0 | 1 | 2) {
    if (this.seats.length < 2) return;
    const [a, b] = this.seats;
    const players =
      winner === 0
        ? [
            { userId: a!.userId, outcome: "draw" as const },
            { userId: b!.userId, outcome: "draw" as const },
          ]
        : [
            {
              userId: a!.userId,
              outcome: (a!.seat === winner ? "win" : "loss") as "win" | "loss",
            },
            {
              userId: b!.userId,
              outcome: (b!.seat === winner ? "win" : "loss") as "win" | "loss",
            },
          ];
    try {
      await reportMatchResult({
        gameSlug: "connect-four",
        roomId: this.roomId,
        players,
        result: { winner },
      });
    } catch (error) {
      console.error("reportMatchResult failed", error);
    }
  }
}

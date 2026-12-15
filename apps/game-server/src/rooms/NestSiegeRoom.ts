import { Room, type Client } from "@colyseus/core";
import { type GameTokenPayload } from "@arcadehub/shared";
import { verifyGameToken } from "../auth.js";
import { reportMatchResult } from "../internal-api.js";

type Seat = {
  sessionId: string;
  userId: string;
  displayName: string;
  ready: boolean;
  seat: 1 | 2;
};

type SnapshotBlock = {
  x: number;
  y: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  kind: string;
  alive: boolean;
  vx?: number;
  vy?: number;
};

type SnapshotGrub = {
  x: number;
  y: number;
  r: number;
  alive: boolean;
  hurt?: number;
  vx?: number;
  vy?: number;
};

/**
 * Turn-based Nest Siege duel: players alternate slingshot shots on a shared fort.
 * The active shooter simulates physics and posts an endShot snapshot; peers apply it.
 */
export class NestSiegeRoom extends Room {
  maxClients = 2;
  private seats: Seat[] = [];
  private turn: 1 | 2 = 1;
  private started = false;
  private finished = false;
  private code = "";
  private stage = 1;
  private scores: Record<1 | 2, number> = { 1: 0, 2: 0 };
  private flock: string[] = [];
  private birdKind: string | null = null;
  private phase: "lobby" | "aim" | "fly" | "settle" | "result" = "lobby";
  private blocks: SnapshotBlock[] = [];
  private grubs: SnapshotGrub[] = [];
  private winner: 0 | 1 | 2 = 0;
  private chat: Array<{ displayName: string; body: string; createdAt: string }> = [];

  async onAuth(_client: Client, options: { token?: string }) {
    if (!options?.token) throw new Error("missing token");
    const auth = await verifyGameToken(options.token);
    if (auth.gameSlug !== "nest-siege") throw new Error("wrong game token");
    return auth;
  }

  onCreate(options: { private?: boolean; code?: string }) {
    this.code = options?.code || Math.random().toString(36).slice(2, 8).toUpperCase();
    this.setMetadata({
      game: "nest-siege",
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
        this.phase = "aim";
        this.stage = 1;
        this.scores = { 1: 0, 2: 0 };
        this.winner = 0;
        this.finished = false;
        this.flock = [];
        this.birdKind = null;
        this.blocks = [];
        this.grubs = [];
        this.sync({ bootStage: 1 });
      }
    });

    this.onMessage("stage-loaded", (client: Client, payload: {
      flock?: string[];
      birdKind?: string | null;
      blocks?: SnapshotBlock[];
      grubs?: SnapshotGrub[];
      stage?: number;
    }) => {
      if (!this.started || this.finished) return;
      const seat = this.seats.find((s) => s.sessionId === client.sessionId);
      // Seat 1 hosts the stage template so both clients share the same layout.
      if (!seat || seat.seat !== 1) return;
      this.stage = Number(payload?.stage) || this.stage;
      this.flock = Array.isArray(payload?.flock) ? payload.flock.map(String).slice(0, 12) : this.flock;
      this.birdKind = payload?.birdKind == null ? null : String(payload.birdKind);
      this.blocks = Array.isArray(payload?.blocks) ? payload.blocks.slice(0, 80) : this.blocks;
      this.grubs = Array.isArray(payload?.grubs) ? payload.grubs.slice(0, 20) : this.grubs;
      this.phase = "aim";
      this.sync();
    });

    this.onMessage("shoot", (client: Client, payload: { px?: number; py?: number }) => {
      if (!this.started || this.finished || this.phase !== "aim") return;
      const seat = this.seats.find((s) => s.sessionId === client.sessionId);
      if (!seat || seat.seat !== this.turn) return;
      const px = Number(payload?.px);
      const py = Number(payload?.py);
      if (!Number.isFinite(px) || !Number.isFinite(py)) return;
      this.phase = "fly";
      this.broadcast("shot", { seat: seat.seat, px, py, birdKind: this.birdKind });
      this.sync();
    });

    this.onMessage("special", (client: Client) => {
      if (!this.started || this.finished || this.phase !== "fly") return;
      const seat = this.seats.find((s) => s.sessionId === client.sessionId);
      if (!seat || seat.seat !== this.turn) return;
      this.broadcast("special", { seat: seat.seat }, { except: client });
    });

    this.onMessage(
      "endShot",
      (
        client: Client,
        payload: {
          score?: number;
          flock?: string[];
          birdKind?: string | null;
          blocks?: SnapshotBlock[];
          grubs?: SnapshotGrub[];
          cleared?: boolean;
          failed?: boolean;
        },
      ) => {
        if (!this.started || this.finished) return;
        const seat = this.seats.find((s) => s.sessionId === client.sessionId);
        if (!seat || seat.seat !== this.turn) return;

        const score = Math.max(0, Math.min(500000, Math.floor(Number(payload?.score) || 0)));
        this.scores[seat.seat] = score;
        this.flock = Array.isArray(payload?.flock) ? payload.flock.map(String).slice(0, 12) : this.flock;
        this.birdKind = payload?.birdKind == null ? null : String(payload.birdKind);
        this.blocks = Array.isArray(payload?.blocks) ? payload.blocks.slice(0, 80) : this.blocks;
        this.grubs = Array.isArray(payload?.grubs) ? payload.grubs.slice(0, 20) : this.grubs;

        const cleared = Boolean(payload?.cleared);
        const failed = Boolean(payload?.failed);

        if (cleared || failed) {
          this.finished = true;
          this.phase = "result";
          if (this.scores[1] === this.scores[2]) this.winner = 0;
          else this.winner = this.scores[1] > this.scores[2] ? 1 : 2;
          if (cleared) {
            // Clearing bonus already in score; still prefer clearer on exact tie.
            if (this.scores[1] === this.scores[2]) this.winner = seat.seat;
          }
          this.sync({ cleared, failed, winner: this.winner });
          void this.report(this.winner);
          return;
        }

        this.turn = this.turn === 1 ? 2 : 1;
        this.phase = "aim";
        this.sync();
      },
    );

    this.onMessage("chat", (client: Client, payload: { body?: string }) => {
      const seat = this.seats.find((s) => s.sessionId === client.sessionId);
      if (!seat) return;
      const body = String(payload?.body ?? "").trim().slice(0, 200);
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
      this.phase = "result";
      this.winner = seat.seat === 1 ? 2 : 1;
      this.sync({ winner: this.winner, resigned: seat.userId });
      void this.report(this.winner);
    });
  }

  onJoin(client: Client, _options: unknown, auth: GameTokenPayload) {
    if (this.seats.some((s) => s.userId === auth.userId)) {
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
    } catch {
      if (!this.finished) {
        this.seats = this.seats.filter((s) => s.sessionId !== client.sessionId);
        if (this.started && this.seats.length === 1) {
          this.finished = true;
          this.phase = "result";
          this.winner = this.seats[0]!.seat;
          this.sync({ winner: this.winner, forfeit: true });
          void this.report(this.winner);
        } else {
          this.sync();
        }
      }
    }
  }

  private sync(extra: Record<string, unknown> = {}) {
    this.broadcast("state", {
      code: this.code,
      turn: this.turn,
      started: this.started,
      finished: this.finished,
      phase: this.phase,
      stage: this.stage,
      scores: this.scores,
      flock: this.flock,
      birdKind: this.birdKind,
      blocks: this.blocks,
      grubs: this.grubs,
      winner: this.winner,
      seats: this.seats.map((s) => ({
        userId: s.userId,
        displayName: s.displayName,
        ready: s.ready,
        seat: s.seat,
      })),
      chat: this.chat.slice(-30),
      ...extra,
    });
  }

  private async report(winner: 0 | 1 | 2) {
    if (this.seats.length < 2) return;
    const [a, b] = this.seats;
    const players =
      winner === 0
        ? [
            { userId: a!.userId, outcome: "draw" as const, score: this.scores[a!.seat] },
            { userId: b!.userId, outcome: "draw" as const, score: this.scores[b!.seat] },
          ]
        : [
            {
              userId: a!.userId,
              outcome: (a!.seat === winner ? "win" : "loss") as "win" | "loss",
              score: this.scores[a!.seat],
            },
            {
              userId: b!.userId,
              outcome: (b!.seat === winner ? "win" : "loss") as "win" | "loss",
              score: this.scores[b!.seat],
            },
          ];
    try {
      await reportMatchResult({
        gameSlug: "nest-siege",
        roomId: this.roomId,
        players,
        result: { winner, scores: this.scores, stage: this.stage },
      });
    } catch (error) {
      console.error("reportMatchResult failed", error);
    }
  }
}

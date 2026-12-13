import { Room, type Client } from "@colyseus/core";
import {
  neonBrawl,
  type FighterId,
  type GameTokenPayload,
  type NbInput,
} from "@arcadehub/shared";
import { verifyGameToken } from "../auth.js";
import { reportMatchResult } from "../internal-api.js";

type Seat = {
  sessionId: string;
  userId: string;
  displayName: string;
  ready: boolean;
  seat: 0 | 1;
  fighterId: FighterId;
};

/**
 * Server-authoritative Neon Brawl at 60 Hz with a short input delay buffer.
 */
export class NeonBrawlRoom extends Room {
  maxClients = 2;
  private seats: Seat[] = [];
  private code = "";
  private match = neonBrawl.createMatch();
  private started = false;
  private finished = false;
  private reported = false;
  /** Per-seat delayed inputs: index = seat, queue of frames. */
  private buffers: [NbInput[], NbInput[]] = [[], []];
  private latest: [NbInput, NbInput] = [neonBrawl.emptyInput(), neonBrawl.emptyInput()];
  private interval: ReturnType<typeof setInterval> | null = null;

  async onAuth(_client: Client, options: { token?: string }) {
    if (!options?.token) throw new Error("missing token");
    const auth = await verifyGameToken(options.token);
    if (auth.gameSlug !== "neon-brawl") throw new Error("wrong game token");
    return auth;
  }

  onCreate(options: { private?: boolean; code?: string }) {
    this.code = options?.code || Math.random().toString(36).slice(2, 8).toUpperCase();
    this.setMetadata({
      game: "neon-brawl",
      code: this.code,
      private: Boolean(options?.private),
    });
    this.autoDispose = true;

    this.onMessage("ready", (client: Client, payload: { fighterId?: string }) => {
      const seat = this.seats.find((s) => s.sessionId === client.sessionId);
      if (!seat || this.started) return;
      const id = payload?.fighterId;
      if (id && (neonBrawl.FIGHTER_IDS as readonly string[]).includes(id)) {
        seat.fighterId = id as FighterId;
      }
      seat.ready = true;
      this.syncLobby();
      if (this.seats.length === 2 && this.seats.every((s) => s.ready)) {
        this.beginMatch();
      }
    });

    this.onMessage("input", (client: Client, payload: Partial<NbInput>) => {
      const seat = this.seats.find((s) => s.sessionId === client.sessionId);
      if (!seat || !this.started || this.finished) return;
      this.latest[seat.seat] = {
        left: Boolean(payload?.left),
        right: Boolean(payload?.right),
        up: Boolean(payload?.up),
        down: Boolean(payload?.down),
        light: Boolean(payload?.light),
        heavy: Boolean(payload?.heavy),
        block: Boolean(payload?.block),
        special: Boolean(payload?.special),
      };
    });

    this.onMessage("rematch", (client: Client) => {
      const seat = this.seats.find((s) => s.sessionId === client.sessionId);
      if (!seat || !this.finished) return;
      seat.ready = true;
      if (this.seats.length === 2 && this.seats.every((s) => s.ready)) {
        this.seats.forEach((s) => {
          s.ready = false;
        });
        this.beginMatch();
      } else {
        this.syncLobby();
      }
    });
  }

  onJoin(client: Client, _options: unknown, auth: GameTokenPayload) {
    const existing = this.seats.find((s) => s.userId === auth.userId);
    if (existing) {
      existing.sessionId = client.sessionId;
      this.syncLobby();
      if (this.started) this.broadcastState();
      return;
    }
    if (this.seats.length >= 2) throw new Error("room full");
    const seatNum = (this.seats.length === 0 ? 0 : 1) as 0 | 1;
    this.seats.push({
      sessionId: client.sessionId,
      userId: auth.userId,
      displayName: auth.displayName,
      ready: false,
      seat: seatNum,
      fighterId: seatNum === 0 ? "volt" : "ember",
    });
    this.syncLobby();
  }

  async onLeave(client: Client) {
    try {
      await this.allowReconnection(client, 60);
    } catch {
      this.seats = this.seats.filter((s) => s.sessionId !== client.sessionId);
      if (this.started && !this.finished && this.seats.length === 1) {
        this.finished = true;
        this.stopLoop();
        const winnerSeat = this.seats[0]!.seat;
        void this.report(winnerSeat);
        this.broadcast("state", {
          ...neonBrawl.publicSnapshot(this.match),
          code: this.code,
          finished: true,
          forfeit: true,
          winnerSeat,
          seats: this.seatView(),
        });
      } else {
        this.syncLobby();
      }
    }
  }

  onDispose() {
    this.stopLoop();
  }

  private beginMatch() {
    this.started = true;
    this.finished = false;
    this.reported = false;
    const ids: [FighterId, FighterId] = [
      this.seats.find((s) => s.seat === 0)?.fighterId ?? "volt",
      this.seats.find((s) => s.seat === 1)?.fighterId ?? "ember",
    ];
    this.match = neonBrawl.createMatch(ids);
    this.buffers = [[], []];
    this.latest = [neonBrawl.emptyInput(), neonBrawl.emptyInput()];
    // Prefill delay buffer with neutrals.
    for (let i = 0; i < neonBrawl.INPUT_DELAY_FRAMES; i += 1) {
      this.buffers[0].push(neonBrawl.emptyInput());
      this.buffers[1].push(neonBrawl.emptyInput());
    }
    this.stopLoop();
    this.interval = setInterval(() => this.tick(), 1000 / neonBrawl.TICK_HZ);
    this.broadcastState();
  }

  private tick() {
    if (!this.started || this.finished) return;
    this.buffers[0].push({ ...this.latest[0] });
    this.buffers[1].push({ ...this.latest[1] });
    const i0 = this.buffers[0].shift() ?? neonBrawl.emptyInput();
    const i1 = this.buffers[1].shift() ?? neonBrawl.emptyInput();
    this.match = neonBrawl.stepMatch(this.match, [i0, i1]);

    if (this.match.phase === "match_end" && !this.reported) {
      this.finished = true;
      this.reported = true;
      this.stopLoop();
      const winnerSeat =
        this.match.roundWins[0] > this.match.roundWins[1] ? 0 : 1;
      void this.report(winnerSeat as 0 | 1);
    }

    this.broadcastState();
  }

  private stopLoop() {
    if (this.interval) {
      clearInterval(this.interval);
      this.interval = null;
    }
  }

  private seatView() {
    return this.seats.map((s) => ({
      userId: s.userId,
      displayName: s.displayName,
      ready: s.ready,
      seat: s.seat,
      fighterId: s.fighterId,
    }));
  }

  private syncLobby() {
    this.broadcast("lobby", {
      code: this.code,
      started: this.started,
      finished: this.finished,
      seats: this.seatView(),
    });
  }

  private broadcastState() {
    this.broadcast("state", {
      ...neonBrawl.publicSnapshot(this.match),
      code: this.code,
      started: this.started,
      finished: this.finished,
      seats: this.seatView(),
    });
  }

  private async report(winnerSeat: 0 | 1) {
    if (this.seats.length < 2) return;
    const a = this.seats.find((s) => s.seat === 0)!;
    const b = this.seats.find((s) => s.seat === 1)!;
    await reportMatchResult({
      gameSlug: "neon-brawl",
      roomId: this.roomId,
      players: [
        { userId: a.userId, outcome: winnerSeat === 0 ? "win" : "loss" },
        { userId: b.userId, outcome: winnerSeat === 1 ? "win" : "loss" },
      ],
      result: { roundWins: this.match.roundWins },
    }).catch((error) => console.error(error));
  }
}

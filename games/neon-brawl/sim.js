/* Offline mirror of packages/shared/src/fighter/neon-brawl.ts — keep behavior in sync. */
(function (global) {
  const TICK_HZ = 60;
  const INPUT_DELAY_FRAMES = 3;
  const ROUND_SECONDS = 60;
  const BEST_OF = 3;
  const MAX_HP = 100;
  const ARENA_W = 960;
  const GROUND_Y = 420;
  const FIGHTER_W = 48;
  const FIGHTER_H = 96;
  const FIGHTER_IDS = ["volt", "ember", "frost", "pulse"];
  const FIGHTER_META = {
    volt: { name: "Razor", color: "#22e4ff", specialName: "Thunder Kill", title: "Voltage Assassin" },
    ember: { name: "Blaze", color: "#ff4d2e", specialName: "Hell Upper", title: "Inferno Brawler" },
    frost: { name: "Cryo", color: "#9ad7ff", specialName: "Deep Freeze", title: "Arctic Executioner" },
    pulse: { name: "Spectre", color: "#c77dff", specialName: "Soul Shock", title: "Void Striker" },
  };

  function emptyInput() {
    return { left: false, right: false, up: false, down: false, light: false, heavy: false, block: false, special: false };
  }

  function makeFighter(id, x, facing) {
    return {
      id, x, y: GROUND_Y, vx: 0, vy: 0, facing, hp: MAX_HP, stun: 0,
      attackFrames: 0, attackKind: null, attackHit: false, blocking: false, crouching: false, grounded: true, specialCd: 0,
    };
  }

  function createMatch(ids) {
    ids = ids || ["volt", "ember"];
    return {
      tick: 0, round: 1, roundWins: [0, 0], timerFrames: ROUND_SECONDS * TICK_HZ,
      phase: "countdown", phaseTimer: TICK_HZ * 2,
      fighters: [makeFighter(ids[0], 220, 1), makeFighter(ids[1], 740, -1)],
      lastHitFlash: 0,
    };
  }

  function resetRound(state) {
    const ids = [state.fighters[0].id, state.fighters[1].id];
    state.fighters = [makeFighter(ids[0], 220, 1), makeFighter(ids[1], 740, -1)];
    state.timerFrames = ROUND_SECONDS * TICK_HZ;
    state.phase = "countdown";
    state.phaseTimer = TICK_HZ * 2;
    state.lastHitFlash = 0;
  }

  function totalAttackFrames(kind) {
    if (kind === "light") return 14;
    if (kind === "heavy") return 24;
    return 22;
  }

  function attackBox(f) {
    if (!f.attackKind || f.attackFrames <= 0) return null;
    const activeStart = f.attackKind === "light" ? 4 : f.attackKind === "heavy" ? 8 : 6;
    const activeEnd = f.attackKind === "light" ? 8 : f.attackKind === "heavy" ? 14 : 12;
    const elapsed = totalAttackFrames(f.attackKind) - f.attackFrames;
    if (elapsed < activeStart || elapsed > activeEnd || f.attackHit) return null;
    const reach = f.attackKind === "light" ? 56 : f.attackKind === "heavy" ? 64 : f.id === "pulse" ? 90 : 72;
    const h = f.attackKind === "heavy" || f.crouching ? 40 : 36;
    const yOff = f.crouching ? -30 : f.attackKind === "special" && f.id === "ember" ? -70 : -50;
    const dmg = f.attackKind === "light" ? 8 : f.attackKind === "heavy" ? 16 : 20;
    const x = f.facing === 1 ? f.x + FIGHTER_W / 2 : f.x - FIGHTER_W / 2 - reach;
    return { x, y: f.y + yOff, w: reach, h, dmg };
  }

  function bodyBox(f) {
    const h = f.crouching ? FIGHTER_H * 0.55 : FIGHTER_H;
    return { x: f.x - FIGHTER_W / 2, y: f.y - h, w: FIGHTER_W, h };
  }

  function overlaps(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  function startAttack(f, kind) {
    if (f.stun > 0 || f.attackFrames > 0) return;
    if (kind === "special" && f.specialCd > 0) return;
    f.attackKind = kind;
    f.attackFrames = totalAttackFrames(kind);
    f.attackHit = false;
    f.blocking = false;
    if (kind === "special") {
      f.specialCd = TICK_HZ * 4;
      if (f.id === "volt") f.vx = f.facing * 14;
      if (f.id === "frost") f.vx = f.facing * 10;
      if (f.id === "ember" && f.grounded) { f.vy = -14; f.grounded = false; }
    }
  }

  function applyInput(f, input, other) {
    if (f.specialCd > 0) f.specialCd -= 1;
    if (f.stun > 0) { f.stun -= 1; f.blocking = false; f.vx *= 0.8; return; }
    if (f.attackFrames > 0) {
      f.attackFrames -= 1;
      if (f.attackFrames <= 0) { f.attackKind = null; f.attackHit = false; }
      f.vx *= 0.85;
      return;
    }
    f.blocking = input.block && f.grounded;
    f.crouching = input.down && f.grounded && !f.blocking;
    if (f.blocking || f.crouching) f.vx = 0;
    else {
      const speed = 5.2;
      if (input.left) f.vx = -speed;
      else if (input.right) f.vx = speed;
      else f.vx *= 0.7;
      if (input.up && f.grounded) { f.vy = -13.5; f.grounded = false; }
    }
    if (!f.blocking && !f.crouching) {
      if (input.special) startAttack(f, "special");
      else if (input.heavy) startAttack(f, "heavy");
      else if (input.light) startAttack(f, "light");
    }
    if (other.x !== f.x) f.facing = other.x > f.x ? 1 : -1;
  }

  function integrate(f) {
    f.x += f.vx; f.y += f.vy;
    if (!f.grounded) f.vy += 0.75;
    if (f.y >= GROUND_Y) { f.y = GROUND_Y; f.vy = 0; f.grounded = true; }
    const minX = FIGHTER_W / 2 + 20, maxX = ARENA_W - FIGHTER_W / 2 - 20;
    if (f.x < minX) f.x = minX;
    if (f.x > maxX) f.x = maxX;
  }

  function resolveHits(state) {
    const a = state.fighters[0], b = state.fighters[1];
    [[a, b], [b, a]].forEach(function (pair) {
      const attacker = pair[0], defender = pair[1];
      const box = attackBox(attacker);
      if (!box) return;
      if (!overlaps(box, bodyBox(defender))) return;
      attacker.attackHit = true;
      if (defender.blocking && defender.facing !== attacker.facing) {
        defender.hp = Math.max(0, defender.hp - Math.floor(box.dmg * 0.25));
        defender.stun = 6;
        defender.vx = attacker.facing * 2;
      } else {
        defender.hp = Math.max(0, defender.hp - box.dmg);
        defender.stun = box.dmg > 12 ? 14 : 10;
        defender.vx = attacker.facing * (box.dmg > 12 ? 7 : 4);
        defender.attackFrames = 0;
        defender.attackKind = null;
        state.lastHitFlash = 8;
      }
    });
  }

  function endRound(state, winnerIndex) {
    if (winnerIndex !== null) state.roundWins[winnerIndex] += 1;
    else if (state.fighters[0].hp > state.fighters[1].hp) state.roundWins[0] += 1;
    else if (state.fighters[1].hp > state.fighters[0].hp) state.roundWins[1] += 1;
    const need = Math.ceil(BEST_OF / 2);
    if (state.roundWins[0] >= need || state.roundWins[1] >= need) {
      state.phase = "match_end";
      state.phaseTimer = TICK_HZ * 4;
    } else {
      state.phase = "round_end";
      state.phaseTimer = TICK_HZ * 2;
    }
  }

  function stepMatch(state, inputs) {
    const next = {
      tick: state.tick, round: state.round,
      roundWins: [state.roundWins[0], state.roundWins[1]],
      timerFrames: state.timerFrames, phase: state.phase, phaseTimer: state.phaseTimer,
      fighters: [Object.assign({}, state.fighters[0]), Object.assign({}, state.fighters[1])],
      lastHitFlash: state.lastHitFlash,
    };
    next.tick += 1;
    if (next.lastHitFlash > 0) next.lastHitFlash -= 1;
    if (next.phase === "countdown" || next.phase === "round_end" || next.phase === "match_end") {
      next.phaseTimer -= 1;
      if (next.phaseTimer <= 0) {
        if (next.phase === "countdown") next.phase = "fight";
        else if (next.phase === "round_end") { next.round += 1; resetRound(next); }
      }
      return next;
    }
    applyInput(next.fighters[0], inputs[0], next.fighters[1]);
    applyInput(next.fighters[1], inputs[1], next.fighters[0]);
    integrate(next.fighters[0]);
    integrate(next.fighters[1]);
    const gap = Math.abs(next.fighters[0].x - next.fighters[1].x);
    if (gap < FIGHTER_W) {
      const mid = (next.fighters[0].x + next.fighters[1].x) / 2;
      next.fighters[0].x = mid - FIGHTER_W / 2;
      next.fighters[1].x = mid + FIGHTER_W / 2;
    }
    resolveHits(next);
    next.timerFrames -= 1;
    if (next.fighters[0].hp <= 0) endRound(next, 1);
    else if (next.fighters[1].hp <= 0) endRound(next, 0);
    else if (next.timerFrames <= 0) endRound(next, null);
    return next;
  }

  function chooseCpuInput(self, foe, difficulty) {
    const input = emptyInput();
    const dist = foe.x - self.x;
    const abs = Math.abs(dist);
    const aggression = difficulty === "easy" ? 0.35 : difficulty === "medium" ? 0.55 : 0.8;
    const blockChance = difficulty === "easy" ? 0.1 : difficulty === "medium" ? 0.25 : 0.4;
    if (foe.attackFrames > 0 && abs < 90 && Math.random() < blockChance) { input.block = true; return input; }
    if (abs > 70) { if (dist > 0) input.right = true; else input.left = true; }
    else if (abs < 40 && Math.random() < 0.3) { if (dist > 0) input.left = true; else input.right = true; }
    if (self.grounded && Math.random() < 0.02) input.up = true;
    if (abs < 85 && Math.random() < aggression) {
      const r = Math.random();
      if (r < 0.15 && self.specialCd <= 0) input.special = true;
      else if (r < 0.45) input.heavy = true;
      else input.light = true;
    }
    return input;
  }

  global.NeonSim = {
    TICK_HZ, INPUT_DELAY_FRAMES, ROUND_SECONDS, BEST_OF, MAX_HP, ARENA_W, GROUND_Y, FIGHTER_W, FIGHTER_H,
    FIGHTER_IDS, FIGHTER_META, emptyInput, createMatch, stepMatch, chooseCpuInput, attackBox, bodyBox,
  };
})(typeof window !== "undefined" ? window : globalThis);

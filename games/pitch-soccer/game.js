/* global ArcadeSDK */
(function () {
  const canvas = document.getElementById("board");
  const ctx = canvas.getContext("2d");
  const hud = document.getElementById("hud");
  const roundHud = document.getElementById("roundHud");
  const status = document.getElementById("status");
  const banner = document.getElementById("banner");
  const newBtn = document.getElementById("newBtn");
  const exitBtn = document.getElementById("exitBtn");
  const modeBtn = document.getElementById("modeBtn");
  const kickBtn = document.getElementById("kickBtn");
  const boostBtn = document.getElementById("boostBtn");
  const touchPad = document.getElementById("touchPad");
  const stick = document.getElementById("stick");
  const modeSel = document.getElementById("modeSel");
  const seriesSel = document.getElementById("seriesSel");
  const goalsSel = document.getElementById("goalsSel");
  const clockSel = document.getElementById("clockSel");
  const team1Input = document.getElementById("team1Input");
  const team2Input = document.getElementById("team2Input");
  const randomTeamsBtn = document.getElementById("randomTeamsBtn");
  const applyOptsBtn = document.getElementById("applyOptsBtn");
  const optionsEl = document.getElementById("options");

  let arcade = null;
  const W = canvas.width;
  const H = canvas.height;
  let GOAL_W = 190;
  const PAD = 16;

  const ROUND_RULES = [
    { id: "classic", name: "Classic clash", blurb: "Standard rules — play it clean." },
    { id: "turbo", name: "Turbo turf", blurb: "Everyone moves faster!" },
    { id: "power", name: "Power surge", blurb: "Boost recharges twice as fast." },
    { id: "golden", name: "Golden goal", blurb: "First goal wins the round." },
    { id: "needle", name: "Needle goals", blurb: "Goals shrink — aim true!" },
    { id: "party", name: "Party kicks", blurb: "SUPER kicks cost less boost." },
  ];

  const FUNNY_TEAMS = [
    "Butter Kickers",
    "Goal Diggers",
    "Banana Boots FC",
    "Sticky Socks Utd",
    "Chaos Capybaras",
    "Net Ninjas",
    "Waffle Wanderers",
    "Turbo Tacos",
    "Pixel Penguins",
    "Dummy Runners",
    "Bench Warmers XL",
    "Offside Owls",
    "Lobster Lobbers",
    "Soggy Cleats",
    "Moonshot Magpies",
    "Fizz FC",
    "Couch Potatoes SC",
    "Yeet United",
    "Snack Attackers",
    "Giggle Guardians",
    "Slippery Eels",
    "Hot Dog Heroes",
    "Pigeon FC",
    "No Cap FC",
    "Rizz Rangers",
    "Bonus Balloons",
    "Clutch Chickens",
    "Drama Llamas",
    "Vibe Checkers",
    "Lag Legends",
  ];

  const CHEERS = [
    "The crowd goes mild!",
    "Somebody call the highlight reel!",
    "What a circus on the pitch!",
    "Cleats were CLEATED.",
    "That one's going on the fridge.",
    "Commentator loses his wig!",
  ];

  /** @type {"ai"|"local"} */
  let mode = "ai";
  let seriesBestOf = 3;
  let goalsToWinRound = 2;
  let matchSec = 60;
  let team1 = "Blue Blasters";
  let team2 = "Red Rockets";

  const hash = new URLSearchParams(location.hash.replace(/^#/, ""));
  if (hash.get("mode") === "local" || hash.get("mode") === "2p") mode = "local";

  function makePlayer(partial) {
    return {
      x: W / 2,
      y: H / 2,
      r: 17,
      speed: 4.6,
      facing: -Math.PI / 2,
      kickT: 0,
      vx: 0,
      vy: 0,
      boost: 100,
      boosting: false,
      boostFlash: 0,
      name: "Ace",
      kit: "blue",
      num: 10,
      hair: "#5d4037",
      ...partial,
    };
  }

  const p1 = makePlayer({
    y: H * 0.72,
    facing: -Math.PI / 2,
    speed: 4.9,
    r: 18,
    name: "Ace",
    kit: "blue",
    num: 10,
    hair: "#5d4037",
  });
  const p2 = makePlayer({
    y: H * 0.4,
    facing: Math.PI / 2,
    speed: 4.7,
    r: 17,
    name: "Blitz",
    kit: "red",
    num: 4,
    hair: "#1a1a1a",
  });
  const keeperTop = makePlayer({
    y: 48,
    facing: Math.PI / 2,
    speed: 3.4,
    r: 16,
    name: "Wall",
    kit: "keeper",
    num: 1,
    hair: "#4e342e",
  });
  const keeperBot = makePlayer({
    y: H - 48,
    facing: -Math.PI / 2,
    speed: 3.4,
    r: 16,
    name: "Gate",
    kit: "keeper",
    num: 1,
    hair: "#4e342e",
  });

  const ball = { x: W / 2, y: H / 2, vx: 0, vy: 0, r: 11, spin: 0, trail: [] };

  let scoreP1 = 0;
  let scoreP2 = 0;
  let roundsP1 = 0;
  let roundsP2 = 0;
  let roundNum = 1;
  let timeLeft = matchSec;
  let over = false;
  let betweenRounds = false;
  let submitted = false;
  let roundRule = ROUND_RULES[0];
  let roundTimer = null;
  let turboMul = 1;
  let goalsThisRound = goalsToWinRound;
  const keys = Object.create(null);
  const joy = { active: false, dx: 0, dy: 0 };
  let pauseGoal = 0;
  let aiKickCd = 0;
  let shake = 0;
  let shakeX = 0;
  let shakeY = 0;
  let time = 0;
  let bannerT = 0;
  /** @type {{x:number,y:number,vx:number,vy:number,life:number,hue:number,size?:number}[]} */
  const sparks = [];
  /** @type {{x:number,y:number,r:number,life:number,max:number,color:string}[]} */
  const rings = [];
  /** @type {{x:number,y:number,vx:number,vy:number,life:number,text:string}[]} */
  const floaters = [];
  let powerKick = null;

  function roundsToWin() {
    return Math.ceil(seriesBestOf / 2);
  }

  function formatTime(t) {
    const m = Math.floor(t / 60);
    const s = Math.floor(t % 60);
    return `${m}:${s < 10 ? "0" : ""}${s}`;
  }

  function showBanner(title, sub, seconds) {
    if (!banner) return;
    banner.hidden = false;
    banner.innerHTML = `<strong>${title}</strong><span>${sub}</span>`;
    bannerT = seconds || 2.2;
  }

  function hideBanner() {
    if (!banner) return;
    banner.hidden = true;
    bannerT = 0;
  }

  function updateHud() {
    const series =
      seriesBestOf === 1
        ? `Rnd ${roundNum}`
        : `Rnd ${roundNum}/${seriesBestOf} · Series ${roundsP1}–${roundsP2}`;
    if (roundHud) {
      roundHud.textContent = `${series} · ${roundRule.name} · First to ${goalsThisRound}`;
    }
    hud.textContent = `${team1} ${scoreP1} — ${scoreP2} ${team2} · ${formatTime(timeLeft)} · BOOST ${Math.floor(p1.boost)}%${
      mode === "local" ? ` · P2 ${Math.floor(p2.boost)}%` : ""
    }`;
  }

  function modeLabel() {
    return mode === "local" ? `Pitch Soccer · ${team1} vs ${team2}` : `Pitch Soccer · ${team1} vs ${team2}`;
  }

  function modeButtonText() {
    return mode === "local" ? "Mode: Local 2P" : "Mode: VS AI";
  }

  function syncModeUi() {
    if (modeBtn) modeBtn.textContent = modeButtonText();
    if (modeSel) modeSel.value = mode;
    if (seriesSel) seriesSel.value = String(seriesBestOf);
    if (goalsSel) goalsSel.value = String(goalsToWinRound);
    if (clockSel) clockSel.value = String(matchSec);
    if (team1Input) team1Input.value = team1;
    if (team2Input) team2Input.value = team2;
    arcade?.setStatus(modeLabel());
  }

  function pickFunnyPair() {
    const a = FUNNY_TEAMS[Math.floor(Math.random() * FUNNY_TEAMS.length)];
    let b = FUNNY_TEAMS[Math.floor(Math.random() * FUNNY_TEAMS.length)];
    let guard = 0;
    while (b === a && guard++ < 12) b = FUNNY_TEAMS[Math.floor(Math.random() * FUNNY_TEAMS.length)];
    return [a, b];
  }

  function sanitizeTeam(raw, fallback) {
    const t = String(raw || "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 22);
    return t || fallback;
  }

  function readOptionsFromUi() {
    if (modeSel) mode = modeSel.value === "local" ? "local" : "ai";
    if (seriesSel) seriesBestOf = Number(seriesSel.value) || 3;
    if (goalsSel) goalsToWinRound = Number(goalsSel.value) || 2;
    if (clockSel) matchSec = Number(clockSel.value) || 60;
    team1 = sanitizeTeam(team1Input?.value, "Blue Blasters");
    team2 = sanitizeTeam(team2Input?.value, mode === "local" ? "Red Rockets" : "AI All-Stars");
  }

  function setFacing(e, ang) {
    let d = ang - e.facing;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    e.facing += d * 0.16;
  }

  function clampEntity(e, minY, maxY) {
    e.x = Math.max(e.r + PAD, Math.min(W - e.r - PAD, e.x));
    e.y = Math.max(minY, Math.min(maxY, e.y));
  }

  function clearRoundTimer() {
    if (roundTimer != null) {
      clearTimeout(roundTimer);
      roundTimer = null;
    }
  }

  function applyRoundRule(n) {
    roundRule = ROUND_RULES[(Math.max(1, n) - 1) % ROUND_RULES.length];
    GOAL_W = roundRule.id === "needle" ? 118 : 190;
    turboMul = roundRule.id === "turbo" ? 1.28 : 1;
    goalsThisRound = roundRule.id === "golden" ? 1 : goalsToWinRound;
  }

  function resetKickoff(toP1) {
    ball.x = W / 2;
    ball.y = H / 2;
    // Rest the ball on the spot — a rolling kickoff used to slide into the open goal.
    ball.vx = 0;
    ball.vy = 0;
    void toP1;
    ball.trail.length = 0;
    p1.x = W / 2;
    p1.y = H * 0.74;
    p1.facing = -Math.PI / 2;
    p1.kickT = 0;
    p1.vx = p1.vy = 0;
    p1.boosting = false;
    p2.x = W / 2 + (Math.random() - 0.5) * 60;
    p2.y = H * 0.38;
    p2.facing = Math.PI / 2;
    p2.kickT = 0;
    p2.vx = p2.vy = 0;
    p2.boosting = false;
    keeperTop.x = W / 2;
    keeperTop.y = 48;
    keeperTop.vx = keeperTop.vy = 0;
    keeperBot.x = W / 2;
    keeperBot.y = H - 48;
    keeperBot.vx = keeperBot.vy = 0;
    pauseGoal = 55;
    aiKickCd = 40;
    powerKick = null;
    shake = 0;
    p1.boost = Math.min(100, p1.boost + 18);
    p2.boost = Math.min(100, p2.boost + 18);
  }

  function startRound(isFirst) {
    clearRoundTimer();
    betweenRounds = false;
    over = false;
    scoreP1 = 0;
    scoreP2 = 0;
    timeLeft = matchSec;
    applyRoundRule(roundNum);
    p1.boost = 100;
    p2.boost = 100;
    sparks.length = 0;
    rings.length = 0;
    floaters.length = 0;
    powerKick = null;
    resetKickoff(true);
    updateHud();
    const tip =
      mode === "local"
        ? "P1 WASD/Space/B · P2 Arrows/Enter/Ctrl"
        : "WASD · Space Kick · B Boost · Shift+Kick SUPER";
    status.textContent = isFirst
      ? `${team1} vs ${team2}! ${tip}`
      : `Round ${roundNum} — ${team1} vs ${team2}. ${tip}`;
    showBanner(
      isFirst ? "KICKOFF" : `ROUND ${roundNum}`,
      `${roundRule.name}: ${roundRule.blurb}`,
      2.1,
    );
  }

  function endSeries(msg) {
    clearRoundTimer();
    over = true;
    betweenRounds = false;
    status.textContent = msg;
    showBanner("SERIES OVER", msg, 4.5);
    const pts = roundsP1 * 220 + scoreP1 * 40 + Math.max(0, Math.floor(timeLeft));
    if (!submitted && arcade && mode === "ai" && roundsP1 > roundsP2) {
      submitted = true;
      arcade.submitScore(pts).catch(() => undefined);
    }
  }

  function finishRound(winner /* 1|2|0 */) {
    betweenRounds = true;
    if (winner === 1) roundsP1 += 1;
    else if (winner === 2) roundsP2 += 1;
    updateHud();

    const need = roundsToWin();
    const cheer = CHEERS[Math.floor(Math.random() * CHEERS.length)];
    let line;
    if (winner === 1) line = `${team1} take round ${roundNum}! ${cheer}`;
    else if (winner === 2) line = `${team2} take round ${roundNum}! ${cheer}`;
    else line = `Round ${roundNum} draw ${scoreP1}–${scoreP2}.`;

    status.textContent = line;
    showBanner(
      winner === 0 ? "ROUND DRAW" : "ROUND WON",
      `${line} Series ${roundsP1}–${roundsP2}`,
      2.4,
    );

    if (roundsP1 >= need || roundsP2 >= need || (seriesBestOf === 1 && winner !== 0) || roundNum >= seriesBestOf) {
      clearRoundTimer();
      roundTimer = window.setTimeout(() => {
        roundTimer = null;
        if (roundsP1 > roundsP2) endSeries(`${team1} win the series ${roundsP1}–${roundsP2}!`);
        else if (roundsP2 > roundsP1) endSeries(`${team2} win the series ${roundsP2}–${roundsP1}!`);
        else if (seriesBestOf === 1 && winner === 1) endSeries(`${team1} win!`);
        else if (seriesBestOf === 1 && winner === 2) endSeries(`${team2} win!`);
        else endSeries(`Series tied ${roundsP1}–${roundsP2}. Hit Restart for a rematch.`);
      }, 1200);
      return;
    }

    clearRoundTimer();
    roundTimer = window.setTimeout(() => {
      roundTimer = null;
      if (over) return;
      roundNum += 1;
      startRound(false);
    }, 2400);
  }

  function onGoal(scorer /* 1|2 */) {
    if (scorer === 1) {
      scoreP1 += 1;
      spawnBurst(ball.x, ball.y, 40, 55);
      floaters.push({
        x: ball.x,
        y: ball.y - 20,
        vx: 0,
        vy: -1.2,
        life: 70,
        text: "GOAL!",
      });
      addShake(7);
      try {
        window.ArcadeAudio?.play("score");
      } catch {
        /* optional */
      }
      status.textContent = `${team1} score! ${scoreP1}–${scoreP2}`;
    } else {
      scoreP2 += 1;
      floaters.push({
        x: ball.x,
        y: ball.y + 20,
        vx: 0,
        vy: 1.1,
        life: 70,
        text: "GOAL!",
      });
      try {
        window.ArcadeAudio?.play("lose");
      } catch {
        /* optional */
      }
      status.textContent = `${team2} score! ${scoreP1}–${scoreP2}`;
    }
    updateHud();

    if (scoreP1 >= goalsThisRound || scoreP2 >= goalsThisRound) {
      finishRound(scoreP1 > scoreP2 ? 1 : 2);
      return;
    }
    resetKickoff(scorer !== 1);
  }

  function spawnBurst(x, y, n, hue) {
    for (let i = 0; i < n; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const sp = 2 + Math.random() * 7;
      sparks.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: 16 + Math.random() * 24,
        hue: hue + Math.random() * 40,
        size: 2 + Math.random() * 3,
      });
    }
  }

  function spawnRing(x, y, color) {
    rings.push({ x, y, r: 8, life: 1, max: 1, color });
  }

  function addShake(amount) {
    shake = Math.min(6, Math.max(shake, amount));
  }

  function explodeHit(attacker, target, power) {
    const dx = target.x - attacker.x;
    const dy = target.y - attacker.y;
    const dist = Math.hypot(dx, dy) || 1;
    const nx = dx / dist;
    const ny = dy / dist;
    target.vx = (target.vx || 0) + nx * power;
    target.vy = (target.vy || 0) + ny * power;
    if (target === ball) {
      ball.x += nx * 12;
      ball.y += ny * 12;
      ball.spin += 0.8;
    } else {
      target.x += nx * 14;
      target.y += ny * 14;
    }
    spawnBurst(target.x, target.y, 28, 25);
    spawnRing(target.x, target.y, "rgba(255,140,40,0.7)");
    attacker.boostFlash = 18;
    attacker.boosting = false;
    attacker.boost = Math.max(0, attacker.boost - 35);
    addShake(5);
    status.textContent = "BOOM smash!";
    try {
      window.ArcadeAudio?.play("explode");
    } catch {
      /* optional */
    }
    updateHud();
  }

  function firePowerKick(player, aim, pow) {
    ball.vx = Math.cos(aim) * pow;
    ball.vy = Math.sin(aim) * pow;
    ball.x += Math.cos(aim) * 10;
    ball.y += Math.sin(aim) * 10;
    ball.spin += 1.4;
    ball.trail.length = 0;
    player.kickT = 0.35;
    powerKick = { t: 0, x: player.x, y: player.y, ang: aim, power: true };
    spawnBurst(ball.x, ball.y, 22, 45);
    spawnRing(player.x, player.y, "rgba(255,220,80,0.85)");
    floaters.push({
      x: player.x,
      y: player.y - 28,
      vx: 0,
      vy: -0.9,
      life: 50,
      text: "SUPER!",
    });
    addShake(6);
    status.textContent = "SUPER KICK!!!";
    try {
      window.ArcadeAudio?.play("launch");
    } catch {
      /* optional */
    }
  }

  function tryKickFor(player, towardGoal, wantPower) {
    if (over || betweenRounds || pauseGoal > 0 || powerKick) return;
    const d = Math.hypot(ball.x - player.x, ball.y - player.y);
    if (d > player.r + ball.r + 22) {
      status.textContent =
        player === p1 ? `${team1}: get closer, then Kick.` : `${team2}: get closer, then Kick.`;
      return;
    }
    const ang = Math.atan2(ball.y - player.y, ball.x - player.x);
    const aim = ang * 0.45 + towardGoal * 0.55;
    setFacing(player, aim);

    if (wantPower && player.boost > 18) {
      firePowerKick(player, aim, 16 + Math.min(6, player.boost / 20));
      player.boost = Math.max(0, player.boost - (roundRule.id === "party" ? 16 : 28));
      player.boosting = false;
      updateHud();
      return;
    }

    const pow = wantPower ? 11.5 : 9.2;
    ball.vx = Math.cos(aim) * pow + (ball.x - player.x) * 0.1;
    ball.vy = Math.sin(aim) * pow;
    ball.x += Math.cos(aim) * 7;
    ball.y += Math.sin(aim) * 7;
    ball.spin += 0.45;
    player.kickT = 0.22;
    powerKick = { t: 0, x: player.x, y: player.y, ang: aim, power: false };
    spawnBurst(ball.x, ball.y, 10, 50);
    status.textContent = "Shot!";
    try {
      window.ArcadeAudio?.play("hit");
    } catch {
      /* optional */
    }
  }

  function tryKickP1() {
    const wantPower =
      (p1.boosting && p1.boost > 18) ||
      ((keys.shift || keys.ShiftLeft || keys.ShiftRight) && p1.boost > 28);
    tryKickFor(p1, -Math.PI / 2, wantPower);
  }

  function tryKickP2() {
    if (mode !== "local") return;
    const wantPower =
      (p2.boosting && p2.boost > 18) ||
      ((keys.control || keys.ControlLeft || keys.ControlRight) && p2.boost > 28);
    tryKickFor(p2, Math.PI / 2, wantPower);
  }

  function tryBoost(player) {
    if (player.boost < 15 || over || betweenRounds || pauseGoal > 0) {
      if (player.boost < 15) status.textContent = "Boost recharging…";
      return;
    }
    player.boosting = true;
    player.boostFlash = 12;
    try {
      window.ArcadeAudio?.play("boost");
    } catch {
      /* optional */
    }
    status.textContent = "BOOST! Smash or Kick for SUPER.";
  }

  function moveEntity(e, tx, ty, sp) {
    const dx = tx - e.x;
    const dy = ty - e.y;
    const len = Math.hypot(dx, dy) || 1;
    if (len < 8) return;
    const step = Math.min(sp, len * 0.28);
    e.x += (dx / len) * step;
    e.y += (dy / len) * step;
    if (len > 12) setFacing(e, Math.atan2(dy, dx));
  }

  function separateBodies(a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy) || 0.001;
    const minD = a.r + b.r + 0.8;
    if (dist >= minD) return false;
    const nx = dx / dist;
    const ny = dy / dist;
    const overlap = (minD - dist) * 0.5;
    a.x -= nx * overlap;
    a.y -= ny * overlap;
    b.x += nx * overlap;
    b.y += ny * overlap;
    return true;
  }

  function bumpBall(player, push) {
    const dx = ball.x - player.x;
    const dy = ball.y - player.y;
    const dist = Math.hypot(dx, dy) || 0.001;
    const minD = player.r + ball.r;
    if (dist >= minD) return false;
    const nx = dx / dist;
    const ny = dy / dist;
    const overlap = minD - dist;
    ball.x += nx * (overlap + 0.6);
    ball.y += ny * (overlap + 0.6);
    player.x -= nx * overlap * 0.25;
    player.y -= ny * overlap * 0.25;
    ball.vx += nx * push;
    ball.vy += ny * push;
    return true;
  }

  function clampBall() {
    const minX = ball.r + PAD;
    const maxX = W - ball.r - PAD;
    const minY = ball.r + 4;
    const maxY = H - ball.r - 4;
    if (ball.x < minX) {
      ball.x = minX;
      ball.vx = Math.abs(ball.vx) * 0.72;
    } else if (ball.x > maxX) {
      ball.x = maxX;
      ball.vx = -Math.abs(ball.vx) * 0.72;
    }
    if (ball.y < minY) {
      ball.y = minY + 2;
      ball.vy = Math.abs(ball.vy) * 0.65;
    } else if (ball.y > maxY) {
      ball.y = maxY - 2;
      ball.vy = -Math.abs(ball.vy) * 0.65;
    }
  }

  function unstickBall(player) {
    const edge = ball.r + PAD + 10;
    const nearL = ball.x < edge;
    const nearR = ball.x > W - edge;
    const nearT = ball.y < edge;
    const nearB = ball.y > H - edge;
    const cornered = (nearL || nearR) && (nearT || nearB);
    const slow = Math.hypot(ball.vx, ball.vy) < 1.8;
    const pinned = Math.hypot(ball.x - player.x, ball.y - player.y) < player.r + ball.r + 6;
    if (cornered && (slow || pinned)) {
      const cx = W / 2 - ball.x;
      const cy = H / 2 - ball.y;
      const len = Math.hypot(cx, cy) || 1;
      ball.vx += (cx / len) * 2.4;
      ball.vy += (cy / len) * 2.4;
      ball.x += (cx / len) * 4;
      ball.y += (cy / len) * 4;
    } else if ((nearL || nearR || nearT || nearB) && slow && pinned) {
      ball.vx += (ball.x - player.x) * 0.08;
      ball.vy += (ball.y - player.y) * 0.08;
    }
  }

  function applyKnockback(e) {
    if (e.vx) {
      e.x += e.vx;
      e.vx *= 0.82;
      if (Math.abs(e.vx) < 0.06) e.vx = 0;
    }
    if (e.vy) {
      e.y += e.vy;
      e.vy *= 0.82;
      if (Math.abs(e.vy) < 0.06) e.vy = 0;
    }
  }

  function tickBoost(player) {
    if (player.boosting) {
      player.boost = Math.max(0, player.boost - 1.05);
      if (player.boost <= 0) player.boosting = false;
    } else {
      player.boost = Math.min(100, player.boost + (roundRule.id === "power" ? 0.42 : 0.2));
    }
    if (player.boostFlash > 0) player.boostFlash -= 1;
    if (player.kickT > 0) player.kickT -= 0.016;
  }

  function readMove(up, down, left, right) {
    let mx = 0;
    let my = 0;
    if (keys[up]) my -= 1;
    if (keys[down]) my += 1;
    if (keys[left]) mx -= 1;
    if (keys[right]) mx += 1;
    return { mx, my };
  }

  function drivePlayer(player, mx, my) {
    const sprint = (player.boosting ? 2.0 : 1) * turboMul;
    if (mx || my) {
      const len = Math.hypot(mx, my) || 1;
      player.x += (mx / len) * player.speed * sprint;
      player.y += (my / len) * player.speed * sprint;
      setFacing(player, Math.atan2(my, mx));
    }
  }

  function aiDefendField() {
    if (ball.y < H * 0.7) {
      moveEntity(p2, ball.x, Math.min(ball.y + 26, H * 0.55), p2.speed * 0.92);
    } else {
      moveEntity(p2, W / 2, H * 0.4, p2.speed * 0.55);
    }
    if (aiKickCd === 0) {
      const d = Math.hypot(ball.x - p2.x, ball.y - p2.y);
      if (d < p2.r + ball.r + 14) {
        ball.vx += (ball.x - p2.x) * 0.12;
        ball.vy += 7.5;
        p2.kickT = 0.2;
        setFacing(p2, Math.atan2(ball.y - p2.y, ball.x - p2.x));
        aiKickCd = 52;
      }
    }
  }

  function aiKeepers() {
    const trackX = Math.max(GOAL_W / 2 + 28, Math.min(W - GOAL_W / 2 - 28, ball.x));
    moveEntity(keeperTop, trackX, 48, keeperTop.speed * turboMul);
    moveEntity(keeperBot, trackX, H - 48, keeperBot.speed * (mode === "local" ? 1 : 0.82) * turboMul);

    if (aiKickCd < 12) {
      const dTop = Math.hypot(ball.x - keeperTop.x, ball.y - keeperTop.y);
      if (dTop < keeperTop.r + ball.r + 10) {
        ball.vx += (Math.random() - 0.5) * 3.5;
        ball.vy += 6.2;
        keeperTop.kickT = 0.16;
        aiKickCd = 40;
      }
      const dBot = Math.hypot(ball.x - keeperBot.x, ball.y - keeperBot.y);
      if (dBot < keeperBot.r + ball.r + 10) {
        ball.vx += (Math.random() - 0.5) * 3.5;
        ball.vy -= 6.2;
        keeperBot.kickT = 0.16;
        aiKickCd = 40;
      }
    }
  }

  function step() {
    time += 0.016;
    if (bannerT > 0) {
      bannerT -= 0.016;
      if (bannerT <= 0) hideBanner();
    }
    if (shake > 0) {
      shake *= 0.82;
      if (shake < 0.25) shake = 0;
      shakeX = Math.sin(time * 42) * shake * 0.5;
      shakeY = Math.cos(time * 37) * shake * 0.4;
    } else {
      shakeX = shakeY = 0;
    }
    if (powerKick) {
      powerKick.t += 0.016;
      if (powerKick.t > 0.45) powerKick = null;
    }

    if (over || betweenRounds) return;
    if (pauseGoal > 0) {
      pauseGoal -= 1;
      return;
    }

    tickBoost(p1);
    if (mode === "local") tickBoost(p2);
    else {
      p2.boosting = false;
      if (p2.kickT > 0) p2.kickT -= 0.016;
    }
    if (keeperTop.kickT > 0) keeperTop.kickT -= 0.016;
    if (keeperBot.kickT > 0) keeperBot.kickT -= 0.016;

    let m1 = readMove("w", "s", "a", "d");
    if (mode === "ai") {
      const arrows = readMove("arrowup", "arrowdown", "arrowleft", "arrowright");
      m1.mx += arrows.mx;
      m1.my += arrows.my;
    }
    if (joy.active) {
      m1.mx = joy.dx;
      m1.my = joy.dy;
    }
    drivePlayer(p1, m1.mx, m1.my);
    clampEntity(p1, p1.r + 24, H - p1.r - PAD);

    if (mode === "local") {
      const m2 = readMove("arrowup", "arrowdown", "arrowleft", "arrowright");
      drivePlayer(p2, m2.mx, m2.my);
      clampEntity(p2, p2.r + PAD, H - p2.r - 24);
    } else {
      aiDefendField();
      clampEntity(p2, p2.r + PAD, H - p2.r - PAD);
    }

    aiKickCd = Math.max(0, aiKickCd - 1);
    aiKeepers();
    clampEntity(keeperTop, 32, 78);
    clampEntity(keeperBot, H - 78, H - 32);

    ball.trail.push({ x: ball.x, y: ball.y });
    if (ball.trail.length > 10) ball.trail.shift();
    ball.vx *= 0.987;
    ball.vy *= 0.987;
    if (Math.abs(ball.vx) < 0.02) ball.vx = 0;
    if (Math.abs(ball.vy) < 0.02) ball.vy = 0;
    ball.x += ball.vx;
    ball.y += ball.vy;
    ball.spin += Math.hypot(ball.vx, ball.vy) * 0.04;

    const gx0 = W / 2 - GOAL_W / 2;
    const gx1 = W / 2 + GOAL_W / 2;
    if (ball.y < ball.r + 6 && ball.x > gx0 && ball.x < gx1) {
      onGoal(1);
      return;
    }
    if (ball.y > H - ball.r - 6 && ball.x > gx0 && ball.x < gx1) {
      onGoal(2);
      return;
    }

    clampBall();
    unstickBall(p1);
    if (mode === "local") unstickBall(p2);
    clampBall();

    if (p1.boosting && p1.boost > 8) {
      if (Math.hypot(ball.x - p1.x, ball.y - p1.y) < p1.r + ball.r + 8) explodeHit(p1, ball, 17);
      else if (Math.hypot(p2.x - p1.x, p2.y - p1.y) < p1.r + p2.r + 5) explodeHit(p1, p2, 11);
      else if (Math.hypot(keeperTop.x - p1.x, keeperTop.y - p1.y) < p1.r + keeperTop.r + 5) {
        explodeHit(p1, keeperTop, 10);
      }
    }
    if (mode === "local" && p2.boosting && p2.boost > 8) {
      if (Math.hypot(ball.x - p2.x, ball.y - p2.y) < p2.r + ball.r + 8) explodeHit(p2, ball, 17);
      else if (Math.hypot(p1.x - p2.x, p1.y - p2.y) < p2.r + p1.r + 5) explodeHit(p2, p1, 11);
      else if (Math.hypot(keeperBot.x - p2.x, keeperBot.y - p2.y) < p2.r + keeperBot.r + 5) {
        explodeHit(p2, keeperBot, 10);
      }
    }

    for (const e of [p1, p2, keeperTop, keeperBot]) applyKnockback(e);
    separateBodies(p1, p2);
    separateBodies(p1, keeperTop);
    separateBodies(p2, keeperTop);
    separateBodies(p1, keeperBot);
    separateBodies(p2, keeperBot);

    bumpBall(p1, p1.boosting ? 4.5 : 2.4);
    bumpBall(p2, mode === "local" && p2.boosting ? 4.5 : 2.5);
    bumpBall(keeperTop, 2.9);
    bumpBall(keeperBot, 2.9);

    clampEntity(p1, p1.r + 24, H - p1.r - PAD);
    clampEntity(p2, p2.r + PAD, H - p2.r - (mode === "local" ? 24 : PAD));
    clampEntity(keeperTop, 32, 78);
    clampEntity(keeperBot, H - 78, H - 32);
    clampBall();

    for (let i = sparks.length - 1; i >= 0; i -= 1) {
      const s = sparks[i];
      s.x += s.vx;
      s.y += s.vy;
      s.life -= 1;
      if (s.life <= 0) sparks.splice(i, 1);
    }
    for (let i = rings.length - 1; i >= 0; i -= 1) {
      const r = rings[i];
      r.life -= 0.045;
      r.r += 4.5;
      if (r.life <= 0) rings.splice(i, 1);
    }
    for (let i = floaters.length - 1; i >= 0; i -= 1) {
      const f = floaters[i];
      f.x += f.vx;
      f.y += f.vy;
      f.life -= 1;
      if (f.life <= 0) floaters.splice(i, 1);
    }
  }

  let lastTick = performance.now();
  function tickTimer(now) {
    const dt = (now - lastTick) / 1000;
    lastTick = now;
    if (!over && !betweenRounds && pauseGoal <= 0 && bannerT <= 0) {
      timeLeft -= dt;
      if (timeLeft <= 0) {
        timeLeft = 0;
        updateHud();
        if (scoreP1 > scoreP2) finishRound(1);
        else if (scoreP2 > scoreP1) finishRound(2);
        else finishRound(0);
      } else updateHud();
    }
    requestAnimationFrame(tickTimer);
  }

  function drawCrowdBand(x, y, w, h, seed) {
    ctx.fillStyle = "#1a2430";
    ctx.fillRect(x, y, w, h);
    for (let i = 0; i < Math.floor(w / 7); i += 1) {
      const px = x + 3 + i * 7;
      const py = y + 3 + ((i * 13 + seed) % Math.max(4, h - 8));
      const hue = (i * 47 + seed * 19) % 360;
      ctx.fillStyle = `hsl(${hue},70%,62%)`;
      ctx.fillRect(px, py, 4, 4);
    }
  }

  function drawPitch() {
    // Night stadium bowl
    ctx.fillStyle = "#07110c";
    ctx.fillRect(0, 0, W, H);
    drawCrowdBand(0, 0, W, 14, 3);
    drawCrowdBand(0, H - 14, W, 14, 11);
    drawCrowdBand(0, 14, 14, H - 28, 7);
    drawCrowdBand(W - 14, 14, 14, H - 28, 17);

    // Floodlight glow
    const glow = ctx.createRadialGradient(W * 0.2, 40, 10, W * 0.2, 40, 220);
    glow.addColorStop(0, "rgba(255,245,200,0.18)");
    glow.addColorStop(1, "rgba(255,245,200,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);
    const glow2 = ctx.createRadialGradient(W * 0.8, 40, 10, W * 0.8, 40, 220);
    glow2.addColorStop(0, "rgba(255,245,200,0.16)");
    glow2.addColorStop(1, "rgba(255,245,200,0)");
    ctx.fillStyle = glow2;
    ctx.fillRect(0, 0, W, H);

    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#24924a");
    g.addColorStop(0.5, "#1c7a3c");
    g.addColorStop(1, "#156333");
    ctx.fillStyle = g;
    ctx.fillRect(PAD, PAD, W - PAD * 2, H - PAD * 2);

    // Mowing stripes + subtle checker
    for (let y = PAD; y < H - PAD; y += 36) {
      ctx.fillStyle = "rgba(255,255,255,0.045)";
      ctx.fillRect(PAD, y, W - PAD * 2, 18);
    }
    ctx.fillStyle = "rgba(0,0,0,0.04)";
    for (let x = PAD; x < W - PAD; x += 48) {
      for (let y = PAD; y < H - PAD; y += 48) {
        if (((x + y) / 48) % 2 === 0) ctx.fillRect(x, y, 48, 48);
      }
    }

    // Ad boards
    ctx.fillStyle = "#123524";
    ctx.fillRect(PAD, PAD - 2, W - PAD * 2, 8);
    ctx.fillRect(PAD, H - PAD - 6, W - PAD * 2, 8);
    ctx.fillStyle = "#ffe14d";
    ctx.font = "bold 8px Trebuchet MS,sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("ARCADEHUB  ·  SUPER KICKS  ·  FUNNY CUP", W / 2, PAD + 4);
    ctx.fillText(roundRule.name.toUpperCase(), W / 2, H - PAD);
    ctx.textAlign = "left";

    ctx.strokeStyle = "rgba(232,244,234,0.9)";
    ctx.lineWidth = 3;
    ctx.strokeRect(PAD, PAD, W - PAD * 2, H - PAD * 2);
    ctx.beginPath();
    ctx.moveTo(PAD, H / 2);
    ctx.lineTo(W - PAD, H / 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(W / 2, H / 2, 64, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(W / 2, H / 2, 4, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(232,244,234,0.9)";
    ctx.fill();
    ctx.strokeRect(W / 2 - GOAL_W / 2 - 36, PAD, GOAL_W + 72, 70);
    ctx.strokeRect(W / 2 - GOAL_W / 2 - 36, H - PAD - 70, GOAL_W + 72, 70);
    ctx.strokeRect(W / 2 - GOAL_W / 2 - 8, 4, GOAL_W + 16, 42);
    ctx.strokeRect(W / 2 - GOAL_W / 2 - 8, H - 46, GOAL_W + 16, 42);

    // Goal nets
    ctx.fillStyle = "rgba(0,0,0,0.38)";
    ctx.fillRect(W / 2 - GOAL_W / 2, 0, GOAL_W, 14);
    ctx.fillRect(W / 2 - GOAL_W / 2, H - 14, GOAL_W, 14);
    ctx.strokeStyle = "rgba(255,255,255,0.25)";
    ctx.lineWidth = 1;
    for (let x = W / 2 - GOAL_W / 2; x <= W / 2 + GOAL_W / 2; x += 10) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 14);
      ctx.moveTo(x, H - 14);
      ctx.lineTo(x, H);
      ctx.stroke();
    }

    // Corner flags
    for (const [fx, fy] of [
      [PAD + 4, PAD + 4],
      [W - PAD - 4, PAD + 4],
      [PAD + 4, H - PAD - 4],
      [W - PAD - 4, H - PAD - 4],
    ]) {
      ctx.strokeStyle = "#f0f5f1";
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.lineTo(fx, fy - 12);
      ctx.stroke();
      ctx.fillStyle = "#ff5a5a";
      ctx.beginPath();
      ctx.moveTo(fx, fy - 12);
      ctx.lineTo(fx + 9, fy - 9);
      ctx.lineTo(fx, fy - 6);
      ctx.fill();
    }

    ctx.fillStyle = "rgba(0,0,0,0.5)";
    ctx.font = "bold 13px Trebuchet MS,sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(255,255,255,0.92)";
    ctx.fillText(team2, W / 2, 30);
    ctx.fillText(team1, W / 2, H - 20);
    ctx.textAlign = "left";
  }

  /** Upright top-down body + facing wedge (no spinny sprites). */
  function drawCharacter(e) {
    const kick = Math.max(0, e.kickT || 0);
    const scale = 1.18 + kick * 0.18;
    const kit = e.kit || "blue";
    const jersey =
      kit === "red" ? "#e53935" : kit === "keeper" ? "#ffca28" : kit === "blue" ? "#1e88e5" : "#43a047";
    const shorts = kit === "keeper" ? "#263238" : "#1b2430";
    const skin = "#f1c27d";
    const lookX = Math.cos(e.facing) * 1.6;
    const lookY = Math.sin(e.facing) * 1.2;

    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.scale(scale, scale);

    ctx.fillStyle = "rgba(0,0,0,0.32)";
    ctx.beginPath();
    ctx.ellipse(0, 14, 13, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Facing chevron stays readable without spinning the whole body.
    ctx.fillStyle = "rgba(255,255,255,0.7)";
    ctx.beginPath();
    ctx.moveTo(Math.cos(e.facing) * 20, Math.sin(e.facing) * 20);
    ctx.lineTo(Math.cos(e.facing + 2.5) * 9, Math.sin(e.facing + 2.5) * 9);
    ctx.lineTo(Math.cos(e.facing - 2.5) * 9, Math.sin(e.facing - 2.5) * 9);
    ctx.closePath();
    ctx.fill();

    // Legs
    ctx.fillStyle = shorts;
    ctx.fillRect(-7, 4, 5.5, 11 + kick * 3);
    ctx.fillRect(1.5, 4 + kick * 4, 5.5, 11);
    ctx.fillStyle = "#111";
    ctx.fillRect(-8, 14 + kick * 3, 7, 3);
    ctx.fillRect(1, 14, 7, 3);

    // Jersey torso
    ctx.fillStyle = jersey;
    ctx.beginPath();
    ctx.roundRect(-10, -8, 20, 16, 5);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.18)";
    ctx.fillRect(-10, -8, 20, 4);

    ctx.fillStyle = "#fff";
    ctx.font = "bold 10px Trebuchet MS,sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(String(e.num || 9), 0, 3);

    // Head stays upright
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.arc(lookX * 0.3, -15, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = e.hair || "#3e2723";
    ctx.beginPath();
    ctx.arc(lookX * 0.3, -17, 7.6, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = "#111";
    ctx.beginPath();
    ctx.arc(-2.6 + lookX, -15 + lookY * 0.4, 1.2, 0, Math.PI * 2);
    ctx.arc(2.6 + lookX, -15 + lookY * 0.4, 1.2, 0, Math.PI * 2);
    ctx.fill();

    if (kick > 0.05) {
      ctx.fillStyle = `rgba(255,230,120,${Math.min(1, kick * 2)})`;
      ctx.beginPath();
      ctx.arc(Math.cos(e.facing) * 14, Math.sin(e.facing) * 10 + 8, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    ctx.fillStyle = "rgba(0,0,0,0.5)";
    ctx.font = "bold 11px Trebuchet MS,sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "#f4fff7";
    ctx.fillText(e.name || "", e.x, e.y + e.r + 16);
    ctx.textAlign = "left";
  }

  function drawBall() {
    if (ball.trail.length > 2 && Math.hypot(ball.vx, ball.vy) > 6) {
      for (let i = 0; i < ball.trail.length; i += 1) {
        const t = ball.trail[i];
        const a = (i + 1) / ball.trail.length;
        ctx.globalAlpha = a * 0.35;
        ctx.fillStyle = powerKick && powerKick.power ? "#ffb347" : "#fff";
        ctx.beginPath();
        ctx.arc(t.x, t.y, ball.r * (0.4 + a * 0.5), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    ctx.save();
    ctx.translate(ball.x, ball.y);
    ctx.rotate(ball.spin);
    const g = ctx.createRadialGradient(-3, -4, 2, 0, 0, ball.r);
    g.addColorStop(0, "#ffffff");
    g.addColorStop(0.55, "#f0f0f0");
    g.addColorStop(1, "#9e9e9e");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, ball.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#2a2a2a";
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.fillStyle = "#1a1a1a";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, ball.r * 0.42, -0.6, 0.6);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(40,40,40,0.85)";
    ctx.beginPath();
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * Math.PI * 2;
      ctx.moveTo(Math.cos(a) * ball.r * 0.2, Math.sin(a) * ball.r * 0.2);
      ctx.lineTo(Math.cos(a) * ball.r * 0.85, Math.sin(a) * ball.r * 0.85);
    }
    ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.beginPath();
    ctx.arc(-ball.r * 0.3, -ball.r * 0.35, ball.r * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawBoosted(player) {
    if (player.boosting || player.boostFlash > 0) {
      ctx.save();
      ctx.shadowColor = player.kit === "red" ? "#ff3d3d" : "#ff6b00";
      ctx.shadowBlur = 22;
      drawCharacter(player);
      ctx.restore();
      ctx.strokeStyle = `rgba(255,140,0,${0.35 + (player.boostFlash / 18) * 0.45})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(player.x, player.y, player.r + 10 + (player.boostFlash % 7), 0, Math.PI * 2);
      ctx.stroke();
    } else {
      drawCharacter(player);
    }
  }

  function draw() {
    ctx.save();
    if (shake > 0.2) ctx.translate(shakeX, shakeY);
    drawPitch();

    drawCharacter(keeperTop);
    drawCharacter(keeperBot);
    drawBoosted(p2);
    drawBoosted(p1);

    if (powerKick) {
      const u = Math.min(1, powerKick.t / 0.35);
      const r = 20 + u * 70;
      ctx.strokeStyle = powerKick.power
        ? `rgba(255,200,60,${1 - u})`
        : `rgba(180,220,255,${0.7 - u * 0.7})`;
      ctx.lineWidth = powerKick.power ? 5 : 3;
      ctx.beginPath();
      ctx.arc(powerKick.x, powerKick.y, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    drawBall();

    for (const r of rings) {
      ctx.globalAlpha = Math.max(0, r.life);
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (const s of sparks) {
      ctx.globalAlpha = Math.min(1, s.life / 18);
      ctx.fillStyle = `hsl(${s.hue},100%,58%)`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.size || 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const f of floaters) {
      ctx.globalAlpha = Math.min(1, f.life / 40);
      ctx.fillStyle = "#ffe14d";
      ctx.font = "bold 22px Trebuchet MS,sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = "left";

    ctx.fillStyle = "rgba(0,0,0,0.5)";
    ctx.fillRect(W / 2 - 70, H - 22, 140, 10);
    ctx.fillStyle = p1.boosting ? "#ff6b00" : "#ffe14d";
    ctx.fillRect(W / 2 - 70, H - 22, 140 * (p1.boost / 100), 10);
    ctx.strokeStyle = "rgba(255,255,255,0.35)";
    ctx.strokeRect(W / 2 - 70, H - 22, 140, 10);
    if (mode === "local") {
      ctx.fillStyle = "rgba(0,0,0,0.5)";
      ctx.fillRect(W / 2 - 70, 12, 140, 8);
      ctx.fillStyle = p2.boosting ? "#ff6b00" : "#ff8a80";
      ctx.fillRect(W / 2 - 70, 12, 140 * (p2.boost / 100), 8);
      ctx.strokeStyle = "rgba(255,255,255,0.3)";
      ctx.strokeRect(W / 2 - 70, 12, 140, 8);
    }

    if (pauseGoal > 0 && !over && !betweenRounds && bannerT <= 0) {
      ctx.fillStyle = "rgba(255,225,77,0.95)";
      ctx.font = "bold 26px Trebuchet MS,sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("Kickoff!", W / 2, H / 2 - 70);
      ctx.textAlign = "left";
    }
    if (over) {
      ctx.fillStyle = "rgba(0,0,0,0.45)";
      ctx.fillRect(0, 0, W, H);
    }
    ctx.restore();
  }

  function newMatch() {
    clearRoundTimer();
    readOptionsFromUi();
    roundsP1 = 0;
    roundsP2 = 0;
    roundNum = 1;
    submitted = false;
    over = false;
    betweenRounds = false;
    hideBanner();
    syncModeUi();
    startRound(true);
    canvas.focus();
  }

  function loop() {
    step();
    draw();
    requestAnimationFrame(loop);
  }

  touchPad.style.display = "block";
  kickBtn.style.display = "block";
  if (boostBtn) boostBtn.style.display = "block";
  touchPad.setAttribute("aria-hidden", "false");

  canvas.tabIndex = 0;
  canvas.addEventListener("pointerdown", () => canvas.focus());

  window.addEventListener("keydown", (e) => {
    keys[e.key.toLowerCase()] = true;
    keys[e.key] = true;
    if (e.code) keys[e.code] = true;
    if (e.key === " " || e.key.toLowerCase() === "j") {
      e.preventDefault();
      tryKickP1();
    }
    if (e.key === "Enter" || e.code === "Numpad0") {
      e.preventDefault();
      tryKickP2();
    }
    if (e.key.toLowerCase() === "b" || e.code === "KeyB") {
      e.preventDefault();
      tryBoost(p1);
    }
    if (
      mode === "local" &&
      (e.key === "Control" || e.code === "ControlLeft" || e.code === "ControlRight" || e.key.toLowerCase() === "m")
    ) {
      e.preventDefault();
      tryBoost(p2);
    }
  });
  window.addEventListener("keyup", (e) => {
    keys[e.key.toLowerCase()] = false;
    keys[e.key] = false;
    if (e.code) keys[e.code] = false;
    if (e.key.toLowerCase() === "b" || e.code === "KeyB") p1.boosting = false;
    if (e.key === "Control" || e.code === "ControlLeft" || e.code === "ControlRight" || e.key.toLowerCase() === "m") {
      p2.boosting = false;
    }
  });

  kickBtn.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    tryKickP1();
  });
  if (boostBtn) {
    boostBtn.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      tryBoost(p1);
    });
    boostBtn.addEventListener("pointerup", () => {
      p1.boosting = false;
    });
    boostBtn.addEventListener("pointerleave", () => {
      p1.boosting = false;
    });
  }

  let padId = null;
  touchPad.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    padId = e.pointerId;
    try {
      touchPad.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    joy.active = true;
    moveStick(e);
  });
  touchPad.addEventListener("pointermove", (e) => {
    if (e.pointerId === padId) moveStick(e);
  });
  function endPad() {
    joy.active = false;
    joy.dx = 0;
    joy.dy = 0;
    stick.style.transform = "translate(0,0)";
    padId = null;
  }
  touchPad.addEventListener("pointerup", endPad);
  touchPad.addEventListener("pointercancel", endPad);
  touchPad.addEventListener("lostpointercapture", endPad);

  function moveStick(e) {
    const rect = touchPad.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = e.clientX - cx;
    let dy = e.clientY - cy;
    const max = 40;
    const len = Math.hypot(dx, dy) || 1;
    if (len > max) {
      dx = (dx / len) * max;
      dy = (dy / len) * max;
    }
    stick.style.transform = `translate(${dx}px,${dy}px)`;
    joy.dx = dx / max;
    joy.dy = dy / max;
  }

  newBtn.addEventListener("click", newMatch);
  exitBtn.addEventListener("click", () => arcade?.exit());
  if (modeBtn) {
    modeBtn.addEventListener("click", () => {
      mode = mode === "ai" ? "local" : "ai";
      if (modeSel) modeSel.value = mode;
      if (mode === "ai" && /P2|Red Rockets/i.test(team2)) team2 = "AI All-Stars";
      if (mode === "local" && /AI/i.test(team2)) team2 = "Red Rockets";
      if (team2Input) team2Input.value = team2;
      newMatch();
    });
  }
  randomTeamsBtn?.addEventListener("click", () => {
    const [a, b] = pickFunnyPair();
    team1 = a;
    team2 = b;
    if (team1Input) team1Input.value = a;
    if (team2Input) team2Input.value = b;
    status.textContent = `${a} vs ${b} — hit Apply & kick off!`;
  });
  applyOptsBtn?.addEventListener("click", () => {
    if (optionsEl) optionsEl.open = false;
    newMatch();
  });

  if (!CanvasRenderingContext2D.prototype.roundRect) {
    CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
      const rr = Math.min(r, w / 2, h / 2);
      this.moveTo(x + rr, y);
      this.arcTo(x + w, y, x + w, y + h, rr);
      this.arcTo(x + w, y + h, x, y + h, rr);
      this.arcTo(x, y + h, x, y, rr);
      this.arcTo(x, y, x + w, y, rr);
      this.closePath();
    };
  }

  // Default funny teams on first load
  {
    const [a, b] = pickFunnyPair();
    team1 = a;
    team2 = mode === "local" ? b : b;
    if (team1Input) team1Input.value = team1;
    if (team2Input) team2Input.value = team2;
  }

  syncModeUi();
  newMatch();
  requestAnimationFrame(loop);
  requestAnimationFrame(tickTimer);

  void (async () => {
    try {
      arcade = await ArcadeSDK.init();
      syncModeUi();
    } catch {
      /* standalone ok */
    }
  })();
})();

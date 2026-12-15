/* global ArcadeSDK */
(function () {
  const cv = document.getElementById("table");
  const ctx = cv.getContext("2d");
  const statusEl = document.getElementById("status");
  const hudEl = document.getElementById("hud");
  const whoLabel = document.getElementById("whoLabel");
  const turnCard = document.getElementById("turnCard");
  const hintEl = document.getElementById("hint");
  const solidsTray = document.getElementById("solidsTray");
  const stripesTray = document.getElementById("stripesTray");
  const eightTray = document.getElementById("eightTray");
  const solidsLabel = document.getElementById("solidsLabel");
  const stripesLabel = document.getElementById("stripesLabel");
  const modeBtn = document.getElementById("modeBtn");
  const resetBtn = document.getElementById("resetBtn");
  const exitBtn = document.getElementById("exitBtn");
  const sensEl = document.getElementById("sens");
  const cueSel = document.getElementById("cueSel");
  const ballSkinSel = document.getElementById("ballSkin");
  const guideSel = document.getElementById("guideSel");
  const feltSel = document.getElementById("feltSel");
  const rackSel = document.getElementById("rackSel");
  const shotPad = document.getElementById("shotPad");
  const aimReadout = document.getElementById("aimReadout");
  const powerSlider = document.getElementById("powerSlider");
  const powerReadout = document.getElementById("powerReadout");
  const strikeBtn = document.getElementById("strikeBtn");
  const aimLeftBtn = document.getElementById("aimLeft");
  const aimRightBtn = document.getElementById("aimRight");
  const aimLeftBigBtn = document.getElementById("aimLeftBig");
  const aimRightBigBtn = document.getElementById("aimRightBig");
  const powerDownBtn = document.getElementById("powerDown");
  const powerUpBtn = document.getElementById("powerUp");

  const W = cv.width;
  const H = cv.height;
  const R = 12;
  const PAD = 36;
  const POCKET_R = 26;
  const FRICTION = 0.989;
  const MIN_V = 0.08;

  const BALL_FACE = {
    1: "#ffd429",
    2: "#1a5fd0",
    3: "#e12120",
    4: "#6b2d9b",
    5: "#ff7a00",
    6: "#1f9d4a",
    7: "#7a1a1a",
    8: "#0d0d0d",
    9: "#ffd429",
    10: "#1a5fd0",
    11: "#e12120",
    12: "#6b2d9b",
    13: "#ff7a00",
    14: "#1f9d4a",
    15: "#7a1a1a",
  };

  const CUE_STYLES = {
    maple: { shaft: "#d2b48c", tip: "#111", wrap: "#8b4513", glow: "rgba(210,180,140,0.4)", theme: "wood", fx: ["#e8d4a8", "#c4a574"] },
    ebony: { shaft: "#1c1c1c", tip: "#050505", wrap: "#777", glow: "rgba(140,140,160,0.4)", theme: "wood", fx: ["#888", "#444"] },
    neon: { shaft: "#2ef0ff", tip: "#061018", wrap: "#ffe14d", glow: "rgba(46,240,255,0.75)", theme: "neon", fx: ["#2ef0ff", "#ffe14d", "#fff"] },
    gold: { shaft: "#f0c419", tip: "#fff8e0", wrap: "#9a7010", glow: "rgba(255,210,60,0.65)", theme: "gold", fx: ["#ffe14d", "#fff3a0", "#ffaa00"] },
    flame: { shaft: "#ff4d1a", tip: "#ffe566", wrap: "#3a0a00", glow: "rgba(255,90,20,0.85)", theme: "flame", fx: ["#ff6a00", "#ffd24d", "#ff2a00", "#fff0a0"] },
    ice: { shaft: "#9de8ff", tip: "#eefcff", wrap: "#1a4a6a", glow: "rgba(120,220,255,0.85)", theme: "ice", fx: ["#dff6ff", "#7ad8ff", "#ffffff", "#b8f0ff"] },
    plasma: { shaft: "#c44dff", tip: "#ff9dff", wrap: "#1a0628", glow: "rgba(200,80,255,0.85)", theme: "plasma", fx: ["#ff66ee", "#8a2cff", "#ffffff", "#66f0ff"] },
    void: { shaft: "#2a1040", tip: "#ff4db8", wrap: "#0a0612", glow: "rgba(180,40,255,0.7)", theme: "void", fx: ["#ff4db8", "#6b1aff", "#12081f", "#c080ff"] },
    thunder: { shaft: "#ffe566", tip: "#ffffff", wrap: "#1a2030", glow: "rgba(255,240,100,0.9)", theme: "thunder", fx: ["#fffbe6", "#ffe14d", "#7ad0ff", "#ffffff"] },
  };

  let arcade = null;
  /** @type {"solo"|"ai"|"local"} */
  let mode = "solo";
  let playerTurn = true; // true = You/P1, false = Bot/P2
  let balls = [];
  let pockets = [];
  /** @type {any[]} balls removed from the table, shown in the tray */
  let removed = [];
  let aiming = false;
  let aimOx = 0;
  let aimOy = 0;
  let dragX = 0;
  let dragY = 0;
  /** Stick angle (radians) and power 0–1 for pad / keyboard control */
  let stickAim = 0;
  let stickPower = 0.55;
  let aimHoldDir = 0;
  let aimHoldFast = false;
  /** True from strike start until balls settle and turn is resolved */
  let shotActive = false;
  let gameOver = false;
  /** @type {"solids"|"stripes"|null} */
  let p1Group = null;
  /** @type {"solids"|"stripes"|null} */
  let p2Group = null;
  let tableOpen = true;
  let isBreakShot = true;
  /** @type {{number:number,stripe:boolean,isEight:boolean,color:string,group:string}[]} */
  let pocketedThisShot = [];
  let scratchedThisShot = false;
  let mineLeftAtShotStart = 0;
  let tableOpenAtShotStart = true;
  /** @type {"solids"|"stripes"|null} */
  let shooterGroupAtShotStart = null;
  /** @type {{id:number,isEight:boolean,group:string}|null} first object the cue struck */
  let firstHit = null;
  let railHitThisShot = false;
  /** Ignore cue pocket pulls until this `time` (stops scratch respawn loops) */
  let cueSafeUntil = 0;
  let shake = 0;
  let time = 0;
  let impacts = [];
  let sparks = [];
  /** @type {any[]} themed cue / ball particles */
  let themeFX = [];
  /** @type {ReturnType<typeof setTimeout>|null} */
  let botTimer = null;
  let cueAnim = {
    active: false,
    phase: "idle",
    t: 0,
    ang: 0,
    power: 0,
    pull: 0,
    strikeDx: 0,
    strikeDy: 0,
  };

  const MODE_CYCLE = ["solo", "ai", "local"];
  const hashParams = new URLSearchParams(String(location.hash || "").replace(/^#/, ""));
  const hashMode = hashParams.get("mode");
  if (hashMode === "ai" || hashMode === "bot") mode = "ai";
  else if (hashMode === "local" || hashMode === "hotseat") mode = "local";
  else mode = "solo";

  void (async () => {
    try {
      arcade = await ArcadeSDK.init();
      arcade.setStatus(modeLabel());
      if (!shotActive && !gameOver && tableOpen) {
        statusEl.textContent = `Hi ${arcade.player.displayName}. Break — first ball you sink is your set.`;
      }
    } catch {
      /* optional host */
    }
  })();

  function sfx(name) {
    try {
      window.ArcadeAudio?.play(name);
    } catch {
      /* optional */
    }
  }

  function modeLabel() {
    if (mode === "ai") return "Table Pool · VS Bot";
    if (mode === "local") return "Table Pool · Local 2P";
    return "Table Pool · Solo";
  }

  function modeButtonText() {
    if (mode === "ai") return "Mode: VS Bot";
    if (mode === "local") return "Mode: Local 2P";
    return "Mode: Solo";
  }

  function clearBotTimer() {
    if (botTimer != null) {
      clearTimeout(botTimer);
      botTimer = null;
    }
  }

  function setMode(next) {
    mode = next;
    clearBotTimer();
    shotActive = false;
    gameOver = false;
    modeBtn.textContent = modeButtonText();
    arcade?.setStatus(modeLabel());
    resetRack();
  }

  function ballGroup(b) {
    if (!b || b.isEight || b.id === 0) return "eight";
    return b.stripe ? "stripes" : "solids";
  }

  function groupTitle(g) {
    if (g === "solids") return "Solids";
    if (g === "stripes") return "Stripes";
    return "Open";
  }

  function shooterName() {
    if (mode === "local") return playerTurn ? "P1" : "P2";
    if (mode === "ai") return playerTurn ? "You" : "Bot";
    return "You";
  }

  function shooterGroup() {
    return playerTurn ? p1Group : p2Group;
  }

  function remainingInGroup(g) {
    if (!g || g === "eight") return 0;
    return balls.filter((b) => !b.pocketed && !b.sinking && b.id > 0 && !b.isEight && ballGroup(b) === g).length;
  }

  function assignGroupsFrom(firstGroup) {
    if (firstGroup !== "solids" && firstGroup !== "stripes") return;
    if (playerTurn) {
      p1Group = firstGroup;
      p2Group = firstGroup === "solids" ? "stripes" : "solids";
    } else {
      p2Group = firstGroup;
      p1Group = firstGroup === "solids" ? "stripes" : "solids";
    }
    tableOpen = false;
  }

  function respotEight() {
    const eight = balls.find((b) => b.isEight);
    if (!eight) return;
    eight.pocketed = false;
    eight.sinking = false;
    eight.sinkT = 0;
    eight.scale = 1;
    eight.vx = 0;
    eight.vy = 0;
    eight.x = W * 0.62;
    eight.y = H / 2;
    // Nudge off overlapping balls
    for (let n = 0; n < 8; n += 1) {
      let hit = false;
      for (const o of balls) {
        if (o === eight || o.pocketed) continue;
        const d = Math.hypot(o.x - eight.x, o.y - eight.y);
        if (d < o.r + eight.r + 1) {
          eight.x += (Math.random() - 0.5) * 10;
          eight.y += (Math.random() - 0.5) * 10;
          hit = true;
        }
      }
      if (!hit) break;
    }
    eight.x = Math.max(PAD + R, Math.min(W - PAD - R, eight.x));
    eight.y = Math.max(PAD + R, Math.min(H - PAD - R, eight.y));
    removed = removed.filter((r) => !r.isEight);
    renderTray();
  }

  function endGame(shooterWins, message) {
    gameOver = true;
    clearBotTimer();
    shotActive = false;
    const humanWins =
      mode === "solo"
        ? shooterWins
        : playerTurn
          ? shooterWins
          : !shooterWins;
    let headline = "Rack over";
    let finalMsg = message;
    if (mode === "ai") {
      headline = humanWins ? "YOU WIN" : "YOU LOSE";
      finalMsg = humanWins ? `You win! ${message}` : `You lose — ${message}`;
    } else if (mode === "local") {
      const winner = shooterWins ? (playerTurn ? "P1" : "P2") : playerTurn ? "P2" : "P1";
      headline = `${winner} WINS`;
      finalMsg = `${winner} wins! ${message}`;
    } else {
      headline = shooterWins ? "YOU WIN" : "YOU LOSE";
      finalMsg = shooterWins ? `You win! ${message}` : `You lose — ${message}`;
    }
    const won =
      mode === "local" ? true : mode === "solo" ? !!shooterWins : !!humanWins;
    statusEl.innerHTML = `<strong class="result-line">${headline}</strong> <span class="result-detail">${message}</span>`;
    statusEl.classList.toggle("is-win", won);
    statusEl.classList.toggle("is-lose", !won);
    statusEl.dataset.headline = headline;
    hintEl.textContent = "Reset Rack for a rematch.";
    updateHud();
    if (humanWins && mode !== "local") {
      const cleared = p1Group ? 7 - remainingInGroup(p1Group) : removed.filter((r) => !r.isEight).length;
      void arcade?.submitScore(200 + cleared * 15 + (eightStillOut() ? 0 : 50)).catch(() => {});
    }
    sfx(humanWins ? "win" : "lose");
  }

  function noteFirstHit(ball) {
    if (firstHit || !ball || ball.id === 0) return;
    firstHit = {
      id: ball.id,
      isEight: !!ball.isEight,
      group: ballGroup(ball),
    };
  }

  function shotFoulInfo() {
    if (scratchedThisShot) return { foul: true, reason: "Scratch" };
    if (!firstHit) return { foul: true, reason: "No contact" };
    if (tableOpenAtShotStart) {
      if (firstHit.isEight) return { foul: true, reason: "Hit the 8 first (table open)" };
    } else if (mineLeftAtShotStart > 0) {
      if (firstHit.isEight) return { foul: true, reason: "Hit the 8 before clearing your set" };
      if (shooterGroupAtShotStart && firstHit.group !== shooterGroupAtShotStart) {
        return { foul: true, reason: "Wrong ball first" };
      }
    } else if (mineLeftAtShotStart === 0) {
      if (!firstHit.isEight) return { foul: true, reason: "Must hit the 8 first" };
    }
    const anyPocket = pocketedThisShot.length > 0;
    if (!anyPocket && !railHitThisShot) return { foul: true, reason: "No rail after contact" };
    return { foul: false, reason: "" };
  }

  function passTurn(reason) {
    if (mode === "solo") {
      statusEl.textContent = reason || "Your shot.";
      updateHud();
      return;
    }
    playerTurn = !playerTurn;
    updateHud();
    const next =
      mode === "local"
        ? playerTurn
          ? "P1's turn — your shot."
          : "P2's turn — pass the device."
        : playerTurn
          ? "Your turn."
          : "Bot's turn…";
    statusEl.textContent = reason ? `${reason} ${next}` : next;
    if (mode === "ai" && !playerTurn) scheduleBot();
  }

  exitBtn.addEventListener("click", () => arcade?.exit());
  modeBtn.textContent = modeButtonText();
  modeBtn.addEventListener("click", () => {
    const i = MODE_CYCLE.indexOf(mode);
    setMode(MODE_CYCLE[(i + 1) % MODE_CYCLE.length]);
  });
  resetBtn.addEventListener("click", () => {
    clearBotTimer();
    shotActive = false;
    resetRack();
  });
  rackSel.addEventListener("change", () => {
    clearBotTimer();
    shotActive = false;
    resetRack();
  });
  sensEl.addEventListener("input", () => {
    hintEl.textContent = `Sensitivity ${sensEl.value}× — use the shot pad, ← → + Space, or drag the cue.`;
  });

  function normAngle(a) {
    const t = Math.PI * 2;
    a %= t;
    if (a < 0) a += t;
    return a;
  }

  function syncPadUI() {
    if (aimReadout) {
      const deg = Math.round((normAngle(stickAim) * 180) / Math.PI);
      aimReadout.textContent = `${deg}°`;
    }
    if (powerSlider && Math.abs(Number(powerSlider.value) - Math.round(stickPower * 100)) > 0) {
      powerSlider.value = String(Math.round(stickPower * 100));
    }
    if (powerReadout) powerReadout.textContent = `${Math.round(stickPower * 100)}%`;
    const locked = !canHumanAim();
    if (shotPad) shotPad.classList.toggle("is-locked", locked);
    if (strikeBtn) strikeBtn.disabled = locked;
  }

  function nudgeAim(delta) {
    if (!canHumanAim()) return;
    stickAim = normAngle(stickAim + delta);
    syncPadUI();
  }

  function setStickPower(p) {
    stickPower = Math.max(0.12, Math.min(1, p));
    syncPadUI();
  }

  function stickShotVector() {
    const pull = 40 + stickPower * 140;
    return {
      dx: Math.cos(stickAim) * pull,
      dy: Math.sin(stickAim) * pull,
      power: 0.4 + stickPower * 21.5,
    };
  }

  function fireStickShot() {
    if (!canHumanAim()) return;
    const c = cue();
    if (!c) return;
    const shot = stickShotVector();
    armShot();
    startStrike(shot.dx, shot.dy, shot.power);
    if (mode === "local") statusEl.textContent = playerTurn ? "P1 stroke!" : "P2 stroke!";
    else statusEl.textContent = "Stroke!";
  }

  function bindAimHold(btn, dir, fast) {
    if (!btn) return;
    const start = (e) => {
      e.preventDefault();
      if (!canHumanAim()) return;
      aimHoldDir = dir;
      aimHoldFast = !!fast;
      nudgeAim(dir * (fast ? 0.08 : 0.04));
    };
    const stop = () => {
      if (aimHoldDir === dir) {
        aimHoldDir = 0;
        aimHoldFast = false;
      }
    };
    btn.addEventListener("mousedown", start);
    btn.addEventListener("touchstart", start, { passive: false });
    btn.addEventListener("mouseup", stop);
    btn.addEventListener("mouseleave", stop);
    btn.addEventListener("touchend", stop);
    btn.addEventListener("touchcancel", stop);
  }

  bindAimHold(aimLeftBtn, -1, false);
  bindAimHold(aimRightBtn, 1, false);
  bindAimHold(aimLeftBigBtn, -1, true);
  bindAimHold(aimRightBigBtn, 1, true);

  powerSlider?.addEventListener("input", () => {
    setStickPower(Number(powerSlider.value) / 100);
  });
  powerDownBtn?.addEventListener("click", () => setStickPower(stickPower - 0.05));
  powerUpBtn?.addEventListener("click", () => setStickPower(stickPower + 0.05));
  strikeBtn?.addEventListener("click", () => fireStickShot());

  window.addEventListener("keydown", (e) => {
    if (e.target && /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
    if (!canHumanAim()) return;
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") {
      e.preventDefault();
      nudgeAim(e.shiftKey ? -0.12 : -0.05);
    } else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
      e.preventDefault();
      nudgeAim(e.shiftKey ? 0.12 : 0.05);
    } else if (e.key === "ArrowUp" || e.key === "w" || e.key === "W") {
      e.preventDefault();
      setStickPower(stickPower + 0.05);
    } else if (e.key === "ArrowDown" || e.key === "s" || e.key === "S") {
      e.preventDefault();
      setStickPower(stickPower - 0.05);
    } else if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      fireStickShot();
    }
  });
  function makePockets() {
    return [
      [PAD - 2, PAD - 2],
      [W / 2, PAD - 6],
      [W - PAD + 2, PAD - 2],
      [PAD - 2, H - PAD + 2],
      [W / 2, H - PAD + 6],
      [W - PAD + 2, H - PAD + 2],
    ].map(([x, y]) => ({ x, y }));
  }

  function nearPocket(x, y, margin) {
    const m = margin ?? POCKET_R + R + 4;
    return pockets.some((p) => Math.hypot(p.x - x, p.y - y) < m);
  }

  function ballMeta(n) {
    if (n === 0) return { color: "#f8f4ea", stripe: false, isEight: false };
    if (n === 8) return { color: "#0d0d0d", stripe: false, isEight: true };
    return { color: BALL_FACE[n] || "#888", stripe: n > 8, isEight: false };
  }

  function rackOrder(count) {
    if (count >= 15) return [1, 9, 2, 10, 8, 11, 3, 12, 4, 13, 5, 14, 6, 15, 7];
    if (count >= 10) return [1, 9, 2, 10, 8, 11, 3, 12, 4, 13];
    return [1, 2, 8, 3, 9, 4, 5];
  }

  function resetRack() {
    pockets = makePockets();
    playerTurn = true;
    shotActive = false;
    gameOver = false;
    statusEl.classList.remove("is-win", "is-lose");
    delete statusEl.dataset.headline;
    turnCard.classList.remove("game-over", "win", "lose");
    tableOpen = true;
    isBreakShot = true;
    p1Group = null;
    p2Group = null;
    pocketedThisShot = [];
    scratchedThisShot = false;
    mineLeftAtShotStart = 0;
    tableOpenAtShotStart = true;
    shooterGroupAtShotStart = null;
    firstHit = null;
    railHitThisShot = false;
    cueSafeUntil = 0;
    clearBotTimer();
    impacts = [];
    sparks = [];
    themeFX = [];
    removed = [];
    cueAnim.active = false;
    cueAnim.phase = "idle";
    shake = 0;
    balls = [];
    balls.push({
      x: W * 0.26,
      y: H / 2,
      vx: 0,
      vy: 0,
      r: R,
      id: 0,
      number: 0,
      ...ballMeta(0),
      pocketed: false,
      sinking: false,
      sinkT: 0,
      sinkTx: 0,
      sinkTy: 0,
      spin: 0,
      scale: 1,
    });
    const count = Math.max(3, Math.min(15, Number(rackSel.value) || 15));
    const order = rackOrder(count).slice(0, count);
    const startX = W * 0.58;
    const startY = H / 2;
    let i = 0;
    let row = 0;
    while (i < order.length) {
      for (let col = 0; col <= row && i < order.length; col += 1) {
        const number = order[i];
        balls.push({
          x: startX + row * (R * 1.82),
          y: startY + (col - row / 2) * (R * 2.02),
          vx: 0,
          vy: 0,
          r: R,
          id: number,
          number,
          ...ballMeta(number),
          pocketed: false,
          sinking: false,
          sinkT: 0,
          sinkTx: 0,
          sinkTy: 0,
          spin: Math.random() * Math.PI * 2,
          scale: 1,
        });
        i += 1;
      }
      row += 1;
    }
    renderTray();
    updateHud();
    if (mode === "ai") statusEl.textContent = "Your break — table is open. First ball you sink is your set.";
    else if (mode === "local") statusEl.textContent = "P1 break — table is open. First sunk ball assigns Solids/Stripes.";
    else statusEl.textContent = "Break — table is open. First ball you sink is your set, then the 8.";
    stickAim = 0;
    stickPower = 0.55;
    aimHoldDir = 0;
    hintEl.textContent = "Aim pad / ← → · power slider / ↑ ↓ · Strike or Space. Drag on cue also works.";
    syncPadUI();
  }

  function cue() {
    return balls.find((b) => b.id === 0 && !b.pocketed && !b.sinking);
  }

  function activeCount() {
    return balls.filter((b) => b.id > 0 && !b.pocketed && !b.sinking).length;
  }

  function eightStillOut() {
    return balls.some((b) => b.isEight && !b.pocketed);
  }

  function updateHud() {
    const eight = eightStillOut() ? "8 live" : "8 down";
    const p1Left = p1Group ? remainingInGroup(p1Group) : null;
    const p2Left = p2Group ? remainingInGroup(p2Group) : null;
    if (solidsLabel && stripesLabel) {
      solidsLabel.classList.remove("yours", "theirs");
      stripesLabel.classList.remove("yours", "theirs");
      if (p1Group === "solids") solidsLabel.classList.add("yours");
      if (p1Group === "stripes") stripesLabel.classList.add("yours");
      if (p2Group === "solids") solidsLabel.classList.add("theirs");
      if (p2Group === "stripes") stripesLabel.classList.add("theirs");
      solidsLabel.textContent =
        p1Group === "solids" ? `${mode === "local" ? "P1" : "You"} · Solids` : p2Group === "solids" ? `${mode === "local" ? "P2" : "Bot"} · Solids` : "Solids";
      stripesLabel.textContent =
        p1Group === "stripes" ? `${mode === "local" ? "P1" : "You"} · Stripes` : p2Group === "stripes" ? `${mode === "local" ? "P2" : "Bot"} · Stripes` : "Stripes";
    }
    if (gameOver) {
      const headline = statusEl.dataset.headline || "Rack over";
      whoLabel.textContent = headline;
      turnCard.classList.add("game-over");
      turnCard.classList.toggle("win", statusEl.classList.contains("is-win"));
      turnCard.classList.toggle("lose", statusEl.classList.contains("is-lose"));
      turnCard.classList.remove("bot");
    } else {
      turnCard.classList.remove("game-over", "win", "lose");
      if (mode === "solo") {
        whoLabel.textContent = tableOpen ? "Open table" : groupTitle(p1Group);
        turnCard.classList.remove("bot");
      } else if (mode === "local") {
        whoLabel.textContent = playerTurn ? "P1 turn" : "P2 turn";
        turnCard.classList.toggle("bot", !playerTurn);
      } else if (playerTurn) {
        whoLabel.textContent = "Your turn";
        turnCard.classList.remove("bot");
      } else {
        whoLabel.textContent = "Bot turn";
        turnCard.classList.add("bot");
      }
    }
    if (tableOpen) {
      hudEl.textContent = `Open table · Balls ${activeCount()} · ${eight}`;
    } else if (mode === "solo") {
      hudEl.textContent = `You: ${groupTitle(p1Group)} (${p1Left}) · ${eight}`;
    } else if (mode === "local") {
      hudEl.textContent = `P1: ${groupTitle(p1Group)} (${p1Left}) — P2: ${groupTitle(p2Group)} (${p2Left}) · ${eight}`;
    } else {
      hudEl.textContent = `You: ${groupTitle(p1Group)} (${p1Left}) — Bot: ${groupTitle(p2Group)} (${p2Left}) · ${eight}`;
    }
  }

  function canHumanAim() {
    if (gameOver || shotActive || cueAnim.active || !allStopped()) return false;
    if (balls.some((b) => b.sinking)) return false;
    if (mode === "ai" && !playerTurn) return false;
    return true;
  }

  function fillTray(el, list, emptyText) {
    if (!el) return;
    el.innerHTML = "";
    if (!list.length) {
      el.innerHTML = `<span class="tray-empty">${emptyText}</span>`;
      return;
    }
    for (const b of list) {
      const node = document.createElement("span");
      node.className = "tray-ball" + (b.isEight ? " eight" : b.stripe ? " stripe" : " solid");
      node.style.setProperty("--ball", b.color);
      node.textContent = String(b.number);
      node.title = b.isEight ? "8-ball" : `Ball ${b.number}`;
      el.appendChild(node);
    }
  }

  function renderTray() {
    fillTray(
      solidsTray,
      removed.filter((b) => !b.isEight && !b.stripe),
      "—",
    );
    fillTray(
      stripesTray,
      removed.filter((b) => !b.isEight && b.stripe),
      "—",
    );
    fillTray(
      eightTray,
      removed.filter((b) => b.isEight),
      "—",
    );
  }

  function allStopped() {
    return balls.every(
      (b) => b.pocketed || b.sinking || Math.hypot(b.vx, b.vy) < MIN_V,
    );
  }

  function placeCueInKitchen(b) {
    b.vx = 0;
    b.vy = 0;
    b.sinking = false;
    b.sinkT = 0;
    b.pocketed = false;
    b.scale = 1;

    const candidates = [
      { x: W * 0.26, y: H * 0.5 },
      { x: W * 0.3, y: H * 0.42 },
      { x: W * 0.3, y: H * 0.58 },
      { x: W * 0.22, y: H * 0.48 },
      { x: W * 0.34, y: H * 0.5 },
      { x: W * 0.28, y: H * 0.35 },
      { x: W * 0.28, y: H * 0.65 },
    ];

    let best = candidates[0];
    let bestScore = -Infinity;
    for (const spot of candidates) {
      if (nearPocket(spot.x, spot.y, POCKET_R + R + 14)) continue;
      let clear = 80;
      for (const o of balls) {
        if (o === b || o.pocketed || o.sinking) continue;
        clear = Math.min(clear, Math.hypot(o.x - spot.x, o.y - spot.y));
      }
      if (clear > bestScore) {
        bestScore = clear;
        best = spot;
      }
    }

    b.x = best.x;
    b.y = best.y;
    // Brief immunity so pocket magnets can't immediately re-swallow the cue.
    cueSafeUntil = time + 1.1;
  }

  function spawnImpact(x, y, power, kind) {
    impacts.push({ x, y, life: 1, power: Math.min(1.4, power / 14), kind: kind || "hit" });
    const n = 5 + Math.floor(Math.min(12, power));
    for (let i = 0; i < n; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const s = 1 + Math.random() * power * 0.3;
      sparks.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s - 0.3,
        life: 0.3 + Math.random() * 0.4,
        color: kind === "pocket" ? "#9ad0ff" : "#fff3c0",
        size: 1.4 + Math.random() * 2.2,
      });
    }
    shake = Math.min(6.5, shake + power * 0.16);
  }

  function beginSink(b, p) {
    if (b.sinking || b.pocketed) return;
    if (b.id === 0 && time < cueSafeUntil) return;
    b.sinking = true;
    b.sinkT = 0;
    b.sinkTx = p.x;
    b.sinkTy = p.y;
    b.vx = 0;
    b.vy = 0;
    spawnImpact(p.x, p.y, 11, "pocket");
    if (b.id === 0) {
      scratchedThisShot = true;
      statusEl.textContent = "Scratch — cue resets to the kitchen.";
      sfx("click");
    } else {
      const g = ballGroup(b);
      pocketedThisShot.push({
        number: b.number,
        stripe: !!b.stripe,
        isEight: !!b.isEight,
        color: b.color,
        group: g,
      });
      sfx(b.isEight ? "hit" : "score");
      if (b.isEight) statusEl.textContent = "Black 8 going down…";
      else statusEl.textContent = `${b.stripe ? "Stripe" : "Solid"} ${b.number} pocketed.`;
    }
  }

  function finishSink(b) {
    b.sinking = false;
    if (b.id === 0) {
      placeCueInKitchen(b);
      return;
    }
    b.pocketed = true;
    removed.push({
      number: b.number,
      color: b.color,
      stripe: b.stripe,
      isEight: b.isEight,
    });
    renderTray();
    updateHud();
  }

  function resolveBallBall(a, b) {
    if (a.sinking || b.sinking) return;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy) || 0.01;
    if (dist > a.r + b.r) return;
    const nx = dx / dist;
    const ny = dy / dist;
    const overlap = a.r + b.r - dist;
    a.x -= nx * overlap * 0.5;
    a.y -= ny * overlap * 0.5;
    b.x += nx * overlap * 0.5;
    b.y += ny * overlap * 0.5;
    const dvx = a.vx - b.vx;
    const dvy = a.vy - b.vy;
    const dn = dvx * nx + dvy * ny;
    if (dn < 0) return;
    a.vx -= dn * nx;
    a.vy -= dn * ny;
    b.vx += dn * nx;
    b.vy += dn * ny;
    a.spin += dn * 0.08;
    b.spin -= dn * 0.08;
    a.scale = Math.max(0.88, 1 - dn * 0.012);
    b.scale = Math.max(0.88, 1 - dn * 0.012);
    if (a.id === 0) noteFirstHit(b);
    else if (b.id === 0) noteFirstHit(a);
    if (dn > 1.2) {
      spawnImpact((a.x + b.x) / 2, (a.y + b.y) / 2, dn, "hit");
      if (dn > 4) sfx("hit");
      else if (dn > 2) sfx("click");
    }
  }

  function wallBounce(b) {
    if (nearPocket(b.x, b.y, POCKET_R + R + 8)) return; // let pockets swallow corner shots
    const minX = PAD + R;
    const maxX = W - PAD - R;
    const minY = PAD + R;
    const maxY = H - PAD - R;
    let hit = false;
    let hx = b.x;
    let hy = b.y;
    if (b.x < minX) {
      b.x = minX;
      b.vx = Math.abs(b.vx) * 0.86;
      hit = true;
      hx = minX - 2;
    }
    if (b.x > maxX) {
      b.x = maxX;
      b.vx = -Math.abs(b.vx) * 0.86;
      hit = true;
      hx = maxX + 2;
    }
    if (b.y < minY) {
      b.y = minY;
      b.vy = Math.abs(b.vy) * 0.86;
      hit = true;
      hy = minY - 2;
    }
    if (b.y > maxY) {
      b.y = maxY;
      b.vy = -Math.abs(b.vy) * 0.86;
      hit = true;
      hy = maxY + 2;
    }
    if (hit) {
      if (firstHit) railHitThisShot = true;
      const speed = Math.hypot(b.vx, b.vy);
      if (speed > 1.4) spawnImpact(hx, hy, speed, "rail");
    }
  }

  function checkPockets() {
    for (const b of balls) {
      if (b.pocketed || b.sinking) continue;
      if (b.id === 0 && time < cueSafeUntil) continue;
      for (const p of pockets) {
        const d = Math.hypot(b.x - p.x, b.y - p.y);
        // Generous catch + pull when very close so balls actually leave the table.
        if (d < POCKET_R - 1) {
          beginSink(b, p);
          break;
        }
        if (d < POCKET_R + 6) {
          const pull = 0.08;
          b.vx += ((p.x - b.x) / (d || 1)) * pull;
          b.vy += ((p.y - b.y) / (d || 1)) * pull;
        }
      }
    }
  }

  function stepSinks(dt) {
    for (const b of balls) {
      if (!b.sinking) continue;
      b.sinkT += dt;
      const u = Math.min(1, b.sinkT / 0.28);
      b.x += (b.sinkTx - b.x) * 0.35;
      b.y += (b.sinkTy - b.y) * 0.35;
      b.scale = 1 - u * 0.92;
      b.spin += 0.4;
      if (u >= 1) finishSink(b);
    }
  }

  function stepPhysics(dt) {
    stepSinks(dt);
    for (const b of balls) {
      if (b.pocketed || b.sinking) continue;
      b.x += b.vx;
      b.y += b.vy;
      b.vx *= FRICTION;
      b.vy *= FRICTION;
      b.spin += Math.hypot(b.vx, b.vy) * 0.045;
      b.scale += (1 - b.scale) * 0.22;
      if (Math.hypot(b.vx, b.vy) < MIN_V) {
        b.vx = 0;
        b.vy = 0;
      }
      checkPockets(); // before walls so corners can swallow
      if (!b.sinking) wallBounce(b);
    }
    for (let i = 0; i < balls.length; i += 1) {
      for (let j = i + 1; j < balls.length; j += 1) {
        if (balls[i].pocketed || balls[j].pocketed || balls[i].sinking || balls[j].sinking) continue;
        resolveBallBall(balls[i], balls[j]);
      }
    }
    checkPockets();
  }

  function applyShot(dx, dy, power) {
    const c = cue();
    if (!c) return;
    const sens = Number(sensEl.value) || 1;
    const len = Math.hypot(dx, dy) || 1;
    const cap = Math.min(power * sens, 22);
    c.vx = (dx / len) * cap * 0.55;
    c.vy = (dy / len) * cap * 0.55;
    spawnImpact(c.x, c.y, cap * 0.55, "cue");
    spawnThemeBurst(c.x, c.y, 14 + (cap | 0), cap / 10);
    sfx("launch");
  }

  function startStrike(dx, dy, power) {
    cueAnim.active = true;
    cueAnim.phase = "strike";
    cueAnim.t = 0;
    cueAnim.ang = Math.atan2(dy, dx);
    cueAnim.power = power;
    cueAnim.pull = Math.min(1, power / 18);
    cueAnim.strikeDx = dx;
    cueAnim.strikeDy = dy;
  }

  function updateCueAnim(dt) {
    if (!cueAnim.active) return;
    cueAnim.t += dt;
    if (cueAnim.phase === "strike") {
      if (cueAnim.t > 0.12) {
        applyShot(cueAnim.strikeDx, cueAnim.strikeDy, cueAnim.power);
        cueAnim.phase = "follow";
        cueAnim.t = 0;
      }
    } else if (cueAnim.phase === "follow" && cueAnim.t > 0.28) {
      cueAnim.active = false;
    }
  }

  function canvasPos(e) {
    const rect = cv.getBoundingClientRect();
    const t = e.touches ? e.touches[0] : e;
    return {
      x: ((t.clientX - rect.left) / rect.width) * W,
      y: ((t.clientY - rect.top) / rect.height) * H,
    };
  }

  function onDown(e) {
    if (!canHumanAim()) return;
    const c = cue();
    if (!c) return;
    const p = canvasPos(e);
    if (Math.hypot(p.x - c.x, p.y - c.y) > R * 3.6) return;
    aiming = true;
    aimOx = c.x;
    aimOy = c.y;
    dragX = p.x;
    dragY = p.y;
    e.preventDefault();
  }

  function onMove(e) {
    if (!aiming) return;
    const p = canvasPos(e);
    dragX = p.x;
    dragY = p.y;
    e.preventDefault();
  }

  function armShot() {
    pocketedThisShot = [];
    scratchedThisShot = false;
    firstHit = null;
    railHitThisShot = false;
    tableOpenAtShotStart = tableOpen;
    const sg = shooterGroup();
    shooterGroupAtShotStart = sg;
    mineLeftAtShotStart = tableOpen || !sg ? -1 : remainingInGroup(sg);
    shotActive = true;
  }

  function onUp(e) {
    if (!aiming) return;
    aiming = false;
    const dx = aimOx - dragX;
    const dy = aimOy - dragY;
    const hyp = Math.hypot(dx, dy);
    if (hyp > 2) {
      stickAim = Math.atan2(dy, dx);
      setStickPower(Math.min(1, hyp / 160));
    }
    const power = Math.min(22, hyp / 8);
    if (power > 0.4) {
      armShot();
      startStrike(dx, dy, power);
      if (mode === "local") statusEl.textContent = playerTurn ? "P1 stroke!" : "P2 stroke!";
      else statusEl.textContent = "Stroke!";
    }
    e.preventDefault();
  }

  cv.addEventListener("mousedown", onDown);
  cv.addEventListener("mousemove", onMove);
  window.addEventListener("mouseup", onUp);
  cv.addEventListener("touchstart", onDown, { passive: false });
  cv.addEventListener("touchmove", onMove, { passive: false });
  cv.addEventListener("touchend", onUp);

  function scheduleBot() {
    clearBotTimer();
    if (mode !== "ai" || playerTurn || shotActive || gameOver) return;
    statusEl.textContent = "Bot's turn…";
    botTimer = setTimeout(() => {
      botTimer = null;
      botShot();
    }, 700);
  }

  function botShot() {
    if (mode !== "ai" || playerTurn || shotActive || cueAnim.active || gameOver) return;
    const c = cue();
    const live = balls.filter((b) => !b.pocketed && !b.sinking && b.id > 0);
    if (!c || !live.length) {
      playerTurn = true;
      updateHud();
      statusEl.textContent = "Bot waits — your shot.";
      return;
    }
    const sg = p2Group;
    let pickFrom;
    if (tableOpen || !sg) {
      pickFrom = live.filter((b) => !b.isEight);
      if (!pickFrom.length) pickFrom = live;
    } else if (remainingInGroup(sg) === 0) {
      pickFrom = live.filter((b) => b.isEight);
    } else {
      pickFrom = live.filter((b) => !b.isEight && ballGroup(b) === sg);
      if (!pickFrom.length) pickFrom = live.filter((b) => !b.isEight);
    }
    let best = null;
    let bestScore = -Infinity;
    for (const t of pickFrom) {
      for (const p of pockets) {
        const toBall = Math.hypot(t.x - c.x, t.y - c.y) || 1;
        const toPocket = Math.hypot(p.x - t.x, p.y - t.y) || 1;
        const aimX = t.x - c.x + ((p.x - t.x) / toPocket) * R * 0.9;
        const aimY = t.y - c.y + ((p.y - t.y) / toPocket) * R * 0.9;
        const score = 220 / toBall + 160 / toPocket + Math.random() * 12;
        if (score > bestScore) {
          bestScore = score;
          best = { dx: aimX, dy: aimY, power: Math.min(18, 9 + toBall * 0.035 + Math.random() * 3) };
        }
      }
    }
    const shot = best || { dx: live[0].x - c.x, dy: live[0].y - c.y, power: 12 };
    armShot();
    startStrike(shot.dx, shot.dy, shot.power);
    statusEl.textContent = "Rack Bot winds up…";
  }

  function resolveTurn() {
    if (!shotActive || gameOver) return;
    if (cueAnim.active || !allStopped() || balls.some((b) => b.sinking)) return;
    shotActive = false;

    const objects = pocketedThisShot.filter((p) => !p.isEight);
    const eightDown = pocketedThisShot.some((p) => p.isEight);
    const scratch = scratchedThisShot;
    const name = shooterName();
    const openOrBreak = tableOpenAtShotStart || isBreakShot;
    isBreakShot = false;
    const foul = shotFoulInfo();

    // 8 on break / open table → re-spot (not a loss yet)
    if (eightDown && openOrBreak) {
      respotEight();
      passTurn(
        scratch
          ? `${name} scratched with the 8 on an open table — re-spotted.`
          : `${name} pocketed the 8 on an open table — re-spotted.`,
      );
      return;
    }

    // Groups assigned: pocketing the 8 decides the rack
    if (eightDown && !openOrBreak) {
      // Still had your set left → LOSS (this is the realistic early-8 rule)
      if (mineLeftAtShotStart > 0) {
        endGame(
          false,
          `${name} pocketed the 8 early with ${mineLeftAtShotStart} ball${mineLeftAtShotStart === 1 ? "" : "s"} left.`,
        );
        return;
      }
      // On the 8: scratch = LOSS
      if (scratch) {
        endGame(false, `${name} scratched while shooting the 8.`);
        return;
      }
      // On the 8: must hit 8 first
      if (firstHit && !firstHit.isEight) {
        endGame(false, `${name} missed the 8 first and pocketed it — foul loss.`);
        return;
      }
      endGame(true, `${name} legally pocketed the 8.`);
      return;
    }

    // Open table assignment (legal shot only)
    let assignedNow = false;
    if (tableOpen && objects.length && !foul.foul) {
      assignGroupsFrom(objects[0].group);
      assignedNow = true;
      const mine = shooterGroup();
      const theirs = playerTurn ? p2Group : p1Group;
      statusEl.textContent = `${name} is on ${groupTitle(mine)}! ${mode === "solo" ? "Clear them, then the 8." : `Opponent is on ${groupTitle(theirs)}.`}`;
    }

    // Any foul ends the turn (pocketed balls stay down)
    if (foul.foul) {
      updateHud();
      passTurn(
        mode === "solo"
          ? `Foul (${foul.reason}) — cue in kitchen if scratched.`
          : `Foul (${foul.reason}) —`,
      );
      return;
    }

    let keep = false;
    if (assignedNow) keep = true;
    else if (!tableOpen) {
      const sg = shooterGroup();
      keep = !!sg && objects.some((o) => o.group === sg);
    } else {
      keep = objects.length > 0;
    }

    updateHud();

    if (keep) {
      const sg = shooterGroup();
      if (!tableOpen && sg && remainingInGroup(sg) === 0 && eightStillOut()) {
        statusEl.textContent = `${name} cleared ${groupTitle(sg)} — now the 8 wins the rack.`;
      } else if (!assignedNow) {
        statusEl.textContent = `${name} keeps the table.`;
      }
      if (mode === "ai" && !playerTurn) scheduleBot();
      return;
    }

    passTurn(mode === "solo" ? "No count — shoot again." : "Miss —");
  }

  function cueOffset() {
    if (!cueAnim.active) return 0;
    if (cueAnim.phase === "strike") {
      const u = Math.min(1, cueAnim.t / 0.12);
      if (u < 0.55) return 18 + cueAnim.pull * 38 * (u / 0.55);
      return 18 + cueAnim.pull * 38 * (1 - (u - 0.55) / 0.45) - 24 * ((u - 0.55) / 0.45);
    }
    const u = Math.min(1, cueAnim.t / 0.28);
    return -16 * (1 - u) - 42 * u;
  }

  function cueStyle() {
    return CUE_STYLES[cueSel.value] || CUE_STYLES.maple;
  }

  function spawnThemeBurst(x, y, count, power) {
    const style = cueStyle();
    const n = count || 10;
    for (let i = 0; i < n; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const spd = (0.6 + Math.random() * 2.2) * (0.5 + (power || 1) * 0.4);
      themeFX.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - (style.theme === "flame" ? 0.8 : 0.2),
        life: 0.35 + Math.random() * 0.45,
        color: style.fx[(Math.random() * style.fx.length) | 0],
        size: 1.2 + Math.random() * 2.8,
        theme: style.theme,
      });
    }
  }

  function emitCueAura(c, ang, tipGap, back) {
    const style = cueStyle();
    if (style.theme === "wood") return;
    if (Math.random() > (aiming || cueAnim.active ? 0.55 : 0.15)) return;
    const along = tipGap + Math.random() * back * 0.85;
    const side = (Math.random() - 0.5) * 10;
    const wx = c.x + Math.cos(ang + Math.PI) * along + Math.cos(ang + Math.PI / 2) * side;
    const wy = c.y + Math.sin(ang + Math.PI) * along + Math.sin(ang + Math.PI / 2) * side;
    themeFX.push({
      x: wx,
      y: wy,
      vx: (Math.random() - 0.5) * 0.6 + (style.theme === "flame" ? Math.cos(ang + Math.PI) * 0.4 : 0),
      vy: (Math.random() - 0.5) * 0.6 - (style.theme === "flame" ? 0.7 : style.theme === "ice" ? -0.15 : 0.1),
      life: 0.25 + Math.random() * 0.4,
      color: style.fx[(Math.random() * style.fx.length) | 0],
      size: 1 + Math.random() * 2.4,
      theme: style.theme,
    });
  }

  function drawThemeFX(dt) {
    for (let i = themeFX.length - 1; i >= 0; i -= 1) {
      const p = themeFX[i];
      p.life -= dt * 1.6;
      p.x += p.vx;
      p.y += p.vy;
      if (p.theme === "flame") {
        p.vy -= 0.04;
        p.vx *= 0.98;
      } else if (p.theme === "ice") {
        p.vy += 0.01;
        p.vx *= 0.99;
      } else if (p.theme === "thunder") {
        p.vx *= 0.9;
        p.vy *= 0.9;
      }
      if (p.life <= 0) {
        themeFX.splice(i, 1);
        continue;
      }
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 1.4));
      if (p.theme === "thunder" && Math.random() > 0.5) {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x + (Math.random() - 0.5) * 10, p.y + (Math.random() - 0.5) * 10);
        ctx.stroke();
      } else {
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size * 2);
        g.addColorStop(0, p.color);
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }

  function isLegalObject(b) {
    if (!b || b.pocketed || b.sinking || b.id === 0) return false;
    if (tableOpen) return !b.isEight;
    const sg = shooterGroup();
    if (!sg) return !b.isEight;
    if (remainingInGroup(sg) === 0) return !!b.isEight;
    return !b.isEight && ballGroup(b) === sg;
  }

  function predictAim(cx, cy, dx, dy) {
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    let bestT = Infinity;
    let hit = null;
    for (const b of balls) {
      if (b.pocketed || b.sinking || b.id === 0) continue;
      const fx = b.x - cx;
      const fy = b.y - cy;
      const proj = fx * ux + fy * uy;
      if (proj < R * 0.5) continue;
      const cxp = cx + ux * proj;
      const cyp = cy + uy * proj;
      const dist = Math.hypot(b.x - cxp, b.y - cyp);
      const sumR = R * 2;
      if (dist >= sumR) continue;
      const back = Math.sqrt(Math.max(0, sumR * sumR - dist * dist));
      const t = proj - back;
      if (t > 0.5 && t < bestT) {
        bestT = t;
        hit = b;
      }
    }
    const maxT = 460;
    // cushion clip
    let railT = maxT;
    if (ux > 0.001) railT = Math.min(railT, (W - PAD - R - cx) / ux);
    if (ux < -0.001) railT = Math.min(railT, (PAD + R - cx) / ux);
    if (uy > 0.001) railT = Math.min(railT, (H - PAD - R - cy) / uy);
    if (uy < -0.001) railT = Math.min(railT, (PAD + R - cy) / uy);
    railT = Math.max(8, railT);
    if (hit && bestT < railT) {
      const gx = cx + ux * bestT;
      const gy = cy + uy * bestT;
      const ox = hit.x - gx;
      const oy = hit.y - gy;
      const oh = Math.hypot(ox, oy) || 1;
      return {
        ux,
        uy,
        t: bestT,
        ghost: { x: gx, y: gy },
        target: hit,
        leave: { x: ox / oh, y: oy / oh },
        legal: isLegalObject(hit),
      };
    }
    return {
      ux,
      uy,
      t: Math.min(maxT, railT),
      ghost: null,
      target: null,
      leave: null,
      legal: false,
      rail: { x: cx + ux * Math.min(maxT, railT), y: cy + uy * Math.min(maxT, railT) },
    };
  }

  function drawAimGuide(c, dx, dy) {
    const modeGuide = guideSel?.value || "full";
    if (modeGuide === "off") return;
    const hyp = Math.hypot(dx, dy) || 1;
    const pred = predictAim(c.x, c.y, dx, dy);
    const style = cueStyle();
    const lineCol = style.theme === "ice" ? "rgba(180,240,255,0.95)" : style.theme === "flame" ? "rgba(255,180,80,0.95)" : "rgba(255,230,120,0.95)";

    // Dotted aim path to ghost or rail
    const endX = pred.ghost ? pred.ghost.x : pred.rail.x;
    const endY = pred.ghost ? pred.ghost.y : pred.rail.y;
    ctx.strokeStyle = lineCol;
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 7]);
    ctx.beginPath();
    ctx.moveTo(c.x, c.y);
    ctx.lineTo(endX, endY);
    ctx.stroke();
    ctx.setLineDash([]);

    // Tick marks along the path
    const ticks = Math.min(12, Math.floor(pred.t / 28));
    for (let i = 1; i <= ticks; i += 1) {
      const t = (i / (ticks + 1)) * pred.t;
      const px = c.x + pred.ux * t;
      const py = c.y + pred.uy * t;
      ctx.fillStyle = `rgba(255,255,255,${0.25 + (i / ticks) * 0.35})`;
      ctx.beginPath();
      ctx.arc(px, py, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }

    if (modeGuide === "full" && pred.ghost && pred.target) {
      // Ghost cue ball at contact
      ctx.beginPath();
      ctx.arc(pred.ghost.x, pred.ghost.y, R, 0, Math.PI * 2);
      ctx.strokeStyle = pred.legal ? "rgba(80,255,160,0.9)" : "rgba(255,90,90,0.85)";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = pred.legal ? "rgba(80,255,160,0.12)" : "rgba(255,90,90,0.1)";
      ctx.fill();

      // Object ball leave direction
      const leaveLen = 55 + Math.min(50, hyp * 0.25);
      ctx.strokeStyle = pred.legal ? "rgba(120,255,200,0.85)" : "rgba(255,140,140,0.75)";
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 5]);
      ctx.beginPath();
      ctx.moveTo(pred.target.x, pred.target.y);
      ctx.lineTo(pred.target.x + pred.leave.x * leaveLen, pred.target.y + pred.leave.y * leaveLen);
      ctx.stroke();
      ctx.setLineDash([]);

      // Ring on target
      ctx.beginPath();
      ctx.arc(pred.target.x, pred.target.y, R + 4 + Math.sin(time * 6) * 1.5, 0, Math.PI * 2);
      ctx.strokeStyle = pred.legal ? "rgba(255,230,120,0.75)" : "rgba(255,100,100,0.7)";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Power meter
    const pow = Math.min(1, hyp / 160);
    ctx.fillStyle = "rgba(0,0,0,0.55)";
    ctx.fillRect(c.x - 50, c.y - R - 26, 100, 11);
    const pg = ctx.createLinearGradient(c.x - 50, 0, c.x + 50, 0);
    pg.addColorStop(0, "#3dff7a");
    pg.addColorStop(0.55, "#ffe14d");
    pg.addColorStop(1, "#ff4d4d");
    ctx.fillStyle = pg;
    ctx.fillRect(c.x - 50, c.y - R - 26, 100 * pow, 11);
    ctx.strokeStyle = "rgba(255,255,255,0.4)";
    ctx.strokeRect(c.x - 50, c.y - R - 26, 100, 11);
    ctx.fillStyle = "rgba(255,255,255,0.8)";
    ctx.font = "bold 9px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`${Math.round(pow * 100)}%`, c.x, c.y - R - 30);
  }

  function drawTargetHints() {
    if (shotActive || cueAnim.active || !allStopped()) return;
    if (mode === "ai" && !playerTurn) return;
    for (const b of balls) {
      if (!isLegalObject(b)) continue;
      const pulse = 0.35 + Math.sin(time * 3 + b.number) * 0.2;
      ctx.beginPath();
      ctx.arc(b.x, b.y, R + 5, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(80, 255, 180, ${pulse})`;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }

  function drawCueStick(c, dx, dy, animated) {
    const style = cueStyle();
    const pullLen = Math.min(155, Math.hypot(dx, dy) || 50);
    const ang = animated ? cueAnim.ang : Math.atan2(dy, dx);
    const back = animated ? 115 + cueAnim.pull * 52 : pullLen + 42;
    const tipGap = animated ? R + 6 + cueOffset() : R + 6 + Math.min(42, pullLen * 0.25);

    emitCueAura(c, ang, tipGap, back);

    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(ang + Math.PI);
    ctx.shadowColor = style.glow;
    ctx.shadowBlur = style.theme === "wood" ? 8 : 18;
    const grad = ctx.createLinearGradient(tipGap, -4, tipGap + back, 4);
    grad.addColorStop(0, style.tip);
    grad.addColorStop(0.08, style.shaft);
    grad.addColorStop(0.55, style.shaft);
    grad.addColorStop(1, style.theme === "ice" ? "#3a6a88" : style.theme === "void" ? "#05020a" : "#1a120c");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(tipGap, -2.2);
    ctx.lineTo(tipGap + back * 0.15, -3.5);
    ctx.lineTo(tipGap + back, -4.8);
    ctx.lineTo(tipGap + back, 4.8);
    ctx.lineTo(tipGap + back * 0.15, 3.5);
    ctx.lineTo(tipGap, 2.2);
    ctx.closePath();
    ctx.fill();

    // Theme overlays on shaft
    if (style.theme === "flame") {
      ctx.fillStyle = "rgba(255,120,0,0.35)";
      for (let i = 0; i < 5; i += 1) {
        const x = tipGap + 18 + i * (back / 6);
        ctx.beginPath();
        ctx.moveTo(x, -4);
        ctx.quadraticCurveTo(x + 4, -10 - Math.sin(time * 10 + i) * 3, x + 8, -3);
        ctx.lineTo(x + 8, 3);
        ctx.quadraticCurveTo(x + 4, 8, x, 4);
        ctx.fill();
      }
    } else if (style.theme === "ice") {
      ctx.strokeStyle = "rgba(220,250,255,0.55)";
      ctx.lineWidth = 1;
      for (let i = 0; i < 4; i += 1) {
        const x = tipGap + 30 + i * 22;
        ctx.beginPath();
        ctx.moveTo(x, -3);
        ctx.lineTo(x + 6, 0);
        ctx.lineTo(x, 3);
        ctx.stroke();
      }
    } else if (style.theme === "thunder") {
      ctx.strokeStyle = "rgba(255,255,255,0.7)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(tipGap + 20, -2);
      ctx.lineTo(tipGap + 40, 2);
      ctx.lineTo(tipGap + 55, -3);
      ctx.lineTo(tipGap + 80, 3);
      ctx.stroke();
    } else if (style.theme === "plasma" || style.theme === "neon") {
      ctx.strokeStyle = style.glow;
      ctx.lineWidth = 2;
      ctx.strokeRect(tipGap + 16, -5, back * 0.55, 10);
    }

    ctx.shadowBlur = 0;
    ctx.fillStyle = style.wrap;
    ctx.fillRect(tipGap + 24, -4.4, 28, 8.8);
    ctx.fillStyle = style.theme === "ice" ? "#e8f8ff" : "#efe6d6";
    ctx.fillRect(tipGap + 2, -2.7, 11, 5.4);
    ctx.fillStyle = style.tip;
    ctx.beginPath();
    ctx.arc(tipGap + 1, 0, 2.8, 0, Math.PI * 2);
    ctx.fill();
    if (animated && cueAnim.phase === "strike" && cueAnim.t > 0.07) {
      ctx.strokeStyle = "rgba(255,255,255,0.45)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i += 1) {
        ctx.beginPath();
        ctx.moveTo(tipGap - 8 - i * 10, -6 + i * 2);
        ctx.lineTo(tipGap + 4 - i * 6, -6 + i * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function shade(hex, amt) {
    const n = hex.replace("#", "");
    const full = n.length === 3 ? n.split("").map((c) => c + c).join("") : n;
    const num = parseInt(full, 16);
    const r = Math.max(0, Math.min(255, ((num >> 16) & 255) + amt));
    const g = Math.max(0, Math.min(255, ((num >> 8) & 255) + amt));
    const b = Math.max(0, Math.min(255, (num & 255) + amt));
    return `rgb(${r},${g},${b})`;
  }

  function drawBall(b) {
    if (b.pocketed) return;
    const s = b.r * Math.max(0.08, b.scale || 1);
    if (s < 1) return;
    const skin = ballSkinSel?.value || "classic";
    const moving = Math.hypot(b.vx, b.vy) > 0.4;

    // Soft elliptical contact shadow
    ctx.save();
    ctx.translate(b.x + 1.8, b.y + 3.2);
    ctx.scale(1.2, 0.48);
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.95, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(0,0,0,${0.4 * Math.min(1, b.scale)})`;
    ctx.fill();
    ctx.restore();

    // Aura under exotic skins
    if (skin === "magma" && (moving || b.isEight)) {
      const aura = ctx.createRadialGradient(b.x, b.y, s * 0.4, b.x, b.y, s * 2.1);
      aura.addColorStop(0, "rgba(255,100,0,0.35)");
      aura.addColorStop(1, "rgba(255,40,0,0)");
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(b.x, b.y, s * 2.1, 0, Math.PI * 2);
      ctx.fill();
      if (moving && Math.random() > 0.7) {
        themeFX.push({
          x: b.x + (Math.random() - 0.5) * s,
          y: b.y + (Math.random() - 0.5) * s,
          vx: (Math.random() - 0.5) * 0.8,
          vy: -0.6 - Math.random(),
          life: 0.3,
          color: Math.random() > 0.5 ? "#ff6a00" : "#ffd24d",
          size: 1.5,
          theme: "flame",
        });
      }
    } else if (skin === "frost") {
      const aura = ctx.createRadialGradient(b.x, b.y, s * 0.5, b.x, b.y, s * 1.85);
      aura.addColorStop(0, "rgba(180,240,255,0.2)");
      aura.addColorStop(1, "rgba(120,200,255,0)");
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(b.x, b.y, s * 1.85, 0, Math.PI * 2);
      ctx.fill();
    } else if (skin === "galaxy") {
      const aura = ctx.createRadialGradient(b.x, b.y, s * 0.3, b.x, b.y, s * 1.9);
      aura.addColorStop(0, "rgba(180,80,255,0.25)");
      aura.addColorStop(1, "rgba(40,0,80,0)");
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(b.x, b.y, s * 1.9, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.spin || 0);

    const body = ctx.createRadialGradient(-s * 0.4, -s * 0.45, s * 0.08, 0, 0, s);
    if (b.isEight) {
      if (skin === "galaxy") {
        body.addColorStop(0, "#6b3cff");
        body.addColorStop(0.45, "#1a0a30");
        body.addColorStop(1, "#000");
      } else if (skin === "magma") {
        body.addColorStop(0, "#ff9040");
        body.addColorStop(0.4, "#3a1008");
        body.addColorStop(1, "#0a0200");
      } else {
        body.addColorStop(0, "#555");
        body.addColorStop(0.4, "#1a1a1a");
        body.addColorStop(1, "#000");
      }
    } else if (b.number === 0) {
      if (skin === "chrome") {
        body.addColorStop(0, "#ffffff");
        body.addColorStop(0.35, "#d8dee8");
        body.addColorStop(0.7, "#9aa3b5");
        body.addColorStop(1, "#5a6270");
      } else if (skin === "frost") {
        body.addColorStop(0, "#ffffff");
        body.addColorStop(0.5, "#d9f4ff");
        body.addColorStop(1, "#8ec8e8");
      } else {
        body.addColorStop(0, "#ffffff");
        body.addColorStop(0.5, "#f4efe3");
        body.addColorStop(1, "#c4b89a");
      }
    } else if (b.stripe) {
      body.addColorStop(0, "#ffffff");
      body.addColorStop(0.35, skin === "chrome" ? "#e8eef8" : "#f5f5f5");
      body.addColorStop(1, skin === "chrome" ? "#9aa6b8" : "#c8c8c8");
    } else if (skin === "magma") {
      body.addColorStop(0, "#fff0c0");
      body.addColorStop(0.25, shade(b.color, 40));
      body.addColorStop(0.65, b.color);
      body.addColorStop(1, "#2a0800");
    } else if (skin === "frost") {
      body.addColorStop(0, "#ffffff");
      body.addColorStop(0.3, shade(b.color, 50));
      body.addColorStop(0.75, b.color);
      body.addColorStop(1, "#204858");
    } else if (skin === "galaxy") {
      body.addColorStop(0, "#ffe0ff");
      body.addColorStop(0.3, shade(b.color, 20));
      body.addColorStop(0.7, b.color);
      body.addColorStop(1, "#120028");
    } else if (skin === "chrome") {
      body.addColorStop(0, "#ffffff");
      body.addColorStop(0.25, shade(b.color, 60));
      body.addColorStop(0.55, b.color);
      body.addColorStop(1, shade(b.color, -60));
    } else {
      body.addColorStop(0, "#ffffff");
      body.addColorStop(0.22, shade(b.color, 30));
      body.addColorStop(0.7, b.color);
      body.addColorStop(1, shade(b.color, -45));
    }

    ctx.beginPath();
    ctx.arc(0, 0, s, 0, Math.PI * 2);
    ctx.fillStyle = body;
    ctx.fill();

    if (b.stripe && !b.isEight) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, s, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = b.color;
      ctx.fillRect(-s, -s * 0.36, s * 2, s * 0.72);
      ctx.restore();
    }

    if (skin === "galaxy" && !b.isEight) {
      ctx.fillStyle = "rgba(255,255,255,0.55)";
      for (let i = 0; i < 4; i += 1) {
        const a = (b.spin || 0) + i * 1.7;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * s * 0.45, Math.sin(a) * s * 0.45, 0.9, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (b.number > 0) {
      ctx.beginPath();
      ctx.arc(0, 0, b.isEight ? 5.4 : 4.8, 0, Math.PI * 2);
      ctx.fillStyle = "#f7f7f7";
      ctx.fill();
      ctx.fillStyle = "#111";
      ctx.font = b.isEight ? "bold 9px sans-serif" : "bold 8px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(b.number), 0, 0.5);
    }

    // Glossy specular
    ctx.beginPath();
    ctx.ellipse(-s * 0.34, -s * 0.4, s * 0.32, s * 0.2, -0.45, 0, Math.PI * 2);
    ctx.fillStyle = skin === "chrome" ? "rgba(255,255,255,0.9)" : "rgba(255,255,255,0.7)";
    ctx.fill();
    if (skin === "frost") {
      ctx.strokeStyle = "rgba(200,240,255,0.55)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, s - 1, 0.2, 1.4);
      ctx.stroke();
    }
    // Rim light
    ctx.beginPath();
    ctx.arc(0, 0, s - 0.5, 0, Math.PI * 2);
    ctx.strokeStyle = skin === "magma" ? "rgba(255,140,40,0.45)" : "rgba(255,255,255,0.18)";
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();
  }

  function drawTable() {
    // Deep wood apron
    const wood = ctx.createLinearGradient(0, 0, W, H);
    wood.addColorStop(0, "#6b4424");
    wood.addColorStop(0.45, "#3d2412");
    wood.addColorStop(1, "#24160a");
    ctx.fillStyle = wood;
    ctx.fillRect(0, 0, W, H);

    // Brass outer rail highlight
    ctx.strokeStyle = "rgba(220, 170, 70, 0.55)";
    ctx.lineWidth = 4;
    ctx.strokeRect(8, 8, W - 16, H - 16);

    // Inner cushion rail
    ctx.fillStyle = "#5a3418";
    ctx.fillRect(14, 14, W - 28, H - 28);
    ctx.fillStyle = "#2a170c";
    ctx.fillRect(22, 22, W - 44, H - 44);

    // Glossy felt
    const felt = feltSel.value || "#0f7a45";
    const fg = ctx.createRadialGradient(W * 0.4, H * 0.35, 30, W / 2, H / 2, W * 0.58);
    fg.addColorStop(0, shade(felt, 28));
    fg.addColorStop(0.45, felt);
    fg.addColorStop(1, shade(felt, -35));
    ctx.fillStyle = fg;
    ctx.fillRect(PAD - 2, PAD - 2, W - PAD * 2 + 4, H - PAD * 2 + 4);

    // Cloth grain
    ctx.strokeStyle = "rgba(255,255,255,0.035)";
    for (let y = PAD; y < H - PAD; y += 9) {
      ctx.beginPath();
      ctx.moveTo(PAD, y);
      ctx.lineTo(W - PAD, y);
      ctx.stroke();
    }

    // Diamond sights (Miniclip-style rail markers)
    ctx.fillStyle = "rgba(255, 220, 120, 0.85)";
    const diamonds = [
      [W * 0.25, PAD - 14],
      [W * 0.75, PAD - 14],
      [W * 0.25, H - PAD + 14],
      [W * 0.75, H - PAD + 14],
      [PAD - 14, H * 0.5],
      [W - PAD + 14, H * 0.5],
    ];
    for (const [dx, dy] of diamonds) {
      ctx.beginPath();
      ctx.moveTo(dx, dy - 4);
      ctx.lineTo(dx + 4, dy);
      ctx.lineTo(dx, dy + 4);
      ctx.lineTo(dx - 4, dy);
      ctx.closePath();
      ctx.fill();
    }

    // Kitchen / baulk line
    ctx.strokeStyle = "rgba(255,255,255,0.16)";
    ctx.setLineDash([6, 7]);
    ctx.beginPath();
    ctx.moveTo(W * 0.38, PAD + 8);
    ctx.lineTo(W * 0.38, H - PAD - 8);
    ctx.stroke();
    ctx.setLineDash([]);

    // Pockets with chrome rings
    for (const p of pockets) {
      const hole = ctx.createRadialGradient(p.x - 3, p.y - 3, 2, p.x, p.y, POCKET_R);
      hole.addColorStop(0, "#333");
      hole.addColorStop(0.55, "#0a0a0a");
      hole.addColorStop(1, "#000");
      ctx.beginPath();
      ctx.arc(p.x, p.y, POCKET_R, 0, Math.PI * 2);
      ctx.fillStyle = hole;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = "rgba(210, 170, 80, 0.7)";
      ctx.stroke();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = "rgba(255,255,255,0.15)";
      ctx.beginPath();
      ctx.arc(p.x - 2, p.y - 2, POCKET_R - 4, -Math.PI * 0.8, -Math.PI * 0.1);
      ctx.stroke();
    }
  }

  function drawImpacts() {
    for (let i = impacts.length - 1; i >= 0; i -= 1) {
      const im = impacts[i];
      im.life -= 0.05;
      if (im.life <= 0) {
        impacts.splice(i, 1);
        continue;
      }
      const u = 1 - im.life;
      const radius = 6 + u * (16 + im.power * 26);
      ctx.beginPath();
      ctx.arc(im.x, im.y, radius, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255,230,150,${im.life * 0.85})`;
      ctx.lineWidth = 2 + im.power * 2;
      ctx.stroke();
      const flash = ctx.createRadialGradient(im.x, im.y, 0, im.x, im.y, radius * 0.65);
      flash.addColorStop(0, `rgba(255,255,255,${im.life * 0.65})`);
      flash.addColorStop(0.45, `rgba(255,200,80,${im.life * 0.3})`);
      flash.addColorStop(1, "rgba(255,120,40,0)");
      ctx.fillStyle = flash;
      ctx.beginPath();
      ctx.arc(im.x, im.y, radius * 0.65, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = sparks.length - 1; i >= 0; i -= 1) {
      const s = sparks[i];
      s.life -= 0.032;
      s.x += s.vx;
      s.y += s.vy;
      s.vy += 0.12;
      if (s.life <= 0) {
        sparks.splice(i, 1);
        continue;
      }
      ctx.globalAlpha = Math.max(0, s.life);
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  let lastTs = 0;
  function draw(ts) {
    const dt = Math.min(0.05, ((ts || 0) - (lastTs || ts || 0)) / 1000) || 0.016;
    lastTs = ts || 0;
    time += dt;
    updateCueAnim(dt);
    if (shake > 0) shake *= 0.86;
    if (shake < 0.05) shake = 0;

    ctx.save();
    if (shake > 0) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);

    drawTable();
    drawTargetHints();
    for (const b of balls) drawBall(b);
    drawImpacts();
    drawThemeFX(dt);

    const c = cue();
    if (cueAnim.active && c) {
      drawCueStick(c, cueAnim.strikeDx, cueAnim.strikeDy, true);
    } else if (aiming && c) {
      const dx = aimOx - dragX;
      const dy = aimOy - dragY;
      drawAimGuide(c, dx, dy);
      drawCueStick(c, dx, dy, false);
    } else if (c && canHumanAim()) {
      if (aimHoldDir) {
        const speed = (aimHoldFast ? 2.4 : 1.1) * dt;
        stickAim = normAngle(stickAim + aimHoldDir * speed);
      }
      const shot = stickShotVector();
      drawAimGuide(c, shot.dx, shot.dy);
      drawCueStick(c, shot.dx, shot.dy, false);
    } else if (c && mode === "ai" && !playerTurn && !shotActive && !cueAnim.active && allStopped()) {
      drawCueStick(c, 42, 0, false);
    }

    ctx.restore();

    syncPadUI();
    resolveTurn();
    if (!allStopped() || balls.some((b) => b.sinking) || cueAnim.active) stepPhysics(dt);
    requestAnimationFrame(draw);
  }

  syncPadUI();
  resetRack();
  requestAnimationFrame(draw);
})();

/* global ArcadeSDK */
(function () {
  const canvas = document.getElementById("field");
  const ctx = canvas.getContext("2d");
  const W = canvas.width;
  const H = canvas.height;
  const statusEl = document.getElementById("status");
  const hudScore = document.getElementById("hudScore");
  const hudP2 = document.getElementById("hudP2");
  const hudBirds = document.getElementById("hudBirds");
  const hudStage = document.getElementById("hudStage");
  const hudTurn = document.getElementById("hudTurn");
  const overlay = document.getElementById("overlay");
  const screenMenu = document.getElementById("screenMenu");
  const screenHow = document.getElementById("screenHow");
  const screenLobby = document.getElementById("screenLobby");
  const screenResult = document.getElementById("screenResult");
  const roomMeta = document.getElementById("roomMeta");
  const lobbyStatus = document.getElementById("lobbyStatus");
  const readyBtn = document.getElementById("readyBtn");
  const resignBtn = document.getElementById("resignBtn");

  let arcade = null;
  let myUserId = "";
  const GRAV = 0.28;
  const GROUND = H - 64;
  const SLING = { x: 140, y: GROUND - 90 };

  /** @type {'menu'|'aim'|'fly'|'settle'|'clear'|'fail'|'lobby'} */
  let mode = "menu";
  /** @type {'solo'|'local'|'ai'|'online'} */
  let playMode = "solo";
  let stage = 1;
  let score = 0;
  let scores = { 1: 0, 2: 0 };
  let turnSeat = 1;
  let mySeat = 1;
  let birdsLeft = 0;
  let submitted = false;
  let settleT = 0;
  let pull = null;
  let bird = null;
  /** @type {any[]} */
  let shards = [];
  let specialUsed = false;
  let activePointerId = null;
  let pullArmed = false;
  /** @type {null|{t:number,fromX:number,fromY:number,px:number,py:number,remote:boolean}} */
  let releaseAnim = null;
  let stickAngle = -0.55;
  let stickPower = 0.6;
  const shotPad = document.getElementById("shotPad");
  const aimReadout = document.getElementById("aimReadout");
  const powerSlider = document.getElementById("powerSlider");
  const powerReadout = document.getElementById("powerReadout");
  const launchBtn = document.getElementById("launchBtn");
  let onlineStarted = false;
  let onlineFinished = false;
  let awaitingPeerShot = false;
  let shotReported = false;
  let wind = 0;
  /** @type {any[]} */
  let blocks = [];
  /** @type {any[]} */
  let grubs = [];
  /** @type {any[]} */
  let parts = [];
  /** @type {string[]} */
  let flock = [];
  const clouds = [
    { x: 80, y: 70, s: 1 },
    { x: 320, y: 50, s: 1.3 },
    { x: 560, y: 90, s: 0.9 },
    { x: 780, y: 60, s: 1.15 },
  ];

  const LEVELS = [
    {
      birds: ["red", "red", "yellow"],
      wind: 0,
      blocks: [
        { x: 620, y: GROUND - 40, w: 28, h: 80, hp: 28, kind: "wood" },
        { x: 700, y: GROUND - 40, w: 28, h: 80, hp: 28, kind: "wood" },
        { x: 620, y: GROUND - 100, w: 110, h: 22, hp: 22, kind: "wood" },
        { x: 655, y: GROUND - 130, w: 36, h: 36, hp: 16, kind: "glass" },
      ],
      grubs: [{ x: 660, y: GROUND - 22, r: 16 }],
    },
    {
      birds: ["red", "yellow", "blue", "red"],
      wind: 0,
      blocks: [
        { x: 580, y: GROUND - 50, w: 24, h: 100, hp: 34, kind: "wood" },
        { x: 640, y: GROUND - 50, w: 24, h: 100, hp: 34, kind: "wood" },
        { x: 700, y: GROUND - 50, w: 24, h: 100, hp: 34, kind: "wood" },
        { x: 580, y: GROUND - 120, w: 150, h: 20, hp: 26, kind: "wood" },
        { x: 610, y: GROUND - 160, w: 24, h: 70, hp: 40, kind: "stone" },
        { x: 670, y: GROUND - 160, w: 24, h: 70, hp: 40, kind: "stone" },
        { x: 610, y: GROUND - 200, w: 90, h: 18, hp: 18, kind: "glass" },
        { x: 640, y: GROUND - 230, w: 28, h: 28, hp: 12, kind: "tnt" },
      ],
      grubs: [
        { x: 640, y: GROUND - 22, r: 15 },
        { x: 640, y: GROUND - 145, r: 14 },
      ],
    },
    {
      birds: ["yellow", "red", "bomb", "yellow", "blue"],
      wind: 0.02,
      blocks: [
        { x: 560, y: GROUND - 45, w: 30, h: 90, hp: 30, kind: "wood" },
        { x: 620, y: GROUND - 45, w: 30, h: 90, hp: 30, kind: "wood" },
        { x: 680, y: GROUND - 45, w: 30, h: 90, hp: 30, kind: "wood" },
        { x: 740, y: GROUND - 45, w: 30, h: 90, hp: 30, kind: "wood" },
        { x: 560, y: GROUND - 110, w: 220, h: 20, hp: 28, kind: "wood" },
        { x: 590, y: GROUND - 150, w: 26, h: 70, hp: 45, kind: "stone" },
        { x: 650, y: GROUND - 150, w: 26, h: 70, hp: 45, kind: "stone" },
        { x: 710, y: GROUND - 150, w: 26, h: 70, hp: 45, kind: "stone" },
        { x: 590, y: GROUND - 190, w: 160, h: 18, hp: 20, kind: "glass" },
        { x: 640, y: GROUND - 230, w: 50, h: 50, hp: 22, kind: "glass" },
        { x: 655, y: GROUND - 70, w: 26, h: 26, hp: 10, kind: "tnt" },
      ],
      grubs: [
        { x: 600, y: GROUND - 22, r: 14 },
        { x: 700, y: GROUND - 22, r: 14 },
        { x: 650, y: GROUND - 215, r: 15 },
      ],
    },
    {
      birds: ["blue", "bomb", "yellow", "red", "blue", "bomb"],
      wind: -0.025,
      blocks: [
        { x: 540, y: GROUND - 40, w: 22, h: 80, hp: 32, kind: "wood" },
        { x: 590, y: GROUND - 40, w: 22, h: 80, hp: 32, kind: "stone" },
        { x: 640, y: GROUND - 40, w: 22, h: 80, hp: 32, kind: "wood" },
        { x: 690, y: GROUND - 40, w: 22, h: 80, hp: 32, kind: "stone" },
        { x: 740, y: GROUND - 40, w: 22, h: 80, hp: 32, kind: "wood" },
        { x: 540, y: GROUND - 100, w: 230, h: 18, hp: 30, kind: "wood" },
        { x: 570, y: GROUND - 140, w: 24, h: 70, hp: 48, kind: "stone" },
        { x: 660, y: GROUND - 140, w: 24, h: 70, hp: 48, kind: "stone" },
        { x: 570, y: GROUND - 180, w: 130, h: 16, hp: 16, kind: "glass" },
        { x: 610, y: GROUND - 210, w: 40, h: 40, hp: 14, kind: "tnt" },
        { x: 780, y: GROUND - 35, w: 40, h: 70, hp: 55, kind: "stone" },
      ],
      grubs: [
        { x: 565, y: GROUND - 22, r: 13 },
        { x: 715, y: GROUND - 22, r: 13 },
        { x: 620, y: GROUND - 125, r: 14 },
        { x: 800, y: GROUND - 22, r: 14 },
      ],
    },
    {
      birds: ["yellow", "bomb", "blue", "red", "yellow", "bomb", "blue"],
      wind: 0.035,
      blocks: [
        { x: 520, y: GROUND - 55, w: 26, h: 110, hp: 36, kind: "wood" },
        { x: 580, y: GROUND - 55, w: 26, h: 110, hp: 50, kind: "stone" },
        { x: 640, y: GROUND - 55, w: 26, h: 110, hp: 36, kind: "wood" },
        { x: 700, y: GROUND - 55, w: 26, h: 110, hp: 50, kind: "stone" },
        { x: 760, y: GROUND - 55, w: 26, h: 110, hp: 36, kind: "wood" },
        { x: 520, y: GROUND - 130, w: 280, h: 20, hp: 34, kind: "wood" },
        { x: 560, y: GROUND - 180, w: 22, h: 80, hp: 42, kind: "stone" },
        { x: 640, y: GROUND - 180, w: 22, h: 80, hp: 42, kind: "stone" },
        { x: 720, y: GROUND - 180, w: 22, h: 80, hp: 42, kind: "stone" },
        { x: 560, y: GROUND - 220, w: 200, h: 16, hp: 18, kind: "glass" },
        { x: 620, y: GROUND - 260, w: 60, h: 50, hp: 20, kind: "glass" },
        { x: 600, y: GROUND - 90, w: 30, h: 30, hp: 11, kind: "tnt" },
        { x: 680, y: GROUND - 90, w: 30, h: 30, hp: 11, kind: "tnt" },
      ],
      grubs: [
        { x: 550, y: GROUND - 22, r: 13 },
        { x: 650, y: GROUND - 22, r: 13 },
        { x: 750, y: GROUND - 22, r: 13 },
        { x: 600, y: GROUND - 165, r: 13 },
        { x: 650, y: GROUND - 245, r: 14 },
      ],
    },
    {
      birds: ["bomb", "blue", "yellow", "bomb", "red", "blue", "yellow", "bomb"],
      wind: -0.04,
      blocks: [
        { x: 500, y: GROUND - 45, w: 28, h: 90, hp: 40, kind: "stone" },
        { x: 560, y: GROUND - 45, w: 28, h: 90, hp: 34, kind: "wood" },
        { x: 620, y: GROUND - 45, w: 28, h: 90, hp: 40, kind: "stone" },
        { x: 680, y: GROUND - 45, w: 28, h: 90, hp: 34, kind: "wood" },
        { x: 740, y: GROUND - 45, w: 28, h: 90, hp: 40, kind: "stone" },
        { x: 800, y: GROUND - 45, w: 28, h: 90, hp: 50, kind: "stone" },
        { x: 500, y: GROUND - 115, w: 340, h: 22, hp: 36, kind: "wood" },
        { x: 540, y: GROUND - 165, w: 24, h: 80, hp: 48, kind: "stone" },
        { x: 620, y: GROUND - 165, w: 24, h: 80, hp: 48, kind: "stone" },
        { x: 700, y: GROUND - 165, w: 24, h: 80, hp: 48, kind: "stone" },
        { x: 540, y: GROUND - 210, w: 200, h: 18, hp: 22, kind: "glass" },
        { x: 600, y: GROUND - 260, w: 70, h: 60, hp: 24, kind: "glass" },
        { x: 580, y: GROUND - 80, w: 32, h: 32, hp: 12, kind: "tnt" },
        { x: 660, y: GROUND - 80, w: 32, h: 32, hp: 12, kind: "tnt" },
        { x: 740, y: GROUND - 80, w: 32, h: 32, hp: 12, kind: "tnt" },
      ],
      grubs: [
        { x: 530, y: GROUND - 22, r: 13 },
        { x: 630, y: GROUND - 22, r: 13 },
        { x: 730, y: GROUND - 22, r: 13 },
        { x: 820, y: GROUND - 22, r: 14 },
        { x: 580, y: GROUND - 150, r: 13 },
        { x: 635, y: GROUND - 245, r: 15 },
      ],
    },
  ];

  const DUEL_STAGE = 3; // vs modes use a mid fort

  function sfx(name) {
    try {
      window.ArcadeAudio?.play(name);
    } catch {
      /* optional */
    }
  }

  function hidePanels() {
    screenMenu.hidden = true;
    screenHow.hidden = true;
    screenLobby.hidden = true;
    screenResult.hidden = true;
  }

  function showMenu() {
    mode = "menu";
    playMode = "solo";
    hidePanels();
    screenMenu.hidden = false;
    overlay.hidden = false;
    overlay.classList.add("active");
    hudP2.hidden = true;
    hudTurn.hidden = true;
    statusEl.textContent = arcade
      ? `Hi, ${arcade.player.displayName} — pick a mode.`
      : "Pull the slingshot. Flatten the grubs.";
  }

  function duelHud() {
    return playMode === "local" || playMode === "ai" || playMode === "online";
  }

  function updateHud() {
    if (duelHud()) {
      hudScore.textContent = `P1 ${scores[1]}`;
      hudP2.hidden = false;
      hudP2.textContent = playMode === "ai" ? `CPU ${scores[2]}` : `P2 ${scores[2]}`;
      hudTurn.hidden = false;
      const mine = playMode === "online" ? mySeat === turnSeat : true;
      hudTurn.textContent =
        playMode === "online"
          ? turnSeat === mySeat
            ? "YOUR SHOT"
            : "THEIR SHOT"
          : playMode === "ai"
            ? turnSeat === 1
              ? "YOUR SHOT"
              : "CPU SHOT"
            : `P${turnSeat} SHOT`;
      void mine;
    } else {
      hudScore.textContent = `SCORE ${score}`;
      hudP2.hidden = true;
      hudTurn.hidden = true;
    }
    hudBirds.textContent = `BIRDS ${birdsLeft}`;
    hudStage.textContent = `STG ${stage}`;
  }

  function makeBlock(b) {
    let y = b.y;
    // Authored levels often clip into the ground — snap bottoms to the turf.
    if (y + b.h > GROUND) y = GROUND - b.h;
    return {
      x: b.x,
      y,
      w: b.w,
      h: b.h,
      vx: b.vx || 0,
      vy: b.vy || 0,
      hp: b.hp,
      maxHp: b.maxHp || b.hp,
      kind: b.kind,
      alive: b.alive !== false,
      sleeping: b.sleeping !== false,
    };
  }

  function wakeBlock(b, radius) {
    if (!b || !b.alive) return;
    b.sleeping = false;
    const r = radius || 70;
    for (const o of blocks) {
      if (!o.alive || o === b || !o.sleeping) continue;
      const dx = o.x + o.w / 2 - (b.x + b.w / 2);
      const dy = o.y + o.h / 2 - (b.y + b.h / 2);
      if (Math.hypot(dx, dy) < r) o.sleeping = false;
    }
  }

  function quietSettle(iters) {
    const n = iters || 36;
    for (let k = 0; k < n; k += 1) {
      for (const b of blocks) {
        if (!b.alive) continue;
        b.vy += GRAV * 0.9;
        b.x += b.vx;
        b.y += b.vy;
        b.vx *= 0.9;
        b.vy *= 0.9;
        if (b.y + b.h > GROUND) {
          b.y = GROUND - b.h;
          b.vy = 0;
          b.vx *= 0.5;
        }
      }
      for (let i = 0; i < blocks.length; i += 1) {
        for (let j = i + 1; j < blocks.length; j += 1) {
          const a = blocks[i];
          const b = blocks[j];
          if (!a.alive || !b.alive) continue;
          if (a.x + a.w < b.x || b.x + b.w < a.x || a.y + a.h < b.y || b.y + b.h < a.y) continue;
          const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
          const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
          if (ox < oy) {
            const push = ox / 2 + 0.1;
            if (a.x < b.x) {
              a.x -= push;
              b.x += push;
            } else {
              a.x += push;
              b.x -= push;
            }
            a.vx = b.vx = 0;
          } else {
            const push = oy / 2 + 0.1;
            if (a.y < b.y) {
              a.y -= push;
              b.y += push;
            } else {
              a.y += push;
              b.y -= push;
            }
            a.vy = b.vy = 0;
          }
        }
      }
    }
    for (const b of blocks) {
      if (!b.alive) continue;
      if (b.y + b.h > GROUND) b.y = GROUND - b.h;
      b.vx = 0;
      b.vy = 0;
      b.sleeping = true;
    }
  }

  function makeGrub(g) {
    return {
      x: g.x,
      y: g.y,
      r: g.r,
      vx: g.vx || 0,
      vy: g.vy || 0,
      alive: g.alive !== false,
      hurt: g.hurt || 0,
    };
  }

  function snapshotBlocks() {
    return blocks.map((b) => ({
      x: b.x,
      y: b.y,
      w: b.w,
      h: b.h,
      hp: b.hp,
      maxHp: b.maxHp,
      kind: b.kind,
      alive: b.alive,
      vx: b.vx,
      vy: b.vy,
      sleeping: !!b.sleeping,
    }));
  }

  function snapshotGrubs() {
    return grubs.map((g) => ({
      x: g.x,
      y: g.y,
      r: g.r,
      alive: g.alive,
      hurt: g.hurt,
      vx: g.vx,
      vy: g.vy,
    }));
  }

  function activeScore() {
    if (duelHud()) return scores[turnSeat];
    return score;
  }

  function addScore(n) {
    if (duelHud()) scores[turnSeat] += n;
    else score += n;
    updateHud();
  }

  function loadStage(n, fromSnapshot) {
    stage = n;
    const L = LEVELS[Math.min(LEVELS.length, n) - 1];
    wind = L.wind || 0;
    if (fromSnapshot) {
      flock = fromSnapshot.flock.slice();
      blocks = fromSnapshot.blocks.map(makeBlock);
      grubs = fromSnapshot.grubs.map(makeGrub);
      if (!fromSnapshot.blocks.some((b) => b.sleeping === false)) quietSettle(24);
      bird = null;
      if (fromSnapshot.birdKind) {
        bird = spawnBird(fromSnapshot.birdKind);
        mode = "aim";
      } else if (flock.length) {
        readyNextBird();
      } else {
        mode = "settle";
        settleT = 40;
      }
    } else {
      flock = L.birds.slice();
      birdsLeft = flock.length;
      blocks = L.blocks.map(makeBlock);
      grubs = L.grubs.map(makeGrub);
      quietSettle(40);
      bird = null;
      readyNextBird();
    }
    shards = [];
    pull = null;
    releaseAnim = null;
    activePointerId = null;
    pullArmed = false;
    parts.length = 0;
    specialUsed = false;
    settleT = 0;
    submitted = false;
    awaitingPeerShot = false;
    shotReported = false;
    stickAngle = -0.55;
    stickPower = 0.6;
    updateHud();
    syncPadUI();
  }

  function birdRadius(kind) {
    if (kind === "yellow") return 13;
    if (kind === "blue") return 12;
    if (kind === "bomb") return 16;
    return 15;
  }

  function spawnBird(kind) {
    return {
      x: SLING.x,
      y: SLING.y,
      r: birdRadius(kind),
      vx: 0,
      vy: 0,
      kind,
      flying: false,
      spent: false,
    };
  }

  function readyNextBird() {
    shards = [];
    if (flock.length === 0) {
      bird = null;
      mode = "settle";
      settleT = 90;
      return;
    }
    const kind = flock.shift();
    birdsLeft = flock.length + 1;
    bird = spawnBird(kind);
    specialUsed = false;
    mode = "aim";
    pull = null;
    updateHud();
    statusEl.textContent = birdHint(kind);
    if (playMode === "online" && onlineStarted && mySeat === 1) {
      arcade?.sendToRoom("stage-loaded", {
        stage,
        flock: flock.slice(),
        birdKind: kind,
        blocks: snapshotBlocks(),
        grubs: snapshotGrubs(),
      });
    }
  }

  function birdHint(kind) {
    if (kind === "yellow") return "Yellow dart — Space/tap mid-flight for turbo.";
    if (kind === "blue") return "Blue splitter — Space/tap mid-flight to split.";
    if (kind === "bomb") return "Bomb sparrow — Space/tap mid-flight to boom.";
    return "Pull back and release to launch.";
  }

  function startSolo() {
    playMode = "solo";
    score = 0;
    scores = { 1: 0, 2: 0 };
    turnSeat = 1;
    hidePanels();
    overlay.hidden = true;
    loadStage(1);
    arcade?.setStatus("Nest Siege campaign");
  }

  function startLocal() {
    playMode = "local";
    scores = { 1: 0, 2: 0 };
    turnSeat = 1;
    score = 0;
    hidePanels();
    overlay.hidden = true;
    loadStage(DUEL_STAGE);
    statusEl.textContent = "Local duel — P1 shoots first.";
    arcade?.setStatus("Nest Siege local 2P");
  }

  function startAi() {
    playMode = "ai";
    scores = { 1: 0, 2: 0 };
    turnSeat = 1;
    score = 0;
    hidePanels();
    overlay.hidden = true;
    loadStage(DUEL_STAGE);
    statusEl.textContent = "vs Computer — your shot.";
    arcade?.setStatus("Nest Siege vs CPU");
  }

  async function startOnline(onlineMode, code) {
    if (!arcade) {
      statusEl.textContent = "Open from ArcadeHub Play to go online.";
      return;
    }
    playMode = "online";
    onlineStarted = false;
    onlineFinished = false;
    scores = { 1: 0, 2: 0 };
    hidePanels();
    screenLobby.hidden = false;
    overlay.hidden = false;
    resignBtn.hidden = true;
    readyBtn.hidden = false;
    lobbyStatus.textContent = "Joining match…";
    statusEl.textContent = "Joining Nest Siege lobby…";
    try {
      const joined = await arcade.joinMatch({
        roomName: "nest_siege",
        mode: onlineMode,
        code,
      });
      if (!joined.roomId) throw new Error("Could not join room.");
      roomMeta.hidden = false;
      roomMeta.textContent = `Room ${joined.roomId}${joined.code ? ` · code ${joined.code}` : ""}`;
      arcade.setStatus("Nest Siege lobby");
      lobbyStatus.textContent = "Waiting for players — press Ready when both are here.";
    } catch (err) {
      statusEl.textContent = err instanceof Error ? err.message : "Matchmaking failed.";
      showMenu();
    }
  }

  function canControl() {
    if (mode !== "aim" && mode !== "fly") return false;
    if (playMode === "solo" || playMode === "local") return true;
    if (playMode === "ai") return turnSeat === 1;
    if (playMode === "online") return onlineStarted && !onlineFinished && mySeat === turnSeat;
    return false;
  }

  function launchFromPull(px, py, remote) {
    if (!bird || bird.flying || releaseAnim) return;
    sfx("launch");
    const dx = SLING.x - px;
    const dy = SLING.y - py;
    const power = Math.min(18, Math.hypot(dx, dy) / 8);
    const ang = Math.atan2(dy, dx);
    bird.vx = Math.cos(ang) * power * 1.15;
    bird.vy = Math.sin(ang) * power * 1.15;
    bird.flying = true;
    bird.x = SLING.x;
    bird.y = SLING.y;
    mode = "fly";
    pull = null;
    pullArmed = false;
    activePointerId = null;
    releaseAnim = null;
    shotReported = false;
    birdsLeft = flock.length;
    updateHud();
    syncPadUI();
    if (playMode === "online" && !remote && mySeat === turnSeat) {
      arcade?.sendToRoom("shoot", { px, py });
    }
  }

  function beginLaunch(px, py, remote) {
    if (!bird || bird.flying || mode !== "aim" || releaseAnim) return;
    const cpuTurn = playMode === "ai" && turnSeat === 2;
    // CPU / remote shots bypass canControl (human-only).
    if (!remote && !cpuTurn && !canControl()) return;
    const dx = SLING.x - px;
    const dy = SLING.y - py;
    if (Math.hypot(dx, dy) < 28) {
      // Too weak — cancel instead of soft double-taps.
      pull = null;
      pullArmed = false;
      if (bird) {
        bird.x = SLING.x;
        bird.y = SLING.y;
      }
      syncPadUI();
      return;
    }
    releaseAnim = {
      t: 0,
      fromX: px,
      fromY: py,
      px,
      py,
      remote: !!remote || cpuTurn,
    };
    pull = { x: px, y: py };
    pullArmed = false;
    activePointerId = null;
    mode = "aim";
    syncPadUI();
  }

  function launch() {
    if (!bird || !pull || mode !== "aim" || !canControl() || releaseAnim) return;
    beginLaunch(pull.x, pull.y, false);
  }

  function stickPullPoint() {
    const dist = 35 + stickPower * 95;
    return {
      x: SLING.x - Math.cos(stickAngle) * dist,
      y: SLING.y - Math.sin(stickAngle) * dist,
    };
  }

  function clampStickPull(p) {
    return {
      x: Math.max(SLING.x - 130, Math.min(SLING.x + 20, p.x)),
      y: Math.max(SLING.y - 25, Math.min(SLING.y + 120, p.y)),
    };
  }

  function syncPadFromPull(p) {
    const dx = SLING.x - p.x;
    const dy = SLING.y - p.y;
    const hyp = Math.hypot(dx, dy) || 1;
    stickAngle = Math.atan2(dy, dx);
    stickPower = Math.max(0.2, Math.min(1, hyp / 130));
    syncPadUI();
  }

  function applyStickPull() {
    if (!canControl() || mode !== "aim" || !bird || releaseAnim) return;
    const p = clampStickPull(stickPullPoint());
    pull = p;
    bird.x = p.x;
    bird.y = p.y;
    pullArmed = Math.hypot(SLING.x - p.x, SLING.y - p.y) >= 28;
    syncPadUI();
  }

  function syncPadUI() {
    if (!shotPad) return;
    const show = mode === "aim" || mode === "fly" || mode === "settle";
    shotPad.hidden = !show;
    const locked = !(mode === "aim" && canControl() && !releaseAnim);
    shotPad.classList.toggle("is-locked", locked);
    if (launchBtn) launchBtn.disabled = locked;
    if (aimReadout) {
      const deg = Math.round((-stickAngle * 180) / Math.PI);
      aimReadout.textContent = `${deg}°`;
    }
    if (powerSlider) powerSlider.value = String(Math.round(stickPower * 100));
    if (powerReadout) powerReadout.textContent = `${Math.round(stickPower * 100)}%`;
  }

  function burst(x, y, n, color) {
    for (let i = 0; i < n; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const s = 1 + Math.random() * 4;
      parts.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s - 1,
        life: 20 + Math.random() * 20,
        color,
      });
    }
  }

  function explode(x, y, radius, force) {
    burst(x, y, 28, "#ff6b2a");
    sfx("hit");
    for (const b of blocks) {
      if (!b.alive) continue;
      const cx = b.x + b.w / 2;
      const cy = b.y + b.h / 2;
      const d = Math.hypot(cx - x, cy - y);
      if (d > radius) continue;
      wakeBlock(b, radius);
      const falloff = 1 - d / radius;
      damageBlock(b, force * falloff, (cx - x) / (d || 1), (cy - y) / (d || 1));
      b.vx += ((cx - x) / (d || 1)) * force * 0.25 * falloff;
      b.vy += ((cy - y) / (d || 1)) * force * 0.2 * falloff - 1;
    }
    for (const g of grubs) {
      if (!g.alive) continue;
      const d = Math.hypot(g.x - x, g.y - y);
      if (d < radius) crushGrub(g, force * (1 - d / radius));
    }
  }

  function damageBlock(b, amount, nx, ny) {
    if (!b.alive) return;
    wakeBlock(b, 90);
    const resist = b.kind === "stone" ? 0.55 : b.kind === "glass" ? 1.4 : b.kind === "tnt" ? 1.2 : 1;
    b.hp -= amount * resist;
    b.vx += nx * amount * 0.15;
    b.vy += ny * amount * 0.12 - 0.4;
    if (b.hp <= 0) {
      b.alive = false;
      const pts = b.kind === "stone" ? 80 : b.kind === "glass" ? 40 : b.kind === "tnt" ? 90 : 55;
      addScore(pts);
      const col = b.kind === "glass" ? "#9ad8ff" : b.kind === "tnt" ? "#ff5533" : "#c48a3a";
      burst(b.x + b.w / 2, b.y + b.h / 2, 12, col);
      if (b.kind === "tnt") explode(b.x + b.w / 2, b.y + b.h / 2, 90, 16);
    }
  }

  function crushGrub(g, force) {
    if (!g.alive) return;
    g.hurt += force;
    g.vx += (Math.random() - 0.5) * force * 0.2;
    g.vy -= force * 0.08;
    if (g.hurt > 12 || force > 9) {
      g.alive = false;
      addScore(500);
      burst(g.x, g.y, 20, "#6bcf4a");
      statusEl.textContent = "Grub flattened!";
      sfx("score");
    }
  }

  function circleRect(cx, cy, cr, b) {
    const nx = Math.max(b.x, Math.min(cx, b.x + b.w));
    const ny = Math.max(b.y, Math.min(cy, b.y + b.h));
    const dx = cx - nx;
    const dy = cy - ny;
    return dx * dx + dy * dy <= cr * cr;
  }

  function applySpecial(remote) {
    if (specialUsed || !bird || !bird.flying || bird.spent) return false;
    if (!remote && !canControl()) return false;
    if (bird.kind === "yellow") {
      specialUsed = true;
      const sp = Math.hypot(bird.vx, bird.vy) || 1;
      bird.vx = (bird.vx / sp) * 22;
      bird.vy = (bird.vy / sp) * 22;
      burst(bird.x, bird.y, 10, "#ffd400");
      statusEl.textContent = "Turbo dart!";
      sfx("click");
      if (!remote && playMode === "online") arcade?.sendToRoom("special", {});
      return true;
    }
    if (bird.kind === "blue") {
      specialUsed = true;
      const ang = Math.atan2(bird.vy, bird.vx);
      for (const off of [-0.45, 0, 0.45]) {
        shards.push({
          x: bird.x,
          y: bird.y,
          r: 8,
          vx: Math.cos(ang + off) * 16,
          vy: Math.sin(ang + off) * 16,
          kind: "blue",
          flying: true,
          spent: false,
        });
      }
      bird.spent = true;
      bird.flying = false;
      burst(bird.x, bird.y, 14, "#4fc3f7");
      statusEl.textContent = "Splitter!";
      sfx("click");
      if (!remote && playMode === "online") arcade?.sendToRoom("special", {});
      return true;
    }
    if (bird.kind === "bomb") {
      specialUsed = true;
      explode(bird.x, bird.y, 110, 18);
      bird.spent = true;
      bird.flying = false;
      mode = "settle";
      settleT = 80;
      statusEl.textContent = "Boom!";
      if (!remote && playMode === "online") arcade?.sendToRoom("special", {});
      return true;
    }
    return false;
  }

  function collideProjectile(p) {
    p.vy += GRAV;
    p.vx += wind;
    p.x += p.vx;
    p.y += p.vy;
    p.vx *= 0.998;
    if (p.y + p.r > GROUND) {
      p.y = GROUND - p.r;
      p.vy *= -0.35;
      p.vx *= 0.7;
      if (p.kind === "bomb" && !specialUsed && Math.abs(p.vy) > 4) {
        applySpecial(playMode === "online" && mySeat !== turnSeat);
      }
      if (Math.abs(p.vy) < 1.2 && Math.abs(p.vx) < 1.2) {
        p.spent = true;
        return "spent";
      }
    }
    if (p.x > W + 80 || p.x < -80 || p.y > H + 80) {
      p.spent = true;
      return "spent";
    }
    for (const b of blocks) {
      if (!b.alive) continue;
      if (!circleRect(p.x, p.y, p.r, b)) continue;
      wakeBlock(b, 100);
      const speed = Math.hypot(p.vx, p.vy);
      const cx = b.x + b.w / 2;
      const cy = b.y + b.h / 2;
      const nx = p.x - cx;
      const ny = p.y - cy;
      const len = Math.hypot(nx, ny) || 1;
      damageBlock(b, speed * 1.8, nx / len, ny / len);
      if (p.kind === "bomb" && !specialUsed && speed > 5) {
        applySpecial(playMode === "online" && mySeat !== turnSeat);
        return "spent";
      }
      p.vx *= -0.35;
      p.vy *= -0.25;
      p.x += (nx / len) * 6;
      p.y += (ny / len) * 6;
      if (speed < 3) {
        p.spent = true;
        return "spent";
      }
    }
    for (const g of grubs) {
      if (!g.alive) continue;
      if (Math.hypot(g.x - p.x, g.y - p.y) < g.r + p.r) {
        crushGrub(g, Math.hypot(p.vx, p.vy) * 1.4);
        p.vx *= 0.5;
        p.vy *= 0.5;
      }
    }
    return "ok";
  }

  function stepPhysics() {
    if (bird && bird.flying && !bird.spent) {
      if (collideProjectile(bird) === "spent") {
        mode = "settle";
        settleT = 70;
      }
    }
    for (let i = shards.length - 1; i >= 0; i -= 1) {
      const s = shards[i];
      if (s.spent) {
        shards.splice(i, 1);
        continue;
      }
      if (collideProjectile(s) === "spent") s.spent = true;
    }
    if (shards.length && (!bird || bird.spent) && shards.every((s) => s.spent)) {
      mode = "settle";
      settleT = 60;
      shards = [];
    }

    for (const b of blocks) {
      if (!b.alive) continue;
      if (b.sleeping) continue;
      b.vy += GRAV * 0.9;
      b.x += b.vx;
      b.y += b.vy;
      b.vx *= 0.98;
      b.vy *= 0.98;
      if (b.y + b.h > GROUND) {
        b.y = GROUND - b.h;
        if (Math.abs(b.vy) > 5.5) {
          b.hp -= Math.abs(b.vy) * 1.2;
          if (b.hp <= 0) {
            b.alive = false;
            addScore(b.kind === "tnt" ? 60 : 30);
            burst(b.x + b.w / 2, b.y + b.h / 2, 8, b.kind === "tnt" ? "#ff5533" : "#c48a3a");
            if (b.kind === "tnt") explode(b.x + b.w / 2, b.y + b.h / 2, 90, 14);
          }
        }
        b.vy *= -0.2;
        b.vx *= 0.65;
        if (Math.abs(b.vy) < 0.8 && Math.abs(b.vx) < 0.8) {
          b.vx = 0;
          b.vy = 0;
          b.sleeping = true;
        }
      }
      if (b.x < 400) {
        b.x = 400;
        b.vx *= -0.4;
      }
      if (b.x + b.w > W - 20) {
        b.x = W - 20 - b.w;
        b.vx *= -0.4;
      }
    }

    for (let i = 0; i < blocks.length; i += 1) {
      for (let j = i + 1; j < blocks.length; j += 1) {
        const a = blocks[i];
        const b = blocks[j];
        if (!a.alive || !b.alive) continue;
        if (a.sleeping && b.sleeping) continue;
        if (a.x + a.w < b.x || b.x + b.w < a.x || a.y + a.h < b.y || b.y + b.h < a.y) continue;
        a.sleeping = false;
        b.sleeping = false;
        const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
        const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
        if (ox < oy) {
          const push = ox / 2;
          if (a.x < b.x) {
            a.x -= push;
            b.x += push;
          } else {
            a.x += push;
            b.x -= push;
          }
          const impact = Math.abs(a.vx - b.vx);
          if (impact > 2) {
            damageBlock(a, impact, -1, 0);
            damageBlock(b, impact, 1, 0);
          }
          const tmp = a.vx;
          a.vx = b.vx * 0.6;
          b.vx = tmp * 0.6;
        } else {
          const push = oy / 2;
          if (a.y < b.y) {
            a.y -= push;
            b.y += push;
          } else {
            a.y += push;
            b.y -= push;
          }
          const impact = Math.abs(a.vy - b.vy);
          if (impact > 2.5) {
            damageBlock(a, impact * 1.2, 0, -1);
            damageBlock(b, impact * 1.2, 0, 1);
          }
          const tmp = a.vy;
          a.vy = b.vy * 0.5;
          b.vy = tmp * 0.5;
        }
      }
    }

    for (const g of grubs) {
      if (!g.alive) continue;
      g.vy += GRAV;
      g.x += g.vx;
      g.y += g.vy;
      g.vx *= 0.96;
      if (g.y + g.r > GROUND) {
        if (g.vy > 6) crushGrub(g, g.vy);
        g.y = GROUND - g.r;
        g.vy *= -0.2;
        g.vx *= 0.7;
      }
      for (const b of blocks) {
        if (!b.alive) continue;
        if (!circleRect(g.x, g.y, g.r, b)) continue;
        if (g.y < b.y + 8) {
          g.y = b.y - g.r;
          g.vy = 0;
          g.x += b.vx * 0.5;
          if (Math.hypot(b.vx, b.vy) > 3) crushGrub(g, Math.hypot(b.vx, b.vy));
        } else {
          const cx = b.x + b.w / 2;
          g.vx += g.x < cx ? -1.2 : 1.2;
        }
      }
    }

    for (let i = parts.length - 1; i >= 0; i -= 1) {
      const p = parts[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.12;
      p.life -= 1;
      if (p.life <= 0) parts.splice(i, 1);
    }
  }

  function finishDuel(cleared) {
    const title = cleared ? "Fort cleared!" : "Flock spent!";
    const winner =
      scores[1] === scores[2] ? (cleared ? turnSeat : 0) : scores[1] > scores[2] ? 1 : 2;
    let sub = `P1 ${scores[1]} · P2 ${scores[2]}`;
    if (playMode === "ai") sub = `You ${scores[1]} · CPU ${scores[2]}`;
    if (winner === 0) sub += " — draw.";
    else if (playMode === "ai") sub += winner === 1 ? " — you win!" : " — CPU wins.";
    else if (playMode === "online") sub += winner === mySeat ? " — you win!" : " — you lose.";
    else sub += ` — P${winner} wins!`;
    mode = cleared ? "clear" : "fail";
    hidePanels();
    document.getElementById("resultTitle").textContent = title;
    document.getElementById("resultSub").textContent = sub;
    document.getElementById("nextBtn").hidden = true;
    document.getElementById("againBtn").hidden = playMode === "online";
    screenResult.hidden = false;
    overlay.hidden = false;
    sfx(cleared || winner === mySeat || winner === 1 ? "win" : "lose");
  }

  function finishSolo(cleared) {
    hidePanels();
    if (cleared) {
      mode = "clear";
      const bonus = flock.length * 300 + (bird && !bird.spent && !bird.flying ? 300 : 0);
      score += bonus + 200;
      updateHud();
      document.getElementById("resultTitle").textContent = "Stage clear!";
      document.getElementById("resultSub").textContent =
        `All grubs gone — score ${score}` + (bonus ? ` (+${bonus} bird bonus)` : "");
      document.getElementById("nextBtn").hidden = stage >= LEVELS.length;
      document.getElementById("nextBtn").textContent =
        stage >= LEVELS.length ? "Done" : "Next stage";
      document.getElementById("againBtn").hidden = false;
      sfx("win");
      if (!submitted && arcade) {
        submitted = true;
        arcade.submitScore(score).catch(() => undefined);
      }
    } else {
      mode = "fail";
      document.getElementById("resultTitle").textContent = "Out of birds";
      document.getElementById("resultSub").textContent = `Grubs remain. Score ${score}.`;
      document.getElementById("nextBtn").hidden = true;
      document.getElementById("againBtn").hidden = false;
      sfx("lose");
      if (!submitted && arcade) {
        submitted = true;
        arcade.submitScore(score).catch(() => undefined);
      }
    }
    screenResult.hidden = false;
    overlay.hidden = false;
  }

  function reportOnlineEnd(cleared, failed) {
    if (playMode !== "online" || mySeat !== turnSeat) return;
    arcade?.sendToRoom("endShot", {
      score: scores[mySeat],
      flock,
      birdKind: null,
      blocks: snapshotBlocks(),
      grubs: snapshotGrubs(),
      cleared,
      failed,
    });
  }

  function advanceAfterShot() {
    if (playMode === "solo") {
      readyNextBird();
      return;
    }
    // Duel: switch seats when birds remain.
    if (flock.length > 0) {
      turnSeat = turnSeat === 1 ? 2 : 1;
      readyNextBird();
      if (playMode === "online" && mySeat === turnSeat) {
        // server already flipped; local prediction ok
      } else if (playMode === "online") {
        // wait for state — but we already advanced locally for shooter;
        // peer gets state from endShot
      }
      if (playMode === "ai" && turnSeat === 2) {
        statusEl.textContent = "CPU is lining up…";
        scheduleAiShoot(700);
      } else if (playMode === "local") {
        statusEl.textContent = `P${turnSeat}'s shot.`;
      }
      updateHud();
      return;
    }
    // No birds left with grubs still alive → fail path handled by caller
    readyNextBird();
  }

  function scheduleAiShoot(delay, tries) {
    const left = tries == null ? 8 : tries;
    window.setTimeout(() => {
      if (playMode !== "ai" || turnSeat !== 2) return;
      if (mode === "fly" || mode === "settle" || mode === "clear" || mode === "fail") return;
      if (mode !== "aim" || !bird || releaseAnim) {
        if (left > 0) scheduleAiShoot(280, left - 1);
        return;
      }
      aiShoot();
      // If launch still didn't start (edge race), retry.
      window.setTimeout(() => {
        if (playMode === "ai" && turnSeat === 2 && mode === "aim" && bird && !releaseAnim && left > 0) {
          scheduleAiShoot(120, left - 1);
        }
      }, 180);
    }, delay);
  }

  function checkEnd() {
    const aliveGrubs = grubs.some((g) => g.alive);
    if (!aliveGrubs) {
      if (mode === "clear" || mode === "fail") return;
      if (playMode === "solo") {
        const bonus = flock.length * 300;
        addScore((bonus || 0) + 200);
      } else {
        addScore(400);
      }
      if (playMode === "online") {
        if (!shotReported && mySeat === turnSeat) {
          shotReported = true;
          reportOnlineEnd(true, false);
        }
        mode = "clear";
      } else if (playMode === "solo") finishSolo(true);
      else finishDuel(true);
      return;
    }
    if (mode === "settle") {
      settleT -= 1;
      const moving =
        (bird && bird.flying && !bird.spent && (Math.abs(bird.vx) > 0.8 || Math.abs(bird.vy) > 0.8)) ||
        shards.some((s) => !s.spent && (Math.abs(s.vx) > 0.8 || Math.abs(s.vy) > 0.8)) ||
        blocks.some((b) => b.alive && (Math.abs(b.vx) > 0.6 || Math.abs(b.vy) > 0.6));
      if (settleT <= 0 && !moving) {
        const out =
          flock.length === 0 &&
          (!bird || bird.spent) &&
          shards.every((s) => s.spent);
        if (out) {
          if (playMode === "online") {
            if (!shotReported) {
              shotReported = true;
              reportOnlineEnd(false, true);
            }
            mode = "fail";
          } else if (playMode === "solo") finishSolo(false);
          else finishDuel(false);
        } else if (playMode === "online") {
          if (!shotReported && mySeat === turnSeat) {
            shotReported = true;
            arcade?.sendToRoom("endShot", {
              score: scores[mySeat],
              flock,
              birdKind: null,
              blocks: snapshotBlocks(),
              grubs: snapshotGrubs(),
              cleared: false,
              failed: false,
            });
          }
          // Hold until room state arrives with the next aim phase.
          settleT = 30;
        } else {
          advanceAfterShot();
        }
      }
    }
  }

  function aiShoot() {
    if (playMode !== "ai" || turnSeat !== 2 || mode !== "aim" || !bird || releaseAnim) return;
    const target = grubs.find((g) => g.alive) || { x: 680, y: GROUND - 80 };
    // Pull back hard enough to clear the min-power gate in beginLaunch.
    const aimX = SLING.x - 85 - Math.random() * 35;
    const aimY = SLING.y + 35 + Math.random() * 55;
    void target;
    beginLaunch(aimX, aimY, true);
    window.setTimeout(() => {
      if (mode === "fly" && bird && !specialUsed && (bird.kind === "yellow" || bird.kind === "bomb" || bird.kind === "blue")) {
        if (Math.random() > 0.35) applySpecial(false);
      }
    }, 700 + Math.random() * 500);
  }

  function drawSky() {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#5aa8e8");
    g.addColorStop(0.5, "#9ccfee");
    g.addColorStop(1, "#d5ecfa");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    for (const c of clouds) {
      ctx.fillStyle = "rgba(255,255,255,0.78)";
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, 38 * c.s, 18 * c.s, 0, 0, Math.PI * 2);
      ctx.ellipse(c.x + 28 * c.s, c.y + 4, 30 * c.s, 16 * c.s, 0, 0, Math.PI * 2);
      ctx.ellipse(c.x - 24 * c.s, c.y + 6, 26 * c.s, 14 * c.s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // far trees
    for (let i = 0; i < 8; i += 1) {
      const tx = 40 + i * 120;
      ctx.fillStyle = "#3d8a45";
      ctx.beginPath();
      ctx.moveTo(tx, GROUND - 8);
      ctx.lineTo(tx + 22, GROUND - 70 - (i % 3) * 10);
      ctx.lineTo(tx + 44, GROUND - 8);
      ctx.fill();
    }
    ctx.fillStyle = "#5aa05a";
    ctx.beginPath();
    ctx.moveTo(0, GROUND + 10);
    ctx.quadraticCurveTo(200, GROUND - 40, 420, GROUND + 5);
    ctx.quadraticCurveTo(700, GROUND - 55, W, GROUND);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.fill();
    ctx.fillStyle = "#3d7a3d";
    ctx.fillRect(0, GROUND, W, H - GROUND);
    ctx.fillStyle = "#2f5f2f";
    ctx.fillRect(0, GROUND, W, 6);
    if (wind) {
      ctx.fillStyle = "rgba(20,40,60,0.55)";
      ctx.font = "12px Trebuchet MS,sans-serif";
      ctx.fillText(wind > 0 ? "Wind →" : "← Wind", W - 70, 24);
    }
  }

  function drawAimPreview(px, py) {
    const dx = SLING.x - px;
    const dy = SLING.y - py;
    const power = Math.min(18, Math.hypot(dx, dy) / 8) * 1.15;
    const ang = Math.atan2(dy, dx);
    let x = SLING.x;
    let y = SLING.y;
    let vx = Math.cos(ang) * power;
    let vy = Math.sin(ang) * power;
    ctx.fillStyle = "rgba(255,225,77,0.85)";
    for (let i = 0; i < 14; i += 1) {
      vy += GRAV;
      vx += wind;
      x += vx;
      y += vy;
      vx *= 0.998;
      if (y > GROUND) break;
      ctx.beginPath();
      ctx.arc(x, y, Math.max(1.2, 3.2 - i * 0.12), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawSling() {
    ctx.strokeStyle = "#4a3020";
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(SLING.x - 18, GROUND);
    ctx.lineTo(SLING.x - 10, SLING.y - 10);
    ctx.lineTo(SLING.x + 10, SLING.y - 10);
    ctx.lineTo(SLING.x + 18, GROUND);
    ctx.stroke();
    ctx.fillStyle = "#6b4428";
    ctx.fillRect(SLING.x - 6, SLING.y - 14, 12, 50);
    const anchorL = { x: SLING.x - 16, y: SLING.y - 8 };
    const anchorR = { x: SLING.x + 16, y: SLING.y - 8 };
    let hold = null;
    if (releaseAnim) {
      const u = Math.min(1, releaseAnim.t / 0.14);
      const ease = 1 - (1 - u) * (1 - u);
      // Snap past the fork for a punchy release.
      const over = u < 0.7 ? ease : 1 - (u - 0.7) / 0.3 * 0.35;
      hold = {
        x: releaseAnim.fromX + (SLING.x - releaseAnim.fromX) * over * 1.08,
        y: releaseAnim.fromY + (SLING.y - releaseAnim.fromY) * over * 1.08,
      };
    } else {
      hold = pull || (bird && !bird.flying ? { x: bird.x, y: bird.y } : null);
    }
    if (hold) {
      ctx.strokeStyle = "#2a1810";
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(anchorL.x, anchorL.y);
      ctx.lineTo(hold.x, hold.y);
      ctx.lineTo(anchorR.x, anchorR.y);
      ctx.stroke();
      // Elastic highlight
      ctx.strokeStyle = "rgba(255, 200, 120, 0.35)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(anchorL.x, anchorL.y);
      ctx.lineTo(hold.x, hold.y);
      ctx.lineTo(anchorR.x, anchorR.y);
      ctx.stroke();
      if (mode === "aim" && pull && !releaseAnim) {
        const dx = SLING.x - pull.x;
        const dy = SLING.y - pull.y;
        const power = Math.min(1, Math.hypot(dx, dy) / 140);
        ctx.fillStyle = "rgba(0,0,0,0.45)";
        ctx.fillRect(SLING.x - 50, SLING.y - 70, 100, 10);
        ctx.fillStyle = `rgb(${Math.floor(80 + power * 175)},${Math.floor(200 - power * 80)},60)`;
        ctx.fillRect(SLING.x - 50, SLING.y - 70, 100 * power, 10);
        drawAimPreview(pull.x, pull.y);
      }
    }
  }

  function drawBird(b) {
    if (!b) return;
    ctx.save();
    ctx.translate(b.x, b.y);
    if (b.kind === "yellow") {
      ctx.fillStyle = "#ffd400";
      ctx.beginPath();
      ctx.ellipse(0, 0, b.r, b.r * 0.85, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ff9a00";
      ctx.beginPath();
      ctx.moveTo(b.r - 2, 0);
      ctx.lineTo(b.r + 10, -4);
      ctx.lineTo(b.r + 10, 4);
      ctx.fill();
    } else if (b.kind === "blue") {
      ctx.fillStyle = "#29b6f6";
      ctx.beginPath();
      ctx.arc(0, 0, b.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#0277bd";
      ctx.beginPath();
      ctx.moveTo(-2, 2);
      ctx.lineTo(-b.r - 6, -6);
      ctx.lineTo(-b.r - 2, 8);
      ctx.fill();
    } else if (b.kind === "bomb") {
      ctx.fillStyle = "#37474f";
      ctx.beginPath();
      ctx.arc(0, 0, b.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ff5722";
      ctx.beginPath();
      ctx.arc(0, 0, b.r * 0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#ffcc80";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(4, -b.r + 2);
      ctx.quadraticCurveTo(10, -b.r - 8, 2, -b.r - 10);
      ctx.stroke();
    } else {
      ctx.fillStyle = "#e53935";
      ctx.beginPath();
      ctx.arc(0, 0, b.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#b71c1c";
      ctx.beginPath();
      ctx.arc(-4, -2, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.arc(4, -3, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#111";
    ctx.beginPath();
    ctx.arc(5, -3, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawBlock(b) {
    if (!b.alive) return;
    const colors = {
      wood: ["#c49a6c", "#8b5a2b"],
      stone: ["#9aa3ad", "#5c6670"],
      glass: ["rgba(160,220,255,0.55)", "#7eb6d9"],
      tnt: ["#e53935", "#b71c1c"],
    };
    const c = colors[b.kind] || colors.wood;
    ctx.fillStyle = c[0];
    ctx.strokeStyle = c[1];
    ctx.lineWidth = 2;
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.strokeRect(b.x, b.y, b.w, b.h);
    if (b.kind === "tnt") {
      ctx.fillStyle = "#ffe082";
      ctx.font = "bold 11px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("TNT", b.x + b.w / 2, b.y + b.h / 2 + 4);
      ctx.textAlign = "left";
    }
    if (b.hp < b.maxHp * 0.5) {
      ctx.strokeStyle = "rgba(0,0,0,0.35)";
      ctx.beginPath();
      ctx.moveTo(b.x + 4, b.y + 4);
      ctx.lineTo(b.x + b.w - 4, b.y + b.h - 4);
      ctx.stroke();
    }
  }

  function drawGrub(g) {
    if (!g.alive) return;
    ctx.fillStyle = "#5bbd3a";
    ctx.beginPath();
    ctx.ellipse(g.x, g.y, g.r * 1.1, g.r, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#2e7a18";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "#111";
    ctx.beginPath();
    ctx.arc(g.x - 4, g.y - 2, 2.5, 0, Math.PI * 2);
    ctx.arc(g.x + 5, g.y - 2, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff59d";
    ctx.beginPath();
    ctx.arc(g.x - 7, g.y + 2, 3, 0, Math.PI * 2);
    ctx.arc(g.x + 8, g.y + 2, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  function draw() {
    drawSky();
    drawSling();
    for (const b of blocks) drawBlock(b);
    for (const g of grubs) drawGrub(g);
    if (bird && (mode === "aim" || mode === "fly" || (mode === "settle" && !bird.spent))) {
      if (mode === "aim" && releaseAnim) {
        const u = Math.min(1, releaseAnim.t / 0.14);
        const ease = 1 - (1 - u) * (1 - u);
        const over = u < 0.7 ? ease : 1 - ((u - 0.7) / 0.3) * 0.35;
        bird.x = releaseAnim.fromX + (SLING.x - releaseAnim.fromX) * over * 1.08;
        bird.y = releaseAnim.fromY + (SLING.y - releaseAnim.fromY) * over * 1.08;
      } else if (mode === "aim" && pull) {
        bird.x = pull.x;
        bird.y = pull.y;
      }
      if (!bird.spent) drawBird(bird);
    }
    for (const s of shards) {
      if (!s.spent) drawBird(s);
    }
    flock.forEach((kind, i) => {
      drawBird({
        x: 36 + i * 28,
        y: GROUND + 28,
        r: 10,
        kind,
        flying: false,
        spent: false,
        vx: 0,
        vy: 0,
      });
    });
    for (const p of parts) {
      ctx.globalAlpha = Math.min(1, p.life / 18);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x, p.y, 4, 4);
    }
    ctx.globalAlpha = 1;
    if (mode === "aim" && canControl() && !releaseAnim) {
      ctx.fillStyle = "rgba(20,30,40,0.75)";
      ctx.font = "13px Trebuchet MS,sans-serif";
      ctx.fillText("Drag slingshot · or use Launch pad · Space fires", 16, 28);
    } else if (mode === "aim" && playMode === "online" && mySeat !== turnSeat) {
      ctx.fillStyle = "rgba(20,30,40,0.75)";
      ctx.font = "13px Trebuchet MS,sans-serif";
      ctx.fillText("Opponent is aiming…", 16, 28);
    }
  }

  function loop() {
    if (releaseAnim) {
      releaseAnim.t += 1 / 60;
      if (bird) {
        const u = Math.min(1, releaseAnim.t / 0.14);
        const ease = 1 - (1 - u) * (1 - u);
        const over = u < 0.7 ? ease : 1 - ((u - 0.7) / 0.3) * 0.35;
        bird.x = releaseAnim.fromX + (SLING.x - releaseAnim.fromX) * over * 1.08;
        bird.y = releaseAnim.fromY + (SLING.y - releaseAnim.fromY) * over * 1.08;
      }
      if (releaseAnim.t >= 0.14) {
        const { px, py, remote } = releaseAnim;
        releaseAnim = null;
        launchFromPull(px, py, remote);
      }
    }
    if (mode === "fly" || mode === "settle" || mode === "aim") {
      if (mode !== "aim") stepPhysics();
      if (mode === "fly" || mode === "settle") checkEnd();
    }
    for (const c of clouds) c.x = (c.x + 0.15 + wind * 8) % (W + 80);
    syncPadUI();
    draw();
    requestAnimationFrame(loop);
  }

  function canvasPos(e) {
    const rect = canvas.getBoundingClientRect();
    const sx = canvas.width / rect.width;
    const sy = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * sx,
      y: (e.clientY - rect.top) * sy,
    };
  }

  function nearSling(p) {
    return Math.hypot(p.x - (bird ? bird.x : SLING.x), p.y - (bird ? bird.y : SLING.y)) < 55;
  }

  canvas.addEventListener("pointerdown", (e) => {
    if (mode === "fly" && bird && bird.flying && !specialUsed) {
      if (applySpecial(false)) return;
    }
    if (mode !== "aim" || !bird || !canControl() || releaseAnim) return;
    const p = canvasPos(e);
    if (!nearSling(p)) return;
    activePointerId = e.pointerId;
    pullArmed = false;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    pull = {
      x: Math.max(SLING.x - 120, Math.min(SLING.x + 20, p.x)),
      y: Math.max(SLING.y - 20, Math.min(SLING.y + 110, p.y)),
    };
    syncPadFromPull(pull);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!pull || mode !== "aim" || !canControl() || releaseAnim) return;
    if (activePointerId != null && e.pointerId !== activePointerId) return;
    const p = canvasPos(e);
    pull.x = Math.max(SLING.x - 130, Math.min(SLING.x + 30, p.x));
    pull.y = Math.max(SLING.y - 30, Math.min(SLING.y + 120, p.y));
    if (Math.hypot(SLING.x - pull.x, SLING.y - pull.y) >= 28) pullArmed = true;
    syncPadFromPull(pull);
  });
  canvas.addEventListener("pointerup", (e) => {
    if (activePointerId != null && e.pointerId !== activePointerId) return;
    if (pull && mode === "aim" && canControl() && !releaseAnim && pullArmed) launch();
    else if (pull && !pullArmed) {
      pull = null;
      if (bird && !bird.flying) {
        bird.x = SLING.x;
        bird.y = SLING.y;
      }
    }
    activePointerId = null;
    pullArmed = false;
  });
  canvas.addEventListener("pointercancel", (e) => {
    if (activePointerId != null && e.pointerId !== activePointerId) return;
    pull = null;
    pullArmed = false;
    activePointerId = null;
    if (bird && !bird.flying && !releaseAnim) {
      bird.x = SLING.x;
      bird.y = SLING.y;
    }
  });

  window.addEventListener("keydown", (e) => {
    if (e.target && /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
    if (e.code === "Space") {
      e.preventDefault();
      if (mode === "fly") applySpecial(false);
      else if (mode === "aim" && canControl() && !releaseAnim) {
        applyStickPull();
        const p = stickPullPoint();
        beginLaunch(p.x, p.y, false);
      }
      return;
    }
    if (!(mode === "aim" && canControl() && !releaseAnim)) return;
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") {
      e.preventDefault();
      stickAngle -= e.shiftKey ? 0.12 : 0.05;
      applyStickPull();
    } else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
      e.preventDefault();
      stickAngle += e.shiftKey ? 0.12 : 0.05;
      applyStickPull();
    } else if (e.key === "ArrowUp" || e.key === "w" || e.key === "W") {
      e.preventDefault();
      stickPower = Math.min(1, stickPower + 0.05);
      applyStickPull();
    } else if (e.key === "ArrowDown" || e.key === "s" || e.key === "S") {
      e.preventDefault();
      stickPower = Math.max(0.2, stickPower - 0.05);
      applyStickPull();
    } else if (e.key === "Enter") {
      e.preventDefault();
      applyStickPull();
      const p = stickPullPoint();
      beginLaunch(p.x, p.y, false);
    }
  });

  document.getElementById("aimLeft")?.addEventListener("click", () => {
    stickAngle -= 0.06;
    applyStickPull();
  });
  document.getElementById("aimRight")?.addEventListener("click", () => {
    stickAngle += 0.06;
    applyStickPull();
  });
  document.getElementById("aimUp")?.addEventListener("click", () => {
    stickAngle -= 0.05;
    applyStickPull();
  });
  document.getElementById("aimDown")?.addEventListener("click", () => {
    stickAngle += 0.05;
    applyStickPull();
  });
  powerSlider?.addEventListener("input", () => {
    stickPower = Number(powerSlider.value) / 100;
    applyStickPull();
  });
  document.getElementById("powerDown")?.addEventListener("click", () => {
    stickPower = Math.max(0.2, stickPower - 0.05);
    applyStickPull();
  });
  document.getElementById("powerUp")?.addEventListener("click", () => {
    stickPower = Math.min(1, stickPower + 0.05);
    applyStickPull();
  });
  launchBtn?.addEventListener("click", () => {
    if (!(mode === "aim" && canControl() && !releaseAnim)) return;
    applyStickPull();
    const p = stickPullPoint();
    beginLaunch(p.x, p.y, false);
  });

  document.getElementById("menuBtns").addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-mode]");
    if (!btn) return;
    const m = btn.getAttribute("data-mode");
    if (m === "solo") startSolo();
    else if (m === "local") startLocal();
    else if (m === "ai") startAi();
    else if (m === "quick" || m === "private") void startOnline(m);
    else if (m === "join") {
      void startOnline("join", document.getElementById("codeInput").value.trim());
    }
  });
  document.getElementById("joinRow").addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-mode='join']");
    if (!btn) return;
    void startOnline("join", document.getElementById("codeInput").value.trim());
  });

  document.getElementById("howBtn").addEventListener("click", () => {
    screenMenu.hidden = true;
    screenHow.hidden = false;
  });
  document.getElementById("howBackBtn").addEventListener("click", () => {
    screenHow.hidden = true;
    screenMenu.hidden = false;
  });
  document.getElementById("exitBtn").addEventListener("click", () => arcade?.exit());
  document.getElementById("lobbyExitBtn").addEventListener("click", () => arcade?.exit());
  document.getElementById("resultExitBtn").addEventListener("click", () => arcade?.exit());
  document.getElementById("menuBtn").addEventListener("click", showMenu);
  readyBtn.addEventListener("click", () => arcade?.sendToRoom("ready"));
  resignBtn.addEventListener("click", () => arcade?.sendToRoom("resign"));
  document.getElementById("restartBtn").addEventListener("click", () => {
    if (playMode === "online") {
      statusEl.textContent = "Online sieges restart from the lobby.";
      return;
    }
    hidePanels();
    overlay.hidden = true;
    if (playMode === "local") startLocal();
    else if (playMode === "ai") startAi();
    else startSolo();
  });
  document.getElementById("againBtn").addEventListener("click", () => {
    hidePanels();
    overlay.hidden = true;
    if (playMode === "solo") loadStage(stage);
    else if (playMode === "local") startLocal();
    else if (playMode === "ai") startAi();
  });
  document.getElementById("nextBtn").addEventListener("click", () => {
    if (stage >= LEVELS.length) {
      showMenu();
      return;
    }
    hidePanels();
    overlay.hidden = true;
    loadStage(stage + 1);
    arcade?.setStatus(`Nest Siege STG ${stage}`);
  });

  function onRoomEvent(event, payload) {
    if (event === "shot" && payload && playMode === "online") {
      if (payload.seat !== mySeat && bird) {
        awaitingPeerShot = false;
        beginLaunch(payload.px, payload.py, true);
      }
      return;
    }
    if (event === "special" && payload && playMode === "online") {
      if (payload.seat !== mySeat) applySpecial(true);
      return;
    }
    if (event === "room-chat" && payload?.body) {
      statusEl.textContent = `${payload.displayName}: ${payload.body}`;
      return;
    }
    if (event !== "state" || !payload || typeof payload !== "object") return;
    const state = payload;
    const seats = state.seats || [];
    const mine = seats.find((s) => s.userId === myUserId);
    if (mine) mySeat = mine.seat;
    if (state.code) {
      roomMeta.hidden = false;
      roomMeta.textContent = `Code ${state.code}`;
    }
    onlineStarted = Boolean(state.started);
    onlineFinished = Boolean(state.finished);
    turnSeat = state.turn || 1;
    if (state.scores) {
      scores[1] = state.scores[1] || 0;
      scores[2] = state.scores[2] || 0;
    }
    resignBtn.hidden = !onlineStarted || onlineFinished;
    readyBtn.hidden = onlineStarted;

    if (onlineFinished) {
      hidePanels();
      const winner = state.winner || 0;
      document.getElementById("resultTitle").textContent = state.cleared
        ? "Fort cleared!"
        : "Match over";
      let sub = `P1 ${scores[1]} · P2 ${scores[2]}`;
      if (winner === 0) sub += " — draw.";
      else sub += winner === mySeat ? " — you win!" : " — you lose.";
      document.getElementById("resultSub").textContent = sub;
      document.getElementById("nextBtn").hidden = true;
      document.getElementById("againBtn").hidden = true;
      screenResult.hidden = false;
      overlay.hidden = false;
      statusEl.textContent = sub;
      arcade?.setStatus("Nest Siege finished");
      updateHud();
      return;
    }

    if (!onlineStarted) {
      mode = "lobby";
      hidePanels();
      screenLobby.hidden = false;
      overlay.hidden = false;
      const readyCount = seats.filter((s) => s.ready).length;
      lobbyStatus.textContent = `Lobby ${seats.length}/2 · ready ${readyCount}/2`;
      statusEl.textContent = lobbyStatus.textContent;
      return;
    }

    // Match live
    if (state.bootStage && mySeat === 1 && mode === "lobby") {
      hidePanels();
      overlay.hidden = true;
      playMode = "online";
      loadStage(state.bootStage || DUEL_STAGE);
      arcade?.setStatus("Nest Siege duel");
      return;
    }

    if (Array.isArray(state.blocks) && state.blocks.length && mySeat !== 1) {
      // Apply host/peer snapshots when not mid-flight on our turn.
      if (mode === "lobby" || mode === "menu" || (mode === "aim" && mySeat !== turnSeat) || state.phase === "aim") {
        const kind = state.birdKind || (state.flock && state.flock[0]) || "red";
        const rest = Array.isArray(state.flock) ? state.flock.slice(state.birdKind ? 0 : 1) : [];
        wind = (LEVELS[Math.min(LEVELS.length, state.stage || 1) - 1] || {}).wind || 0;
        stage = state.stage || stage;
        flock = rest;
        blocks = state.blocks.map(makeBlock);
        grubs = (state.grubs || []).map(makeGrub);
        bird = spawnBird(kind);
        birdsLeft = flock.length + 1;
        mode = "aim";
        pull = null;
        specialUsed = false;
        shards = [];
        hidePanels();
        overlay.hidden = true;
      }
    }

    if (
      Array.isArray(state.blocks) &&
      state.blocks.length &&
      state.phase === "aim" &&
      (mode === "settle" || mode === "fly" || mode === "aim") &&
      !onlineFinished
    ) {
      // After endShot sync — adopt snapshot and queue the next bird.
      if (bird && bird.flying && !bird.spent && mySeat === turnSeat) {
        // Still resolving our own shot locally.
      } else {
        stage = state.stage || stage;
        flock = Array.isArray(state.flock) ? state.flock.slice() : [];
        blocks = state.blocks.map(makeBlock);
        grubs = (state.grubs || []).map(makeGrub);
        shards = [];
        pull = null;
        specialUsed = false;
        shotReported = false;
        if (state.birdKind) {
          bird = spawnBird(state.birdKind);
          birdsLeft = flock.length + 1;
          mode = "aim";
        } else if (flock.length) {
          readyNextBird();
        } else {
          bird = null;
          mode = "aim";
        }
        hidePanels();
        overlay.hidden = true;
      }
    }

    updateHud();
    statusEl.textContent =
      turnSeat === mySeat ? "Your shot — pull and fling." : "Opponent's shot — watch the fort.";
  }

  showMenu();
  requestAnimationFrame(loop);

  void (async () => {
    try {
      arcade = await ArcadeSDK.init();
      myUserId = arcade.player.id || "";
      arcade.onRoomEvent(onRoomEvent);
      if (mode === "menu") statusEl.textContent = `Hi, ${arcade.player.displayName} — pick a mode.`;
      const hash = new URLSearchParams(location.hash.replace(/^#/, ""));
      const hashMode = hash.get("mode");
      const hashCode = hash.get("code");
      if (hashMode === "ai") startAi();
      else if (hashMode === "local") startLocal();
      else if (hashMode === "quick" || hashMode === "private" || hashMode === "join") {
        void startOnline(hashMode === "join" ? "join" : hashMode, hashCode || undefined);
      }
    } catch {
      /* ok offline */
    }
  })();
})();

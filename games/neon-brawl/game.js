/* global ArcadeSDK, NeonSim */
(async function () {
  const S = NeonSim;
  const status = document.getElementById("status");
  const menu = document.getElementById("menu");
  const selectPanel = document.getElementById("select");
  const selectHint = document.getElementById("selectHint");
  const fighterGrid = document.getElementById("fighterGrid");
  const diffRow = document.getElementById("diffRow");
  const difficulty = document.getElementById("difficulty");
  const confirmSelect = document.getElementById("confirmSelect");
  const remapPanel = document.getElementById("remap");
  const remapList = document.getElementById("remapList");
  const remapBtn = document.getElementById("remapBtn");
  const remapDone = document.getElementById("remapDone");
  const playWrap = document.getElementById("playWrap");
  const canvas = document.getElementById("board");
  const ctx = canvas.getContext("2d");
  const touch = document.getElementById("touch");
  const readyBtn = document.getElementById("readyBtn");
  const restartBtn = document.getElementById("restartBtn");
  const exitBtn = document.getElementById("exitBtn");
  const codeInput = document.getElementById("codeInput");

  const DEFAULT_BINDS = {
    left: "KeyA",
    right: "KeyD",
    up: "KeyW",
    down: "KeyS",
    light: "KeyJ",
    heavy: "KeyK",
    block: "KeyL",
    special: "KeyI",
  };
  const P2_BINDS = {
    left: "ArrowLeft",
    right: "ArrowRight",
    up: "ArrowUp",
    down: "ArrowDown",
    light: "Numpad1",
    heavy: "Numpad2",
    block: "Numpad3",
    special: "Numpad4",
  };

  let arcade = null;
  let mode = "menu";
  let match = null;
  let mySeat = 0;
  let myUserId = "";
  let p1Id = "volt";
  let p2Id = "ember";
  let selectingFor = 1;
  let pendingMode = null;
  let keys = Object.create(null);
  let touchHeld = Object.create(null);
  let binds = loadBinds();
  let remapping = null;
  let raf = 0;
  let acc = 0;
  let lastTs = 0;
  let online = false;
  let particles = [];
  let announcer = { text: "", life: 0, scale: 1 };
  let lastPhase = "";
  let finishFlash = 0;

  try {
    arcade = await ArcadeSDK.init();
    myUserId = arcade.player.id;
    status.textContent = `Hi ${arcade.player.displayName}. Choose a mode.`;
    arcade.onRoomEvent(onRoomEvent);
  } catch {
    status.textContent = "Open from ArcadeHub Play (offline preview limited).";
  }

  buildFighterGrid();
  const hash = new URLSearchParams(location.hash.replace(/^#/, ""));
  const hashMode = hash.get("mode");
  const hashCode = hash.get("code");
  if (hashMode === "ai" || hashMode === "local" || hashMode === "quick" || hashMode === "private" || hashMode === "join") {
    beginModeFlow(hashMode === "join" ? "join" : hashMode, hashCode || undefined);
  }

  menu.addEventListener("click", (event) => {
    const btn = event.target.closest("button[data-mode]");
    if (!btn) return;
    const m = btn.getAttribute("data-mode");
    if (m === "join") beginModeFlow("join", codeInput.value.trim());
    else beginModeFlow(m);
  });
  remapBtn.addEventListener("click", openRemap);
  remapDone.addEventListener("click", () => {
    remapPanel.hidden = true;
    menu.hidden = false;
    saveBinds();
  });
  confirmSelect.addEventListener("click", onConfirmSelect);
  readyBtn.addEventListener("click", () => {
    if (!online) return;
    if (match?.phase === "match_end") arcade?.sendToRoom("rematch");
    else arcade?.sendToRoom("ready", { fighterId: p1Id });
  });
  restartBtn.addEventListener("click", () => {
    if (mode === "ai" || mode === "local") {
      cancelLoop();
      startLocal(mode);
      return;
    }
    status.textContent = "Restart is for vs Computer and Local 2-Player.";
  });
  exitBtn.addEventListener("click", () => {
    cancelLoop();
    arcade?.exit();
  });

  window.addEventListener("keydown", (event) => {
    if (remapping) {
      event.preventDefault();
      binds[remapping] = event.code;
      remapping = null;
      renderRemap();
      return;
    }
    keys[event.code] = true;
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(event.code)) {
      event.preventDefault();
    }
  });
  window.addEventListener("keyup", (event) => {
    keys[event.code] = false;
  });

  setupTouch();
  window.addEventListener("gamepadconnected", () => {
    status.textContent = "Gamepad connected.";
  });

  function loadBinds() {
    try {
      const raw = localStorage.getItem("neon-brawl-binds");
      if (raw) return { ...DEFAULT_BINDS, ...JSON.parse(raw) };
    } catch {
      /* ignore */
    }
    return { ...DEFAULT_BINDS };
  }
  function saveBinds() {
    try {
      localStorage.setItem("neon-brawl-binds", JSON.stringify(binds));
    } catch {
      /* ignore */
    }
  }

  function buildFighterGrid() {
    fighterGrid.innerHTML = "";
    S.FIGHTER_IDS.forEach((id) => {
      const meta = S.FIGHTER_META[id];
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "fighter-card";
      btn.dataset.id = id;
      btn.innerHTML = `<strong style="color:${meta.color}">${meta.name}</strong><small>${meta.title || meta.specialName}</small>`;
      btn.addEventListener("click", () => {
        if (selectingFor === 1) p1Id = id;
        else p2Id = id;
        [...fighterGrid.children].forEach((el) => {
          el.classList.toggle("selected", el.dataset.id === (selectingFor === 1 ? p1Id : p2Id));
        });
      });
      fighterGrid.appendChild(btn);
    });
  }

  function beginModeFlow(m, code) {
    pendingMode = { mode: m, code };
    selectingFor = 1;
    selectHint.textContent = m === "local" ? "Player 1 — pick a fighter" : "Pick your fighter";
    diffRow.hidden = m !== "ai";
    menu.hidden = true;
    selectPanel.hidden = false;
    [...fighterGrid.children].forEach((el) => el.classList.toggle("selected", el.dataset.id === p1Id));
  }

  function onConfirmSelect() {
    if (pendingMode?.mode === "local" && selectingFor === 1) {
      selectingFor = 2;
      selectHint.textContent = "Player 2 — pick a fighter";
      [...fighterGrid.children].forEach((el) => el.classList.toggle("selected", el.dataset.id === p2Id));
      return;
    }
    selectPanel.hidden = true;
    const m = pendingMode?.mode;
    if (m === "ai") startLocal("ai");
    else if (m === "local") startLocal("local");
    else void startOnline(m, pendingMode?.code);
  }

  function openRemap() {
    menu.hidden = true;
    remapPanel.hidden = false;
    renderRemap();
  }
  function renderRemap() {
    remapList.innerHTML = "";
    Object.keys(DEFAULT_BINDS).forEach((action) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = `${action}: ${binds[action]}${remapping === action ? "  (press key…)" : ""}`;
      btn.addEventListener("click", () => {
        remapping = action;
        renderRemap();
      });
      remapList.appendChild(btn);
    });
  }

  function setupTouch() {
    const coarse = window.matchMedia("(pointer: coarse)").matches || window.innerWidth < 900;
    touch.hidden = !coarse;
    function bindPad(root) {
      root.querySelectorAll("button[data-act]").forEach((btn) => {
        const act = btn.getAttribute("data-act");
        const on = (event) => {
          event.preventDefault();
          touchHeld[act] = true;
        };
        const off = (event) => {
          event.preventDefault();
          touchHeld[act] = false;
        };
        btn.addEventListener("pointerdown", on);
        btn.addEventListener("pointerup", off);
        btn.addEventListener("pointerleave", off);
        btn.addEventListener("pointercancel", off);
      });
    }
    bindPad(document.getElementById("padMove"));
    bindPad(document.getElementById("padAct"));
  }

  function inputFromBinds(map, useTouch) {
    const out = S.emptyInput();
    out.left = Boolean(keys[map.left]) || (useTouch && touchHeld.left);
    out.right = Boolean(keys[map.right]) || (useTouch && touchHeld.right);
    out.up = Boolean(keys[map.up]) || (useTouch && touchHeld.up);
    out.down = Boolean(keys[map.down]) || (useTouch && touchHeld.down);
    out.light = Boolean(keys[map.light]) || (useTouch && touchHeld.light);
    out.heavy = Boolean(keys[map.heavy]) || (useTouch && touchHeld.heavy);
    out.block = Boolean(keys[map.block]) || (useTouch && touchHeld.block);
    out.special = Boolean(keys[map.special]) || (useTouch && touchHeld.special);
    return out;
  }

  function readGamepad(index) {
    const pads = navigator.getGamepads?.() || [];
    const pad = pads[index];
    if (!pad) return null;
    const out = S.emptyInput();
    const ax = pad.axes[0] || 0;
    out.left = ax < -0.4 || pad.buttons[14]?.pressed;
    out.right = ax > 0.4 || pad.buttons[15]?.pressed;
    out.up = (pad.axes[1] || 0) < -0.5 || pad.buttons[12]?.pressed || pad.buttons[0]?.pressed;
    out.down = (pad.axes[1] || 0) > 0.5 || pad.buttons[13]?.pressed;
    out.light = Boolean(pad.buttons[2]?.pressed);
    out.heavy = Boolean(pad.buttons[3]?.pressed);
    out.block = Boolean(pad.buttons[5]?.pressed || pad.buttons[7]?.pressed);
    out.special = Boolean(pad.buttons[1]?.pressed || pad.buttons[4]?.pressed);
    return out;
  }

  function mergeInput(a, b) {
    if (!b) return a;
    return {
      left: a.left || b.left,
      right: a.right || b.right,
      up: a.up || b.up,
      down: a.down || b.down,
      light: a.light || b.light,
      heavy: a.heavy || b.heavy,
      block: a.block || b.block,
      special: a.special || b.special,
    };
  }

  function startLocal(kind) {
    mode = kind;
    online = false;
    playWrap.hidden = false;
    readyBtn.hidden = true;
    const coarse = window.matchMedia("(pointer: coarse)").matches || window.innerWidth < 900;
    touch.hidden = !coarse;
    match = S.createMatch([p1Id, kind === "local" ? p2Id : p2Id]);
    if (kind === "ai") {
      // CPU uses second slot; randomize if same
      if (p2Id === p1Id) p2Id = S.FIGHTER_IDS.find((id) => id !== p1Id) || "ember";
      match = S.createMatch([p1Id, p2Id]);
    }
    status.textContent = kind === "ai" ? "vs Computer — fight!" : "Local match — P1 WASD/JKI L · P2 arrows/numpad";
    arcade?.setStatus(kind === "ai" ? "Neon Brawl vs CPU" : "Neon Brawl local");
    startLoop(localTick);
  }

  async function startOnline(onlineMode, code) {
    if (!arcade) {
      status.textContent = "Online needs ArcadeHub Play.";
      menu.hidden = false;
      return;
    }
    mode = "online";
    online = true;
    playWrap.hidden = false;
    readyBtn.hidden = false;
    status.textContent = "Joining…";
    try {
      const joined = await arcade.joinMatch({
        roomName: "neon_brawl",
        mode: onlineMode,
        code,
      });
      status.textContent = `Room ${joined.roomId}${joined.code ? ` · ${joined.code}` : ""} — pick ready when both are in.`;
      arcade.setStatus("Neon Brawl lobby");
      arcade.sendToRoom("ready", { fighterId: p1Id });
    } catch (err) {
      status.textContent = err instanceof Error ? err.message : "Matchmaking failed.";
      menu.hidden = false;
      playWrap.hidden = true;
      readyBtn.hidden = true;
      online = false;
    }
  }

  function onRoomEvent(event, payload) {
    if (!payload || typeof payload !== "object") return;
    if (event === "lobby") {
      const seats = payload.seats || [];
      const mine = seats.find((s) => s.userId === myUserId);
      if (mine) mySeat = mine.seat;
      status.textContent = `Lobby ${seats.length}/2 · ready ${seats.filter((s) => s.ready).length}/2`;
      return;
    }
    if (event !== "state") return;
    match = {
      tick: payload.tick,
      round: payload.round,
      roundWins: payload.roundWins || [0, 0],
      timerFrames: payload.timerFrames,
      phase: payload.phase,
      phaseTimer: payload.phaseTimer,
      fighters: payload.fighters,
      lastHitFlash: payload.lastHitFlash || 0,
    };
    const seats = payload.seats || [];
    const mine = seats.find((s) => s.userId === myUserId);
    if (mine) mySeat = mine.seat;
    readyBtn.hidden = Boolean(payload.started) && !payload.finished;
    if (payload.finished || payload.phase === "match_end") {
      const wins = match.roundWins;
      const iWon = (mySeat === 0 && wins[0] > wins[1]) || (mySeat === 1 && wins[1] > wins[0]);
      status.textContent = payload.forfeit ? "Opponent left — you win." : iWon ? "You win the match!" : "Match over.";
      arcade?.setStatus("Neon Brawl finished");
    } else if (payload.phase === "countdown") {
      status.textContent = `Round ${match.round} — get ready`;
    } else if (payload.phase === "fight") {
      status.textContent = `Round ${match.round} · ${Math.ceil(match.timerFrames / S.TICK_HZ)}s`;
      arcade?.setStatus("Fighting in Neon Brawl");
    }
    draw();
    // Online: send current local input each animation frame via a light loop
    if (!raf && payload.started && !payload.finished) {
      startLoop(onlineFrame);
    }
  }

  function localTick() {
    let i0 = mergeInput(inputFromBinds(binds, true), readGamepad(0));
    let i1;
    if (mode === "ai") {
      i1 = S.chooseCpuInput(match.fighters[1], match.fighters[0], difficulty.value);
    } else {
      i1 = mergeInput(inputFromBinds(P2_BINDS, false), readGamepad(1));
    }
    match = S.stepMatch(match, [i0, i1]);
    if (match.phase === "fight") {
      status.textContent = `Round ${match.round} · ${Math.ceil(match.timerFrames / S.TICK_HZ)}s · ${match.roundWins[0]}-${match.roundWins[1]}`;
    } else if (match.phase === "countdown") {
      status.textContent = `Round ${match.round} — fight!`;
    } else if (match.phase === "round_end") {
      status.textContent = `Round over · ${match.roundWins[0]}-${match.roundWins[1]}`;
    } else if (match.phase === "match_end") {
      status.textContent =
        match.roundWins[0] > match.roundWins[1] ? "Player 1 wins the match!" : "Player 2 wins the match!";
    }
    draw();
  }

  function onlineFrame() {
    const local = mergeInput(inputFromBinds(binds, true), readGamepad(0));
    arcade?.sendToRoom("input", local);
    // State comes from server; just redraw if we have it
    if (match) draw();
  }

  function startLoop(tickFn) {
    cancelLoop();
    lastTs = performance.now();
    acc = 0;
    const step = 1000 / S.TICK_HZ;
    function frame(ts) {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(100, ts - lastTs);
      lastTs = ts;
      if (online) {
        tickFn();
        return;
      }
      acc += dt;
      while (acc >= step) {
        acc -= step;
        tickFn();
      }
      if (online) draw();
    }
    raf = requestAnimationFrame(frame);
  }

  function cancelLoop() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }

  function spawnHitBurst(x, y, color) {
    for (let i = 0; i < 14; i += 1) {
      const ang = (Math.PI * 2 * i) / 14 + Math.random() * 0.4;
      const spd = 2 + Math.random() * 5;
      particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 1,
        life: 18 + Math.random() * 12,
        color: Math.random() < 0.55 ? "#ff2a4a" : color,
        size: 2 + Math.random() * 3,
      });
    }
  }

  function shout(text, life = 70) {
    announcer = { text, life, scale: 1.35 };
  }

  function updateVfx() {
    if (!match) return;
    if (match.phase !== lastPhase) {
      if (match.phase === "countdown") shout(`ROUND ${match.round}`);
      if (match.phase === "fight" && lastPhase === "countdown") shout("FIGHT!", 40);
      if (match.phase === "round_end" || match.phase === "match_end") {
        const [a, b] = match.fighters;
        const ko = a.hp <= 0 || b.hp <= 0;
        if (ko) {
          shout(match.phase === "match_end" ? "FATALITY" : "FINISH HIM!", 90);
          finishFlash = 40;
          const loser = a.hp <= 0 ? a : b;
          const winner = a.hp <= 0 ? b : a;
          spawnHitBurst(loser.x, loser.y - 50, S.FIGHTER_META[winner.id]?.color || "#fff");
          spawnHitBurst(loser.x, loser.y - 30, "#ff2a4a");
        } else {
          shout(match.phase === "match_end" ? "MATCH OVER" : "TIME!", 70);
        }
      }
      lastPhase = match.phase;
    }
    if (match.lastHitFlash === 8 || match.lastHitFlash === 7) {
      const [a, b] = match.fighters;
      const target = a.stun > b.stun ? a : b;
      spawnHitBurst(target.x, target.y - 40, S.FIGHTER_META[target.id]?.color || "#fff");
    }
    if (announcer.life > 0) {
      announcer.life -= 1;
      announcer.scale += (1 - announcer.scale) * 0.12;
    }
    if (finishFlash > 0) finishFlash -= 1;
    particles = particles.filter((p) => {
      p.life -= 1;
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.15;
      return p.life > 0;
    });
  }

  function shade(hex, amt) {
    const n = hex.replace("#", "");
    const num = parseInt(n.length === 3 ? n.split("").map((c) => c + c).join("") : n, 16);
    const r = Math.max(0, Math.min(255, ((num >> 16) & 255) + amt));
    const g = Math.max(0, Math.min(255, ((num >> 8) & 255) + amt));
    const b = Math.max(0, Math.min(255, (num & 255) + amt));
    return `rgb(${r},${g},${b})`;
  }

  function draw() {
    if (!match) return;
    updateVfx();
    const w = canvas.width;
    const h = canvas.height;

    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, "#2a0818");
    sky.addColorStop(0.55, "#12060c");
    sky.addColorStop(1, "#050208");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = "rgba(255,230,180,0.15)";
    ctx.beginPath();
    ctx.arc(w * 0.78, 90, 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#1a0a12";
    for (const px of [90, 180, w - 180, w - 90]) {
      ctx.fillRect(px - 18, 160, 36, S.GROUND_Y - 160);
      ctx.fillRect(px - 28, 150, 56, 18);
    }
    ctx.fillStyle = "#2a1218";
    ctx.fillRect(0, S.GROUND_Y, w, h - S.GROUND_Y);
    ctx.fillStyle = "#3a1820";
    ctx.fillRect(0, S.GROUND_Y, w, 8);
    ctx.strokeStyle = "rgba(255,42,74,0.35)";
    ctx.beginPath();
    ctx.moveTo(40, S.GROUND_Y);
    ctx.lineTo(w - 40, S.GROUND_Y);
    ctx.stroke();

    if (match.lastHitFlash > 0) {
      ctx.fillStyle = `rgba(255,30,60,${0.1 * match.lastHitFlash})`;
      ctx.fillRect(0, 0, w, h);
    }
    if (finishFlash > 0) {
      ctx.fillStyle = `rgba(255,0,40,${0.12 * (finishFlash / 40)})`;
      ctx.fillRect(0, 0, w, h);
    }

    match.fighters.forEach((f, idx) => drawFighter(f, idx));

    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life / 24);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x, p.y, p.size, p.size);
      ctx.globalAlpha = 1;
    }

    drawHud();
  }

  function drawHpBar(x, y, w, hp, color, flip) {
    ctx.fillStyle = "#220810";
    ctx.fillRect(x - 2, y - 2, w + 4, 20);
    ctx.fillStyle = "#3a1018";
    ctx.fillRect(x, y, w, 16);
    const filled = (w * hp) / S.MAX_HP;
    ctx.fillStyle = color;
    if (flip) ctx.fillRect(x + w - filled, y, filled, 16);
    else ctx.fillRect(x, y, filled, 16);
    ctx.strokeStyle = "rgba(255,225,77,0.55)";
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, 16);
    ctx.strokeStyle = "rgba(0,0,0,0.35)";
    for (let i = 1; i < 4; i += 1) {
      const nx = x + (w * i) / 4;
      ctx.beginPath();
      ctx.moveTo(nx, y);
      ctx.lineTo(nx, y + 16);
      ctx.stroke();
    }
  }

  function drawHud() {
    const [a, b] = match.fighters;
    const barW = 360;
    drawHpBar(40, 28, barW, a.hp, S.FIGHTER_META[a.id]?.color || "#22e4ff", false);
    drawHpBar(canvas.width - 40 - barW, 28, barW, b.hp, S.FIGHTER_META[b.id]?.color || "#ff4d2e", true);

    ctx.fillStyle = "#ffe14d";
    ctx.font = "bold 22px Impact, Arial Black, sans-serif";
    ctx.textAlign = "center";
    const sec = Math.max(0, Math.ceil(match.timerFrames / S.TICK_HZ));
    ctx.fillText(String(sec), canvas.width / 2, 44);
    ctx.font = "bold 14px Arial";
    ctx.fillStyle = "#e8c8d0";
    ctx.fillText(`${match.roundWins[0]}  ROUND ${match.round}  ${match.roundWins[1]}`, canvas.width / 2, 66);
    ctx.textAlign = "left";
    ctx.fillStyle = "#fff";
    ctx.font = "bold 16px Arial";
    ctx.fillText(S.FIGHTER_META[a.id]?.name || a.id, 40, 22);
    ctx.textAlign = "right";
    ctx.fillText(S.FIGHTER_META[b.id]?.name || b.id, canvas.width - 40, 22);
    ctx.textAlign = "left";

    if (announcer.life > 0 && announcer.text) {
      ctx.save();
      ctx.translate(canvas.width / 2, canvas.height * 0.42);
      ctx.scale(announcer.scale, announcer.scale);
      ctx.fillStyle = "rgba(0,0,0,0.45)";
      ctx.fillRect(-220, -40, 440, 80);
      ctx.fillStyle =
        announcer.text.includes("FATAL") || announcer.text.includes("FINISH") ? "#ff2a4a" : "#ffe14d";
      ctx.font = "bold 48px Impact, Arial Black, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.strokeStyle = "#000";
      ctx.lineWidth = 6;
      ctx.strokeText(announcer.text, 0, 0);
      ctx.fillText(announcer.text, 0, 0);
      ctx.restore();
    }
  }

  function drawFighter(f, idx) {
    const meta = S.FIGHTER_META[f.id] || { color: "#fff", name: f.id };
    const bodyH = f.crouching ? S.FIGHTER_H * 0.55 : S.FIGHTER_H;
    const x = f.x;
    const y = f.y;
    const face = f.facing;
    const punch = f.attackFrames > 0 ? 1 : 0;
    const reach = f.attackKind === "special" ? 34 : f.attackKind === "heavy" ? 26 : 18;

    ctx.save();
    ctx.shadowColor = meta.color;
    ctx.shadowBlur = punch ? 28 : 10;

    ctx.fillStyle = shade(meta.color, -30);
    ctx.fillRect(x - 16, y - 28, 12, 28);
    ctx.fillRect(x + 4, y - 28, 12, 28);
    ctx.fillStyle = meta.color;
    ctx.fillRect(x - 18, y - bodyH + 8, 36, bodyH - 36);
    ctx.fillStyle = "#111";
    ctx.fillRect(x - 18, y - 34, 36, 6);
    ctx.fillStyle = "#ffe14d";
    ctx.fillRect(x - 4, y - 34, 8, 6);
    ctx.fillStyle = "#f0c8a8";
    ctx.beginPath();
    ctx.arc(x, y - bodyH + 2, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = meta.color;
    ctx.fillRect(x - 14, y - bodyH - 8, 28, 10);
    ctx.fillStyle = "#111";
    ctx.fillRect(x + face * 4 - 3, y - bodyH - 2, 5, 5);
    ctx.fillRect(x + face * 4 + 6 * face - 3, y - bodyH - 2, 5, 5);

    const armY = y - bodyH + 28;
    ctx.fillStyle = shade(meta.color, -15);
    ctx.fillRect(x - face * 8 - 22, armY, 20, 10);
    if (punch) {
      ctx.fillRect(x + face * 10, armY - 4, face * reach, 14);
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.arc(x + face * (10 + Math.abs(reach)), armY + 3, 8, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillRect(x + face * 8, armY, 20, 10);
    }

    if (f.blocking) {
      ctx.strokeStyle = "rgba(255,255,255,0.85)";
      ctx.lineWidth = 3;
      ctx.strokeRect(x - 26, y - bodyH, 52, bodyH);
    }
    if (f.stun > 0) {
      ctx.fillStyle = "rgba(255,255,255,0.35)";
      ctx.fillRect(x - 20, y - bodyH - 24, 40, 6);
    }
    ctx.restore();

    const box = S.attackBox(f);
    if (box) {
      ctx.fillStyle = "rgba(255,80,100,0.22)";
      ctx.fillRect(box.x, box.y, box.w, box.h);
    }
    void idx;
  }

  draw();
})();

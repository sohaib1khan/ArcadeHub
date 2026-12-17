/* global ArcadeSDK */
/* Dragon Duel — Gate Card duel, then auto destroy cinematic. Original IP. */
(async function () {
  const LP0 = 4000;
  const CATALOG = [
    { id: "ember", name: "Ember Drake", atk: 1800, def: 1200, color: "#ff6b35", tint: "#ff9a5c" },
    { id: "void", name: "Void Knight", atk: 1600, def: 1900, color: "#6b5cff", tint: "#9b8fff" },
    { id: "moss", name: "Moss Golem", atk: 1400, def: 2100, color: "#5fb36b", tint: "#8fd69a" },
    { id: "roc", name: "Sky Roc", atk: 1700, def: 1100, color: "#7ec8ff", tint: "#b4e0ff" },
    { id: "wisp", name: "Crystal Wisp", atk: 1500, def: 1000, color: "#e9a7ff", tint: "#f3d0ff" },
    { id: "manticore", name: "Iron Manticore", atk: 2000, def: 1500, color: "#d4a017", tint: "#f0c85a" },
    { id: "hydra", name: "Tide Hydra", atk: 1900, def: 1400, color: "#2a9fd6", tint: "#6ec8ef" },
    { id: "shade", name: "Ash Shade", atk: 1300, def: 1600, color: "#9a7a6a", tint: "#c4a898" },
  ];

  const canvas = document.getElementById("arena");
  const ctx = canvas.getContext("2d");
  const status = document.getElementById("status");
  const hud = document.getElementById("hud");
  const youLpEl = document.getElementById("youLp");
  const foeLpEl = document.getElementById("foeLp");
  const turnPill = document.getElementById("turnPill");
  const overlay = document.getElementById("overlay");
  const screenMenu = document.getElementById("screenMenu");
  const screenHow = document.getElementById("screenHow");
  const screenResult = document.getElementById("screenResult");
  const resultTitle = document.getElementById("resultTitle");
  const resultSub = document.getElementById("resultSub");
  const controls = document.getElementById("controls");
  const hint = document.getElementById("hint");
  const drawBtn = document.getElementById("drawBtn");
  const summonBtn = document.getElementById("summonBtn");
  const attackBtn = document.getElementById("attackBtn");
  const endBtn = document.getElementById("endBtn");
  const menuBtn = document.getElementById("menuBtn");

  /** @type {null | Awaited<ReturnType<typeof ArcadeSDK.init>>} */
  let arcade = null;
  /** @type {"menu"|"how"|"card"|"clip"|"result"} */
  let phase = "menu";
  let busy = false;
  let you = null;
  let foe = null;
  let turn = "you";
  let selectedHand = -1;
  let logLine = "";
  let floats = [];
  let flash = 0;
  let clip = null;
  let raf = 0;
  let lastTs = 0;
  let wins = 0;
  let losses = 0;
  let reported = false;

  try {
    arcade = await ArcadeSDK.init();
    status.textContent = `Hi ${arcade.player.displayName} — Gate Cards await.`;
    arcade.setStatus("Dragon Duel");
  } catch {
    status.textContent = "Summon Gate Cards. Win the duel, then watch the destroy clip.";
  }

  function sfx(name) {
    try {
      window.ArcadeAudio?.play(name);
    } catch {
      /* optional */
    }
  }

  function shuffle(list) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function makeDeck() {
    const cards = [];
    let uid = 1;
    for (const base of CATALOG) {
      for (let n = 0; n < 2; n += 1) {
        cards.push({ ...base, uid: `${base.id}-${uid++}` });
      }
    }
    return shuffle(cards);
  }

  function makePlayer(name, isAi) {
    const deck = makeDeck();
    return {
      name,
      ai: isAi,
      lp: LP0,
      deck,
      hand: [],
      field: null,
      drew: false,
      attacked: false,
      champion: null,
    };
  }

  function showOverlay(name) {
    overlay.hidden = false;
    screenMenu.hidden = name !== "menu";
    screenHow.hidden = name !== "how";
    screenResult.hidden = name !== "result";
  }

  function hideOverlay() {
    overlay.hidden = true;
  }

  function setPhase(next) {
    phase = next;
    const playing = next === "card";
    hud.hidden = !playing && next !== "clip";
    controls.hidden = !playing;
    hint.hidden = !playing;
    if (next === "menu") showOverlay("menu");
    else if (next === "how") showOverlay("how");
    else if (next === "result") showOverlay("result");
    else hideOverlay();
  }

  function syncHud() {
    if (!you || !foe) return;
    youLpEl.textContent = String(you.lp);
    foeLpEl.textContent = String(foe.lp);
    turnPill.textContent =
      phase === "clip" ? "Destroy sequence" : turn === "you" ? "Your turn" : "Rival turn";
    drawBtn.disabled = busy || turn !== "you" || you.drew || you.deck.length === 0;
    summonBtn.disabled = busy || turn !== "you" || selectedHand < 0 || !!you.field;
    attackBtn.disabled = busy || turn !== "you" || !you.field || you.attacked;
    endBtn.disabled = busy || turn !== "you";
  }

  function pushFloat(x, y, text, color) {
    floats.push({ x, y, text, color, life: 1 });
  }

  function drawCard(who) {
    if (!who.deck.length) return null;
    const card = who.deck.pop();
    who.hand.push(card);
    return card;
  }

  function startDuel() {
    you = makePlayer("You", false);
    foe = makePlayer("Rival", true);
    for (let i = 0; i < 5; i += 1) {
      drawCard(you);
      drawCard(foe);
    }
    turn = "you";
    selectedHand = -1;
    busy = false;
    reported = false;
    logLine = "Draw or summon. One monster per field.";
    status.textContent = "Card duel — reduce Rival LP to 0.";
    setPhase("card");
    syncHud();
    sfx("click");
  }

  function endDuel(winner) {
    const youWin = winner === "you";
    if (youWin) wins += 1;
    else losses += 1;
    const champ = youWin ? you.champion || you.field || you.hand[0] || CATALOG[0] : foe.champion || foe.field || foe.hand[0] || CATALOG[1];
    const loser = youWin ? foe.champion || foe.field || foe.hand[0] || CATALOG[2] : you.champion || you.field || you.hand[0] || CATALOG[3];
    you.champion = champ;
    foe.champion = loser;
    startClip(youWin, champ, loser);
  }

  function checkLp() {
    if (you.lp <= 0) {
      you.lp = 0;
      endDuel("foe");
      return true;
    }
    if (foe.lp <= 0) {
      foe.lp = 0;
      endDuel("you");
      return true;
    }
    return false;
  }

  function summonSelected() {
    if (turn !== "you" || busy || you.field || selectedHand < 0) return;
    const card = you.hand.splice(selectedHand, 1)[0];
    you.field = card;
    you.champion = card;
    selectedHand = -1;
    logLine = `You summon ${card.name} (${card.atk}/${card.def}).`;
    status.textContent = logLine;
    flash = 0.35;
    sfx("boost");
    syncHud();
  }

  function resolveAttack(attacker, defender, atkSide) {
    const a = attacker.field;
    if (!a) return;
    attacker.attacked = true;
    if (!defender.field) {
      defender.lp = Math.max(0, defender.lp - a.atk);
      logLine = `${a.name} strikes directly for ${a.atk}!`;
      pushFloat(atkSide === "you" ? 780 : 320, 220, `-${a.atk}`, "#ffe14d");
      sfx("score");
      flash = 0.4;
      return;
    }
    const b = defender.field;
    if (a.atk > b.atk) {
      const dmg = a.atk - b.atk;
      defender.lp = Math.max(0, defender.lp - dmg);
      logLine = `${a.name} destroys ${b.name}! (${dmg} LP)`;
      defender.field = null;
      pushFloat(atkSide === "you" ? 780 : 320, 200, `DESTROY`, "#ff6b6b");
      sfx("explode");
      flash = 0.5;
    } else if (a.atk < b.atk) {
      const dmg = b.atk - a.atk;
      attacker.lp = Math.max(0, attacker.lp - dmg);
      logLine = `${a.name} fails! You lose ${dmg} LP.`;
      attacker.field = null;
      pushFloat(atkSide === "you" ? 320 : 780, 200, `-${dmg}`, "#ff8a8a");
      sfx("lose");
      flash = 0.45;
    } else {
      logLine = `${a.name} and ${b.name} both shatter!`;
      attacker.field = null;
      defender.field = null;
      sfx("click");
      flash = 0.35;
    }
  }

  function playerAttack() {
    if (turn !== "you" || busy || !you.field || you.attacked) return;
    resolveAttack(you, foe, "you");
    status.textContent = logLine;
    syncHud();
    if (checkLp()) return;
  }

  function endYourTurn() {
    if (turn !== "you" || busy) return;
    turn = "foe";
    foe.drew = false;
    foe.attacked = false;
    selectedHand = -1;
    logLine = "Rival is thinking…";
    status.textContent = logLine;
    syncHud();
    busy = true;
    setTimeout(() => {
      void aiTurn();
    }, 550);
  }

  async function aiTurn() {
    if (phase !== "card") return;
    if (!foe.drew && foe.deck.length) {
      drawCard(foe);
      foe.drew = true;
      logLine = "Rival draws.";
      status.textContent = logLine;
      await wait(420);
    }
    if (!foe.field && foe.hand.length) {
      foe.hand.sort((a, b) => b.atk - a.atk);
      const card = foe.hand.shift();
      foe.field = card;
      foe.champion = card;
      logLine = `Rival summons ${card.name} (${card.atk}/${card.def}).`;
      status.textContent = logLine;
      sfx("boost");
      flash = 0.3;
      await wait(650);
    }
    if (foe.field && !foe.attacked) {
      resolveAttack(foe, you, "foe");
      status.textContent = logLine;
      syncHud();
      await wait(700);
      if (checkLp()) {
        busy = false;
        return;
      }
    }
    turn = "you";
    you.drew = false;
    you.attacked = false;
    busy = false;
    logLine = "Your turn.";
    status.textContent = logLine;
    syncHud();
  }

  function wait(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function startClip(youWin, winnerCard, loserCard) {
    setPhase("clip");
    controls.hidden = true;
    hint.hidden = true;
    hud.hidden = false;
    turnPill.textContent = "Destroy sequence";
    status.textContent = youWin ? "Victory — watch the destroy clip." : "Defeat — your champion falls.";
    syncHud();
    sfx(youWin ? "win" : "lose");
    clip = {
      youWin,
      winner: winnerCard,
      loser: loserCard,
      t: 0,
      done: false,
      shatter: 0,
      boom: 0,
    };
  }

  function finishClip() {
    if (!clip || clip.done) return;
    clip.done = true;
    const youWin = clip.youWin;
    resultTitle.textContent = youWin ? "Victory" : "Defeat";
    resultSub.textContent = youWin
      ? `${clip.winner.name} destroys ${clip.loser.name}. Series ${wins}-${losses}.`
      : `${clip.winner.name} destroys your ${clip.loser.name}. Series ${wins}-${losses}.`;
    setPhase("result");
    if (youWin && arcade && !reported) {
      reported = true;
      const score = Math.max(100, you.lp + wins * 250);
      arcade.submitScore(score).catch(() => undefined);
    }
  }

  // —— Drawing ——
  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(640, Math.floor(rect.width * dpr));
    const h = Math.max(360, Math.floor(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  }

  function drawRounded(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function paintCardFace(card, x, y, w, h, selected) {
    drawRounded(x, y, w, h, 10);
    ctx.fillStyle = "#1a1028";
    ctx.fill();
    ctx.strokeStyle = selected ? "#ffe14d" : card.color;
    ctx.lineWidth = selected ? 4 : 2.5;
    ctx.stroke();
    ctx.fillStyle = card.color;
    ctx.fillRect(x + 8, y + 8, w - 16, h * 0.38);
    ctx.fillStyle = "#fff";
    ctx.font = `800 ${Math.max(14, h * 0.11)}px sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText(card.name, x + w / 2, y + h * 0.55, w - 16);
    ctx.fillStyle = "#ffe14d";
    ctx.font = `700 ${Math.max(13, h * 0.1)}px sans-serif`;
    ctx.fillText(`ATK ${card.atk}`, x + w / 2, y + h * 0.72);
    ctx.fillStyle = "#9cf";
    ctx.fillText(`DEF ${card.def}`, x + w / 2, y + h * 0.86);
  }

  function paintMonster(card, x, y, facing, scale, alpha, shatter) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.scale(facing * scale, scale);
    if (shatter > 0) {
      ctx.translate((Math.random() - 0.5) * shatter * 40, (Math.random() - 0.5) * shatter * 20);
      ctx.rotate((Math.random() - 0.5) * shatter * 0.4);
    }
    // body
    ctx.fillStyle = card.color;
    ctx.fillRect(-40, -70, 80, 100);
    ctx.fillStyle = card.tint;
    ctx.beginPath();
    ctx.arc(0, -90, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#111";
    ctx.fillRect(-18, -98, 10, 10);
    ctx.fillRect(8, -98, 10, 10);
    // accent wings / cape
    ctx.fillStyle = card.tint;
    ctx.beginPath();
    ctx.moveTo(-40, -40);
    ctx.lineTo(-90, -10);
    ctx.lineTo(-40, 10);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(40, -40);
    ctx.lineTo(90, -10);
    ctx.lineTo(40, 10);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.font = "700 14px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(card.name, 0, 50);
    ctx.restore();
  }

  function drawCardPhase(W, H) {
    // table
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#1a0f2c");
    g.addColorStop(0.45, "#2a1840");
    g.addColorStop(1, "#12081c");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // field pads
    const padW = W * 0.22;
    const padH = H * 0.28;
    const youPad = { x: W * 0.18, y: H * 0.38 };
    const foePad = { x: W * 0.6, y: H * 0.18 };

    ctx.fillStyle = "rgba(80, 120, 255, 0.12)";
    drawRounded(youPad.x, youPad.y, padW, padH, 12);
    ctx.fill();
    ctx.strokeStyle = "rgba(120,180,255,0.45)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "rgba(255, 80, 120, 0.12)";
    drawRounded(foePad.x, foePad.y, padW, padH, 12);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,140,170,0.45)";
    ctx.stroke();

    ctx.fillStyle = "#c8b8ff";
    ctx.font = `700 ${Math.max(16, W * 0.018)}px sans-serif`;
    ctx.textAlign = "left";
    ctx.fillText("Your field", youPad.x, youPad.y - 10);
    ctx.fillText("Rival field", foePad.x, foePad.y - 10);

    if (you.field) {
      paintCardFace(you.field, youPad.x + 12, youPad.y + 12, padW - 24, padH - 24, false);
    }
    if (foe.field) {
      paintCardFace(foe.field, foePad.x + 12, foePad.y + 12, padW - 24, padH - 24, false);
    }

    // decks
    ctx.fillStyle = "#243055";
    drawRounded(W * 0.86, H * 0.42, W * 0.08, H * 0.14, 8);
    ctx.fill();
    ctx.fillStyle = "#ffe14d";
    ctx.font = `700 ${Math.max(14, W * 0.016)}px sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText(`Deck ${you.deck.length}`, W * 0.9, H * 0.5);
    ctx.fillStyle = "#553050";
    drawRounded(W * 0.06, H * 0.16, W * 0.08, H * 0.14, 8);
    ctx.fill();
    ctx.fillStyle = "#ffb0c0";
    ctx.fillText(`Deck ${foe.deck.length}`, W * 0.1, H * 0.24);

    // hand
    const hand = you.hand;
    const cardW = Math.min(120, (W - 40) / Math.max(5, hand.length + 1));
    const cardH = cardW * 1.4;
    const total = hand.length * (cardW + 10);
    let hx = (W - total) / 2;
    const hy = H - cardH - 18;
    hand.forEach((card, i) => {
      const sel = i === selectedHand;
      paintCardFace(card, hx, hy - (sel ? 18 : 0), cardW, cardH, sel);
      hx += cardW + 10;
    });

    // rival hand backs
    const rh = foe.hand.length;
    for (let i = 0; i < rh; i += 1) {
      const bx = W * 0.28 + i * 28;
      drawRounded(bx, 18, 44, 62, 6);
      ctx.fillStyle = "#3a2048";
      ctx.fill();
      ctx.strokeStyle = "#8860a8";
      ctx.stroke();
    }

    ctx.fillStyle = "#f3e9ff";
    ctx.font = `600 ${Math.max(16, W * 0.02)}px sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText(logLine, W / 2, H * 0.34);

    if (flash > 0) {
      ctx.fillStyle = `rgba(255,225,77,${flash * 0.25})`;
      ctx.fillRect(0, 0, W, H);
    }
  }

  function drawClipPhase(W, H, dt) {
    clip.t += dt;
    const t = clip.t;
    // arena bg
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#2a1040");
    g.addColorStop(1, "#08040c");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // pillars
    ctx.fillStyle = "#3a2060";
    ctx.fillRect(W * 0.18, H * 0.25, 36, H * 0.45);
    ctx.fillRect(W * 0.78, H * 0.25, 36, H * 0.45);
    ctx.fillStyle = "#ffe14d";
    ctx.fillRect(W * 0.18 + 12, H * 0.25, 8, H * 0.45);
    ctx.fillRect(W * 0.78 + 12, H * 0.25, 8, H * 0.45);
    // ground
    ctx.strokeStyle = "#ffe14d";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(40, H * 0.72);
    ctx.lineTo(W - 40, H * 0.72);
    ctx.stroke();

    const groundY = H * 0.68;
    const winnerX = W * 0.32;
    const loserX = W * 0.68;
    let loserAlpha = 1;
    let shatter = 0;
    let winnerScale = 1;
    let flashA = 0;

    if (t < 0.8) {
      // approach
      status.textContent = `${clip.winner.name} advances…`;
    } else if (t < 1.6) {
      flashA = Math.sin((t - 0.8) * 12) * 0.3 + 0.2;
      status.textContent = "Clash!";
      clip.boom = Math.max(clip.boom, 1);
      if (t > 1.2) sfxOnce("explode");
    } else if (t < 3.2) {
      shatter = Math.min(1, (t - 1.6) / 1.2);
      loserAlpha = 1 - shatter;
      winnerScale = 1.1;
      status.textContent = `${clip.loser.name} is destroyed!`;
      if (t > 1.7) sfxOnce("explode");
    } else {
      loserAlpha = 0;
      winnerScale = 1.15;
      status.textContent = clip.youWin ? "Field secured." : "Your champion falls.";
      if (t > 4.1) finishClip();
    }

    paintMonster(clip.winner, winnerX + Math.min(40, t * 30), groundY, 1, winnerScale, 1, 0);
    paintMonster(clip.loser, loserX - Math.min(40, t * 28), groundY, -1, 1, loserAlpha, shatter);

    if (flashA > 0 || clip.boom) {
      const boom = Math.max(0, 1.2 - (t - 1.2));
      if (boom > 0) {
        ctx.beginPath();
        ctx.arc(W * 0.5, groundY - 40, 40 + (1 - boom) * 120, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(255,225,77,${boom})`;
        ctx.lineWidth = 6;
        ctx.stroke();
      }
      ctx.fillStyle = `rgba(255,200,120,${flashA})`;
      ctx.fillRect(0, 0, W, H);
    }

    // shards
    if (shatter > 0) {
      for (let i = 0; i < 14; i += 1) {
        const ang = (i / 14) * Math.PI * 2;
        const dist = shatter * (60 + i * 8);
        ctx.fillStyle = clip.loser.color;
        ctx.fillRect(loserX + Math.cos(ang) * dist - 6, groundY - 50 + Math.sin(ang) * dist, 12, 12);
      }
    }

    ctx.fillStyle = "#ffe14d";
    ctx.font = `800 ${Math.max(22, W * 0.028)}px sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText(clip.youWin ? "DESTROY" : "DEFEATED", W / 2, H * 0.12);
  }

  let sfxLatch = "";
  function sfxOnce(name) {
    if (sfxLatch === name) return;
    sfxLatch = name;
    sfx(name);
  }

  function frame(ts) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (ts - (lastTs || ts)) / 1000);
    lastTs = ts;
    resizeCanvas();
    const W = canvas.width;
    const H = canvas.height;
    flash = Math.max(0, flash - dt);
    floats = floats.filter((f) => {
      f.life -= dt;
      f.y -= 40 * dt;
      return f.life > 0;
    });

    if (phase === "card" && you && foe) {
      drawCardPhase(W, H);
    } else if (phase === "clip" && clip) {
      drawClipPhase(W, H, dt);
    } else {
      ctx.fillStyle = "#12081a";
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "#ffe14d";
      ctx.font = `800 ${Math.max(28, W * 0.04)}px sans-serif`;
      ctx.textAlign = "center";
      ctx.fillText("Dragon Duel", W / 2, H * 0.45);
      ctx.fillStyle = "#c8b8ff";
      ctx.font = `600 ${Math.max(16, W * 0.022)}px sans-serif`;
      ctx.fillText("Gate Cards → Destroy Sequence", W / 2, H * 0.55);
    }

    for (const f of floats) {
      ctx.globalAlpha = Math.max(0, f.life);
      ctx.fillStyle = f.color;
      ctx.font = "800 28px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(f.text, f.x * (W / 1100), f.y * (H / 620));
      ctx.globalAlpha = 1;
    }
  }

  function handHitIndex(clientX, clientY) {
    if (!you) return -1;
    const rect = canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * canvas.width;
    const y = ((clientY - rect.top) / rect.height) * canvas.height;
    const W = canvas.width;
    const H = canvas.height;
    const hand = you.hand;
    const cardW = Math.min(120, (W - 40) / Math.max(5, hand.length + 1));
    const cardH = cardW * 1.4;
    const total = hand.length * (cardW + 10);
    let hx = (W - total) / 2;
    const hy = H - cardH - 18;
    for (let i = 0; i < hand.length; i += 1) {
      const top = hy - (i === selectedHand ? 18 : 0);
      if (x >= hx && x <= hx + cardW && y >= top && y <= top + cardH) return i;
      hx += cardW + 10;
    }
    return -1;
  }

  canvas.addEventListener("pointerdown", (e) => {
    if (phase !== "card" || turn !== "you" || busy) return;
    const idx = handHitIndex(e.clientX, e.clientY);
    if (idx >= 0) {
      selectedHand = idx;
      syncHud();
      sfx("click");
    }
  });

  document.getElementById("playBtn").addEventListener("click", () => startDuel());
  document.getElementById("howBtn").addEventListener("click", () => setPhase("how"));
  document.getElementById("exitBtn").addEventListener("click", () => arcade?.exit());
  document.getElementById("howBackBtn").addEventListener("click", () => setPhase("menu"));
  document.getElementById("rematchBtn").addEventListener("click", () => startDuel());
  document.getElementById("resultExitBtn").addEventListener("click", () => arcade?.exit());
  drawBtn.addEventListener("click", () => {
    if (turn !== "you" || busy || you.drew || !you.deck.length) return;
    drawCard(you);
    you.drew = true;
    logLine = "You draw a Gate Card.";
    status.textContent = logLine;
    sfx("click");
    syncHud();
  });
  summonBtn.addEventListener("click", () => summonSelected());
  attackBtn.addEventListener("click", () => playerAttack());
  endBtn.addEventListener("click", () => endYourTurn());
  document.getElementById("restartBtn")?.addEventListener("click", () => startDuel());
  menuBtn.addEventListener("click", () => {
    busy = false;
    setPhase("menu");
  });

  window.addEventListener("keydown", (e) => {
    if (phase !== "card" || turn !== "you" || busy) return;
    if (e.code === "KeyD") {
      e.preventDefault();
      drawBtn.click();
    }
    if (e.code === "KeyS") {
      e.preventDefault();
      summonBtn.click();
    }
    if (e.code === "KeyA") {
      e.preventDefault();
      attackBtn.click();
    }
    if (e.code === "KeyE" || e.code === "Enter") {
      e.preventDefault();
      endBtn.click();
    }
  });

  setPhase("menu");
  raf = requestAnimationFrame(frame);
})();

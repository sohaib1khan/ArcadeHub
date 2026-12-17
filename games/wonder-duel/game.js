/* global ArcadeSDK, ArcadeBoard3D, THREE */
(() => {
  const KIND_HEX = {
    military: 0xc0392b,
    science: 0x1e9d57,
    civic: 0x2d6cb5,
    resource: 0xa56b32,
    gold: 0xd4a017,
  };
  const KIND_CSS = {
    military: "#c0392b",
    science: "#1e9d57",
    civic: "#2d6cb5",
    resource: "#a56b32",
    gold: "#d4a017",
  };
  const KIND_X = { military: -5.6, science: -2.7, civic: 0.15, resource: 3.05, gold: 5.7 };
  const SYMBOLS = ["gear", "tablet", "compass", "scale", "atom", "scroll"];
  const SYM_LETTER = { gear: "G", tablet: "T", compass: "C", scale: "S", atom: "A", scroll: "R" };
  const ROW_COUNTS = [
    [2, 3, 4],
    [2, 3, 4, 5],
    [2, 3, 4],
  ];
  const AGES = [
    [
      { name: "Quarry", kind: "resource", produces: "stone" },
      { name: "Timber Yard", kind: "resource", produces: "wood" },
      { name: "Clay Pit", kind: "resource", produces: "clay" },
      { name: "Watch Post", kind: "military", shields: 1 },
      { name: "Palisade", kind: "military", shields: 1 },
      { name: "Gearworks", kind: "science", symbol: "gear" },
      { name: "Atom Shed", kind: "science", symbol: "atom" },
      { name: "Tavern", kind: "gold", coins: 4 },
      { name: "Theater", kind: "civic", vp: 3 },
    ],
    [
      { name: "Glass Kiln", kind: "resource", produces: "glass" },
      { name: "Ink House", kind: "resource", produces: "papyrus" },
      { name: "Barracks", kind: "military", shields: 2, cost: ["stone"] },
      { name: "Archers", kind: "military", shields: 2, cost: ["wood"] },
      { name: "Compass Hall", kind: "science", symbol: "compass", cost: ["glass"] },
      { name: "Tablet House", kind: "science", symbol: "tablet", cost: ["papyrus"] },
      { name: "Scale Room", kind: "science", symbol: "scale" },
      { name: "Cog Loft", kind: "science", symbol: "gear", cost: ["wood"] },
      { name: "Scroll Desk", kind: "science", symbol: "scroll", cost: ["papyrus"] },
      { name: "Caravan", kind: "gold", coins: 5 },
      { name: "Statue", kind: "civic", vp: 4, cost: ["clay"] },
      { name: "Aqueduct", kind: "civic", vp: 5, cost: ["stone"] },
      { name: "Library", kind: "civic", vp: 4, cost: ["wood", "papyrus"] },
      { name: "Siege Yard", kind: "military", shields: 1, cost: ["clay"] },
    ],
    [
      { name: "Palace", kind: "civic", vp: 7, cost: ["stone", "wood"] },
      { name: "Senate", kind: "civic", vp: 6, cost: ["clay", "papyrus"] },
      { name: "Academy", kind: "science", symbol: "scroll", cost: ["glass", "papyrus"] },
      { name: "Lens Archive", kind: "science", symbol: "compass", cost: ["glass"] },
      { name: "Tablet Vault", kind: "science", symbol: "tablet", cost: ["papyrus"] },
      { name: "Scale Court", kind: "science", symbol: "scale", cost: ["stone"] },
      { name: "War Forum", kind: "military", shields: 3, cost: ["stone", "clay"] },
      { name: "Atom Lab", kind: "science", symbol: "atom", cost: ["glass"] },
      { name: "Marble Court", kind: "civic", vp: 8, cost: ["stone", "stone"] },
    ],
  ];
  const WONDER_DEFS = [
    { name: "Dawn Obelisk", cost: ["stone", "stone"], vp: 5 },
    { name: "Harbor Gate", cost: ["wood", "clay"], coins: 6, vp: 2 },
    { name: "Shield Bastion", cost: ["stone", "wood"], shields: 2, vp: 1 },
    { name: "Star Archive", cost: ["glass", "papyrus"], symbol: "choice", vp: 1 },
    { name: "Marble Forum", cost: ["stone", "clay"], vp: 7 },
    { name: "Garden Spire", cost: ["wood", "wood"], vp: 3, coins: 4 },
    { name: "Lens Tower", cost: ["glass", "glass"], symbol: "compass", vp: 2 },
    { name: "War Drum Court", cost: ["clay", "wood"], shields: 3, vp: 2 },
  ];

  const statusEl = document.getElementById("status");
  const hudEl = document.getElementById("hud");
  const dockEl = document.getElementById("dock");
  const overlay = document.getElementById("overlay");
  const screenMenu = document.getElementById("screenMenu");
  const screenHow = document.getElementById("screenHow");
  const screenResult = document.getElementById("screenResult");
  const canvas = document.getElementById("table");

  if (!window.ArcadeBoard3D || !window.THREE) {
    statusEl.textContent = "3D board failed to load.";
    return;
  }

  const board = ArcadeBoard3D.createTableScene(canvas, {
    bg: 0x1a140e,
    tableColor: 0xc4a574,
    tableSize: 22,
    camDist: 11.5,
    minRadius: 5,
    maxRadius: 28,
    camHeight: 18,
    camTargetY: 0,
    fov: 50,
  });
  if (THREE.SRGBColorSpace && "outputColorSpace" in board.renderer) {
    board.renderer.outputColorSpace = THREE.SRGBColorSpace;
  }
  const { scene, camera } = board;
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();

  let arcade = null;
  let you = null;
  let rival = null;
  let allCards = [];
  let cards = [];
  let ageIndex = 0;
  let turn = "you";
  let track = 0;
  let selected = null;
  let symbolCont = null;
  let phase = "menu";
  let paused = false;
  let over = false;
  let log = "Draft a city. Raise what the ages leave you.";
  let uid = 1;
  let aiTimer = 0;
  let clock = 0;
  let hovered = null;
  let howFrom = "menu";
  let pawn = null;

  function shuffle(list) {
    for (let i = list.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  function clamp(n, a, b) {
    return Math.max(a, Math.min(b, n));
  }

  function makePlayer() {
    return { coins: 7, built: [], symbols: [], tokens: 0, wonders: [] };
  }

  function stock(player, res) {
    let n = 0;
    for (const card of player.built) if (card.produces === res) n += 1;
    return n;
  }

  function missingCount(player, cost) {
    const need = {};
    for (const res of cost || []) need[res] = (need[res] || 0) + 1;
    let miss = 0;
    for (const res of Object.keys(need)) miss += Math.max(0, need[res] - stock(player, res));
    return miss;
  }

  function payCoins(player, cost) {
    return missingCount(player, cost) * 2;
  }

  function canPay(player, cost) {
    return player.coins >= payCoins(player, cost);
  }

  function costLabel(player, cost) {
    if (!cost || !cost.length) return "Free";
    const coins = payCoins(player, cost);
    const list = cost.join(" + ");
    return coins ? `${list} · ${coins} coins` : `${list} · covered`;
  }

  function scoreParts(player) {
    const cardsVp = player.built.reduce((n, card) => n + (card.vp || 0), 0);
    const monuments = player.wonders.reduce((n, wonder) => n + (wonder.built ? wonder.vp || 0 : 0), 0);
    const conflict = player.tokens;
    const coins = Math.floor(player.coins / 3);
    const counts = {};
    for (const sym of player.symbols) counts[sym] = (counts[sym] || 0) + 1;
    let science = player.symbols.length;
    for (const n of Object.values(counts)) if (n >= 2) science += 4;
    return {
      cards: cardsVp,
      monuments,
      conflict,
      coins,
      science,
      total: cardsVp + monuments + conflict + coins + science,
    };
  }

  function isFree(card) {
    if (card.taken) return false;
    return !cards.some((other) => !other.taken && other.covers.includes(card.uid));
  }

  function bestSymbol(player) {
    const have = new Set(player.symbols);
    return SYMBOLS.find((sym) => !have.has(sym)) || "gear";
  }

  function sideOf(player) {
    return player === you ? "you" : "rival";
  }

  function note(text) {
    log = text;
  }

  function pushMilitary(side, amount) {
    if (!amount || over) return;
    const dir = side === "you" ? 1 : -1;
    const before = track;
    track = clamp(track + dir * amount, -9, 9);
    for (const step of [3, 6]) {
      const vp = step === 3 ? 2 : 5;
      const loss = step === 3 ? 2 : 3;
      if (before < step && track >= step) {
        you.tokens += vp;
        rival.coins = Math.max(0, rival.coins - loss);
        note(`Conflict +${step}. You claim ${vp} points.`);
      }
      if (before > -step && track <= -step) {
        rival.tokens += vp;
        you.coins = Math.max(0, you.coins - loss);
        note(`Conflict −${step}. The rival claims ${vp} points.`);
      }
    }
    if (track >= 9) finish("you", "military");
    else if (track <= -9) finish("rival", "military");
  }

  function gainSymbol(player, sym, cont) {
    const give = (chosen) => {
      player.symbols.push(chosen);
      if (new Set(player.symbols).size >= 6) finish(sideOf(player), "science");
      else cont();
    };
    if (sym !== "choice") {
      give(sym);
      return;
    }
    if (player !== you) {
      give(bestSymbol(player));
      return;
    }
    symbolCont = give;
    note("Star Archive — choose a science symbol.");
    refresh();
  }

  function resolveBuild(player, card, cont) {
    player.coins -= payCoins(player, card.cost);
    card.taken = true;
    card.owner = player;
    card.mode = "built";
    card.hop = 1;
    player.built.push(card);
    if (card.coins) player.coins += card.coins;
    if (card.shields) pushMilitary(sideOf(player), card.shields);
    if (over) return;
    note(`${player === you ? "You build" : "Rival builds"} ${card.name}.`);
    if (card.symbol) gainSymbol(player, card.symbol, cont);
    else cont();
  }

  function resolveWonder(player, card, wonder, cont) {
    player.coins -= payCoins(player, wonder.cost);
    card.taken = true;
    card.mode = "wonder";
    card.hop = 1;
    wonder.built = true;
    if (wonder.coins) player.coins += wonder.coins;
    if (wonder.shields) pushMilitary(sideOf(player), wonder.shields);
    if (over) return;
    note(`${player === you ? "You raise" : "Rival raises"} ${wonder.name}.`);
    if (wonder.symbol) gainSymbol(player, wonder.symbol, cont);
    else cont();
  }

  function resolveDiscard(player, card, cont) {
    card.taken = true;
    card.mode = "discard";
    card.hop = 1;
    player.coins += 2;
    note(`${player === you ? "You discard" : "Rival discards"} ${card.name} for 2 coins.`);
    cont();
  }

  function threat(player, card) {
    if (card.kind === "science" && !player.symbols.includes(card.symbol)) return 6;
    if (card.kind === "military") return (card.shields || 0) * 3;
    if (card.kind === "civic") return card.vp || 0;
    if (card.kind === "resource") return 3;
    return 2;
  }

  function scoreBuild(card) {
    let score = threat(you, card) * 0.45;
    if (card.kind === "military") {
      const pressure = 3.2 + Math.max(0, track) * 0.5 + Math.max(0, -track - 2) * 0.85;
      score += (card.shields || 0) * pressure;
    }
    if (card.kind === "science") {
      const have = new Set(rival.symbols);
      const yours = new Set(you.symbols);
      score += have.has(card.symbol) ? 3 : 7.5;
      if (yours.size >= 4 && !yours.has(card.symbol)) score += 8;
      if (have.size >= 4 && !have.has(card.symbol)) score += 6;
    }
    if (card.kind === "civic") score += (card.vp || 0) * 2;
    if (card.kind === "resource") score += ageIndex < 2 ? 4.6 : 1.4;
    if (card.kind === "gold") score += (card.coins || 0) * 0.65;
    score -= payCoins(rival, card.cost) * 0.45;
    return score;
  }

  function scoreWonder(wonder, card) {
    let score = (wonder.vp || 0) * 2.1 + (wonder.shields || 0) * 4 + (wonder.coins || 0) * 0.35;
    if (wonder.symbol) score += new Set(rival.symbols).size >= 4 ? 9 : 5;
    score -= payCoins(rival, wonder.cost) * 0.4;
    score -= scoreBuild(card) * 0.22;
    return score;
  }

  function revealFree() {
    for (const card of cards) {
      if (!card.taken && card.secret && !card.revealed && isFree(card)) {
        card.revealed = true;
        card.revealAnim = 1;
      }
    }
  }

  function afterAction() {
    revealFree();
    if (over) return;
    selected = null;
    if (!cards.some((card) => !card.taken)) {
      ageIndex += 1;
      if (ageIndex >= 3) {
        finish(null, "score");
        return;
      }
      beginAge();
      return;
    }
    turn = turn === "you" ? "rival" : "you";
    if (turn === "rival") scheduleAi();
    refresh();
  }

  function scheduleAi() {
    clearTimeout(aiTimer);
    aiTimer = window.setTimeout(function tick() {
      if (over || phase !== "play") return;
      if (paused) {
        aiTimer = window.setTimeout(tick, 180);
        return;
      }
      aiAct();
    }, 620);
  }

  function aiAct() {
    if (over || turn !== "rival") return;
    const free = cards.filter((card) => isFree(card) && card.revealed);
    if (!free.length) {
      afterAction();
      return;
    }
    let best = null;
    for (const card of free) {
      if (canPay(rival, card.cost)) {
        const option = { kind: "build", score: scoreBuild(card), card };
        if (!best || option.score > best.score) best = option;
      }
      for (const wonder of rival.wonders) {
        if (wonder.built || !canPay(rival, wonder.cost)) continue;
        const option = { kind: "wonder", score: scoreWonder(wonder, card), card, wonder };
        if (!best || option.score > best.score) best = option;
      }
      const yours = new Set(you.symbols);
      const deny = card.symbol && yours.size >= 4 && !yours.has(card.symbol) ? 7 : 0;
      const dump = { kind: "discard", score: (rival.coins < 3 ? 4.2 : 1.15) + deny, card };
      if (!best || dump.score > best.score) best = dump;
    }
    const done = () => {
      if (!over) afterAction();
      refresh();
    };
    if (best.kind === "build") resolveBuild(rival, best.card, done);
    else if (best.kind === "wonder") resolveWonder(rival, best.card, best.wonder, done);
    else resolveDiscard(rival, best.card, done);
    refresh();
  }

  function finish(winner, reason) {
    if (over) return;
    over = true;
    phase = "over";
    clearTimeout(aiTimer);
    symbolCont = null;
    selected = null;
    if (reason === "score") {
      const yours = scoreParts(you).total;
      const theirs = scoreParts(rival).total;
      if (yours > theirs) winner = "you";
      else if (theirs > yours) winner = "rival";
      else if (you.coins !== rival.coins) winner = you.coins > rival.coins ? "you" : "rival";
      else if (track !== 0) winner = track > 0 ? "you" : "rival";
      else winner = "draw";
    }
    const yours = scoreParts(you);
    const theirs = scoreParts(rival);
    const reasonText = {
      military: "The conflict token reached the end of the track.",
      science: "Six different science symbols closed the duel.",
      score: "Three ages are complete.",
    }[reason];
    const headline = winner === "you" ? "Your city stands" : winner === "rival" ? "The rival city stands" : "The cities tie";
    document.getElementById("resultTitle").textContent = headline;
    document.getElementById("resultBody").textContent =
      `${reasonText} You ${yours.total} (cards ${yours.cards}, monuments ${yours.monuments}, conflict ${yours.conflict}, coins ${yours.coins}, science ${yours.science}). ` +
      `Rival ${theirs.total} (cards ${theirs.cards}, monuments ${theirs.monuments}, conflict ${theirs.conflict}, coins ${theirs.coins}, science ${theirs.science}).`;
    screenMenu.hidden = true;
    screenHow.hidden = true;
    screenResult.hidden = false;
    overlay.hidden = false;
    dockEl.hidden = true;
    const score = winner === "you" ? yours.total * 12 + (reason === "score" ? 20 : 80) : Math.max(1, yours.total * 4);
    statusEl.textContent = `${headline}. Score ${score}.`;
    if (arcade) arcade.submitScore(score).catch(() => {});
    arcade?.setStatus(headline);
    refresh();
  }

  function drawFitted(ctx, text, x, y, max, weight, start) {
    let size = start;
    ctx.font = `${weight} ${size}px sans-serif`;
    while (ctx.measureText(text).width > max && size > 14) {
      size -= 1;
      ctx.font = `${weight} ${size}px sans-serif`;
    }
    ctx.fillText(text, x, y);
  }

  function cardTexture(card) {
    const canvasTex = document.createElement("canvas");
    canvasTex.width = 256;
    canvasTex.height = 352;
    const ctx = canvasTex.getContext("2d");
    ctx.fillStyle = "#f7f1e6";
    ctx.fillRect(0, 0, 256, 352);
    ctx.fillStyle = KIND_CSS[card.kind];
    ctx.fillRect(0, 0, 256, 70);
    ctx.fillStyle = "#fffaf2";
    drawFitted(ctx, card.name, 14, 46, 228, 700, 26);
    ctx.fillStyle = "#24180f";
    ctx.font = "22px sans-serif";
    const lines = [];
    if (card.produces) lines.push(`Makes ${card.produces}`);
    if (card.shields) lines.push(`${card.shields} shield${card.shields > 1 ? "s" : ""}`);
    if (card.symbol) lines.push(`Science ${card.symbol}`);
    if (card.vp) lines.push(`${card.vp} points`);
    if (card.coins) lines.push(`+${card.coins} coins`);
    lines.push(card.cost && card.cost.length ? `Cost ${card.cost.join(", ")}` : "No cost");
    lines.forEach((line, index) => {
      ctx.font = "22px sans-serif";
      ctx.fillText(line, 16, 118 + index * 36);
    });
    const tex = new THREE.CanvasTexture(canvasTex);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
  }

  function makeLabel(text) {
    const canvasTex = document.createElement("canvas");
    canvasTex.width = 256;
    canvasTex.height = 64;
    const ctx = canvasTex.getContext("2d");
    ctx.fillStyle = "rgba(24, 16, 10, 0.78)";
    ctx.fillRect(0, 0, 256, 64);
    ctx.fillStyle = "#ffe7b0";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    drawFitted(ctx, text, 128, 32, 240, 700, 22);
    const tex = new THREE.CanvasTexture(canvasTex);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
    sprite.scale.set(1.7, 0.42, 1);
    sprite.position.y = 1.15;
    return sprite;
  }

  function spawnCard(card) {
    const group = ArcadeBoard3D.makeCard(1.16, 1.36, 0xf4efe6, KIND_HEX[card.kind]);
    const face = group.children[1];
    face.material.map = cardTexture(card);
    face.material.color.set(0xffffff);
    face.material.side = THREE.DoubleSide;
    face.material.emissive = new THREE.Color(0x000000);
    group.children[0].material.emissive = new THREE.Color(0x000000);
    group.userData.pick = { type: "card", card };
    group.traverse((obj) => {
      obj.castShadow = true;
      obj.receiveShadow = true;
    });
    scene.add(group);
    card.mesh = group;
    card.home = { x: 0, y: 0.14, z: 0 };
    layoutCard(card);
    group.position.set(card.home.x, card.home.y, card.home.z);
  }

  function spawnWonder(wonder, owner, index) {
    const group = new THREE.Group();
    const box = ArcadeBoard3D.makeRoundedBox(1.15, 0.9, 1.15, 0x6a5e52);
    group.add(box);
    group.add(makeLabel(wonder.name));
    group.userData.pick = { type: "wonder", wonder, owner };
    scene.add(group);
    wonder.box = box;
    wonder.group = group;
    wonder.index = index;
    wonder.owner = owner;
    const label = group.children[1];
    wonder.label = label;
  }

  function layoutCard(card) {
    if (!card.taken) {
      const counts = ROW_COUNTS[ageIndex];
      const span = counts[card.row];
      card.home = {
        x: (card.col - (span - 1) / 2) * 1.36,
        y: 0.14,
        z: (card.row - (counts.length - 1) / 2) * 1.72,
      };
      card.scl = 1;
      return;
    }
    if (card.mode === "discard" || card.mode === "wonder") {
      let pile = 0;
      for (const other of allCards) {
        if (other === card) break;
        if (other.mode === "discard" || other.mode === "wonder") pile += 1;
      }
      card.home = { x: -8.7, y: 0.12 + pile * 0.035, z: -0.4 };
      card.scl = 0.48;
      return;
    }
    const same = card.owner.built.filter((other) => other.kind === card.kind);
    const index = Math.max(0, same.indexOf(card));
    card.home = {
      x: KIND_X[card.kind] + (index % 4) * 0.2,
      y: 0.14 + Math.floor(index / 4) * 0.05,
      z: (card.owner === you ? 4.85 : -4.85) + (index % 2) * 0.06,
    };
    card.scl = 0.76;
  }

  function layoutWonder(wonder) {
    const z = wonder.owner === you ? 6.55 : -6.55;
    const x = -3.3 + wonder.index * 2.2;
    wonder.home = { x, y: 0.02, z };
  }

  function syncCard(card, dt) {
    const mesh = card.mesh;
    if (!mesh) return;
    layoutCard(card);
    if (card.hop > 0) card.hop = Math.max(0, card.hop - dt * 1.7);
    if (card.revealAnim > 0) card.revealAnim = Math.max(0, card.revealAnim - dt * 2.2);
    const hiddenFace = card.secret && !(card.revealed && card.revealAnim <= 0.5);
    const body = mesh.children[0];
    const face = mesh.children[1];
    body.material.color.set(hiddenFace ? 0x1e3a5f : 0xf4efe6);
    face.visible = !hiddenFace;
    const free = phase === "play" && turn === "you" && isFree(card) && card.revealed;
    body.material.emissive.set(free ? 0x5a4018 : 0x000000);
    body.material.emissiveIntensity = free ? 0.28 : 0;
    const lift = card === selected ? 0.34 : 0;
    const arc = Math.sin(Math.min(1, card.hop) * Math.PI) * 1.25;
    ArcadeBoard3D.animateTo(mesh, { x: card.home.x, y: card.home.y + lift + arc, z: card.home.z }, card.hop > 0 || card === selected ? 0.2 : 0.35);
    if (card.revealAnim > 0) {
      const progress = 1 - card.revealAnim;
      const pinch = progress < 0.5 ? 1 - progress * 2 : (progress - 0.5) * 2;
      mesh.scale.set(Math.max(0.05, pinch) * card.scl, card.scl, card.scl);
    } else if (hovered === card && free) {
      ArcadeBoard3D.pulseScale(mesh, clock, card.scl, 0.045);
    } else {
      mesh.scale.set(card.scl, card.scl, card.scl);
    }
  }

  function syncWonder(wonder) {
    if (!wonder.group) return;
    layoutWonder(wonder);
    const sy = wonder.built ? 1.75 : 0.32;
    wonder.box.scale.y += (sy - wonder.box.scale.y) * 0.12;
    wonder.box.position.y = (0.9 * wonder.box.scale.y) / 2;
    wonder.label.position.y = wonder.box.position.y + (0.9 * wonder.box.scale.y) / 2 + 0.28;
    const tint = wonder.built ? (wonder.owner === you ? 0xe6b15a : 0x8aa0b8) : 0x5c5348;
    wonder.box.material.color.set(tint);
    ArcadeBoard3D.animateTo(wonder.group, wonder.home, 0.18);
  }

  function beginAge() {
    const counts = ROW_COUNTS[ageIndex];
    const defs = shuffle(AGES[ageIndex].map((card) => ({ ...card, cost: [...(card.cost || [])] })));
    cards = [];
    const grid = [];
    let cursor = 0;
    for (let row = 0; row < counts.length; row += 1) {
      const line = [];
      for (let col = 0; col < counts[row]; col += 1) {
        const fromBottom = counts.length - 1 - row;
        const card = {
          ...defs[cursor],
          uid: `c${uid}`,
          row,
          col,
          taken: false,
          secret: fromBottom % 2 === 1,
          revealed: fromBottom % 2 === 0,
          revealAnim: 0,
          covers: [],
          hop: 0,
          mode: "pyramid",
          scl: 1,
        };
        uid += 1;
        cursor += 1;
        line.push(card);
        cards.push(card);
        allCards.push(card);
      }
      grid.push(line);
    }
    for (let row = 0; row < grid.length - 1; row += 1) {
      for (let col = 0; col < grid[row].length; col += 1) {
        const upper = grid[row][col];
        if (grid[row + 1][col]) upper.covers.push(grid[row + 1][col].uid);
        if (grid[row + 1][col + 1]) upper.covers.push(grid[row + 1][col + 1].uid);
      }
    }
    for (const card of cards) spawnCard(card);
    revealFree();
    turn = ageIndex % 2 === 0 ? "you" : "rival";
    selected = null;
    note(`Age ${ageIndex + 1} begins.`);
    refresh();
    if (turn === "rival") scheduleAi();
  }

  function clearGameObjects() {
    for (const card of allCards) if (card.mesh) scene.remove(card.mesh);
    for (const wonder of you?.wonders || []) if (wonder.group) scene.remove(wonder.group);
    for (const wonder of rival?.wonders || []) if (wonder.group) scene.remove(wonder.group);
    allCards = [];
    cards = [];
  }

  function startGame() {
    clearTimeout(aiTimer);
    clearGameObjects();
    you = makePlayer();
    rival = makePlayer();
    const wonders = shuffle(WONDER_DEFS.map((wonder) => ({ ...wonder, cost: [...wonder.cost], built: false })));
    you.wonders = wonders.slice(0, 4);
    rival.wonders = wonders.slice(4, 8);
    you.wonders.forEach((wonder, index) => spawnWonder(wonder, you, index));
    rival.wonders.forEach((wonder, index) => spawnWonder(wonder, rival, index));
    ageIndex = 0;
    track = 0;
    over = false;
    paused = false;
    phase = "play";
    symbolCont = null;
    selected = null;
    overlay.hidden = true;
    screenResult.hidden = true;
    log = "Age 1 begins.";
    beginAge();
    arcade?.setStatus("Playing Wonder Duel");
  }

  function symRow(player) {
    return SYMBOLS.map((sym) => `<i class="${player.symbols.includes(sym) ? "on" : ""}">${SYM_LETTER[sym]}</i>`).join("");
  }

  function renderHud() {
    if (!you || !rival) {
      hudEl.innerHTML = "";
      return;
    }
    const yours = scoreParts(you);
    const theirs = scoreParts(rival);
    hudEl.innerHTML = `
      <div class="stat"><span>You</span><b>${you.coins} coins</b><em>${yours.total} VP</em><div class="syms">${symRow(you)}</div></div>
      <div class="stat"><span>Conflict</span><b>${track > 0 ? "+" : ""}${track}</b><em>ends at ±9</em></div>
      <div class="stat"><span>Rival</span><b>${rival.coins} coins</b><em>${theirs.total} VP</em><div class="syms">${symRow(rival)}</div></div>`;
  }

  function renderDock() {
    if (phase !== "play" || !you) {
      dockEl.hidden = true;
      return;
    }
    dockEl.hidden = false;
    if (symbolCont) {
      dockEl.innerHTML = `<p>Choose a science symbol for Star Archive.</p><div class="wonder-row">${SYMBOLS.map((sym) => `<button type="button" data-act="sym" data-sym="${sym}">${sym}</button>`).join("")}</div>`;
      return;
    }
    if (turn !== "you") {
      dockEl.innerHTML = `<p>${log} Rival is drafting…</p>`;
      return;
    }
    if (!selected) {
      const left = cards.filter((card) => !card.taken).length;
      dockEl.innerHTML = `<p>${log} Your draft — ${left} cards remain. Tap a free card.</p>`;
      return;
    }
    const buildCost = payCoins(you, selected.cost);
    const wonders = you.wonders
      .map((wonder, index) => {
        if (wonder.built) return "";
        const ok = canPay(you, wonder.cost);
        return `<button type="button" data-act="wonder" data-i="${index}" ${ok ? "" : "disabled"}>${wonder.name} · ${costLabel(you, wonder.cost)}</button>`;
      })
      .join("");
    dockEl.innerHTML = `
      <p><strong>${selected.name}</strong> — ${describe(selected)} Cost ${costLabel(you, selected.cost)}.</p>
      <div class="dock-btns">
        <button type="button" data-act="build" ${you.coins >= buildCost ? "" : "disabled"}>Build</button>
        <button type="button" data-act="discard">Discard +2</button>
        <button type="button" class="ghost" data-act="cancel">Cancel</button>
      </div>
      <div class="wonder-row">${wonders}</div>`;
  }

  function describe(card) {
    const bits = [];
    if (card.produces) bits.push(`makes ${card.produces}`);
    if (card.shields) bits.push(`${card.shields} shield${card.shields > 1 ? "s" : ""}`);
    if (card.symbol) bits.push(card.symbol);
    if (card.vp) bits.push(`${card.vp} VP`);
    if (card.coins) bits.push(`+${card.coins} coins`);
    return bits.join(", ");
  }

  function refresh() {
    renderHud();
    renderDock();
    if (phase === "play" && !symbolCont) {
      const who = turn === "you" ? "Your draft." : "Rival is drafting.";
      statusEl.textContent = `Age ${ageIndex + 1}. ${who} ${log}`;
    } else if (symbolCont) {
      statusEl.textContent = log;
    }
  }

  function playerReady() {
    return phase === "play" && turn === "you" && !over && !paused && !symbolCont;
  }

  function actBuild() {
    if (!playerReady() || !selected || !canPay(you, selected.cost)) return;
    const card = selected;
    selected = null;
    resolveBuild(you, card, () => {
      if (!over) afterAction();
      refresh();
    });
    refresh();
  }

  function actDiscard() {
    if (!playerReady() || !selected) return;
    const card = selected;
    selected = null;
    resolveDiscard(you, card, () => {
      if (!over) afterAction();
      refresh();
    });
    refresh();
  }

  function actWonder(index) {
    if (!playerReady() || !selected) return;
    const wonder = you.wonders[index];
    if (!wonder || wonder.built || !canPay(you, wonder.cost)) return;
    const card = selected;
    selected = null;
    resolveWonder(you, card, wonder, () => {
      if (!over) afterAction();
      refresh();
    });
    refresh();
  }

  function pickSymbol(sym) {
    if (!symbolCont || !SYMBOLS.includes(sym)) return;
    const give = symbolCont;
    symbolCont = null;
    give(sym);
    refresh();
  }

  function pickAt(event) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(scene.children, true);
    for (const hit of hits) {
      let obj = hit.object;
      while (obj) {
        if (obj.userData && obj.userData.pick) return obj.userData.pick;
        obj = obj.parent;
      }
    }
    return null;
  }

  function onPick(event) {
    const hit = pickAt(event);
    hovered = hit && hit.type === "card" ? hit.card : null;
    canvas.style.cursor = hit ? "pointer" : "default";
    if (!hit || !playerReady()) return;
    if (hit.type === "wonder" && hit.owner === you && selected) {
      actWonder(hit.wonder.index);
      return;
    }
    if (hit.type !== "card") return;
    const card = hit.card;
    if (card.taken) return;
    if (!isFree(card) || !card.revealed) {
      statusEl.textContent = card.revealed ? "That card is still covered." : "That card is still hidden.";
      return;
    }
    selected = card;
    refresh();
  }

  let down = null;
  canvas.addEventListener("pointerdown", (event) => {
    down = { x: event.clientX, y: event.clientY };
  });
  canvas.addEventListener("pointerup", (event) => {
    if (!down) return;
    const dist = Math.hypot(event.clientX - down.x, event.clientY - down.y);
    down = null;
    if (dist > 10) return;
    onPick(event);
  });
  canvas.addEventListener("pointermove", (event) => {
    const hit = pickAt(event);
    hovered = hit && hit.type === "card" ? hit.card : null;
    canvas.style.cursor = hit ? "pointer" : "default";
  });

  dockEl.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    const act = button.dataset.act;
    if (act === "build") actBuild();
    if (act === "discard") actDiscard();
    if (act === "cancel") {
      selected = null;
      refresh();
    }
    if (act === "wonder") actWonder(Number(button.dataset.i));
    if (act === "sym") pickSymbol(button.dataset.sym);
  });

  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      if (!screenHow.hidden) hideHow();
      else if (selected) {
        selected = null;
        refresh();
      }
      return;
    }
    if (!playerReady()) return;
    if (event.key === "b" || event.key === "B") actBuild();
    if (event.key === "d" || event.key === "D") actDiscard();
  });

  function showMenu() {
    phase = "menu";
    overlay.hidden = false;
    screenMenu.hidden = false;
    screenHow.hidden = true;
    screenResult.hidden = true;
    dockEl.hidden = true;
    statusEl.textContent = "Draft the pyramid. Outbuild the rival city.";
  }

  function showHow(from) {
    howFrom = from;
    if (from === "play") paused = true;
    overlay.hidden = false;
    screenMenu.hidden = true;
    screenResult.hidden = true;
    screenHow.hidden = false;
  }

  function hideHow() {
    screenHow.hidden = true;
    if (howFrom === "play" && phase === "play") {
      overlay.hidden = true;
      paused = false;
      return;
    }
    if (phase === "over") {
      screenResult.hidden = false;
      return;
    }
    showMenu();
  }

  function leave() {
    if (arcade) arcade.exit();
    else statusEl.textContent = "Exit is available when launched from ArcadeHub.";
  }

  document.getElementById("playBtn").addEventListener("click", startGame);
  document.getElementById("howBtn").addEventListener("click", () => showHow(phase === "play" ? "play" : "menu"));
  document.getElementById("howBackBtn").addEventListener("click", hideHow);
  document.getElementById("exitBtn").addEventListener("click", leave);
  document.getElementById("againBtn").addEventListener("click", startGame);
  document.getElementById("restartBtn")?.addEventListener("click", startGame);
  document.getElementById("resultExit").addEventListener("click", leave);

  for (let step = -9; step <= 9; step += 1) {
    const bead = ArcadeBoard3D.makeToken(step % 3 === 0 ? 0.12 : 0.07, 0.08, step === 0 ? 0xf0e2c0 : step > 0 ? 0x8d2a2a : 0x314e96);
    bead.position.set(8.35, 0.12, (step / 9) * 3.15);
    scene.add(bead);
  }
  pawn = ArcadeBoard3D.makeToken(0.22, 0.28, 0xf0d78c);
  pawn.position.set(8.35, 0.32, 0);
  scene.add(pawn);

  new ResizeObserver(() => board.resize()).observe(canvas);
  board.resize();
  showMenu();

  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    clock += dt;
    for (const card of allCards) syncCard(card, dt);
    for (const wonder of you?.wonders || []) syncWonder(wonder);
    for (const wonder of rival?.wonders || []) syncWonder(wonder);
    if (pawn) {
      ArcadeBoard3D.animateTo(pawn, { x: 8.35, y: 0.34, z: (track / 9) * 3.15 }, 0.12);
      pawn.material.color.set(track === 0 ? 0xf0d78c : track > 0 ? 0xd85a4a : 0x6f8fd6);
    }
    board.render(dt);
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  void (async () => {
    try {
      arcade = await ArcadeSDK.init();
      arcade.onPause(() => {
        paused = true;
      });
      arcade.onResume(() => {
        if (screenHow.hidden) paused = false;
      });
      arcade.setStatus("Wonder Duel");
      if (phase === "menu") statusEl.textContent = `Hi ${arcade.player.displayName} — draft a city into a wonder.`;
    } catch {
      /* Playable outside the ArcadeHub iframe. */
    }
  })();
})();

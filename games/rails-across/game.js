/* global ArcadeSDK, ArcadeBoard3D, THREE */
(function () {
  const COLORS = ["rust", "tide", "wheat", "pine", "iris"];
  const LABEL = {
    rust: "Rust",
    tide: "Tide",
    wheat: "Wheat",
    pine: "Pine",
    iris: "Iris",
    relay: "Relay",
    open: "Open",
  };
  const COLOR_HEX = {
    rust: 0xb7412c,
    tide: 0x2a6fdb,
    wheat: 0xe0b03a,
    pine: 0x2e8b4a,
    iris: 0x7a4db5,
    open: 0xc8c2b4,
    relay: 0xf4efe4,
  };
  const POINTS = { 1: 1, 2: 2, 3: 4, 4: 7, 5: 10 };
  const CITIES = [
    { id: "brine", name: "Brineport", x: -4.92, z: 2.54 },
    { id: "keel", name: "Keelwatch", x: -2.46, z: 2.87 },
    { id: "moss", name: "Mossferry", x: 0.16, z: 2.71 },
    { id: "lantern", name: "Lantern", x: 2.62, z: 2.79 },
    { id: "cinder", name: "Cinder", x: 5.0, z: 2.05 },
    { id: "oak", name: "Oakspan", x: -4.76, z: 0.08 },
    { id: "ridge", name: "Redridge", x: -1.97, z: 0.16 },
    { id: "glass", name: "Glasswell", x: 0.66, z: -0.08 },
    { id: "mire", name: "Mireholt", x: 3.03, z: 0.25 },
    { id: "quill", name: "Quill", x: 5.17, z: -0.41 },
    { id: "dune", name: "Dunehall", x: -3.61, z: -2.54 },
    { id: "amber", name: "Amberford", x: -0.82, z: -2.71 },
    { id: "salt", name: "Saltmere", x: 2.05, z: -2.54 },
    { id: "north", name: "Northspire", x: 4.51, z: -2.38 },
  ];
  const ROUTES = [
    { a: "brine", b: "keel", color: "tide", len: 2 },
    { a: "keel", b: "moss", color: "wheat", len: 2 },
    { a: "moss", b: "lantern", color: "pine", len: 2 },
    { a: "lantern", b: "cinder", color: "rust", len: 2 },
    { a: "brine", b: "oak", color: "open", len: 2 },
    { a: "oak", b: "ridge", color: "iris", len: 3 },
    { a: "ridge", b: "glass", color: "rust", len: 2 },
    { a: "glass", b: "mire", color: "tide", len: 2 },
    { a: "mire", b: "quill", color: "wheat", len: 2 },
    { a: "cinder", b: "quill", color: "pine", len: 2 },
    { a: "oak", b: "dune", color: "wheat", len: 3 },
    { a: "ridge", b: "amber", color: "open", len: 3 },
    { a: "dune", b: "amber", color: "rust", len: 2 },
    { a: "amber", b: "salt", color: "pine", len: 2 },
    { a: "salt", b: "north", color: "iris", len: 2 },
    { a: "quill", b: "north", color: "tide", len: 2 },
    { a: "glass", b: "amber", color: "iris", len: 3 },
    { a: "moss", b: "glass", color: "open", len: 2 },
    { a: "keel", b: "ridge", color: "pine", len: 2 },
    { a: "lantern", b: "mire", color: "iris", len: 2 },
    { a: "mire", b: "salt", color: "rust", len: 3 },
    { a: "dune", b: "brine", color: "tide", len: 4 },
  ];
  const CHARTERS = [
    { a: "brine", b: "cinder", pts: 10 },
    { a: "dune", b: "north", pts: 8 },
    { a: "oak", b: "quill", pts: 7 },
    { a: "brine", b: "north", pts: 12 },
    { a: "keel", b: "salt", pts: 8 },
    { a: "lantern", b: "dune", pts: 9 },
    { a: "moss", b: "north", pts: 7 },
    { a: "cinder", b: "amber", pts: 9 },
  ];

  const canvas = document.getElementById("board");
  const statusEl = document.getElementById("status");
  const hud = document.getElementById("hud");
  const hudYou = document.getElementById("hudYou");
  const hudAi = document.getElementById("hudAi");
  const hudDeck = document.getElementById("hudDeck");
  const overlay = document.getElementById("overlay");
  const screenMenu = document.getElementById("screenMenu");
  const screenHow = document.getElementById("screenHow");
  const screenResult = document.getElementById("screenResult");
  const resultTitle = document.getElementById("resultTitle");
  const resultSub = document.getElementById("resultSub");
  const touch = document.getElementById("touch");
  const statline = document.getElementById("statline");
  const ticketsEl = document.getElementById("tickets");
  const handEl = document.getElementById("hand");
  const actionsEl = document.getElementById("actions");
  const routesEl = document.getElementById("routes");
  const logEl = document.getElementById("log");

  const cityBy = Object.fromEntries(CITIES.map((c) => [c.id, c]));
  const THREE_NS = window.THREE;
  let arcade = null;
  let paused = false;
  let board = null;
  let raycaster = null;
  let phase = "menu";
  let you = null;
  let ai = null;
  let deck = [];
  let discard = [];
  let face = [];
  let ticketDeck = [];
  let drawsLeft = 0;
  let selected = -1;
  let endTrigger = null;
  let busy = false;
  let reported = false;
  let time = 0;
  let worldBuilt = false;
  const routeGroups = [];
  const trains = [];
  const cardMeshes = [];
  const logLines = [];

  try {
    board = ArcadeBoard3D.createTableScene(canvas, {
      tableColor: 0x5a3a22,
      camDist: 9.2,
      camHeight: 10.2,
      tableSize: 18,
      minRadius: 5,
      maxRadius: 28,
    });
    if (board?.key) board.key.intensity = 1.35;
    if (board?.hemi) board.hemi.intensity = 1.0;
    raycaster = new board.THREE.Raycaster();
  } catch (err) {
    statusEl.textContent = "WebGL failed to start on this device.";
    console.error(err);
  }

  function shuffle(list) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function emptyHand() {
    return { rust: 0, tide: 0, wheat: 0, pine: 0, iris: 0, relay: 0 };
  }

  function handCount(hand) {
    return COLORS.reduce((sum, c) => sum + hand[c], 0) + hand.relay;
  }

  function cityName(id) {
    return cityBy[id].name;
  }

  function labelTexture(text, bg, fg) {
    const c = document.createElement("canvas");
    c.width = 384;
    c.height = 192;
    const g = c.getContext("2d");
    g.fillStyle = bg;
    g.fillRect(0, 0, 384, 192);
    g.strokeStyle = "rgba(255,225,120,0.55)";
    g.lineWidth = 6;
    g.strokeRect(4, 4, 376, 184);
    g.fillStyle = fg;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = "800 56px sans-serif";
    const lines = String(text).split("\n");
    lines.forEach((line, i) => {
      g.fillText(line, 192, lines.length === 1 ? 96 : 70 + i * 56);
    });
    const tex = new THREE_NS.CanvasTexture(c);
    if (THREE_NS.SRGBColorSpace) tex.colorSpace = THREE_NS.SRGBColorSpace;
    return tex;
  }

  function paintCard(group, text, bg, fg) {
    const faceMesh = group.children[1];
    if (!faceMesh) return;
    if (faceMesh.material.map) faceMesh.material.map.dispose();
    faceMesh.material.map = labelTexture(text, bg, fg);
    faceMesh.material.color.setHex(0xffffff);
    faceMesh.material.needsUpdate = true;
  }

  function namePlate(text) {
    const tex = labelTexture(text, "rgba(0,0,0,0.78)", "#fff4d2");
    const mesh = new THREE_NS.Mesh(
      new THREE_NS.PlaneGeometry(2.35, 0.72),
      new THREE_NS.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }),
    );
    mesh.rotation.x = -Math.PI / 2;
    return mesh;
  }

  function disposeObj(obj) {
    obj.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      mats.forEach((m) => {
        if (m.map) m.map.dispose();
        m.dispose();
      });
    });
  }

  function buildWorld() {
    if (!board || worldBuilt) return;
    worldBuilt = true;
    const chart = ArcadeBoard3D.makeRoundedBox(11.8, 0.1, 7.8, 0x217a4a);
    chart.position.y = 0.04;
    board.scene.add(chart);
    const coast = ArcadeBoard3D.makeRoundedBox(12.4, 0.06, 8.4, 0x1a4a6e);
    coast.position.y = -0.02;
    board.scene.add(coast);
    for (const city of CITIES) {
      const token = ArcadeBoard3D.makeToken(0.28, 0.22, 0xfff1cc);
      token.position.set(city.x, 0.22, city.z);
      token.userData.hit = { type: "city", id: city.id };
      board.scene.add(token);
      const ring = ArcadeBoard3D.makeToken(0.36, 0.05, 0xc8922a);
      ring.position.set(city.x, 0.1, city.z);
      board.scene.add(ring);
      const plate = namePlate(city.name);
      plate.position.set(city.x, 0.42, city.z + 0.48);
      board.scene.add(plate);
    }
    ROUTES.forEach((route, index) => {
      const A = cityBy[route.a];
      const B = cityBy[route.b];
      const dx = B.x - A.x;
      const dz = B.z - A.z;
      const len = Math.hypot(dx, dz);
      const group = new THREE_NS.Group();
      group.position.set((A.x + B.x) / 2, 0.14, (A.z + B.z) / 2);
      group.rotation.y = Math.atan2(dx, dz);
      const vis = ArcadeBoard3D.makeRoundedBox(0.24, 0.08, Math.max(0.34, len - 0.45), COLOR_HEX[route.color]);
      const pick = ArcadeBoard3D.makeRoundedBox(0.72, 0.26, Math.max(0.42, len - 0.3), COLOR_HEX[route.color]);
      pick.material.transparent = true;
      pick.material.opacity = 0;
      pick.material.depthWrite = false;
      group.add(vis, pick);
      group.userData.hit = { type: "route", index };
      group.userData.vis = vis;
      board.scene.add(group);
      routeGroups[index] = group;
    });
    const pile = ArcadeBoard3D.makeCard(0.78, 1.05, 0x1b2744, 0x243e6e);
    paintCard(pile, "DECK", "#243e6e", "#f6f0e4");
    pile.position.set(-5.1, 0.18, 4.7);
    board.scene.add(pile);
  }

  function clearTrains() {
    for (const mesh of trains) {
      board.scene.remove(mesh);
      disposeObj(mesh);
    }
    trains.length = 0;
  }

  function clearCards() {
    for (const mesh of cardMeshes) {
      board.scene.remove(mesh);
      disposeObj(mesh);
    }
    cardMeshes.length = 0;
  }

  function spawnTrains(route, owner) {
    const A = cityBy[route.a];
    const B = cityBy[route.b];
    const dx = B.x - A.x;
    const dz = B.z - A.z;
    const color = owner === "you" ? 0x3aa0ff : 0xe25a45;
    for (let i = 0; i < route.len; i += 1) {
      const t = (i + 1) / (route.len + 1);
      const target = { x: A.x + dx * t, y: 0.24, z: A.z + dz * t };
      const mesh = ArcadeBoard3D.makeRoundedBox(0.22, 0.16, 0.42, color);
      mesh.position.set((owner === "you" ? -1 : 1) * 0.4, 1.6, 3.5);
      mesh.rotation.y = Math.atan2(dx, dz);
      mesh.userData.target = target;
      board.scene.add(mesh);
      trains.push(mesh);
    }
  }

  function syncCards() {
    if (!board) return;
    clearCards();
    face.forEach((card, i) => {
      if (!card) return;
      const group = ArcadeBoard3D.makeCard(0.56, 0.82, COLOR_HEX[card], 0xffffff);
      const fg = card === "wheat" || card === "relay" ? "#24180f" : "#f7f3ea";
      paintCard(group, LABEL[card], "#f7f3ea", fg);
      const x = -1.55 + i * 0.74;
      group.position.set(x, 1.15, 4.55);
      group.userData.target = { x, y: 0.2, z: 4.55 };
      group.userData.hit = { type: "face", index: i };
      board.scene.add(group);
      cardMeshes.push(group);
    });
    let n = 0;
    for (const color of [...COLORS, "relay"]) {
      if (!you || !you.hand[color]) continue;
      const group = ArcadeBoard3D.makeCard(0.56, 0.82, COLOR_HEX[color], 0xffffff);
      const fg = color === "wheat" || color === "relay" ? "#24180f" : "#f7f3ea";
      paintCard(group, `${LABEL[color]}\n${you.hand[color]}`, "#f7f3ea", fg);
      const x = -2.1 + n * 0.7;
      group.position.set(x, 1.35, 5.35);
      group.userData.target = { x, y: 0.2, z: 5.35 };
      group.userData.hit = { type: "hand", color };
      board.scene.add(group);
      cardMeshes.push(group);
      n += 1;
    }
  }

  function freshDeck() {
    const cards = [];
    for (const color of COLORS) {
      for (let i = 0; i < 8; i += 1) cards.push(color);
    }
    for (let i = 0; i < 6; i += 1) cards.push("relay");
    return shuffle(cards);
  }

  function drawFromDeck() {
    if (!deck.length) {
      deck = shuffle(discard);
      discard = [];
    }
    return deck.length ? deck.pop() : null;
  }

  function fixRelays() {
    let guard = 0;
    while (guard < 6) {
      guard += 1;
      const relays = face.filter((c) => c === "relay").length;
      if (relays < 3 || deck.length + discard.length < 5) return;
      for (const card of face) if (card) discard.push(card);
      face = [null, null, null, null, null];
      for (let i = 0; i < 5; i += 1) face[i] = drawFromDeck();
    }
  }

  function fillFace() {
    for (let i = 0; i < 5; i += 1) {
      if (!face[i]) face[i] = drawFromDeck();
    }
    fixRelays();
  }

  function takeFace(index) {
    const card = face[index];
    if (!card) return null;
    face[index] = null;
    face[index] = drawFromDeck();
    fixRelays();
    return card;
  }

  function dealOpening(hand) {
    for (let i = 0; i < 4; i += 1) {
      const card = drawFromDeck();
      if (card) hand[card] += 1;
    }
  }

  function canPay(hand, route) {
    if (route.color === "open") {
      let best = null;
      for (const color of COLORS) {
        if (hand[color] + hand.relay < route.len) continue;
        const spendColor = Math.min(hand[color], route.len);
        const spendRelay = route.len - spendColor;
        if (!best || spendRelay < best.spendRelay || (spendRelay === best.spendRelay && hand[color] > best.have)) {
          best = { color, spendColor, spendRelay, have: hand[color] };
        }
      }
      if (!best && hand.relay >= route.len) {
        return { color: "relay", spendColor: 0, spendRelay: route.len, have: 0 };
      }
      return best;
    }
    if (hand[route.color] + hand.relay < route.len) return null;
    const spendColor = Math.min(hand[route.color], route.len);
    return { color: route.color, spendColor, spendRelay: route.len - spendColor };
  }

  function spend(hand, pay) {
    if (pay.spendColor && pay.color !== "relay") hand[pay.color] -= pay.spendColor;
    hand.relay -= pay.spendRelay;
    const spentColor = pay.color === "relay" ? "relay" : pay.color;
    for (let i = 0; i < pay.spendColor; i += 1) discard.push(spentColor);
    for (let i = 0; i < pay.spendRelay; i += 1) discard.push("relay");
  }

  function payText(pay) {
    const bits = [];
    if (pay.spendColor && pay.color !== "relay") bits.push(`${LABEL[pay.color]} ×${pay.spendColor}`);
    if (pay.spendRelay) bits.push(`Relay ×${pay.spendRelay}`);
    return bits.join(" + ") || "cards";
  }

  function connected(owner, a, b) {
    const seen = new Set([a]);
    const queue = [a];
    while (queue.length) {
      const cur = queue.pop();
      if (cur === b) return true;
      for (const route of ROUTES) {
        if (route.owner !== owner) continue;
        const next = route.a === cur ? route.b : route.b === cur ? route.a : null;
        if (next && !seen.has(next)) {
          seen.add(next);
          queue.push(next);
        }
      }
    }
    return false;
  }

  function component(owner, start) {
    const seen = new Set();
    if (!start) return seen;
    const queue = [start];
    seen.add(start);
    while (queue.length) {
      const cur = queue.pop();
      for (const route of ROUTES) {
        if (route.owner !== owner) continue;
        const next = route.a === cur ? route.b : route.b === cur ? route.a : null;
        if (next && !seen.has(next)) {
          seen.add(next);
          queue.push(next);
        }
      }
    }
    return seen;
  }

  function tally(player, owner) {
    let routePts = 0;
    for (const route of ROUTES) if (route.owner === owner) routePts += POINTS[route.len] || 0;
    let ticketPts = 0;
    const rows = [];
    for (const ticket of player.tickets) {
      const ok = connected(owner, ticket.a, ticket.b);
      ticketPts += ok ? ticket.pts : -ticket.pts;
      rows.push({ ticket, ok });
    }
    return { routePts, ticketPts, total: routePts + ticketPts, rows };
  }

  function log(line) {
    logLines.push(line);
    if (logLines.length > 6) logLines.shift();
  }

  function hidePanels() {
    screenMenu.hidden = true;
    screenHow.hidden = true;
    screenResult.hidden = true;
  }

  function showMenu() {
    phase = "menu";
    hidePanels();
    screenMenu.hidden = false;
    overlay.hidden = false;
    hud.hidden = true;
    touch.hidden = true;
    statusEl.textContent = arcade
      ? `Hi, ${arcade.player.displayName}. The coast is open.`
      : "Claim lines, spend cards, and finish your charters.";
  }

  function button(label, className, onClick, disabled) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = label;
    if (className) btn.className = className;
    btn.disabled = Boolean(disabled);
    btn.addEventListener("click", onClick);
    return btn;
  }

  function renderUI() {
    if (!you) return;
    hud.hidden = false;
    touch.hidden = false;
    hudYou.textContent = `You ${you.trains} trains`;
    hudAi.textContent = `Surveyor ${ai.trains} trains`;
    hudDeck.textContent = `Deck ${deck.length}`;
    const yours = tally(you, "you");
    statline.textContent = `Lines ${yours.routePts} · Charters ${yours.ticketPts} · Cards ${handCount(you.hand)} · Rival cards ${handCount(ai.hand)}`;

    ticketsEl.innerHTML = "";
    if (!you.tickets.length) {
      const empty = document.createElement("span");
      empty.className = "ticket";
      empty.textContent = "No charters yet";
      ticketsEl.appendChild(empty);
    }
    for (const row of yours.rows) {
      const el = document.createElement("span");
      el.className = `ticket${row.ok ? " done" : ""}`;
      el.textContent = `${cityName(row.ticket.a)} → ${cityName(row.ticket.b)} · ${row.ticket.pts}${row.ok ? " linked" : ""}`;
      ticketsEl.appendChild(el);
    }

    handEl.innerHTML = "";
    for (const color of [...COLORS, "relay"]) {
      handEl.appendChild(button(`${LABEL[color]} ${you.hand[color]}`, `card ${color}`, () => {
        statusEl.textContent = `${LABEL[color]} cards in hand: ${you.hand[color]}.`;
      }, false));
    }

    actionsEl.innerHTML = "";
    const drawing = phase === "you-draw";
    actionsEl.appendChild(button(drawing ? `Drawing · ${drawsLeft} left` : "Draw cards", "", () => beginDraw(), phase !== "you-choose" || busy || (!deck.length && !discard.length && face.every((c) => !c))));
    const route = selected >= 0 ? ROUTES[selected] : null;
    const pay = route && !route.owner ? canPay(you.hand, route) : null;
    const claimLabel = route && !route.owner ? `Claim ${cityName(route.a)} → ${cityName(route.b)}${pay ? ` · ${payText(pay)}` : ""}` : "Claim a line";
    actionsEl.appendChild(button(claimLabel, "", () => claimSelected(), phase !== "you-choose" || busy || !pay || you.trains < (route ? route.len : 99)));
    actionsEl.appendChild(button("Take charter", "ghost", () => takeCharter(), phase !== "you-choose" || busy || !ticketDeck.length || you.tickets.length >= 3));
    actionsEl.appendChild(button("New map", "ghost", () => void startGame(), busy));
    actionsEl.appendChild(button("Exit", "ghost", onExit, false));

    if (drawing) {
      face.forEach((card, i) => {
        actionsEl.appendChild(button(card ? LABEL[card] : "Empty", `card ${card || "open"}`, () => drawFace(i), !card));
      });
      actionsEl.appendChild(button(`Deck (${deck.length})`, "card tide", () => drawDeck(), deck.length + discard.length === 0));
    }

    routesEl.innerHTML = "";
    ROUTES.forEach((item, index) => {
      if (item.owner) return;
      const affordable = canPay(you.hand, item) && you.trains >= item.len;
      const cls = `card ${item.color}${index === selected ? " on" : ""}${affordable ? " hot" : ""}`;
      const label = `${cityName(item.a)} → ${cityName(item.b)} · ${LABEL[item.color]} ${item.len} · ${POINTS[item.len]}pts`;
      routesEl.appendChild(button(label, cls, () => selectRoute(index), phase !== "you-choose" || busy));
    });

    logEl.innerHTML = "";
    for (const line of logLines) {
      const li = document.createElement("li");
      li.textContent = line;
      logEl.appendChild(li);
    }
  }

  function selectRoute(index) {
    if (phase !== "you-choose" || busy) return;
    selected = index;
    const route = ROUTES[index];
    const pay = canPay(you.hand, route);
    statusEl.textContent = pay && you.trains >= route.len
      ? `${cityName(route.a)} → ${cityName(route.b)} costs ${payText(pay)}.`
      : `${cityName(route.a)} → ${cityName(route.b)} needs ${route.len} ${LABEL[route.color]} (Relay fills gaps).`;
    renderUI();
  }

  function beginDraw() {
    if (phase !== "you-choose" || busy) return;
    phase = "you-draw";
    drawsLeft = 2;
    statusEl.textContent = "Draw two cards. A face-up Relay ends the draw.";
    renderUI();
  }

  function afterPlayerDraw(card, fromFace) {
    you.hand[card] += 1;
    if (fromFace && card === "relay") drawsLeft = 0;
    else drawsLeft -= 1;
    syncCards();
    if (drawsLeft <= 0) finishAction("you");
    else {
      statusEl.textContent = "Draw one more card.";
      renderUI();
    }
  }

  function drawFace(index) {
    if (phase !== "you-draw" || busy) return;
    const card = takeFace(index);
    if (!card) return;
    afterPlayerDraw(card, true);
  }

  function drawDeck() {
    if (phase !== "you-draw" || busy) return;
    const card = drawFromDeck();
    if (!card) {
      drawsLeft = 0;
      finishAction("you");
      return;
    }
    afterPlayerDraw(card, false);
  }

  function doClaim(owner, index, pay) {
    const route = ROUTES[index];
    const player = owner === "you" ? you : ai;
    spend(player.hand, pay);
    route.owner = owner;
    player.trains -= route.len;
    spawnTrains(route, owner);
    log(`${owner === "you" ? "You claim" : "Surveyor claims"} ${cityName(route.a)} → ${cityName(route.b)} (${payText(pay)}).`);
    if (selected === index) selected = -1;
  }

  function claimSelected() {
    if (phase !== "you-choose" || busy || selected < 0) return;
    const route = ROUTES[selected];
    if (!route || route.owner) return;
    if (you.trains < route.len) {
      statusEl.textContent = "Not enough trains for that line.";
      return;
    }
    const pay = canPay(you.hand, route);
    if (!pay) {
      statusEl.textContent = "Those cards cannot cover that line.";
      return;
    }
    doClaim("you", selected, pay);
    finishAction("you");
  }

  function takeCharter() {
    if (phase !== "you-choose" || busy || !ticketDeck.length || you.tickets.length >= 3) return;
    const ticket = ticketDeck.pop();
    you.tickets.push(ticket);
    log(`You take a charter: ${cityName(ticket.a)} → ${cityName(ticket.b)}.`);
    finishAction("you");
  }

  function aiBestClaim() {
    let best = null;
    ROUTES.forEach((route, index) => {
      if (route.owner || ai.trains < route.len) return;
      const pay = canPay(ai.hand, route);
      if (!pay) return;
      let value = (POINTS[route.len] || 0) * 2;
      const left = component("ai", route.a);
      const right = component("ai", route.b);
      let joins = true;
      for (const id of left) if (right.has(id)) joins = false;
      if (!aiHasRoutes()) joins = true;
      const touches = !aiHasRoutes() || left.size > 1 || right.size > 1;
      if (!touches) value -= 3;
      if (joins) {
        for (const ticket of ai.tickets) {
          if (connected("ai", ticket.a, ticket.b)) continue;
          const aHit = left.has(ticket.a) || right.has(ticket.a);
          const bHit = left.has(ticket.b) || right.has(ticket.b);
          if (aHit && bHit) value += ticket.pts * 3;
          else if (aHit || bHit) value += 3;
        }
        if (!aiHasRoutes()) value += 2;
      } else value -= 4;
      value -= pay.spendRelay * 1.5;
      if (!best || value > best.value) best = { index, pay, value };
    });
    return best;
  }

  function aiHasRoutes() {
    return ROUTES.some((route) => route.owner === "ai");
  }

  function aiChooseDraw(draws) {
    const openFaces = face.map((card, index) => ({ card, index })).filter((item) => item.card);
    const safe = openFaces.filter((item) => item.card !== "relay");
    if (safe.length) {
      safe.sort((a, b) => ai.hand[b.card] - ai.hand[a.card]);
      return { type: "face", index: safe[0].index };
    }
    if (deck.length + discard.length > 0 && draws === 2) return { type: "deck" };
    if (deck.length + discard.length > 0) return { type: "deck" };
    if (openFaces.length) return { type: "face", index: openFaces[0].index };
    return null;
  }

  async function aiTurn() {
    if (phase === "over") return;
    phase = "ai";
    busy = true;
    statusEl.textContent = "The surveyor studies the coast…";
    renderUI();
    await sleep(620);
    if (phase === "over") return;
    const claim = aiBestClaim();
    if (claim && (claim.value >= 5 || handCount(ai.hand) >= 7)) {
      doClaim("ai", claim.index, claim.pay);
      syncCards();
      await sleep(420);
      busy = false;
      finishAction("ai");
      return;
    }
    if (ticketDeck.length && ai.tickets.length < 3 && handCount(ai.hand) > 8 && Math.random() < 0.3) {
      const ticket = ticketDeck.pop();
      ai.tickets.push(ticket);
      log("Surveyor takes a charter.");
      busy = false;
      finishAction("ai");
      return;
    }
    let draws = 2;
    while (draws > 0) {
      const choice = aiChooseDraw(draws);
      if (!choice) break;
      const card = choice.type === "deck" ? drawFromDeck() : takeFace(choice.index);
      if (!card) break;
      ai.hand[card] += 1;
      if (choice.type === "face" && card === "relay") draws = 0;
      else draws -= 1;
      await sleep(240);
    }
    log("Surveyor draws rail cards.");
    syncCards();
    busy = false;
    finishAction("ai");
  }

  function finishAction(who) {
    if (phase === "over") return;
    syncCards();
    const low = you.trains <= 2 || ai.trains <= 2;
    if (!endTrigger && low) {
      endTrigger = who;
      if (who === "you") {
        statusEl.textContent = "Trains are running out. The surveyor takes a last turn.";
        renderUI();
        void aiTurn();
        return;
      }
      phase = "you-choose";
      statusEl.textContent = "Last turn — the surveyor is nearly out of trains.";
      renderUI();
      return;
    }
    if (endTrigger && who !== endTrigger) {
      endGame();
      return;
    }
    if (who === "you") {
      renderUI();
      void aiTurn();
      return;
    }
    phase = "you-choose";
    statusEl.textContent = "Your turn. Draw cards, claim a line, or take a charter.";
    arcade?.setStatus("Rails Across — your turn");
    renderUI();
  }

  function endGame() {
    phase = "over";
    busy = false;
    const mine = tally(you, "you");
    const theirs = tally(ai, "ai");
    const won = mine.total > theirs.total;
    const tied = mine.total === theirs.total;
    resultTitle.textContent = tied ? "The coast is tied" : won ? "Your trains hold the coast" : "The surveyor finishes ahead";
    const rivalCharters = ai.tickets
      .map((ticket) => `${cityName(ticket.a)} → ${cityName(ticket.b)} (${connected("ai", ticket.a, ticket.b) ? "+" : "−"}${ticket.pts})`)
      .join(", ");
    resultSub.textContent = `You ${mine.total} (lines ${mine.routePts}, charters ${mine.ticketPts}). Surveyor ${theirs.total} (lines ${theirs.routePts}, charters ${theirs.ticketPts}). ${rivalCharters ? `Rival charters: ${rivalCharters}.` : ""}`;
    hidePanels();
    screenResult.hidden = false;
    overlay.hidden = false;
    statusEl.textContent = resultTitle.textContent;
    arcade?.setStatus(won ? "Rails Across won" : "Rails Across finished");
    renderUI();
    if (!reported) {
      reported = true;
      void arcade?.submitScore(Math.max(0, mine.total))?.catch(() => {});
    }
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function startGame() {
    if (!board) {
      statusEl.textContent = "WebGL is unavailable, so the map cannot start.";
      return;
    }
    buildWorld();
    clearTrains();
    for (const route of ROUTES) route.owner = null;
    reported = false;
    endTrigger = null;
    selected = -1;
    busy = false;
    drawsLeft = 0;
    logLines.length = 0;
    you = { hand: emptyHand(), tickets: [], trains: 15 };
    ai = { hand: emptyHand(), tickets: [], trains: 15 };
    deck = freshDeck();
    discard = [];
    face = [null, null, null, null, null];
    dealOpening(you.hand);
    dealOpening(ai.hand);
    fillFace();
    ticketDeck = shuffle(CHARTERS.map((ticket) => ({ ...ticket })));
    you.tickets.push(ticketDeck.pop(), ticketDeck.pop());
    ai.tickets.push(ticketDeck.pop(), ticketDeck.pop());
    phase = "you-choose";
    hidePanels();
    overlay.hidden = true;
    hud.hidden = false;
    touch.hidden = false;
    log("Charters dealt. The Amber Coast is open.");
    statusEl.textContent = "Your turn. Draw cards, claim a line, or take a charter.";
    arcade?.setStatus("Rails Across");
    syncCards();
    renderUI();
  }

  function hitOf(obj) {
    let cur = obj;
    while (cur) {
      if (cur.userData && cur.userData.hit) return cur.userData.hit;
      cur = cur.parent;
    }
    return null;
  }

  function onPointer(ev) {
    if (!board || busy || phase === "menu" || phase === "over" || phase === "ai") return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
    const y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera({ x, y }, board.camera);
    const roots = [...routeGroups, ...cardMeshes];
    const hits = raycaster.intersectObjects(roots, true);
    if (!hits.length) return;
    const hit = hitOf(hits[0].object);
    if (!hit) return;
    if (hit.type === "route") selectRoute(hit.index);
    else if (hit.type === "face" && phase === "you-draw") drawFace(hit.index);
    else if (hit.type === "city") statusEl.textContent = cityName(hit.id);
  }

  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!paused && board) {
      time += dt;
      for (const mesh of trains) {
        if (mesh.userData.target) ArcadeBoard3D.animateTo(mesh, mesh.userData.target, 0.14);
      }
      for (const mesh of cardMeshes) {
        if (mesh.userData.target) ArcadeBoard3D.animateTo(mesh, mesh.userData.target, 0.16);
      }
      routeGroups.forEach((group, index) => {
        if (index === selected && (phase === "you-choose" || phase === "you-draw")) {
          ArcadeBoard3D.pulseScale(group, time, 1, 0.1);
        } else group.scale.set(1, 1, 1);
      });
      board.render(dt);
    }
    requestAnimationFrame(loop);
  }

  function onExit() {
    if (arcade) arcade.exit();
    else statusEl.textContent = "Exit returns you to ArcadeHub when you play from the hub.";
  }

  canvas.addEventListener("pointerdown", onPointer);
  document.getElementById("playBtn").addEventListener("click", () => startGame());
  document.getElementById("howBtn").addEventListener("click", () => {
    screenMenu.hidden = true;
    screenHow.hidden = false;
  });
  document.getElementById("howBackBtn").addEventListener("click", () => {
    screenHow.hidden = true;
    screenMenu.hidden = false;
  });
  document.getElementById("againBtn").addEventListener("click", () => startGame());
  document.getElementById("restartBtn")?.addEventListener("click", () => startGame());
  document.getElementById("exitBtn").addEventListener("click", onExit);
  document.getElementById("resultExitBtn").addEventListener("click", onExit);
  window.addEventListener("resize", () => board?.resize());

  showMenu();
  buildWorld();
  board?.resize();
  if (board) requestAnimationFrame(loop);

  void (async () => {
    try {
      arcade = await ArcadeSDK.init();
      arcade.setStatus("Rails Across");
      arcade.onPause(() => {
        paused = true;
      });
      arcade.onResume(() => {
        paused = false;
      });
      if (phase === "menu") statusEl.textContent = `Hi, ${arcade.player.displayName}. The coast is open.`;
    } catch {
      /* playable outside the hub iframe */
    }
  })();
})();

/* global ArcadeSDK, ArcadeBoard3D, THREE */
(function () {
  const SIZE = 1.38;
  const HEX_AX = [[0, 0], [1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
  const RES = ["timber", "clay", "grain", "wool", "ore"];
  const RES_NAME = { timber: "timber", clay: "clay", grain: "grain", wool: "wool", ore: "ore" };
  const RES_COLOR = { timber: 0x2f7d32, clay: 0xc4622d, grain: 0xe6c15a, wool: 0xd7e2c8, ore: 0x7a808c, desert: 0xd8c39a };
  const PIPS = { 0: 0, 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 8: 5, 9: 4, 10: 3, 11: 2, 12: 1 };
  const COST = {
    road: { timber: 1, clay: 1 },
    settlement: { timber: 1, clay: 1, wool: 1, grain: 1 },
    city: { grain: 2, ore: 2 },
  };
  const YOU = 0x1d6fd4;
  const AI = 0xc0392b;
  const SETUP = ["you", "ai", "ai", "you"];

  const canvas = document.getElementById("board");
  const statusEl = document.getElementById("status");
  const hud = document.getElementById("hud");
  const hudYou = document.getElementById("hudYou");
  const hudAi = document.getElementById("hudAi");
  const hudRoll = document.getElementById("hudRoll");
  const overlay = document.getElementById("overlay");
  const screenMenu = document.getElementById("screenMenu");
  const screenHow = document.getElementById("screenHow");
  const screenResult = document.getElementById("screenResult");
  const resultTitle = document.getElementById("resultTitle");
  const resultSub = document.getElementById("resultSub");
  const touch = document.getElementById("touch");
  const statline = document.getElementById("statline");
  const resourcesEl = document.getElementById("resources");
  const actionsEl = document.getElementById("actions");
  const tradeEl = document.getElementById("trade");
  const discardBox = document.getElementById("discardBox");
  const logEl = document.getElementById("log");

  const THREE_NS = window.THREE;
  const vertices = [];
  const edges = [];
  const hexes = [];
  const buildings = new Map();
  const fans = [];
  const movers = [];
  let arcade = null;
  let paused = false;
  let board = null;
  let raycaster = null;
  let phase = "menu";
  let active = "you";
  let placeMode = null;
  let setupIndex = 0;
  let pendingVertex = null;
  let busy = false;
  let reported = false;
  let time = 0;
  let giveChoice = "timber";
  let takeChoice = "ore";
  let discardNeed = 0;
  let discardPick = null;
  let afterDiscard = null;
  let res = { you: null, ai: null };
  let raider = null;
  let raiderTarget = { x: 0, y: 0.78, z: 0 };
  let dieA = null;
  let dieB = null;
  let diceAnim = null;
  let built = false;
  const logLines = [];

  try {
    board = ArcadeBoard3D.createTableScene(canvas, {
      tableColor: 0x1a4f78,
      camDist: 10.6,
      camHeight: 9.8,
      tableSize: 16,
      minRadius: 5,
      maxRadius: 28,
    });
    if (board?.key) board.key.intensity = 1.35;
    raycaster = new board.THREE.Raycaster();
  } catch (err) {
    statusEl.textContent = "WebGL failed to start on this device.";
    console.error(err);
  }

  function freshRes() {
    return { timber: 0, clay: 0, grain: 0, wool: 0, ore: 0 };
  }

  function shuffle(list) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function hexCenter(q, r) {
    return {
      x: SIZE * Math.sqrt(3) * (q + r / 2),
      z: SIZE * 1.5 * r,
    };
  }

  function hexCorners(q, r) {
    const c = hexCenter(q, r);
    const pts = [];
    for (let i = 0; i < 6; i += 1) {
      const a = (Math.PI / 3) * i;
      pts.push({
        x: +(c.x + SIZE * Math.sin(a)).toFixed(3),
        z: +(c.z + SIZE * Math.cos(a)).toFixed(3),
      });
    }
    return pts;
  }

  function canvasTex(draw) {
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 128;
    draw(c.getContext("2d"), c);
    const tex = new THREE_NS.CanvasTexture(c);
    if (THREE_NS.SRGBColorSpace) tex.colorSpace = THREE_NS.SRGBColorSpace;
    return tex;
  }

  function numTexture(n) {
    return canvasTex((g) => {
      g.fillStyle = "#f6f1e2";
      g.beginPath();
      g.arc(64, 64, 58, 0, Math.PI * 2);
      g.fill();
      const hot = n === 6 || n === 8;
      g.fillStyle = hot ? "#c0392b" : "#1c140c";
      g.font = "700 62px sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(String(n), 64, 56);
      const pips = PIPS[n] || 0;
      for (let i = 0; i < pips; i += 1) {
        g.beginPath();
        g.arc(34 + i * 14, 100, 4, 0, Math.PI * 2);
        g.fill();
      }
    });
  }

  function dieTexture(n) {
    return canvasTex((g) => {
      g.fillStyle = "#f7f4ee";
      g.fillRect(0, 0, 128, 128);
      g.strokeStyle = "#2a241c";
      g.lineWidth = 8;
      g.strokeRect(6, 6, 116, 116);
      g.fillStyle = "#1c140c";
      g.font = "700 72px sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(String(n), 64, 70);
    });
  }

  function cardTexture(title, count) {
    return canvasTex((g) => {
      g.fillStyle = "#f7f3ea";
      g.fillRect(0, 0, 128, 128);
      g.fillStyle = "#1c140c";
      g.font = "700 22px sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(title, 64, 52);
      g.font = "700 36px sans-serif";
      g.fillText(String(count), 64, 90);
    });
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

  function makeDie(x, z) {
    const group = new THREE_NS.Group();
    const body = ArcadeBoard3D.makeRoundedBox(0.48, 0.48, 0.48, 0xf4f0e6);
    const face = new THREE_NS.Mesh(
      new THREE_NS.PlaneGeometry(0.34, 0.34),
      new THREE_NS.MeshStandardMaterial({ map: dieTexture(1), color: 0xffffff, roughness: 0.4 }),
    );
    face.rotation.x = -Math.PI / 2;
    face.position.y = 0.25;
    group.add(body, face);
    group.position.set(x, 0.55, z);
    group.userData.face = face;
    group.userData.home = { x, y: 0.42, z };
    board.scene.add(group);
    return group;
  }

  function showDie(group, n) {
    const face = group.userData.face;
    if (face.material.map) face.material.map.dispose();
    face.material.map = dieTexture(n);
    face.material.needsUpdate = true;
    group.rotation.set(0, 0, 0);
    group.position.set(group.userData.home.x, group.userData.home.y, group.userData.home.z);
  }

  function buildIsland() {
    if (!board || built) return;
    built = true;
    const pier = ArcadeBoard3D.makeRoundedBox(0.36, 0.08, 1.1, 0x8a5a32);
    pier.position.set(0, 0.08, 3.55);
    board.scene.add(pier);
    for (const spot of [[-4.4, 1.6], [4.5, -1.4], [-3.6, -3.2]]) {
      const buoy = ArcadeBoard3D.makeToken(0.1, 0.2, 0xd64545);
      buoy.position.set(spot[0], 0.18, spot[1]);
      board.scene.add(buoy);
    }
    const vKey = new Map();
    const eKey = new Map();
    HEX_AX.forEach(([q, r], hi) => {
      const center = hexCenter(q, r);
      const corners = hexCorners(q, r);
      const vertIds = [];
      for (const p of corners) {
        const key = `${p.x},${p.z}`;
        let id = vKey.get(key);
        if (id == null) {
          id = vertices.length;
          const marker = new THREE_NS.Mesh(
            new THREE_NS.SphereGeometry(0.16, 14, 10),
            new THREE_NS.MeshStandardMaterial({ color: 0xfff4c8, emissive: 0x665522, roughness: 0.4 }),
          );
          marker.position.set(p.x, 0.62, p.z);
          marker.castShadow = true;
          marker.visible = false;
          marker.userData.hit = { type: "vertex", id };
          board.scene.add(marker);
          vertices.push({ id, x: p.x, z: p.z, hexes: [], edges: [], marker });
          vKey.set(key, id);
        }
        if (!vertices[id].hexes.includes(hi)) vertices[id].hexes.push(hi);
        vertIds.push(id);
      }
      for (let i = 0; i < 6; i += 1) {
        const a = vertIds[i];
        const b = vertIds[(i + 1) % 6];
        const key = [a, b].slice().sort((m, n) => m - n).join("-");
        if (!eKey.has(key)) {
          const id = edges.length;
          const A = vertices[a];
          const B = vertices[b];
          const dx = B.x - A.x;
          const dz = B.z - A.z;
          const len = Math.hypot(dx, dz);
          const marker = ArcadeBoard3D.makeRoundedBox(0.1, 0.06, Math.max(0.2, len * 0.55), 0xffe14d);
          marker.position.set((A.x + B.x) / 2, 0.52, (A.z + B.z) / 2);
          marker.rotation.y = Math.atan2(dx, dz);
          marker.visible = false;
          marker.userData.hit = { type: "edge", id };
          board.scene.add(marker);
          edges.push({ id, v1: a, v2: b, owner: null, mesh: null, marker });
          eKey.set(key, id);
          A.edges.push(id);
          B.edges.push(id);
        }
      }
      const group = new THREE_NS.Group();
      group.position.set(center.x, 0, center.z);
      const mesh = new THREE_NS.Mesh(
        new THREE_NS.CylinderGeometry(SIZE * 0.98, SIZE * 0.98, 0.32, 6),
        new THREE_NS.MeshStandardMaterial({ color: RES_COLOR.desert, roughness: 0.78 }),
      );
      mesh.position.y = 0.16;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      const plate = new THREE_NS.Mesh(
        new THREE_NS.PlaneGeometry(0.58, 0.58),
        new THREE_NS.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45 }),
      );
      plate.rotation.x = -Math.PI / 2;
      plate.position.y = 0.34;
      group.add(mesh, plate);
      group.userData.hit = { type: "hex", id: hi };
      board.scene.add(group);
      hexes.push({
        id: hi,
        q,
        r,
        x: center.x,
        z: center.z,
        res: "desert",
        num: 0,
        raider: false,
        group,
        mesh,
        plate,
        verts: vertIds,
      });
    });
    raider = ArcadeBoard3D.makeToken(0.18, 0.26, 0x241c18);
    raider.position.set(0, 0.78, 0);
    board.scene.add(raider);
    dieA = makeDie(4.15, 1.35);
    dieB = makeDie(4.75, 1.9);
    if (vertices.length !== 24 || edges.length !== 30) {
      statusEl.textContent = `Island geometry is ${vertices.length} points / ${edges.length} roads.`;
    }
  }

  function paintHex(hex) {
    hex.mesh.material.color.setHex(RES_COLOR[hex.res] || RES_COLOR.desert);
    if (hex.res === "desert" || !hex.num) {
      hex.plate.visible = false;
      return;
    }
    hex.plate.visible = true;
    if (hex.plate.material.map) hex.plate.material.map.dispose();
    hex.plate.material.map = numTexture(hex.num);
    hex.plate.material.needsUpdate = true;
  }

  function dealHexes() {
    const defs = shuffle([
      { res: "timber", num: 6 },
      { res: "clay", num: 5 },
      { res: "grain", num: 9 },
      { res: "wool", num: 8 },
      { res: "ore", num: 10 },
      { res: "timber", num: 4 },
      { res: "desert", num: 0 },
    ]);
    defs.forEach((def, i) => {
      hexes[i].res = def.res;
      hexes[i].num = def.num;
      hexes[i].raider = false;
      paintHex(hexes[i]);
    });
    const desert = hexes.find((hex) => hex.res === "desert") || hexes[0];
    moveRaider(desert.id, true);
  }

  function moveRaider(hid, snap) {
    for (const hex of hexes) hex.raider = hex.id === hid;
    const hex = hexes[hid];
    raiderTarget = { x: hex.x, y: 0.78, z: hex.z };
    if (snap && raider) raider.position.set(hex.x, 0.78, hex.z);
  }

  function clearPieces() {
    for (const b of buildings.values()) {
      board.scene.remove(b.mesh);
      disposeObj(b.mesh);
    }
    buildings.clear();
    for (const edge of edges) {
      edge.owner = null;
      if (edge.mesh) {
        board.scene.remove(edge.mesh);
        disposeObj(edge.mesh);
        edge.mesh = null;
      }
    }
    movers.length = 0;
  }

  function clearFans() {
    for (const mesh of fans) {
      board.scene.remove(mesh);
      disposeObj(mesh);
    }
    fans.length = 0;
  }

  function colorOf(owner) {
    return owner === "you" ? YOU : AI;
  }

  function placeSettlement(vid, owner) {
    const v = vertices[vid];
    const mesh = ArcadeBoard3D.makeToken(0.2, 0.34, colorOf(owner));
    mesh.position.set(v.x, 1.15, v.z);
    mesh.userData.target = { x: v.x, y: 0.58, z: v.z };
    mesh.userData.hit = { type: "vertex", id: vid };
    board.scene.add(mesh);
    movers.push(mesh);
    buildings.set(vid, { owner, kind: "settlement", mesh });
    v.marker.visible = false;
  }

  function placeCity(vid, owner) {
    const prev = buildings.get(vid);
    if (prev) {
      board.scene.remove(prev.mesh);
      disposeObj(prev.mesh);
    }
    const v = vertices[vid];
    const group = new THREE_NS.Group();
    const base = ArcadeBoard3D.makeRoundedBox(0.32, 0.24, 0.32, colorOf(owner));
    base.position.y = 0.12;
    const roof = ArcadeBoard3D.makeToken(0.13, 0.18, 0xf4e2a8);
    roof.position.y = 0.32;
    group.add(base, roof);
    group.position.set(v.x, 1.2, v.z);
    group.userData.target = { x: v.x, y: 0.5, z: v.z };
    group.userData.hit = { type: "vertex", id: vid };
    board.scene.add(group);
    movers.push(group);
    buildings.set(vid, { owner, kind: "city", mesh: group });
  }

  function placeRoad(eid, owner) {
    const edge = edges[eid];
    const A = vertices[edge.v1];
    const B = vertices[edge.v2];
    const dx = B.x - A.x;
    const dz = B.z - A.z;
    const len = Math.hypot(dx, dz);
    const mesh = ArcadeBoard3D.makeRoundedBox(0.11, 0.07, Math.max(0.18, len * 0.62), colorOf(owner));
    const target = { x: (A.x + B.x) / 2, y: 0.46, z: (A.z + B.z) / 2 };
    mesh.position.set(target.x, 1.25, target.z);
    mesh.rotation.y = Math.atan2(dx, dz);
    mesh.userData.target = target;
    mesh.userData.hit = { type: "edge", id: eid };
    board.scene.add(mesh);
    movers.push(mesh);
    edge.owner = owner;
    edge.mesh = mesh;
    edge.marker.visible = false;
  }

  function canAfford(owner, cost) {
    return Object.entries(cost).every(([key, amount]) => res[owner][key] >= amount);
  }

  function pay(owner, cost) {
    for (const [key, amount] of Object.entries(cost)) res[owner][key] -= amount;
  }

  function handSize(owner) {
    return RES.reduce((sum, key) => sum + res[owner][key], 0);
  }

  function mustDiscard(owner) {
    const n = handSize(owner);
    return n > 7 ? Math.floor(n / 2) : 0;
  }

  function countKind(owner, kind) {
    let n = 0;
    for (const b of buildings.values()) if (b.owner === owner && b.kind === kind) n += 1;
    return n;
  }

  function countRoads(owner) {
    return edges.filter((edge) => edge.owner === owner).length;
  }

  function neighbors(vid) {
    return vertices[vid].edges.map((eid) => {
      const edge = edges[eid];
      return edge.v1 === vid ? edge.v2 : edge.v1;
    });
  }

  function legalSettlement(vid, owner, setup) {
    if (buildings.has(vid)) return false;
    if (countKind(owner, "settlement") >= 5) return false;
    if (neighbors(vid).some((id) => buildings.has(id))) return false;
    if (setup) return true;
    return vertices[vid].edges.some((eid) => edges[eid].owner === owner);
  }

  function legalRoad(eid, owner, setupVertex) {
    const edge = edges[eid];
    if (!edge || edge.owner) return false;
    if (countRoads(owner) >= 12) return false;
    if (setupVertex != null) return edge.v1 === setupVertex || edge.v2 === setupVertex;
    const touch = (vid) => {
      const b = buildings.get(vid);
      if (b && b.owner !== owner) return false;
      if (b && b.owner === owner) return true;
      return vertices[vid].edges.some((id) => id !== eid && edges[id].owner === owner);
    };
    return touch(edge.v1) || touch(edge.v2);
  }

  function legalCity(vid, owner) {
    const b = buildings.get(vid);
    return Boolean(b && b.owner === owner && b.kind === "settlement" && countKind(owner, "city") < 4);
  }

  function vertexValue(vid) {
    let score = 0;
    const kinds = new Set();
    for (const hi of vertices[vid].hexes) {
      const hex = hexes[hi];
      if (!hex || hex.res === "desert") continue;
      score += PIPS[hex.num] || 0;
      kinds.add(hex.res);
    }
    return score + kinds.size * 0.35;
  }

  function roadLength(owner) {
    const owned = edges.filter((edge) => edge.owner === owner);
    if (!owned.length) return 0;
    const dfs = (vid, visited) => {
      let best = 0;
      for (const eid of vertices[vid].edges) {
        const edge = edges[eid];
        if (edge.owner !== owner || visited.has(eid)) continue;
        const other = edge.v1 === vid ? edge.v2 : edge.v1;
        const b = buildings.get(other);
        if (b && b.owner !== owner) continue;
        visited.add(eid);
        best = Math.max(best, 1 + dfs(other, visited));
        visited.delete(eid);
      }
      return best;
    };
    let best = 0;
    for (const edge of owned) {
      const visited = new Set([edge.id]);
      best = Math.max(best, 1 + dfs(edge.v1, visited) + dfs(edge.v2, visited));
    }
    return best;
  }

  function vp(owner) {
    let total = 0;
    for (const b of buildings.values()) {
      if (b.owner !== owner) continue;
      total += b.kind === "city" ? 2 : 1;
    }
    const mine = roadLength(owner);
    const other = roadLength(owner === "you" ? "ai" : "you");
    if (mine >= 4 && mine > other) total += 2;
    return total;
  }

  function summarize(list) {
    const counts = {};
    for (const key of list) counts[key] = (counts[key] || 0) + 1;
    return Object.entries(counts).map(([key, n]) => `${n} ${RES_NAME[key]}`).join(", ");
  }

  function produce(roll) {
    const gained = { you: [], ai: [] };
    if (roll === 7) return gained;
    for (const hex of hexes) {
      if (hex.num !== roll || hex.raider || hex.res === "desert") continue;
      for (const vid of hex.verts) {
        const b = buildings.get(vid);
        if (!b) continue;
        const amt = b.kind === "city" ? 2 : 1;
        res[b.owner][hex.res] += amt;
        for (let i = 0; i < amt; i += 1) gained[b.owner].push(hex.res);
      }
    }
    return gained;
  }

  function grant(vid, owner) {
    const names = [];
    for (const hi of vertices[vid].hexes) {
      const hex = hexes[hi];
      if (!hex || hex.res === "desert") continue;
      res[owner][hex.res] += 1;
      names.push(hex.res);
    }
    return names;
  }

  function steal(from, to) {
    const pool = [];
    for (const key of RES) for (let i = 0; i < res[from][key]; i += 1) pool.push(key);
    if (!pool.length) return null;
    const key = pool[Math.floor(Math.random() * pool.length)];
    res[from][key] -= 1;
    res[to][key] += 1;
    return key;
  }

  function stealFromHex(hid, from, to) {
    const hex = hexes[hid];
    const present = hex.verts.some((vid) => {
      const b = buildings.get(vid);
      return b && b.owner === from;
    });
    if (!present) return null;
    return steal(from, to);
  }

  function log(line) {
    logLines.push(line);
    if (logLines.length > 7) logLines.shift();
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

  function syncFans() {
    if (!board || !res.you) return;
    clearFans();
    let n = 0;
    for (const key of RES) {
      if (!res.you[key]) continue;
      const card = ArcadeBoard3D.makeCard(0.46, 0.68, RES_COLOR[key], 0xffffff);
      const face = card.children[1];
      if (face) {
        if (face.material.map) face.material.map.dispose();
        face.material.map = cardTexture(RES_NAME[key], res.you[key]);
        face.material.color.setHex(0xffffff);
        face.material.needsUpdate = true;
      }
      const x = -2.4 + n * 0.58;
      card.position.set(x, 1.2, 3.35);
      card.userData.target = { x, y: 0.2, z: 3.35 };
      board.scene.add(card);
      fans.push(card);
      n += 1;
    }
  }

  function refreshMarkers() {
    for (const v of vertices) {
      let on = false;
      if (phase === "setup-settlement" && active === "you") on = legalSettlement(v.id, "you", true);
      else if (phase === "main" && placeMode === "settlement") on = legalSettlement(v.id, "you", false) && canAfford("you", COST.settlement);
      v.marker.visible = on;
      if (!on) v.marker.scale.set(1, 1, 1);
    }
    for (const edge of edges) {
      let on = false;
      if (phase === "setup-road" && active === "you") on = legalRoad(edge.id, "you", pendingVertex);
      else if (phase === "main" && placeMode === "road") on = legalRoad(edge.id, "you", null) && canAfford("you", COST.road);
      edge.marker.visible = on;
      if (!on) edge.marker.scale.set(1, 1, 1);
    }
  }

  function renderUI() {
    if (!res.you) return;
    hud.hidden = false;
    touch.hidden = false;
    const youRoad = roadLength("you");
    const aiRoad = roadLength("ai");
    hudYou.textContent = `You ${vp("you")}`;
    hudAi.textContent = `Rival ${vp("ai")}`;
    const supplyYou = {
      road: 12 - countRoads("you"),
      settlement: 5 - countKind("you", "settlement"),
      city: 4 - countKind("you", "city"),
    };
    statline.textContent = `Goal 8 · Roads left ${supplyYou.road} · Harbors left ${supplyYou.settlement} · Cities left ${supplyYou.city} · Longest road you ${youRoad} / rival ${aiRoad}`;
    resourcesEl.innerHTML = "";
    for (const key of RES) {
      const pill = document.createElement("span");
      pill.className = `good ${key}`;
      pill.textContent = `${RES_NAME[key]} ${res.you[key]}`;
      resourcesEl.appendChild(pill);
    }
    actionsEl.innerHTML = "";
    const main = phase === "main" && !busy;
    actionsEl.appendChild(button("Roll", "", () => void onRoll(), phase !== "roll" || busy));
    actionsEl.appendChild(button("Road", placeMode === "road" ? "on" : "", () => setMode("road"), !main || !canAfford("you", COST.road) || supplyYou.road <= 0));
    actionsEl.appendChild(button("Harbor", placeMode === "settlement" ? "on" : "", () => setMode("settlement"), !main || !canAfford("you", COST.settlement) || supplyYou.settlement <= 0));
    actionsEl.appendChild(button("City", placeMode === "city" ? "on" : "", () => setMode("city"), !main || !canAfford("you", COST.city) || supplyYou.city <= 0 || countKind("you", "settlement") <= 0));
    actionsEl.appendChild(button("End turn", "ghost", onEnd, !main));
    actionsEl.appendChild(button("New isle", "ghost", () => startGame(), busy));
    actionsEl.appendChild(button("Exit", "ghost", onExit, false));

    tradeEl.innerHTML = "";
    const give = document.createElement("select");
    const take = document.createElement("select");
    give.setAttribute("aria-label", "Give four");
    take.setAttribute("aria-label", "Take one");
    for (const key of RES) {
      const a = document.createElement("option");
      a.value = key;
      a.textContent = `4 ${RES_NAME[key]}`;
      if (key === giveChoice) a.selected = true;
      give.appendChild(a);
      const b = document.createElement("option");
      b.value = key;
      b.textContent = `1 ${RES_NAME[key]}`;
      if (key === takeChoice) b.selected = true;
      take.appendChild(b);
    }
    give.addEventListener("change", () => { giveChoice = give.value; });
    take.addEventListener("change", () => { takeChoice = take.value; });
    tradeEl.append(give, take, button("Trade 4:1", "", playerTrade, phase !== "main" || busy));

    discardBox.hidden = phase !== "discard";
    discardBox.innerHTML = "";
    if (phase === "discard") {
      const note = document.createElement("p");
      const chosen = RES.reduce((sum, key) => sum + discardPick[key], 0);
      note.textContent = `Return ${discardNeed} goods. Chosen ${chosen}.`;
      discardBox.appendChild(note);
      for (const key of RES) {
        const row = document.createElement("div");
        row.className = "discard-row";
        const label = document.createElement("span");
        label.textContent = `${RES_NAME[key]} ${discardPick[key]}/${res.you[key]}`;
        row.append(
          button("−", "ghost", () => {
            if (discardPick[key] > 0) {
              discardPick[key] -= 1;
              renderUI();
            }
          }, false),
          label,
          button("+", "", () => {
            const total = RES.reduce((sum, name) => sum + discardPick[name], 0);
            if (discardPick[key] < res.you[key] && total < discardNeed) {
              discardPick[key] += 1;
              renderUI();
            }
          }, false),
        );
        discardBox.appendChild(row);
      }
      discardBox.appendChild(button("Return goods", "", confirmDiscard, chosen !== discardNeed));
    }

    logEl.innerHTML = "";
    for (const line of logLines) {
      const li = document.createElement("li");
      li.textContent = line;
      logEl.appendChild(li);
    }
    syncFans();
    refreshMarkers();
  }

  function setMode(mode) {
    if (phase !== "main" || busy) return;
    placeMode = placeMode === mode ? null : mode;
    const hints = {
      road: "Tap a glowing road on your network. Cost: 1 timber and 1 clay.",
      settlement: "Tap a glowing point on your roads, not touching another harbor.",
      city: "Tap one of your harbors. Cost: 2 grain and 2 ore.",
    };
    statusEl.textContent = placeMode ? hints[placeMode] : "Build, trade, or end the turn.";
    renderUI();
  }

  function playerTrade() {
    if (phase !== "main" || busy) return;
    if (giveChoice === takeChoice) {
      statusEl.textContent = "Trade for a different good.";
      return;
    }
    if (res.you[giveChoice] < 4) {
      statusEl.textContent = `Need 4 ${RES_NAME[giveChoice]} to trade.`;
      return;
    }
    res.you[giveChoice] -= 4;
    res.you[takeChoice] += 1;
    log(`You trade 4 ${RES_NAME[giveChoice]} for 1 ${RES_NAME[takeChoice]}.`);
    statusEl.textContent = `Traded 4 ${RES_NAME[giveChoice]} for ${RES_NAME[takeChoice]}.`;
    renderUI();
  }

  function confirmDiscard() {
    const chosen = RES.reduce((sum, key) => sum + discardPick[key], 0);
    if (chosen !== discardNeed) {
      statusEl.textContent = `Choose exactly ${discardNeed} goods.`;
      return;
    }
    for (const key of RES) res.you[key] -= discardPick[key];
    log(`You return ${discardNeed} goods to the tide.`);
    const next = afterDiscard;
    afterDiscard = null;
    discardNeed = 0;
    if (next) next();
    else renderUI();
  }

  function aiAutoDiscard() {
    const need = mustDiscard("ai");
    if (!need) return;
    for (let i = 0; i < need; i += 1) {
      let best = RES[0];
      for (const key of RES) if (res.ai[key] > res.ai[best]) best = key;
      if (res.ai[best] > 0) res.ai[best] -= 1;
    }
    log(`Rival returns ${need} goods to the tide.`);
  }

  function checkWin(owner) {
    if (vp(owner) < 8) return false;
    endGame(owner);
    return true;
  }

  function onVertex(vid) {
    if (busy || phase === "over") return;
    if (phase === "setup-settlement" && active === "you") {
      if (!legalSettlement(vid, "you", true)) {
        statusEl.textContent = "That point touches another harbor.";
        return;
      }
      placeSettlement(vid, "you");
      pendingVertex = vid;
      phase = "setup-road";
      statusEl.textContent = "Tap a glowing road touching that harbor.";
      renderUI();
      return;
    }
    if (phase === "main" && placeMode === "settlement") {
      if (!legalSettlement(vid, "you", false) || !canAfford("you", COST.settlement)) {
        statusEl.textContent = "Harbors need an open point on your roads plus timber, clay, wool, and grain.";
        return;
      }
      pay("you", COST.settlement);
      placeSettlement(vid, "you");
      log("You build a harbor.");
      placeMode = null;
      if (!checkWin("you")) {
        statusEl.textContent = "Harbor built.";
        renderUI();
      }
      return;
    }
    if (phase === "main" && placeMode === "city") {
      if (!legalCity(vid, "you") || !canAfford("you", COST.city)) {
        statusEl.textContent = "Tap one of your harbors. A city costs 2 grain and 2 ore.";
        return;
      }
      pay("you", COST.city);
      placeCity(vid, "you");
      log("You raise a city.");
      placeMode = null;
      if (!checkWin("you")) {
        statusEl.textContent = "City raised.";
        renderUI();
      }
    }
  }

  function onEdge(eid) {
    if (busy || phase === "over") return;
    if (phase === "setup-road" && active === "you") {
      if (!legalRoad(eid, "you", pendingVertex)) {
        statusEl.textContent = "That road has to touch the harbor you just placed.";
        return;
      }
      placeRoad(eid, "you");
      finishSetup(pendingVertex);
      return;
    }
    if (phase === "main" && placeMode === "road") {
      if (!legalRoad(eid, "you", null) || !canAfford("you", COST.road)) {
        statusEl.textContent = "Roads extend your network and cost 1 timber and 1 clay.";
        return;
      }
      pay("you", COST.road);
      placeRoad(eid, "you");
      log("You lay a road.");
      placeMode = null;
      if (!checkWin("you")) {
        statusEl.textContent = "Road laid.";
        renderUI();
      }
    }
  }

  function onHex(hid) {
    if (busy || phase !== "robber" || active !== "you") return;
    if (hexes[hid].raider) {
      statusEl.textContent = "Move the raider to a different isle.";
      return;
    }
    moveRaider(hid, false);
    const stolen = stealFromHex(hid, "ai", "you");
    log(stolen ? `You move the raider and take ${stolen}.` : "You move the raider.");
    statusEl.textContent = stolen ? `You take ${RES_NAME[stolen]}.` : "The rival has nothing there to take.";
    phase = "main";
    active = "you";
    renderUI();
  }

  function finishSetup(vid) {
    const owner = SETUP[setupIndex];
    let stock = [];
    if (setupIndex >= 2) stock = grant(vid, owner);
    if (stock.length) log(`${owner === "you" ? "You stock" : "Rival stocks"} ${summarize(stock)}.`);
    setupIndex += 1;
    pendingVertex = null;
    if (setupIndex >= 4) {
      phase = "roll";
      active = "you";
      statusEl.textContent = "Harbors are set. Roll the tide dice.";
      arcade?.setStatus("Harbor Isles");
      renderUI();
      return;
    }
    active = SETUP[setupIndex];
    if (active === "ai") void aiSetup();
    else {
      phase = "setup-settlement";
      statusEl.textContent = "Place your second harbor. It stocks the isles around it.";
      renderUI();
    }
  }

  function bestOpenVertex(owner) {
    let best = null;
    for (const v of vertices) {
      if (!legalSettlement(v.id, owner, true)) continue;
      const score = vertexValue(v.id) + Math.random() * 0.2;
      if (!best || score > best.score) best = { id: v.id, score };
    }
    return best ? best.id : 0;
  }

  function bestRoadFrom(vid) {
    let best = null;
    for (const eid of vertices[vid].edges) {
      if (edges[eid].owner) continue;
      const other = edges[eid].v1 === vid ? edges[eid].v2 : edges[eid].v1;
      const score = vertexValue(other);
      if (!best || score > best.score) best = { eid, score };
    }
    return best ? best.eid : vertices[vid].edges[0];
  }

  async function aiSetup() {
    busy = true;
    phase = "ai";
    statusEl.textContent = "The rival plants a harbor…";
    renderUI();
    await sleep(480);
    const vid = bestOpenVertex("ai");
    placeSettlement(vid, "ai");
    await sleep(320);
    const eid = bestRoadFrom(vid);
    if (eid != null) placeRoad(eid, "ai");
    busy = false;
    finishSetup(vid);
  }

  function tryCity(owner) {
    if (!canAfford(owner, COST.city)) return false;
    let best = null;
    for (const [vid] of buildings) {
      if (!legalCity(vid, owner)) continue;
      const score = vertexValue(vid);
      if (!best || score > best.score) best = { id: vid, score };
    }
    if (!best) return false;
    pay(owner, COST.city);
    placeCity(best.id, owner);
    return true;
  }

  function trySettlement(owner) {
    if (!canAfford(owner, COST.settlement)) return false;
    let best = null;
    for (const v of vertices) {
      if (!legalSettlement(v.id, owner, false)) continue;
      const score = vertexValue(v.id);
      if (!best || score > best.score) best = { id: v.id, score };
    }
    if (!best) return false;
    pay(owner, COST.settlement);
    placeSettlement(best.id, owner);
    return true;
  }

  function tryRoad(owner) {
    if (!canAfford(owner, COST.road)) return false;
    let best = null;
    for (const edge of edges) {
      if (!legalRoad(edge.id, owner, null)) continue;
      const s1 = buildings.has(edge.v1) ? 0 : vertexValue(edge.v1);
      const s2 = buildings.has(edge.v2) ? 0 : vertexValue(edge.v2);
      const score = Math.max(s1, s2);
      if (!best || score > best.score) best = { id: edge.id, score };
    }
    if (!best) return false;
    pay(owner, COST.road);
    placeRoad(best.id, owner);
    return true;
  }

  function hasSettlement(owner) {
    return countKind(owner, "settlement") > 0;
  }

  function tryTrade(owner, kind) {
    const cost = COST[kind];
    if (canAfford(owner, cost)) return false;
    if (kind === "city" && (!hasSettlement(owner) || countKind(owner, "city") >= 4)) return false;
    if (kind === "settlement" && !vertices.some((v) => legalSettlement(v.id, owner, false))) return false;
    if (kind === "road" && !edges.some((edge) => legalRoad(edge.id, owner, null))) return false;
    for (const give of RES) {
      if (res[owner][give] < 4) continue;
      res[owner][give] -= 4;
      for (const take of RES) {
        if (take === give) continue;
        res[owner][take] += 1;
        if (canAfford(owner, cost)) return true;
        res[owner][take] -= 1;
      }
      res[owner][give] += 4;
    }
    return false;
  }

  function aiBuild() {
    for (let n = 0; n < 8; n += 1) {
      if (tryCity("ai")) {
        log("Rival raises a city.");
        if (checkWin("ai")) return;
        continue;
      }
      if (trySettlement("ai")) {
        log("Rival builds a harbor.");
        if (checkWin("ai")) return;
        continue;
      }
      if (tryRoad("ai")) {
        log("Rival lays a road.");
        if (checkWin("ai")) return;
        continue;
      }
      if (tryTrade("ai", "city") || tryTrade("ai", "settlement") || tryTrade("ai", "road")) {
        log("Rival trades at the harbor.");
        continue;
      }
      break;
    }
  }

  function aiPlaceRaider() {
    let best = null;
    for (const hex of hexes) {
      if (hex.raider) continue;
      let youW = 0;
      let aiW = 0;
      for (const vid of hex.verts) {
        const b = buildings.get(vid);
        if (!b) continue;
        const weight = (b.kind === "city" ? 2 : 1) * (PIPS[hex.num] || 0);
        if (b.owner === "you") youW += weight;
        else aiW += weight;
      }
      const score = youW - aiW;
      if (!best || score > best.score) best = { id: hex.id, score };
    }
    const hid = best ? best.id : hexes.find((hex) => !hex.raider).id;
    moveRaider(hid, false);
    const stolen = stealFromHex(hid, "you", "ai");
    log(stolen ? `Rival moves the raider and takes ${stolen}.` : "Rival moves the raider.");
  }

  function beginSeven(roller) {
    aiAutoDiscard();
    const cont = () => {
      if (phase === "over") return;
      if (roller === "you") {
        phase = "robber";
        active = "you";
        statusEl.textContent = "A 7. Tap another isle to move the raider.";
        renderUI();
        return;
      }
      aiPlaceRaider();
      aiBuild();
      if (phase === "over") return;
      phase = "roll";
      active = "you";
      statusEl.textContent = "Your roll.";
      renderUI();
    };
    if (mustDiscard("you") > 0) {
      phase = "discard";
      discardNeed = mustDiscard("you");
      discardPick = freshRes();
      afterDiscard = cont;
      statusEl.textContent = `The tide takes half. Return ${discardNeed} goods.`;
      renderUI();
      return;
    }
    cont();
  }

  function resolveRoll(who, sum) {
    if (hudRoll) hudRoll.textContent = `Roll ${sum}`;
    log(`${who === "you" ? "You roll" : "Rival rolls"} ${sum}.`);
    if (sum === 7) {
      beginSeven(who);
      return;
    }
    const gained = produce(sum);
    if (gained.you.length) log(`You gather ${summarize(gained.you)}.`);
    if (gained.ai.length) log(`Rival gathers ${summarize(gained.ai)}.`);
    if (who === "you") {
      phase = "main";
      active = "you";
      statusEl.textContent = gained.you.length ? `You gather ${summarize(gained.you)}.` : "None of your harbors match that roll.";
      renderUI();
      return;
    }
    aiBuild();
    if (phase === "over") return;
    phase = "roll";
    active = "you";
    statusEl.textContent = gained.ai.length ? "Rival gathered and built. Your roll." : "Your roll.";
    renderUI();
  }

  function rollAnim() {
    const a = 1 + Math.floor(Math.random() * 6);
    const b = 1 + Math.floor(Math.random() * 6);
    return new Promise((resolve) => {
      diceAnim = { t: 0, dur: 0.85, a, b, resolve };
    });
  }

  async function onRoll() {
    if (phase !== "roll" || busy) return;
    busy = true;
    statusEl.textContent = "The dice tumble…";
    renderUI();
    const sum = await rollAnim();
    busy = false;
    resolveRoll("you", sum);
  }

  function onEnd() {
    if (phase !== "main" || busy) return;
    if (checkWin("you")) return;
    void aiTurn();
  }

  async function aiTurn() {
    if (phase === "over") return;
    phase = "ai";
    active = "ai";
    placeMode = null;
    busy = true;
    statusEl.textContent = "Rival rolls the tide dice…";
    renderUI();
    await sleep(360);
    if (phase === "over") return;
    const sum = await rollAnim();
    busy = false;
    resolveRoll("ai", sum);
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function endGame(owner) {
    phase = "over";
    busy = false;
    placeMode = null;
    const mine = vp("you");
    const theirs = vp("ai");
    const won = owner === "you";
    const score = won ? 800 + mine * 25 : mine * 40;
    resultTitle.textContent = won ? "Harbor claimed" : "The rival holds the isles";
    resultSub.textContent = `You ${mine} points. Rival ${theirs}. ${won ? "First to 8." : "They reached 8 first."} Score ${score}.`;
    screenMenu.hidden = true;
    screenHow.hidden = true;
    screenResult.hidden = false;
    overlay.hidden = false;
    statusEl.textContent = resultTitle.textContent;
    arcade?.setStatus(won ? "Harbor Isles won" : "Harbor Isles finished");
    renderUI();
    if (!reported) {
      reported = true;
      void arcade?.submitScore(score)?.catch(() => {});
    }
  }

  function startGame() {
    if (!board) {
      statusEl.textContent = "WebGL is unavailable, so the island cannot start.";
      return;
    }
    buildIsland();
    clearPieces();
    res = { you: freshRes(), ai: freshRes() };
    setupIndex = 0;
    pendingVertex = null;
    placeMode = null;
    afterDiscard = null;
    discardNeed = 0;
    reported = false;
    busy = false;
    logLines.length = 0;
    dealHexes();
    phase = "setup-settlement";
    active = "you";
    screenMenu.hidden = true;
    screenHow.hidden = true;
    screenResult.hidden = true;
    overlay.hidden = true;
    hud.hidden = false;
    touch.hidden = false;
    if (hudRoll) hudRoll.textContent = "Roll —";
    statusEl.textContent = "Tap a glowing point to place your first harbor.";
    arcade?.setStatus("Harbor Isles");
    log("The tide is in. Place your first harbor.");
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

  function pickRoots() {
    if (phase === "robber") return hexes.map((hex) => hex.group);
    const list = [];
    for (const v of vertices) if (v.marker.visible) list.push(v.marker);
    for (const edge of edges) if (edge.marker.visible) list.push(edge.marker);
    for (const b of buildings.values()) list.push(b.mesh);
    return list;
  }

  function onPointer(ev) {
    if (!board || busy || phase === "menu" || phase === "over" || phase === "ai" || phase === "discard" || phase === "roll") return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
    const y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera({ x, y }, board.camera);
    const hits = raycaster.intersectObjects(pickRoots(), true);
    if (!hits.length) return;
    const hit = hitOf(hits[0].object);
    if (!hit) return;
    if (hit.type === "vertex") onVertex(hit.id);
    else if (hit.type === "edge") onEdge(hit.id);
    else if (hit.type === "hex") onHex(hit.id);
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
      ? `Hi, ${arcade.player.displayName}. The isles are open.`
      : "Roll, build, and reach 8 points before the rival.";
  }

  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!paused && board) {
      time += dt;
      for (const mesh of movers) {
        if (mesh.userData.target) ArcadeBoard3D.animateTo(mesh, mesh.userData.target, 0.16);
      }
      for (const mesh of fans) {
        if (mesh.userData.target) ArcadeBoard3D.animateTo(mesh, mesh.userData.target, 0.18);
      }
      if (raider) ArcadeBoard3D.animateTo(raider, raiderTarget, 0.14);
      for (const v of vertices) {
        if (v.marker.visible) ArcadeBoard3D.pulseScale(v.marker, time, 1, 0.12);
      }
      for (const edge of edges) {
        if (edge.marker.visible) ArcadeBoard3D.pulseScale(edge.marker, time + 0.4, 1, 0.08);
      }
      for (const b of buildings.values()) {
        if (phase === "main" && placeMode === "city" && b.owner === "you" && b.kind === "settlement") {
          ArcadeBoard3D.pulseScale(b.mesh, time, 1, 0.06);
        } else if (b.mesh) b.mesh.scale.set(1, 1, 1);
      }
      if (diceAnim && dieA && dieB) {
        diceAnim.t += dt;
        [dieA, dieB].forEach((mesh, i) => {
          mesh.rotation.x += dt * (7 + i * 3);
          mesh.rotation.z += dt * (5 + i * 2);
          mesh.position.y = 0.7 + Math.abs(Math.sin(diceAnim.t * 16)) * 0.85;
        });
        if (diceAnim.t >= diceAnim.dur) {
          showDie(dieA, diceAnim.a);
          showDie(dieB, diceAnim.b);
          const done = diceAnim.resolve;
          const sum = diceAnim.a + diceAnim.b;
          diceAnim = null;
          done(sum);
        }
      }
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
  buildIsland();
  dealHexes();
  board?.resize();
  if (board) requestAnimationFrame(loop);

  void (async () => {
    try {
      arcade = await ArcadeSDK.init();
      arcade.setStatus("Harbor Isles");
      arcade.onPause(() => { paused = true; });
      arcade.onResume(() => { paused = false; });
      if (phase === "menu") statusEl.textContent = `Hi, ${arcade.player.displayName}. The isles are open.`;
    } catch {
      /* playable outside the hub iframe */
    }
  })();
})();

/* Crypt March — original three-room card crawl. Marrowblade + AI Cinderwick. */
(function () {
  const statusEl = document.getElementById("status");
  if (!window.ArcadeBoard3D || !window.THREE) {
    statusEl.textContent = "3D board failed to load.";
    return;
  }

  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const ROOMS = [
    {
      name: "Gate Ossuary",
      tiles: [[0, 0], [1, 0], [2, 0], [3, 0], [0, 1], [1, 1], [2, 1], [3, 1], [1, 2], [2, 2]],
      heroes: { marrow: [0, 1], cinder: [0, 0] },
      monsters: [
        { kind: "sentry", name: "Ossuary Sentry", hp: 4, atk: 2, move: 1, range: 1, x: 3, r: 0 },
        { kind: "sentry", name: "Gate Sentry", hp: 4, atk: 2, move: 1, range: 1, x: 3, r: 1 },
        { kind: "crawler", name: "Urn Crawler", hp: 3, atk: 1, move: 2, range: 1, x: 2, r: 2 },
      ],
    },
    {
      name: "Drowned Nave",
      tiles: [[0, 0], [1, 0], [2, 0], [3, 0], [0, 1], [1, 1], [2, 1], [3, 1], [0, 2], [1, 2], [2, 2], [3, 2]],
      heroes: { marrow: [0, 1], cinder: [0, 2] },
      monsters: [
        { kind: "sentinel", name: "Nave Sentinel", hp: 7, atk: 3, move: 1, range: 1, x: 3, r: 1 },
        { kind: "acolyte", name: "Drowned Acolyte", hp: 3, atk: 2, move: 2, range: 2, x: 2, r: 0 },
        { kind: "acolyte", name: "Flood Acolyte", hp: 3, atk: 2, move: 2, range: 2, x: 2, r: 2 },
      ],
    },
    {
      name: "Heart Vault",
      tiles: [[0, 1], [1, 1], [2, 1], [3, 1], [1, 0], [2, 0], [1, 2], [2, 2], [3, 0], [3, 2]],
      heroes: { marrow: [0, 1], cinder: [1, 0] },
      monsters: [
        { kind: "warden", name: "Vault Warden", hp: 12, atk: 4, move: 1, range: 1, x: 3, r: 1 },
        { kind: "sentry", name: "Vault Sentry", hp: 5, atk: 2, move: 1, range: 1, x: 2, r: 0 },
      ],
    },
  ];

  function marrowDeck() {
    return [
      { id: "m-vault", name: "Vault Step", init: 18, top: { t: "attack", dmg: 3, range: 1 }, bot: { t: "move", n: 2 } },
      { id: "m-ruin", name: "Ruin Cut", init: 48, top: { t: "attack", dmg: 5, range: 1 }, bot: { t: "move", n: 1 } },
      { id: "m-lantern", name: "Lantern Guard", init: 12, top: { t: "shield", n: 3, who: "self" }, bot: { t: "move", n: 2 } },
      { id: "m-hook", name: "Hook Step", init: 28, top: { t: "attack", dmg: 2, range: 1 }, bot: { t: "move", n: 3 } },
      { id: "m-wind", name: "Second Wind", init: 64, top: { t: "heal", n: 4, who: "self" }, bot: { t: "move", n: 2 } },
      { id: "m-rally", name: "Rally Cry", init: 36, top: { t: "heal", n: 3, who: "ally" }, bot: { t: "shield", n: 1, who: "self" } },
      { id: "m-arc", name: "Crushing Arc", init: 42, top: { t: "attack", dmg: 4, range: 1 }, bot: { t: "move", n: 2 } },
      { id: "m-brace", name: "Brace", init: 8, top: { t: "shield", n: 2, who: "self" }, bot: { t: "move", n: 4 } },
    ];
  }
  function cinderDeck() {
    return [
      { id: "c-dart", name: "Ember Dart", init: 16, top: { t: "attack", dmg: 3, range: 3 }, bot: { t: "move", n: 2 } },
      { id: "c-ash", name: "Ash Step", init: 24, top: { t: "attack", dmg: 2, range: 3 }, bot: { t: "move", n: 3 } },
      { id: "c-ward", name: "Cinder Ward", init: 11, top: { t: "shield", n: 2, who: "ally" }, bot: { t: "move", n: 1 } },
      { id: "c-flare", name: "Flare", init: 40, top: { t: "attack", dmg: 4, range: 2 }, bot: { t: "move", n: 2 } },
      { id: "c-kindle", name: "Kindle", init: 58, top: { t: "heal", n: 3, who: "ally" }, bot: { t: "attack", dmg: 2, range: 2 } },
      { id: "c-veil", name: "Smoke Veil", init: 20, top: { t: "attack", dmg: 2, range: 3 }, bot: { t: "shield", n: 2, who: "self" } },
      { id: "c-spark", name: "Long Spark", init: 33, top: { t: "attack", dmg: 3, range: 4 }, bot: { t: "move", n: 1 } },
      { id: "c-back", name: "Retreat", init: 9, top: { t: "move", n: 2 }, bot: { t: "heal", n: 2, who: "self" } },
    ];
  }

  const canvas = document.getElementById("board");
  const board = ArcadeBoard3D.createTableScene(canvas, {
    bg: 0x0a0709,
    tableColor: 0x2a2420,
    tableSize: 18,
    camDist: 7.6,
    camHeight: 6.8,
    fov: 40,
    minRadius: 4,
    maxRadius: 22,
  });
  const THREE = board.THREE;
  board.table.material.color.set(0x2a221c);
  board.key.color.set(0xffc48a);
  board.key.intensity = 1.25;
  board.hemi.intensity = 0.55;
  if (board.scene.fog) {
    board.scene.fog.color.set(0x0a0709);
    board.scene.fog.near = 12;
    board.scene.fog.far = 28;
  }
  const torchA = new THREE.PointLight(0xff8a3a, 1.4, 12, 2);
  torchA.position.set(-3.2, 2.4, 2.2);
  board.scene.add(torchA);
  const torchB = new THREE.PointLight(0xffb060, 1.1, 11, 2);
  torchB.position.set(3.4, 2.2, -2.4);
  board.scene.add(torchB);

  const $ = (id) => document.getElementById(id);
  const logEl = $("log");
  const handEl = $("hand");
  const overlay = $("overlay");
  const screens = { menu: $("screenMenu"), how: $("screenHow"), pause: $("screenPause"), result: $("screenResult") };
  const fx = { motion: true, paused: false, arcade: null, reported: false, time: 0 };
  const jobs = [];
  const trash = [];
  const tiles = [];
  const tileSet = new Set();
  const pickList = [];
  let held = false;
  let runId = 0;
  let phase = "menu";
  let busy = false;
  let over = false;
  let cleared = false;
  let roomIndex = 0;
  let score = 0;
  let howFrom = "menu";
  let pending = null;
  let picked = [];
  const logLines = [];
  let monsters = [];
  let human = null;
  let ally = null;

  function bootSdk() {
    const start = window.ArcadeSDK && ArcadeSDK.init && ArcadeSDK.init();
    if (!start || typeof start.then !== "function") return;
    start.then((client) => {
      fx.arcade = client;
      const prefs = client.player && client.player.prefs;
      if (prefs) {
        if (prefs.reducedMotion) fx.motion = false;
        if (prefs.highContrast) document.body.classList.add("hc");
        if (prefs.textScale) document.documentElement.style.setProperty("--text-scale", String(prefs.textScale / 100));
      }
      try { client.setStatus("Crypt March"); } catch (err) { /* preview */ }
      try {
        client.onPause(() => { fx.paused = true; if (phase !== "menu" && !over) openPause(); });
        client.onResume(() => { fx.paused = false; });
      } catch (err) { /* ignore */ }
    }).catch(() => {});
  }
  bootSdk();

  function tweenTo(obj, to, seconds) {
    const from = { x: obj.x, y: obj.y, z: obj.z };
    const goal = { x: to.x ?? obj.x, y: to.y ?? obj.y, z: to.z ?? obj.z };
    const ms = Math.max(16, (fx.motion ? seconds : 0.02) * 1000);
    return new Promise((resolve) => jobs.push({ obj, from, goal, ms, t: 0, resolve }));
  }
  function clearJobs() {
    for (const job of jobs) job.resolve();
    jobs.length = 0;
  }
  function stepJobs(dt) {
    const ms = dt * 1000;
    for (let i = jobs.length - 1; i >= 0; i -= 1) {
      const job = jobs[i];
      job.t += ms;
      const u = Math.min(1, job.t / job.ms);
      const e = 1 - (1 - u) * (1 - u);
      job.obj.x = job.from.x + (job.goal.x - job.from.x) * e;
      job.obj.y = job.from.y + (job.goal.y - job.from.y) * e;
      job.obj.z = job.from.z + (job.goal.z - job.from.z) * e;
      if (u >= 1) {
        jobs.splice(i, 1);
        job.resolve();
      }
    }
  }
  function wait(ms) { return new Promise((resolve) => setTimeout(resolve, fx.motion ? ms : 0)); }
  function chime(freq) {
    try {
      const ctx = fx.audio || new AudioContext();
      fx.audio = ctx;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = freq;
      osc.type = "square";
      gain.gain.value = 0.03;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.12);
      osc.stop(ctx.currentTime + 0.14);
    } catch (err) { /* optional */ }
  }
  function escapeHtml(text) {
    return String(text).replace(/[&<>]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[ch]));
  }
  function log(line) {
    logLines.unshift(line);
    if (logLines.length > 5) logLines.pop();
    logEl.innerHTML = logLines.map((item) => `<div>${escapeHtml(item)}</div>`).join("");
  }
  function shuffle(list) {
    const arr = list.slice();
    for (let i = arr.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }
  function show(name) {
    overlay.hidden = false;
    for (const key of Object.keys(screens)) screens[key].hidden = key !== name;
  }
  function hideOverlay() { overlay.hidden = true; }
  function worldOf(c, r) {
    return { x: (c - 1.5) * 2.25, y: 0.86, z: (r - 1) * 2.25 };
  }
  function keyOf(c, r) { return `${c},${r}`; }
  function heroes() { return [human, ally].filter(Boolean); }
  function livingHeroes() { return heroes().filter((unit) => unit.alive); }
  function livingMonsters() { return monsters.filter((unit) => unit.alive); }
  function everyone() { return heroes().concat(monsters); }
  function other(unit) { return unit === human ? ally : human; }
  function occupied(c, r, ignoreId) {
    return everyone().some((unit) => unit.id !== ignoreId && unit.x === c && unit.y === r && (unit.alive || unit.side === "hero"));
  }
  function tileDist(a, b) {
    if (a.x === b.x && a.y === b.y) return 0;
    const goal = keyOf(b.x, b.y);
    const dist = { [keyOf(a.x, a.y)]: 0 };
    const queue = [[a.x, a.y]];
    while (queue.length) {
      const [c, r] = queue.shift();
      const d = dist[keyOf(c, r)];
      for (const [dc, dr] of DIRS) {
        const nc = c + dc;
        const nr = r + dr;
        const key = keyOf(nc, nr);
        if (key in dist || !tileSet.has(key)) continue;
        dist[key] = d + 1;
        if (key === goal) return dist[key];
        queue.push([nc, nr]);
      }
    }
    return 99;
  }
  function reachable(unit, steps) {
    const dist = { [keyOf(unit.x, unit.y)]: 0 };
    const queue = [[unit.x, unit.y]];
    const out = [];
    while (queue.length) {
      const [c, r] = queue.shift();
      const d = dist[keyOf(c, r)];
      if (d > 0) out.push({ c, r });
      if (d === steps) continue;
      for (const [dc, dr] of DIRS) {
        const nc = c + dc;
        const nr = r + dr;
        const key = keyOf(nc, nr);
        if (key in dist || !tileSet.has(key) || occupied(nc, nr, unit.id)) continue;
        dist[key] = d + 1;
        queue.push([nc, nr]);
      }
    }
    return out;
  }
  function pathTo(unit, dest) {
    const prev = { [keyOf(unit.x, unit.y)]: null };
    const queue = [[unit.x, unit.y]];
    const goal = keyOf(dest.c, dest.r);
    while (queue.length) {
      const [c, r] = queue.shift();
      if (keyOf(c, r) === goal) break;
      for (const [dc, dr] of DIRS) {
        const nc = c + dc;
        const nr = r + dr;
        const key = keyOf(nc, nr);
        if (key in prev || !tileSet.has(key)) continue;
        if (occupied(nc, nr, unit.id) && key !== goal) continue;
        prev[key] = [c, r];
        queue.push([nc, nr]);
      }
    }
    if (!(goal in prev)) return [];
    const steps = [];
    let cur = [dest.c, dest.r];
    while (cur && keyOf(cur[0], cur[1]) !== keyOf(unit.x, unit.y)) {
      steps.push({ c: cur[0], r: cur[1] });
      cur = prev[keyOf(cur[0], cur[1])];
    }
    steps.reverse();
    return steps;
  }
  function closestMonster(unit) {
    let best = null;
    let bestD = 99;
    for (const foe of livingMonsters()) {
      const d = tileDist(unit, foe);
      if (d < bestD) {
        bestD = d;
        best = foe;
      }
    }
    return best;
  }
  function closestHero(unit) {
    let best = null;
    let bestD = 99;
    for (const foe of livingHeroes()) {
      const d = tileDist(unit, foe);
      if (d < bestD) {
        bestD = d;
        best = foe;
      }
    }
    return best;
  }

  function addPart(group, geo, mat, x, y, z, sx, sy, sz) {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    if (sx != null) mesh.scale.set(sx, sy ?? sx, sz ?? sx);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  }

  function makeHeroMesh(unit) {
    const group = new THREE.Group();
    const steel = new THREE.MeshStandardMaterial({ color: 0xc8d0dc, metalness: 0.7, roughness: 0.28 });
    const cloth = new THREE.MeshStandardMaterial({ color: unit.color, roughness: 0.55 });
    const skin = new THREE.MeshStandardMaterial({ color: 0xe8c4a0, roughness: 0.55 });
    let body;
    if (unit.id === "marrow") {
      const armor = new THREE.MeshStandardMaterial({ color: 0x8a96a8, metalness: 0.55, roughness: 0.35 });
      body = addPart(group, new THREE.BoxGeometry(0.52, 0.7, 0.36), armor, 0, 0.42, 0);
      addPart(group, new THREE.BoxGeometry(0.62, 0.18, 0.42), armor, 0, 0.78, 0);
      addPart(group, new THREE.BoxGeometry(0.34, 0.28, 0.34), steel, 0, 0.98, 0); // helm
      addPart(group, new THREE.BoxGeometry(0.12, 0.12, 0.08), skin, 0, 0.94, 0.16); // visor glow
      addPart(group, new THREE.BoxGeometry(0.08, 0.9, 0.1), steel, 0.38, 0.55, 0); // blade
      addPart(group, new THREE.BoxGeometry(0.16, 0.1, 0.16), steel, 0.38, 0.18, 0); // guard
      addPart(group, new THREE.BoxGeometry(0.48, 0.7, 0.08), new THREE.MeshStandardMaterial({ color: 0x3a4a6a, roughness: 0.7 }), -0.08, 0.4, -0.22); // cape
      addPart(group, new THREE.BoxGeometry(0.16, 0.36, 0.16), armor, -0.14, 0.08, 0);
      addPart(group, new THREE.BoxGeometry(0.16, 0.36, 0.16), armor, 0.14, 0.08, 0);
    } else {
      body = addPart(group, new THREE.CylinderGeometry(0.22, 0.28, 0.78, 10), cloth, 0, 0.45, 0);
      addPart(group, new THREE.ConeGeometry(0.28, 0.36, 8), cloth, 0, 0.98, 0); // hood
      addPart(group, new THREE.SphereGeometry(0.12, 10, 8), skin, 0, 0.82, 0.1);
      const ember = addPart(
        group,
        new THREE.SphereGeometry(0.14, 12, 10),
        new THREE.MeshStandardMaterial({ color: 0xff6622, emissive: 0xff4400, emissiveIntensity: 1.1 }),
        0.34,
        0.55,
        0.12,
      );
      unit.ember = ember;
      addPart(group, new THREE.CylinderGeometry(0.04, 0.05, 0.55, 6), steel, -0.3, 0.5, 0);
    }
    group.scale.setScalar(1.15);
    group.userData.kind = "unit";
    group.userData.id = unit.id;
    unit.mesh = group;
    unit.body = body;
    unit.moving = false;
    return group;
  }
  function makeMonsterMesh(mon) {
    const group = new THREE.Group();
    const color = { sentry: 0xb7b1a6, crawler: 0x6a9a45, sentinel: 0x3e6ea8, acolyte: 0x6d4cff, warden: 0xc43b3b }[mon.kind];
    const mat = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.48,
      emissive: mon.kind === "warden" ? 0x4a1010 : mon.kind === "acolyte" ? 0x2a1050 : 0x000000,
      emissiveIntensity: mon.kind === "warden" || mon.kind === "acolyte" ? 0.55 : 0.15,
    });
    const bone = new THREE.MeshStandardMaterial({ color: 0xe8dfc8, roughness: 0.6 });
    let body;
    if (mon.kind === "crawler") {
      body = addPart(group, new THREE.BoxGeometry(0.9, 0.28, 0.55), mat, 0, 0.2, 0);
      addPart(group, new THREE.SphereGeometry(0.16, 10, 8), mat, 0.38, 0.28, 0.1);
      addPart(group, new THREE.BoxGeometry(0.12, 0.08, 0.4), bone, -0.2, 0.08, 0.28);
      addPart(group, new THREE.BoxGeometry(0.12, 0.08, 0.4), bone, 0.1, 0.08, 0.28);
    } else if (mon.kind === "acolyte") {
      body = addPart(group, new THREE.CylinderGeometry(0.2, 0.26, 0.85, 8), mat, 0, 0.48, 0);
      addPart(group, new THREE.ConeGeometry(0.26, 0.34, 8), mat, 0, 1.05, 0);
      addPart(group, new THREE.SphereGeometry(0.1, 8, 8), new THREE.MeshStandardMaterial({ color: 0xff66aa, emissive: 0xaa2266, emissiveIntensity: 0.8 }), 0.22, 0.7, 0.16);
    } else if (mon.kind === "warden") {
      body = addPart(group, new THREE.BoxGeometry(0.78, 1.1, 0.58), mat, 0, 0.6, 0);
      addPart(group, new THREE.BoxGeometry(0.9, 0.22, 0.7), mat, 0, 1.2, 0);
      addPart(group, new THREE.BoxGeometry(0.18, 0.7, 0.18), bone, 0.5, 0.55, 0);
      addPart(group, new THREE.BoxGeometry(0.5, 0.7, 0.08), bone, -0.45, 0.55, 0.05); // shield
    } else if (mon.kind === "sentinel") {
      body = addPart(group, new THREE.BoxGeometry(0.55, 1.0, 0.42), mat, 0, 0.55, 0);
      addPart(group, new THREE.BoxGeometry(0.7, 0.55, 0.12), bone, -0.4, 0.55, 0.05);
      addPart(group, new THREE.BoxGeometry(0.12, 0.55, 0.12), bone, 0.38, 0.55, 0);
    } else {
      body = addPart(group, new THREE.BoxGeometry(0.55, 0.85, 0.45), mat, 0, 0.48, 0);
      addPart(group, new THREE.BoxGeometry(0.62, 0.5, 0.1), bone, -0.35, 0.5, 0);
    }
    group.scale.setScalar(1.12);
    group.userData.kind = "unit";
    group.userData.id = mon.id;
    mon.mesh = group;
    mon.body = body;
    mon.moving = false;
    mon.side = "monster";
    return group;
  }

  function track(obj) {
    trash.push(obj);
    board.scene.add(obj);
    return obj;
  }
  function cancelPick() {
    if (!pending) return;
    const current = pending;
    pending = null;
    current.resolve(null);
  }
  function clearRoom() {
    cancelPick();
    for (const obj of trash) {
      board.scene.remove(obj);
      obj.traverse((node) => {
        if (node.geometry) node.geometry.dispose();
        if (node.material) {
          if (Array.isArray(node.material)) node.material.forEach((mat) => mat.dispose());
          else node.material.dispose();
        }
      });
    }
    trash.length = 0;
    tiles.length = 0;
    tileSet.clear();
    pickList.length = 0;
  }

  function buildRoom() {
    clearRoom();
    clearJobs();
    const room = ROOMS[roomIndex];
    for (const [c, r] of room.tiles) {
      tileSet.add(keyOf(c, r));
      const tile = new THREE.Mesh(
        new THREE.BoxGeometry(2.0, 0.32, 2.0),
        new THREE.MeshStandardMaterial({
          color: (c + r) % 2 === 0 ? 0x5a5248 : 0x3e3830,
          roughness: 0.9,
          metalness: 0.05,
        }),
      );
      const pos = worldOf(c, r);
      tile.position.set(pos.x, 0.2, pos.z);
      tile.receiveShadow = true;
      tile.userData.kind = "tile";
      tile.userData.c = c;
      tile.userData.r = r;
      track(tile);
      pickList.push(tile);
      tiles.push({ c, r, mesh: tile });
      // urn / bone prop accents on corners of some tiles
      if ((c + r + roomIndex) % 3 === 0) {
        const urn = new THREE.Mesh(
          new THREE.CylinderGeometry(0.12, 0.16, 0.28, 8),
          new THREE.MeshStandardMaterial({ color: 0x6a5a48, roughness: 0.75 }),
        );
        urn.position.set(pos.x + 0.7, 0.48, pos.z + 0.7);
        urn.castShadow = true;
        track(urn);
      }
    }
    const present = new Set(room.tiles.map(([c, r]) => keyOf(c, r)));
    for (const [c, r] of room.tiles) {
      const pos = worldOf(c, r);
      const edges = [[1, 0, 1.05, 0], [-1, 0, -1.05, 0], [0, 1, 0, 1.05], [0, -1, 0, -1.05]];
      for (const [dc, dr, ox, oz] of edges) {
        if (present.has(keyOf(c + dc, r + dr))) continue;
        const wall = new THREE.Mesh(
          new THREE.BoxGeometry(dc === 0 ? 2.0 : 0.22, 1.45, dr === 0 ? 2.0 : 0.22),
          new THREE.MeshStandardMaterial({ color: 0x241c16, roughness: 0.88 }),
        );
        wall.position.set(pos.x + ox, 0.95, pos.z + oz);
        wall.castShadow = true;
        track(wall);
        const cap = new THREE.Mesh(
          new THREE.BoxGeometry(dc === 0 ? 2.1 : 0.3, 0.16, dr === 0 ? 2.1 : 0.3),
          new THREE.MeshStandardMaterial({ color: 0x3a2e24, roughness: 0.8 }),
        );
        cap.position.set(pos.x + ox, 1.7, pos.z + oz);
        track(cap);
      }
    }
    const spots = room.heroes;
    for (const hero of heroes()) {
      const spot = spots[hero.id];
      hero.x = spot[0];
      hero.y = spot[1];
      hero.shield = 0;
      const mesh = makeHeroMesh(hero);
      const pos = worldOf(hero.x, hero.y);
      mesh.position.set(pos.x, hero.alive ? pos.y : 0.3, pos.z);
      if (!hero.alive) mesh.rotation.z = 1.2;
      track(mesh);
      pickList.push(mesh);
    }
    monsters = room.monsters.map((def, index) => {
      const mon = {
        id: `mon-${roomIndex}-${index}`,
        name: def.name,
        kind: def.kind,
        hp: def.hp,
        maxHp: def.hp,
        atk: def.atk,
        move: def.move,
        range: def.range,
        x: def.x,
        y: def.r,
        alive: true,
        shield: 0,
        side: "monster",
      };
      const mesh = makeMonsterMesh(mon);
      const pos = worldOf(mon.x, mon.y);
      mesh.position.set(pos.x, pos.y, pos.z);
      track(mesh);
      pickList.push(mesh);
      return mon;
    });
    $("hudRoom").textContent = room.name;
  }

  function floatText(pos, text, color) {
    const stamp = document.createElement("canvas");
    stamp.width = 160;
    stamp.height = 64;
    const ctx = stamp.getContext("2d");
    ctx.font = "bold 40px sans-serif";
    ctx.fillStyle = color;
    ctx.textAlign = "center";
    ctx.fillText(text, 80, 46);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(stamp), transparent: true }));
    sprite.position.set(pos.x, 1.5, pos.z);
    sprite.scale.set(0.9, 0.4, 1);
    board.scene.add(sprite);
    void tweenTo(sprite.position, { y: 2.3 }, 0.6).then(() => {
      board.scene.remove(sprite);
      sprite.material.map.dispose();
      sprite.material.dispose();
    });
  }
  async function layDown(unit) {
    if (!unit.mesh) return;
    unit.moving = true;
    await tweenTo(unit.mesh.rotation, { z: 1.15 }, 0.25);
    await tweenTo(unit.mesh.position, { y: 0.32 }, 0.2);
    unit.moving = false;
  }
  async function standUp(unit) {
    if (!unit.mesh) return;
    unit.moving = true;
    unit.mesh.rotation.z = 0;
    await tweenTo(unit.mesh.position, worldOf(unit.x, unit.y), 0.25);
    unit.moving = false;
  }
  async function sink(unit) {
    if (!unit.mesh) return;
    unit.moving = true;
    await tweenTo(unit.mesh.rotation, { x: 1.2 }, 0.25);
    await tweenTo(unit.mesh.position, { y: 0.15 }, 0.3);
    unit.moving = false;
  }
  async function walkTo(unit, dest) {
    const steps = pathTo(unit, dest);
    unit.moving = true;
    for (const step of steps) {
      unit.x = step.c;
      unit.y = step.r;
      await tweenTo(unit.mesh.position, worldOf(step.c, step.r), 0.16);
      if (over) break;
    }
    unit.moving = false;
  }

  function actionText(action, slot) {
    if (!action) return "";
    if (action.t === "attack") return `${slot} Strike ${action.dmg} · range ${action.range}`;
    if (action.t === "move") return `${slot} Move ${action.n}`;
    if (action.t === "shield") return `${slot} Shield ${action.n} (${action.who})`;
    if (action.t === "heal") return `${slot} Heal ${action.n} (${action.who})`;
    return slot;
  }
  function actionValue(unit, action) {
    if (!action) return 0;
    if (action.t === "attack") {
      const foes = livingMonsters().filter((mon) => tileDist(unit, mon) <= action.range + 2);
      if (!foes.length) return 0.3;
      return 2 + Math.max(...foes.map((mon) => Math.min(action.dmg, mon.hp)));
    }
    if (action.t === "move") return 1.3;
    if (action.t === "shield") {
      const target = action.who === "ally" ? other(unit) : unit;
      return target && target.hp <= 6 ? 4 : 1.4;
    }
    if (action.t === "heal") {
      const target = action.who === "ally" ? other(unit) : unit;
      if (!target) return 0;
      if (!target.alive) return 8;
      return target.hp <= target.max - 2 ? 3 : 0.4;
    }
    return 0;
  }
  function aiPick() {
    const cards = ally.hand;
    const foe = closestMonster(ally);
    const dist = foe ? tileDist(ally, foe) : 99;
    let best = null;
    let bestScore = -999;
    for (let i = 0; i < cards.length; i += 1) {
      for (let j = 0; j < cards.length; j += 1) {
        if (i === j) continue;
        const top = cards[i].top;
        const bot = cards[j].bot;
        let score = actionValue(ally, top) + actionValue(ally, bot) * 0.85 + (50 - cards[i].init) * 0.02;
        if (top.t === "attack" && dist > top.range) {
          score += bot.t === "move" ? 5 + Math.min(bot.n, 4) : -5;
        }
        if (bot.t === "attack" && dist > bot.range && top.t !== "move") score -= 4;
        if (score > bestScore) {
          bestScore = score;
          best = { topCard: cards[i], botCard: cards[j] };
        }
      }
    }
    if (!best) return null;
    ally.hand = ally.hand.filter((card) => card !== best.topCard && card !== best.botCard);
    ally.discard.push(best.topCard, best.botCard);
    return {
      init: best.topCard.init,
      top: best.topCard.top,
      bot: best.botCard.bot,
      label: `${best.topCard.name} / ${best.botCard.name}`,
    };
  }

  async function strike(attacker, target, dmg) {
    const my = runId;
    if (!attacker.mesh || !target.alive) return;
    const from = worldOf(attacker.x, attacker.y);
    const to = worldOf(target.x, target.y);
    attacker.moving = true;
    await tweenTo(attacker.mesh.position, {
      x: from.x + (to.x - from.x) * 0.35,
      y: from.y,
      z: from.z + (to.z - from.z) * 0.35,
    }, 0.1);
    await tweenTo(attacker.mesh.position, from, 0.12);
    attacker.moving = false;
    if (runId !== my) return;
    const absorbed = Math.min(target.shield || 0, dmg);
    target.shield = (target.shield || 0) - absorbed;
    const dealt = dmg - absorbed;
    target.hp -= dealt;
    floatText(to, dealt > 0 ? `-${dealt}` : "block", dealt > 0 ? "#ffb15a" : "#b9dcff");
    if (target.body) {
      const prev = target.body.material.emissive.getHex();
      target.body.material.emissive.setHex(0xff3311);
      await wait(100);
      if (target.body) target.body.material.emissive.setHex(prev);
    }
    if (target.hp <= 0) {
      target.hp = 0;
      target.alive = false;
      target.shield = 0;
      if (target.side === "monster") {
        score += target.maxHp * 30;
        log(`${target.name} falls.`);
        await sink(target);
        if (!livingMonsters().length) onRoomClear();
      } else {
        log(`${target.name} falls.`);
        await layDown(target);
      }
    } else {
      log(`${attacker.name} hits ${target.name} for ${dealt}${absorbed ? ` (${absorbed} blocked)` : ""}.`);
    }
    refresh();
  }

  function onRoomClear() {
    if (cleared || over) return;
    cleared = true;
    score += 200;
    cancelPick();
    busy = false;
    if (roomIndex >= ROOMS.length - 1) {
      void endGame(true, "The Heart Vault is silent. The march succeeds.");
      return;
    }
    phase = "cleared";
    $("resultTitle").textContent = `${ROOMS[roomIndex].name} is clear`;
    $("resultSub").textContent = "Heal 3 and take your cards back. The next door is open.";
    $("nextBtn").hidden = false;
    $("againBtn").textContent = "Abandon march";
    show("result");
    chime(700);
    refresh();
  }

  async function resolveAction(unit, action, my) {
    if (!unit.alive || !action || over || cleared || runId !== my) return;
    if (action.t === "move") {
      if (unit.control === "human") {
        const spots = reachable(unit, action.n);
        if (!spots.length) {
          log(`${unit.name} has nowhere to step.`);
          return;
        }
        statusEl.textContent = `Move up to ${action.n}. Tap a lit tile, or Stay.`;
        const dest = await pickTile(spots);
        if (runId !== my || over || cleared) return;
        if (!dest) {
          log(`${unit.name} holds position.`);
          return;
        }
        await walkTo(unit, dest);
        log(`${unit.name} steps forward.`);
      } else {
        await aiSteps(unit, action.n);
      }
    } else if (action.t === "attack") {
      let foes = livingMonsters().filter((mon) => tileDist(unit, mon) <= action.range);
      if (unit.side === "monster") foes = livingHeroes().filter((hero) => tileDist(unit, hero) <= action.range);
      if (!foes.length) {
        log(`${unit.name} finds no target in range.`);
        return;
      }
      let target = foes.slice().sort((a, b) => a.hp - b.hp)[0];
      if (unit.control === "human" && foes.length > 1) {
        statusEl.textContent = "Tap a highlighted foe.";
        const choice = await pickUnit(foes);
        if (runId !== my || over || cleared) return;
        target = choice || target;
      }
      await strike(unit, target, action.dmg);
    } else if (action.t === "shield") {
      const target = action.who === "ally" ? other(unit) : unit;
      if (!target) return;
      target.shield = (target.shield || 0) + action.n;
      log(`${unit.name} shields ${target.name} (+${action.n}).`);
      if (target.body) target.body.material.emissive.setHex(0x335577);
      await wait(160);
    } else if (action.t === "heal") {
      const target = action.who === "ally" ? other(unit) : unit;
      if (!target) return;
      const before = target.hp;
      target.hp = Math.min(target.max, target.hp + action.n);
      const gained = target.hp - before;
      if (target.hp > 0 && !target.alive) {
        target.alive = true;
        await standUp(target);
      }
      log(`${unit.name} heals ${target.name} for ${gained}.`);
      if (target.body) target.body.material.emissive.setHex(0x1d5a32);
      await wait(160);
    }
    refresh();
  }

  async function aiSteps(unit, steps) {
    for (let i = 0; i < steps; i += 1) {
      const target = closestMonster(unit);
      if (!target || tileDist(unit, target) <= unit.rangePref) break;
      const spots = reachable(unit, 1);
      if (!spots.length) break;
      spots.sort((a, b) => tileDist({ x: a.c, y: a.r }, target) - tileDist({ x: b.c, y: b.r }, target));
      await walkTo(unit, spots[0]);
    }
  }
  async function monsterAct(mon) {
    if (!mon.alive || over || cleared) return;
    let foe = livingHeroes().filter((hero) => tileDist(mon, hero) <= mon.range).sort((a, b) => a.hp - b.hp)[0];
    if (!foe) {
      for (let step = 0; step < mon.move; step += 1) {
        const target = closestHero(mon);
        if (!target || tileDist(mon, target) <= mon.range) break;
        const spots = reachable(mon, 1);
        if (!spots.length) break;
        spots.sort((a, b) => tileDist({ x: a.c, y: a.r }, target) - tileDist({ x: b.c, y: b.r }, target));
        await walkTo(mon, spots[0]);
      }
      foe = livingHeroes().filter((hero) => tileDist(mon, hero) <= mon.range).sort((a, b) => a.hp - b.hp)[0];
    }
    if (foe) await strike(mon, foe, mon.atk);
  }

  function pickTile(list) {
    return new Promise((resolve) => {
      pending = { kind: "tile", list, resolve };
      refresh();
    });
  }
  function pickUnit(list) {
    return new Promise((resolve) => {
      pending = { kind: "unit", list, resolve };
      refresh();
    });
  }

  async function resolveRound(playerPlan, aiPlan) {
    const my = runId;
    phase = "resolve";
    busy = true;
    pending = null;
    refresh();
    const order = [];
    if (playerPlan && human.alive) order.push({ unit: human, ...playerPlan });
    if (aiPlan && ally.alive) order.push({ unit: ally, ...aiPlan });
    order.sort((a, b) => a.init - b.init || (a.unit.control === "human" ? -1 : 1));
    $("aiPlay").textContent = aiPlan ? `Cinderwick: ${aiPlan.label} (init ${aiPlan.init})` : "Cinderwick is down.";
    for (const turn of order) {
      if (runId !== my || over || cleared || !turn.unit.alive) continue;
      const strike = [turn.bot, turn.top].find((action) => action && action.t === "attack");
      if (strike) turn.unit.rangePref = strike.range;
      statusEl.textContent = `${turn.unit.name} acts (init ${turn.init}).`;
      log(`${turn.unit.name} — ${turn.label}.`);
      await resolveAction(turn.unit, turn.bot, my);
      if (runId !== my || over || cleared) return;
      if (!turn.unit.alive) continue;
      await resolveAction(turn.unit, turn.top, my);
      if (runId !== my || over || cleared) return;
    }
    for (const mon of monsters) {
      if (runId !== my || over || cleared) return;
      if (!mon.alive) continue;
      statusEl.textContent = `${mon.name} advances.`;
      await monsterAct(mon);
      if (!livingHeroes().length && !over) {
        await endGame(false, "Both heroes fall. The crypt keeps them.");
        return;
      }
    }
    if (runId !== my || over || cleared) return;
    human.shield = 0;
    ally.shield = 0;
    if (human.body) human.body.material.emissive.setHex(0x000000);
    if (ally.body) ally.body.material.emissive.setHex(0x000000);
    busy = false;
    beginSelect();
  }

  function shortRest(unit) {
    if (unit.hand.length >= 2) return;
    unit.hand = shuffle(unit.hand.concat(unit.discard));
    unit.discard = [];
    unit.hp -= 1;
    log(`${unit.name} short-rests and loses 1 HP.`);
    if (unit.hp <= 0) {
      unit.hp = 0;
      unit.alive = false;
      void layDown(unit);
    }
  }
  function beginSelect() {
    if (over || cleared) return;
    shortRest(human);
    shortRest(ally);
    if (!livingHeroes().length) {
      void endGame(false, "Both heroes fall on a short rest.");
      return;
    }
    picked = [];
    if (!human.alive) {
      phase = "resolve";
      statusEl.textContent = "You are down. Cinderwick carries the round.";
      refresh();
      void resolveRound(null, aiPick());
      return;
    }
    phase = "select";
    busy = false;
    statusEl.textContent = "Pick two cards. The bottom action goes first, then the top.";
    chime(480);
    refresh();
  }

  function refresh() {
    const room = ROOMS[roomIndex];
    $("hudRoom").textContent = room ? room.name : "Crypt";
    if (human) {
      const down = human.alive ? "" : " down";
      $("hudYou").textContent = `Marrowblade ${human.hp}/${human.max}${human.shield ? ` +${human.shield}` : ""}${down}`;
    }
    if (ally) {
      const down = ally.alive ? "" : " down";
      $("hudAlly").textContent = `Cinderwick ${ally.hp}/${ally.max}${ally.shield ? ` +${ally.shield}` : ""}${down}`;
    }
    $("hudFoes").textContent = `Foes ${livingMonsters().length}`;
    $("marchBtn").disabled = phase !== "select" || picked.length !== 2 || busy || over;
    $("clearBtn").disabled = phase !== "select" || !picked.length;
    $("stayBtn").hidden = !(pending && pending.kind === "tile");
    handEl.innerHTML = "";
    if (human) {
      human.hand.forEach((card, index) => {
        const order = picked.indexOf(card.id);
        const button = document.createElement("button");
        button.type = "button";
        button.className = `card${order === 0 ? " first" : ""}${order === 1 ? " second" : ""}`;
        button.dataset.id = card.id;
        button.disabled = phase !== "select";
        const badge = order === 0 ? "TOP CARD\n" : order === 1 ? "BOTTOM CARD\n" : "";
        button.textContent = `${index + 1}. ${badge}${card.name}  ${card.init}\n${actionText(card.top, "Top")}\n${actionText(card.bot, "Bot")}`;
        handEl.appendChild(button);
      });
    }
    for (const tile of tiles) {
      const hot = pending && pending.kind === "tile" && pending.list.some((spot) => spot.c === tile.c && spot.r === tile.r);
      tile.mesh.material.emissive.setHex(hot ? 0xaa6a22 : 0x000000);
    }
    for (const mon of monsters) {
      if (!mon.body) continue;
      const hot = pending && pending.kind === "unit" && mon.alive && pending.list.some((unit) => unit.id === mon.id);
      if (hot) mon.body.material.emissive.setHex(0xff6622);
      else if (mon.kind === "warden" && mon.alive) mon.body.material.emissive.setHex(0x4a1010);
      else if (mon.alive) mon.body.material.emissive.setHex(0x000000);
    }
  }

  function healBetween() {
    for (const hero of heroes()) {
      hero.hand = shuffle(hero.hand.concat(hero.discard));
      hero.discard = [];
      hero.hp = Math.min(hero.max, hero.hp + 3);
      hero.shield = 0;
      if (hero.hp > 0) hero.alive = true;
    }
    score += 150;
    cleared = false;
  }

  function newGame() {
    runId += 1;
    cancelPick();
    clearJobs();
    over = false;
    cleared = false;
    busy = false;
    held = false;
    fx.reported = false;
    score = 0;
    roomIndex = 0;
    picked = [];
    human = {
      id: "marrow", name: "Marrowblade", side: "hero", control: "human",
      max: 12, hp: 12, alive: true, shield: 0, rangePref: 1, color: 0xe8d5a3,
      hand: marrowDeck(), discard: [], x: 0, y: 0,
    };
    ally = {
      id: "cinder", name: "Cinderwick", side: "hero", control: "ai",
      max: 9, hp: 9, alive: true, shield: 0, rangePref: 3, color: 0xff7a3c,
      hand: cinderDeck(), discard: [], x: 0, y: 0,
    };
    logLines.length = 0;
    $("aiPlay").textContent = "";
    $("againBtn").textContent = "New march";
    $("nextBtn").hidden = true;
    buildRoom();
    log("The ossuary gate groans. Two cards, then steel.");
    beginSelect();
  }

  async function endGame(win, message) {
    if (over) return;
    over = true;
    phase = "over";
    busy = false;
    cancelPick();
    const total = score + livingHeroes().reduce((sum, hero) => sum + hero.hp * 20, 0) + (win ? 600 : 0);
    $("resultTitle").textContent = win ? "The vault falls" : "The march ends";
    $("resultSub").textContent = `${message} Score ${total}.`;
    $("nextBtn").hidden = true;
    $("againBtn").textContent = "New march";
    show("result");
    statusEl.textContent = message;
    chime(win ? 880 : 120);
    refresh();
    if (!fx.reported && fx.arcade) {
      fx.reported = true;
      try { await fx.arcade.submitScore(total); } catch (err) { /* preview */ }
    }
  }

  function openPause() {
    if (over || phase === "menu") return;
    held = true;
    show("pause");
  }
  function resume() {
    held = false;
    fx.paused = false;
    if (!over && phase !== "menu") hideOverlay();
  }

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  function pickHit(event) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    ndc.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ndc, board.camera);
    const hits = raycaster.intersectObjects(pickList, true);
    for (const hit of hits) {
      let node = hit.object;
      while (node) {
        if (node.userData && node.userData.kind) return node.userData;
        node = node.parent;
      }
    }
    return null;
  }
  canvas.addEventListener("pointerup", (event) => {
    if (event.button !== 0 || !pending) return;
    const hit = pickHit(event);
    if (!hit) return;
    if (pending.kind === "tile" && hit.kind === "tile") {
      const spot = pending.list.find((item) => item.c === hit.c && item.r === hit.r);
      if (!spot) return;
      const current = pending;
      pending = null;
      current.resolve(spot);
    } else if (pending.kind === "unit" && hit.kind === "unit") {
      const unit = pending.list.find((item) => item.id === hit.id);
      if (!unit) return;
      const current = pending;
      pending = null;
      current.resolve(unit);
    }
  });
  canvas.addEventListener("pointermove", (event) => {
    canvas.style.cursor = pickHit(event) ? "pointer" : "default";
  });

  handEl.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-id]");
    if (!button || phase !== "select" || busy || over) return;
    const id = button.dataset.id;
    const index = picked.indexOf(id);
    if (index >= 0) picked.splice(index, 1);
    else if (picked.length < 2) picked.push(id);
    refresh();
    statusEl.textContent = picked.length === 0
      ? "Pick the TOP card first. It plays after the bottom action."
      : picked.length === 1 ? "Now pick the BOTTOM card. It plays first." : "March when ready.";
  });
  $("marchBtn").addEventListener("click", () => {
    if (phase !== "select" || picked.length !== 2 || busy || over) return;
    const [topId, botId] = picked;
    const topCard = human.hand.find((card) => card.id === topId);
    const botCard = human.hand.find((card) => card.id === botId);
    if (!topCard || !botCard) return;
    human.hand = human.hand.filter((card) => card !== topCard && card !== botCard);
    human.discard.push(topCard, botCard);
    picked = [];
    const plan = {
      init: topCard.init,
      top: topCard.top,
      bot: botCard.bot,
      label: `${topCard.name} / ${botCard.name}`,
    };
    void resolveRound(plan, ally.alive ? aiPick() : null);
  });
  $("clearBtn").addEventListener("click", () => {
    if (phase !== "select") return;
    picked = [];
    refresh();
  });
  $("stayBtn").addEventListener("click", () => {
    if (!pending || pending.kind !== "tile") return;
    const current = pending;
    pending = null;
    current.resolve(null);
  });
  $("menuBtn").addEventListener("click", openPause);
  $("playBtn").addEventListener("click", () => { hideOverlay(); newGame(); });
  $("howBtn").addEventListener("click", () => { howFrom = "menu"; show("how"); });
  $("pauseHowBtn").addEventListener("click", () => { howFrom = "pause"; show("how"); });
  $("howBackBtn").addEventListener("click", () => show(howFrom === "pause" ? "pause" : "menu"));
  $("resumeBtn").addEventListener("click", resume);
  $("restartBtn").addEventListener("click", () => { hideOverlay(); newGame(); });
  $("restartLiveBtn")?.addEventListener("click", () => { hideOverlay(); newGame(); });
  $("againBtn").addEventListener("click", () => { hideOverlay(); newGame(); });
  $("nextBtn").addEventListener("click", () => {
    if (phase !== "cleared" || over) return;
    roomIndex += 1;
    healBetween();
    buildRoom();
    hideOverlay();
    log(`${ROOMS[roomIndex].name}. The party steadies.`);
    beginSelect();
  });
  function exitGame() {
    if (fx.arcade) fx.arcade.exit();
    else statusEl.textContent = "Exit is available inside ArcadeHub.";
  }
  $("exitBtn").addEventListener("click", exitGame);
  $("pauseExitBtn").addEventListener("click", exitGame);
  $("resultExitBtn").addEventListener("click", exitGame);
  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      if (overlay.hidden) openPause();
      else if (!screens.pause.hidden) resume();
      return;
    }
    if ((event.key === "s" || event.key === "S") && pending && pending.kind === "tile") {
      $("stayBtn").click();
      return;
    }
    if (phase !== "select" || busy) return;
    if (event.key >= "1" && event.key <= "8") {
      const button = handEl.querySelectorAll("button")[Number(event.key) - 1];
      if (button) button.click();
    }
    if (event.key === "Enter") {
      event.preventDefault();
      $("marchBtn").click();
    }
  });

  const torch = new THREE.PointLight(0xff8844, 1.15, 16);
  torch.position.set(0, 3.4, 0.5);
  board.scene.add(torch);
  fx.torch = torch;
  roomIndex = 0;
  buildRoom();
  refresh();
  statusEl.textContent = "The lantern is lit. March when ready.";
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    fx.time += dt;
    stepJobs(dt);
    if (fx.torch) fx.torch.intensity = 0.95 + Math.sin(fx.time * 11) * (fx.motion ? 0.18 : 0);
    for (const unit of heroes()) {
      if (!unit || !unit.mesh || unit.moving || !unit.alive) continue;
      const base = worldOf(unit.x, unit.y);
      unit.mesh.position.y = base.y + Math.sin(fx.time * 2.4 + unit.x) * (fx.motion ? 0.04 : 0);
    }
    board.render(dt);
    requestAnimationFrame(frame);
  }
  window.addEventListener("resize", () => board.resize());
  setTimeout(() => board.resize(), 0);
  requestAnimationFrame(frame);
})();

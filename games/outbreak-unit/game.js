/* Outbreak Unit — original co-op city response. Field Medic + two AI allies. */
(function () {
  const statusEl = document.getElementById("status");
  if (!window.ArcadeBoard3D || !window.THREE) {
    statusEl.textContent = "3D board failed to load.";
    return;
  }

  const STRAINS = [
    { id: "rust", name: "Rust", seal: "■", color: 0xc44832 },
    { id: "tide", name: "Tide", seal: "●", color: 0x1aa39a },
    { id: "violet", name: "Violet", seal: "▲", color: 0x7a52e8 },
  ];
  const STRAIN = Object.fromEntries(STRAINS.map((s) => [s.id, s]));
  const CITY_DEFS = [
    { id: "harbor", name: "Harbor", strain: "rust", x: -5.2, z: 2.2 },
    { id: "kiln", name: "Kiln", strain: "rust", x: -6.5, z: -0.9 },
    { id: "cinder", name: "Cinder", strain: "rust", x: -2.7, z: 0.15 },
    { id: "brine", name: "Brine", strain: "tide", x: 0.35, z: 3.15 },
    { id: "kelp", name: "Kelp", strain: "tide", x: 2.25, z: 0.95 },
    { id: "salt", name: "Salt", strain: "tide", x: 5.15, z: 2.55 },
    { id: "moth", name: "Moth", strain: "violet", x: -1.55, z: -3.05 },
    { id: "veil", name: "Veil", strain: "violet", x: 1.85, z: -2.25 },
    { id: "orchard", name: "Orchard", strain: "violet", x: 4.85, z: -1.15 },
  ];
  const LINKS = [
    ["harbor", "kiln"], ["harbor", "cinder"], ["harbor", "brine"],
    ["kiln", "cinder"], ["kiln", "moth"],
    ["cinder", "moth"], ["cinder", "veil"], ["cinder", "kelp"],
    ["brine", "kelp"], ["brine", "salt"],
    ["kelp", "salt"], ["kelp", "veil"], ["kelp", "orchard"],
    ["veil", "orchard"], ["veil", "moth"], ["moth", "orchard"], ["salt", "orchard"],
  ];
  const MAX_OUTBREAKS = 6;
  const SUPPLY0 = 8;

  const canvas = document.getElementById("board");
  const board = ArcadeBoard3D.createTableScene(canvas, {
    bg: 0x0c1424,
    tableColor: 0x1a2433,
    tableSize: 22,
    camDist: 13.5,
    camHeight: 11.8,
    fov: 44,
    minRadius: 6,
    maxRadius: 32,
  });
  const THREE = board.THREE;
  board.table.material.color.set(0x1e3a4a);
  board.table.material.roughness = 0.78;
  board.key.intensity = 1.4;
  board.hemi.intensity = 1.05;
  if (board.scene.fog) {
    board.scene.fog.near = 22;
    board.scene.fog.far = 48;
  }

  const $ = (id) => document.getElementById(id);
  const logEl = $("log");
  const handEl = $("hand");
  const allyEl = $("allyHands");
  const overlay = $("overlay");
  const screens = {
    menu: $("screenMenu"),
    how: $("screenHow"),
    pause: $("screenPause"),
    result: $("screenResult"),
  };

  const fx = { motion: true, paused: false, arcade: null, reported: false, time: 0 };
  const jobs = [];
  let held = false;
  let runId = 0;
  let phase = "menu";
  let busy = false;
  let over = false;
  let round = 1;
  let actionsLeft = 4;
  let outbreaks = 0;
  let selectedUid = null;
  let arm = null;
  let howFrom = "menu";
  const cured = { rust: false, tide: false, violet: false };
  const supply = { rust: SUPPLY0, tide: SUPPLY0, violet: SUPPLY0 };
  let failStrain = null;
  let playerDeck = [];
  let infectDeck = [];
  let infectDiscard = [];
  const logLines = [];
  const cities = [];
  const cityMap = new Map();
  const adjMap = new Map();
  const pickList = [];
  const units = [
    { id: "medic", name: "Field Medic", ai: false, color: 0xffd15c, home: "harbor", city: "harbor", hand: [], offset: [-0.34, 0.05] },
    { id: "scout", name: "Route Scout", ai: true, color: 0x5dffa0, home: "brine", city: "brine", hand: [], offset: [0.34, 0.05] },
    { id: "clerk", name: "Lab Clerk", ai: true, color: 0x7ec8ff, home: "moth", city: "moth", hand: [], offset: [0.02, 0.36] },
  ];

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
      try { client.setStatus("Outbreak Unit — Grayharbor"); } catch (err) { /* preview */ }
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
    return new Promise((resolve) => {
      jobs.push({ obj, from, goal, ms, t: 0, resolve });
    });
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
  function wait(ms) {
    return new Promise((resolve) => setTimeout(resolve, fx.motion ? ms : 0));
  }
  async function gate(my) {
    while ((held || fx.paused) && runId === my && !over) await wait(80);
    return runId === my && !over;
  }
  function chime(freq) {
    try {
      const ctx = fx.audio || new AudioContext();
      fx.audio = ctx;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = freq;
      osc.type = "sine";
      gain.gain.value = 0.04;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.18);
      osc.stop(ctx.currentTime + 0.2);
    } catch (err) { /* audio optional */ }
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
  function cityById(id) { return cityMap.get(id); }
  function adj(id) { return adjMap.get(id) || []; }
  function medic() { return units[0]; }
  function strainCount(unit, strain) { return unit.hand.filter((card) => card.strain === strain).length; }
  function cureNeed(unit) { return unit.id === "clerk" ? 3 : 4; }
  function pullCard(unit, uid) {
    const index = unit.hand.findIndex((card) => card.uid === uid);
    if (index < 0) return null;
    return unit.hand.splice(index, 1)[0];
  }
  function discardStrain(unit, strain, count) {
    let left = count;
    unit.hand = unit.hand.filter((card) => {
      if (left > 0 && card.strain === strain) {
        left -= 1;
        return false;
      }
      return true;
    });
  }
  function pawnTarget(unit) {
    const city = cityById(unit.city);
    return { x: city.x + unit.offset[0], y: 0.58, z: city.z + unit.offset[1] };
  }
  function show(name) {
    overlay.hidden = false;
    for (const key of Object.keys(screens)) screens[key].hidden = key !== name;
  }
  function hideOverlay() { overlay.hidden = true; }

  function makeLabel(text) {
    const stamp = document.createElement("canvas");
    stamp.width = 256;
    stamp.height = 64;
    const ctx = stamp.getContext("2d");
    ctx.fillStyle = "rgba(8,12,20,0.78)";
    ctx.fillRect(0, 0, 256, 64);
    ctx.fillStyle = "#f4efe4";
    ctx.font = "bold 34px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 128, 32);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(stamp), transparent: true, depthTest: false }));
    sprite.scale.set(2.6, 0.65, 1);
    return sprite;
  }
  function sealMesh(strain) {
    const color = STRAIN[strain].color;
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.4, emissive: color, emissiveIntensity: 0.35 });
    let mesh;
    if (strain === "tide") mesh = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 12), mat);
    else if (strain === "violet") mesh = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.36, 4), mat);
    else mesh = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.26, 0.26), mat);
    mesh.castShadow = true;
    return mesh;
  }

  function buildScene() {
    for (const def of CITY_DEFS) adjMap.set(def.id, []);
    for (const [a, b] of LINKS) {
      adjMap.get(a).push(b);
      adjMap.get(b).push(a);
      const ca = CITY_DEFS.find((c) => c.id === a);
      const cb = CITY_DEFS.find((c) => c.id === b);
      const dx = cb.x - ca.x;
      const dz = cb.z - ca.z;
      const len = Math.hypot(dx, dz);
      const road = new THREE.Mesh(
        new THREE.BoxGeometry(len, 0.07, 0.18),
        new THREE.MeshStandardMaterial({ color: 0xb8c8dc, roughness: 0.4, metalness: 0.25 }),
      );
      road.position.set((ca.x + cb.x) / 2, 0.14, (ca.z + cb.z) / 2);
      road.rotation.y = Math.atan2(-dz, dx);
      road.receiveShadow = true;
      board.scene.add(road);
    }
    for (const def of CITY_DEFS) {
      const city = { ...def, cubes: 0, lab: false, cubeMeshes: [], base: null, beacon: null };
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(0.78, 0.86, 0.36, 6),
        new THREE.MeshStandardMaterial({ color: STRAIN[def.strain].color, roughness: 0.55 }),
      );
      base.position.set(def.x, 0.28, def.z);
      base.castShadow = true;
      base.receiveShadow = true;
      board.scene.add(base);
      const tower = new THREE.Mesh(
        new THREE.BoxGeometry(0.48, 0.62, 0.48),
        new THREE.MeshStandardMaterial({ color: 0xe8e2d6, roughness: 0.65 }),
      );
      tower.position.set(def.x, 0.72, def.z);
      tower.castShadow = true;
      board.scene.add(tower);
      const seal = sealMesh(def.strain);
      seal.position.set(def.x - 0.36, 0.7, def.z - 0.36);
      board.scene.add(seal);
      const label = makeLabel(`${def.name} ${STRAIN[def.strain].seal}`);
      label.position.set(def.x, 1.85, def.z);
      board.scene.add(label);
      const beacon = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, 0.08, 0.7, 8),
        new THREE.MeshStandardMaterial({ color: 0xffe14d, emissive: 0xffe14d, emissiveIntensity: 0.55 }),
      );
      beacon.position.set(def.x + 0.28, 0.85, def.z - 0.1);
      beacon.visible = false;
      board.scene.add(beacon);
      const hit = new THREE.Mesh(
        new THREE.CylinderGeometry(0.72, 0.72, 1.3, 10),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0 }),
      );
      hit.position.set(def.x, 0.7, def.z);
      hit.userData.cityId = def.id;
      board.scene.add(hit);
      pickList.push(hit);
      for (let i = 0; i < 3; i += 1) {
        const cube = new THREE.Mesh(
          new THREE.BoxGeometry(0.3, 0.3, 0.3),
          new THREE.MeshStandardMaterial({ color: STRAIN[def.strain].color, roughness: 0.35, emissive: STRAIN[def.strain].color, emissiveIntensity: 0.28 }),
        );
        cube.castShadow = true;
        cube.visible = false;
        board.scene.add(cube);
        city.cubeMeshes.push(cube);
      }
      city.base = base;
      city.beacon = beacon;
      cities.push(city);
      cityMap.set(city.id, city);
    }
    for (const unit of units) {
      const group = new THREE.Group();
      const bodyGeo = THREE.CapsuleGeometry
        ? new THREE.CapsuleGeometry(0.14, 0.28, 4, 8)
        : new THREE.CylinderGeometry(0.14, 0.14, 0.46, 10);
      const body = new THREE.Mesh(
        bodyGeo,
        new THREE.MeshStandardMaterial({ color: unit.color, roughness: 0.4 }),
      );
      body.castShadow = true;
      group.add(body);
      const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.12, 12, 10),
        new THREE.MeshStandardMaterial({ color: 0xf2d2b6, roughness: 0.55 }),
      );
      head.position.y = 0.32;
      group.add(head);
      group.userData.unitId = unit.id;
      board.scene.add(group);
      pickList.push(group);
      unit.mesh = group;
      unit.moving = false;
    }
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.26, 0.36, 24),
      new THREE.MeshBasicMaterial({ color: 0xffe14d, side: THREE.DoubleSide }),
    );
    ring.rotation.x = -Math.PI / 2;
    board.scene.add(ring);
    fx.ring = ring;
  }

  function syncCubes(city, popIndex) {
    for (let i = 0; i < 3; i += 1) {
      const cube = city.cubeMeshes[i];
      const x = city.x + (i - 1) * 0.26;
      const y = 0.86;
      const z = city.z + 0.5;
      if (i < city.cubes) {
        cube.visible = true;
        if (i === popIndex) {
          cube.position.set(x, y + 1.5, z);
          const token = runId;
          void tweenTo(cube.position, { x, y, z }, 0.35).then(() => {
            if (runId !== token) cube.visible = i < city.cubes;
          });
        } else {
          cube.position.set(x, y, z);
        }
      } else {
        cube.visible = false;
      }
    }
    city.beacon.visible = city.lab;
  }
  function snapUnit(unit, cityId) {
    unit.city = cityId;
    const target = pawnTarget(unit);
    unit.mesh.position.set(target.x, target.y, target.z);
    unit.moving = false;
  }
  async function moveUnit(unit, cityId) {
    unit.city = cityId;
    unit.moving = true;
    await tweenTo(unit.mesh.position, pawnTarget(unit), 0.36);
    unit.moving = false;
  }
  async function hop(unit) {
    unit.moving = true;
    const y = 0.58;
    await tweenTo(unit.mesh.position, { y: y + 0.28 }, 0.12);
    await tweenTo(unit.mesh.position, { y }, 0.12);
    unit.moving = false;
  }
  function addCube(id) {
    const city = cityById(id);
    if (cured[city.strain]) return "cured";
    if (city.cubes >= 3) return "full";
    if (supply[city.strain] <= 0) {
      failStrain = city.strain;
      return "empty";
    }
    supply[city.strain] -= 1;
    city.cubes += 1;
    syncCubes(city, city.cubes - 1);
    return "ok";
  }
  async function pulseCity(city) {
    city.base.scale.set(1.16, 1.16, 1.16);
    await wait(160);
    city.base.scale.set(1, 1, 1);
  }
  async function spreadTo(id, chain) {
    if (chain.has(id)) return "ok";
    const city = cityById(id);
    if (cured[city.strain]) return "ok";
    if (city.cubes >= 3) {
      chain.add(id);
      outbreaks += 1;
      log(`Outbreak in ${city.name}.`);
      chime(180);
      await pulseCity(city);
      if (outbreaks >= MAX_OUTBREAKS) return "outbreaks";
      for (const next of adj(id)) {
        const result = await spreadTo(next, chain);
        if (result === "outbreaks" || result === "empty") return result;
      }
      return "ok";
    }
    const placed = addCube(id);
    if (placed === "empty") return "empty";
    if (placed === "ok") log(`${STRAIN[city.strain].name} spreads in ${city.name}.`);
    await wait(200);
    return "ok";
  }
  function drawInfect() {
    if (!infectDeck.length) infectDeck = shuffle(infectDiscard.splice(0));
    if (!infectDeck.length) return null;
    const id = infectDeck.pop();
    infectDiscard.push(id);
    return id;
  }
  function bfs(from, goal) {
    if (from === goal) return { next: from, dist: 0 };
    const prev = { [from]: null };
    const queue = [from];
    while (queue.length) {
      const cur = queue.shift();
      for (const next of adj(cur)) {
        if (next in prev) continue;
        prev[next] = cur;
        if (next === goal) {
          let step = next;
          let dist = 0;
          let walk = next;
          while (walk) {
            dist += 1;
            walk = prev[walk];
          }
          dist -= 1;
          while (prev[step] && prev[step] !== from) step = prev[step];
          return { next: step, dist };
        }
        queue.push(next);
      }
    }
    return { next: from, dist: 99 };
  }
  function nearestLab(from) {
    let best = null;
    let bestDist = 99;
    for (const city of cities) {
      if (!city.lab) continue;
      const found = bfs(from, city.id);
      if (found.dist < bestDist) {
        bestDist = found.dist;
        best = city.id;
      }
    }
    return best;
  }
  function hottest() {
    let best = null;
    let cubes = 0;
    for (const city of cities) {
      if (cured[city.strain]) continue;
      if (city.cubes > cubes) {
        cubes = city.cubes;
        best = city.id;
      }
    }
    return best;
  }
  function cureReady(unit) {
    let best = null;
    let count = 0;
    for (const strain of STRAINS) {
      if (cured[strain.id]) continue;
      const n = strainCount(unit, strain.id);
      if (n >= cureNeed(unit) && n > count) {
        best = strain.id;
        count = n;
      }
    }
    return best;
  }
  function almostStrain(unit) {
    const need = cureNeed(unit) - 1;
    for (const strain of STRAINS) {
      if (!cured[strain.id] && strainCount(unit, strain.id) === need) return strain.id;
    }
    return null;
  }
  function canSpend(unit, card) {
    if (cured[card.strain]) return true;
    const n = strainCount(unit, card.strain);
    const need = cureNeed(unit);
    if (n > need) return true;
    if (n >= need) return false;
    if (unit.id === "clerk" && n >= need - 1) return false;
    return true;
  }
  function labCount() { return cities.filter((city) => city.lab).length; }

  async function doMove(unit, cityId) {
    if (unit.city === cityId) return false;
    await moveUnit(unit, cityId);
    log(`${unit.name} moves to ${cityById(cityId).name}.`);
    return true;
  }
  async function doDirect(unit, card) {
    if (!card || card.city === unit.city) return false;
    pullCard(unit, card.uid);
    await moveUnit(unit, card.city);
    log(`${unit.name} flies to ${cityById(card.city).name}.`);
    return true;
  }
  async function doTreat(unit) {
    const city = cityById(unit.city);
    if (city.cubes <= 0 || cured[city.strain]) return false;
    const removed = unit.ai ? 1 : city.cubes;
    city.cubes -= removed;
    supply[city.strain] += removed;
    syncCubes(city, -1);
    log(`${unit.name} treats ${city.name} (${removed}).`);
    await hop(unit);
    return true;
  }
  async function doBuild(unit, card) {
    const city = cityById(unit.city);
    if (city.lab || !card || card.city !== unit.city) return false;
    pullCard(unit, card.uid);
    city.lab = true;
    city.beacon.visible = true;
    log(`${unit.name} raises a beacon in ${city.name}.`);
    await hop(unit);
    return true;
  }
  async function eradicate(strain) {
    const pending = [];
    const token = runId;
    for (const city of cities) {
      if (city.strain !== strain || city.cubes <= 0) continue;
      supply[strain] += city.cubes;
      const count = city.cubes;
      city.cubes = 0;
      for (let i = 0; i < count; i += 1) {
        const mesh = city.cubeMeshes[i];
        pending.push(tweenTo(mesh.position, { y: mesh.position.y + 1.4 }, 0.4).then(() => {
          if (runId === token) mesh.visible = false;
        }));
      }
    }
    await Promise.all(pending);
  }
  async function doCure(unit, strain) {
    const city = cityById(unit.city);
    if (!city.lab || cured[strain] || strainCount(unit, strain) < cureNeed(unit)) return false;
    discardStrain(unit, strain, cureNeed(unit));
    cured[strain] = true;
    log(`${unit.name} cures ${STRAIN[strain].name}.`);
    chime(880);
    await eradicate(strain);
    if (STRAINS.every((item) => cured[item.id])) {
      await endGame(true, "All three strains are cured. Grayharbor holds.");
    }
    return true;
  }

  function think(unit) {
    const here = cityById(unit.city);
    const ready = cureReady(unit);
    if (ready && here.lab) return () => doCure(unit, ready);
    if (ready) {
      const lab = nearestLab(unit.city);
      if (lab && lab !== unit.city) {
        const card = unit.hand.find((item) => item.city === lab);
        if (card && bfs(unit.city, lab).dist > 1) return () => doDirect(unit, card);
        const next = bfs(unit.city, lab).next;
        if (next !== unit.city) return () => doMove(unit, next);
      }
    }
    if (here.cubes > 0 && !cured[here.strain]) return () => doTreat(unit);
    if (unit.id === "clerk" && almostStrain(unit) && unit.city !== medic().city) {
      const next = bfs(unit.city, medic().city).next;
      if (next !== unit.city) return () => doMove(unit, next);
    }
    const hot = hottest();
    if (hot && hot !== unit.city) {
      const card = unit.hand.find((item) => item.city === hot && canSpend(unit, item));
      if (card && bfs(unit.city, hot).dist > 2) return () => doDirect(unit, card);
      const next = bfs(unit.city, hot).next;
      if (next !== unit.city) return () => doMove(unit, next);
    }
    if (!here.lab && labCount() < 3) {
      const card = unit.hand.find((item) => item.city === unit.city && canSpend(unit, item));
      if (card) return () => doBuild(unit, card);
    }
    return null;
  }

  async function runAlly(unit, my) {
    fx.actor = unit.id;
    for (let step = 0; step < 2; step += 1) {
      if (!(await gate(my))) return;
      const action = think(unit);
      if (!action) {
        log(`${unit.name} holds.`);
        break;
      }
      const ok = await action();
      if (runId !== my || over) return;
      if (!ok) break;
      refresh();
      await wait(180);
    }
  }

  async function infectStep(my) {
    const pulls = round >= 4 ? 3 : 2;
    for (let i = 0; i < pulls; i += 1) {
      if (!(await gate(my))) return;
      const id = drawInfect();
      if (!id) break;
      const result = await spreadTo(id, new Set());
      if (runId !== my) return;
      if (result === "outbreaks") {
        await endGame(false, "Six outbreaks. The unit falls back.");
        return;
      }
      if (result === "empty") {
        await endGame(false, `No ${STRAIN[failStrain || "rust"].name} markers left. The blight overruns Grayharbor.`);
        return;
      }
      refresh();
    }
  }

  function drawCards(unit, count) {
    if (playerDeck.length < count) {
      while (playerDeck.length) unit.hand.push(playerDeck.pop());
      return false;
    }
    for (let i = 0; i < count; i += 1) unit.hand.push(playerDeck.pop());
    return true;
  }

  async function finishPlayerTurn() {
    if (phase !== "player" || over) return;
    const my = runId;
    phase = "ai";
    busy = true;
    arm = null;
    selectedUid = null;
    statusEl.textContent = "Couriers are handing out cards…";
    refresh();
    const drew = drawCards(medic(), 2) && drawCards(units[1], 1) && drawCards(units[2], 1);
    refresh();
    if (!drew) {
      await endGame(false, "The courier satchel is empty. The grid goes dark.");
      return;
    }
    for (const ally of units) {
      if (!ally.ai) continue;
      if (runId !== my || over) return;
      statusEl.textContent = `${ally.name} is acting…`;
      await runAlly(ally, my);
      if (runId !== my || over) return;
    }
    statusEl.textContent = "Blight is spreading…";
    await infectStep(my);
    if (runId !== my || over) return;
    round += 1;
    actionsLeft = 4;
    phase = "player";
    busy = false;
    fx.actor = "medic";
    statusEl.textContent = "Your turn. Four actions on the grid.";
    chime(620);
    refresh();
  }

  async function spend(run) {
    if (phase !== "player" || busy || over) return;
    const my = runId;
    busy = true;
    refresh();
    try {
      const ok = await run();
      if (runId !== my || over) return;
      if (!ok) return;
      actionsLeft -= 1;
      arm = null;
      if (actionsLeft <= 0) await finishPlayerTurn();
    } finally {
      if (runId === my && phase === "player") busy = false;
      if (runId === my) refresh();
    }
  }

  function selectedCard() {
    return medic().hand.find((card) => card.uid === selectedUid) || null;
  }

  function summary(unit) {
    return STRAINS.map((strain) => {
      const n = strainCount(unit, strain.id);
      const mark = cured[strain.id] ? "cured" : `${n}/${cureNeed(unit)}`;
      return `${strain.seal}${strain.name} ${mark}`;
    }).join(" · ");
  }

  function refresh() {
    $("hudRound").textContent = `Round ${round}`;
    $("hudActions").textContent = phase === "player" ? `Actions ${actionsLeft}` : phase === "ai" ? "Allies" : "Stand by";
    $("hudOut").textContent = `Outbreaks ${outbreaks}/${MAX_OUTBREAKS}`;
    for (const strain of STRAINS) {
      const node = $(`hud${strain.name}`);
      node.textContent = cured[strain.id] ? `${strain.name} cured` : `${strain.seal} ${strain.name} ${supply[strain.id]}`;
    }
    const you = medic();
    const here = cityById(you.city);
    const card = selectedCard();
    const playerTurn = phase === "player" && !busy && !over;
    $("treatBtn").disabled = !(playerTurn && here.cubes > 0 && !cured[here.strain]);
    $("labBtn").disabled = !(playerTurn && !here.lab && you.hand.some((item) => item.city === here.id));
    $("flyBtn").disabled = !(playerTurn && card && card.city !== you.city);
    $("charterBtn").disabled = !(playerTurn && card && card.city === you.city);
    $("charterBtn").classList.toggle("armed", arm === "charter");
    const allyHere = units.some((unit) => unit.ai && unit.city === you.city);
    $("giveBtn").disabled = !(playerTurn && card && allyHere);
    const giver = units.find((unit) => unit.ai && unit.city === you.city && unit.id === "clerk")
      || units.find((unit) => unit.ai && unit.city === you.city);
    $("giveBtn").textContent = giver ? `Give to ${giver.name.split(" ")[1] || giver.name}` : "Give card";
    for (const strain of STRAINS) {
      const button = $(`cure${strain.name}`);
      const ready = playerTurn && here.lab && !cured[strain.id] && strainCount(you, strain.id) >= cureNeed(you);
      button.disabled = !ready;
      button.textContent = cured[strain.id] ? `${strain.name} cured` : `Cure ${strain.name}`;
    }
    $("endBtn").disabled = phase !== "player" || busy || over;
    handEl.innerHTML = "";
    for (const item of you.hand) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `card strain-${item.strain}${item.uid === selectedUid ? " selected" : ""}`;
      button.dataset.uid = item.uid;
      button.innerHTML = `${escapeHtml(item.name)}<small>${STRAIN[item.strain].seal} ${STRAIN[item.strain].name}</small>`;
      handEl.appendChild(button);
    }
    allyEl.innerHTML = "";
    for (const ally of units) {
      if (!ally.ai) continue;
      const block = document.createElement("div");
      block.className = "hand";
      const title = document.createElement("span");
      title.textContent = `${ally.name} @ ${cityById(ally.city).name} — ${summary(ally)}`;
      block.appendChild(title);
      for (const item of ally.hand) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = `ally-card strain-${item.strain}`;
        button.dataset.from = ally.id;
        button.dataset.uid = item.uid;
        button.innerHTML = `${escapeHtml(item.name)}<small>${STRAIN[item.strain].seal}</small>`;
        block.appendChild(button);
      }
      allyEl.appendChild(block);
    }
    for (const city of cities) {
      const active = city.id === you.city;
      city.base.material.emissive = city.base.material.emissive || new THREE.Color();
      city.base.material.emissive.setHex(active ? 0x223044 : 0x000000);
    }
  }

  function newGame() {
    runId += 1;
    clearJobs();
    over = false;
    busy = false;
    held = false;
    phase = "player";
    round = 1;
    actionsLeft = 4;
    outbreaks = 0;
    selectedUid = null;
    arm = null;
    fx.reported = false;
    fx.actor = "medic";
    failStrain = null;
    for (const strain of STRAINS) {
      cured[strain.id] = false;
      supply[strain.id] = SUPPLY0;
    }
    for (const city of cities) {
      city.cubes = 0;
      city.lab = city.id === "harbor";
      city.base.scale.set(1, 1, 1);
      syncCubes(city, -1);
    }
    const cards = [];
    for (const city of cities) {
      for (let copy = 0; copy < 4; copy += 1) {
        cards.push({ uid: `${city.id}-${copy}`, city: city.id, name: city.name, strain: city.strain });
      }
    }
    playerDeck = shuffle(cards);
    for (const unit of units) unit.hand = [];
    drawCards(units[0], 4);
    drawCards(units[1], 4);
    drawCards(units[2], 4);
    infectDeck = shuffle(cities.map((city) => city.id));
    infectDiscard = [];
    const heavy = [infectDeck.pop(), infectDeck.pop()];
    const light = [infectDeck.pop(), infectDeck.pop(), infectDeck.pop()];
    for (const id of heavy) {
      addCube(id);
      addCube(id);
      infectDiscard.push(id);
    }
    for (const id of light) {
      addCube(id);
      infectDiscard.push(id);
    }
    for (const unit of units) snapUnit(unit, unit.home);
    logLines.length = 0;
    log("Grayharbor is hot. Cure Rust, Tide, and Violet.");
    statusEl.textContent = `Field Medic in Harbor. ${summary(medic())}.`;
    chime(620);
    refresh();
  }

  async function endGame(win, message) {
    if (over) return;
    over = true;
    phase = "over";
    busy = false;
    const curedN = STRAINS.filter((strain) => cured[strain.id]).length;
    const left = STRAINS.reduce((sum, strain) => sum + supply[strain.id], 0);
    const score = curedN * 1200 + left * 10 + (MAX_OUTBREAKS - outbreaks) * 70 + round * 15 + (win ? 800 : 0);
    $("resultTitle").textContent = win ? "Grayharbor holds" : "Unit overrun";
    $("resultSub").textContent = `${message} Score ${score}.`;
    show("result");
    statusEl.textContent = message;
    chime(win ? 980 : 140);
    refresh();
    if (!fx.reported && fx.arcade) {
      fx.reported = true;
      try { await fx.arcade.submitScore(score); } catch (err) { /* preview */ }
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
  function pickCity(event) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    ndc.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ndc, board.camera);
    const hits = raycaster.intersectObjects(pickList, true);
    for (const hit of hits) {
      let node = hit.object;
      while (node) {
        if (node.userData.cityId) return node.userData.cityId;
        if (node.userData.unitId) {
          const unit = units.find((item) => item.id === node.userData.unitId);
          return unit ? unit.city : null;
        }
        node = node.parent;
      }
    }
    return null;
  }

  canvas.addEventListener("pointerup", (event) => {
    if (event.button !== 0) return;
    const id = pickCity(event);
    canvas.style.cursor = id ? "pointer" : "default";
    if (!id || phase !== "player" || busy || over) return;
    const you = medic();
    if (arm === "charter") {
      const card = selectedCard();
      if (!card || card.city !== you.city || id === you.city) {
        statusEl.textContent = "Charter: tap a different district.";
        return;
      }
      void spend(async () => {
        pullCard(you, card.uid);
        await moveUnit(you, id);
        log(`Field Medic charters to ${cityById(id).name}.`);
        return true;
      });
      return;
    }
    if (adj(you.city).includes(id)) {
      void spend(async () => doMove(you, id));
      return;
    }
    const city = cityById(id);
    const cubeNote = city.cubes ? `${city.cubes} ${STRAIN[city.strain].name}` : "clear";
    statusEl.textContent = `${city.name} · ${cubeNote}${city.lab ? " · beacon" : ""}. Linked: ${adj(id).map((n) => cityById(n).name).join(", ")}.`;
  });
  canvas.addEventListener("pointermove", (event) => {
    canvas.style.cursor = pickCity(event) ? "pointer" : "default";
  });

  handEl.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-uid]");
    if (!button || phase !== "player" || busy || over) return;
    selectedUid = selectedUid === button.dataset.uid ? null : button.dataset.uid;
    arm = null;
    const card = selectedCard();
    statusEl.textContent = card ? `${card.name} selected. Fly, charter, or give it.` : "Card cleared.";
    refresh();
  });
  allyEl.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-uid]");
    if (!button || phase !== "player" || busy || over) return;
    const ally = units.find((unit) => unit.id === button.dataset.from);
    if (!ally) return;
    if (ally.city !== medic().city) {
      statusEl.textContent = `Reach ${ally.name} in ${cityById(ally.city).name} to take a card.`;
      return;
    }
    const uid = button.dataset.uid;
    void spend(async () => {
      const card = pullCard(ally, uid);
      if (!card) return false;
      medic().hand.push(card);
      log(`You take ${card.name} from ${ally.name}.`);
      await hop(medic());
      return true;
    });
  });

  $("treatBtn").addEventListener("click", () => { void spend(() => doTreat(medic())); });
  $("labBtn").addEventListener("click", () => {
    const card = medic().hand.find((item) => item.city === medic().city);
    void spend(() => doBuild(medic(), card));
  });
  $("flyBtn").addEventListener("click", () => {
    const card = selectedCard();
    if (!card) return;
    void spend(() => doDirect(medic(), card));
  });
  $("charterBtn").addEventListener("click", () => {
    if (phase !== "player" || busy) return;
    const card = selectedCard();
    if (!card || card.city !== medic().city) return;
    arm = arm === "charter" ? null : "charter";
    statusEl.textContent = arm ? "Charter armed. Tap any other district." : "Charter cancelled.";
    refresh();
  });
  $("giveBtn").addEventListener("click", () => {
    const card = selectedCard();
    const ally = units.find((unit) => unit.ai && unit.city === medic().city && unit.id === "clerk")
      || units.find((unit) => unit.ai && unit.city === medic().city);
    if (!card || !ally) return;
    void spend(async () => {
      const moved = pullCard(medic(), card.uid);
      if (!moved) return false;
      ally.hand.push(moved);
      selectedUid = null;
      log(`You give ${moved.name} to ${ally.name}.`);
      await hop(medic());
      return true;
    });
  });
  for (const strain of STRAINS) {
    $(`cure${strain.name}`).addEventListener("click", () => { void spend(() => doCure(medic(), strain.id)); });
  }
  $("endBtn").addEventListener("click", () => {
    if (phase !== "player" || busy || over) return;
    busy = true;
    void finishPlayerTurn();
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
    if (phase !== "player" || busy || over) return;
    if (event.key === "t" || event.key === "T") $("treatBtn").click();
    if (event.key === "f" || event.key === "F") $("flyBtn").click();
    if (event.key === "c" || event.key === "C") $("charterBtn").click();
    if (event.key === "g" || event.key === "G") $("giveBtn").click();
    if (event.key === "b" || event.key === "B") $("labBtn").click();
    if (event.key === "e" || event.key === "E" || event.key === "Enter") {
      event.preventDefault();
      $("endBtn").click();
    }
    if (event.key >= "1" && event.key <= "9") {
      const button = handEl.querySelectorAll("button")[Number(event.key) - 1];
      if (button) button.click();
    }
  });

  buildScene();
  for (const unit of units) snapUnit(unit, unit.home);
  statusEl.textContent = "Table ready. Deploy when you are.";
  refresh();

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    fx.time += dt;
    stepJobs(dt);
    const actor = units.find((unit) => unit.id === (fx.actor || "medic")) || units[0];
    if (!actor.moving && actor.mesh) {
      actor.mesh.position.y = 0.58 + Math.sin(fx.time * 3 + 0.4) * (fx.motion ? 0.05 : 0);
    }
    for (const unit of units) {
      if (unit !== actor && !unit.moving && unit.mesh) {
        unit.mesh.position.y = 0.58 + Math.sin(fx.time * 2.2 + unit.offset[0]) * (fx.motion ? 0.03 : 0);
      }
    }
    for (const city of cities) {
      city.cubeMeshes.forEach((cube, index) => {
        if (cube.visible) cube.rotation.y += dt * (0.8 + index * 0.25);
      });
      if (city.beacon.visible) city.beacon.rotation.y += dt * 1.4;
    }
    if (fx.ring && actor.mesh) {
      fx.ring.position.set(actor.mesh.position.x, 0.4, actor.mesh.position.z);
      fx.ring.material.color.setHex(actor.color);
    }
    board.render(dt);
    requestAnimationFrame(frame);
  }
  window.addEventListener("resize", () => board.resize());
  setTimeout(() => board.resize(), 0);
  requestAnimationFrame(frame);
})();

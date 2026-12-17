/* Tide Spirits — original co-op island defense. Reed Lantern + Brine Warden. */
(function () {
  const statusEl = document.getElementById("status");
  if (!window.ArcadeBoard3D || !window.THREE) {
    statusEl.textContent = "3D board failed to load.";
    return;
  }

  const FEAR_GOAL = 14;
  const LAST_ROUND = 6;
  const BLIGHT_MAX = 8;
  const DEFS = [
    { id: "reef", name: "Glass Reef", coast: true, x: -3.5, z: 2.05, color: 0xd2be98 },
    { id: "mangrove", name: "Mangrove", coast: true, x: 0.05, z: 2.85, color: 0x2c8a52 },
    { id: "cliff", name: "Salt Cliff", coast: true, x: 3.55, z: 1.85, color: 0x9a9188 },
    { id: "lagoon", name: "Lagoon", coast: false, x: -2.35, z: -0.25, color: 0x2f86b8 },
    { id: "grove", name: "Reed Grove", coast: false, x: 1.55, z: -0.1, color: 0x1c743c },
    { id: "caldera", name: "Caldera", coast: false, x: -0.15, z: -2.75, color: 0xb55238 },
  ];
  const ADJ = {
    reef: ["mangrove", "lagoon"],
    mangrove: ["reef", "cliff", "lagoon", "grove"],
    cliff: ["mangrove", "grove"],
    lagoon: ["reef", "mangrove", "grove", "caldera"],
    grove: ["mangrove", "cliff", "lagoon", "caldera"],
    caldera: ["lagoon", "grove"],
  };
  const RITES = [
    { id: "wash", name: "Lantern Wash", cost: 0, text: "Push 1 scout from your presence." },
    { id: "snare", name: "Reed Snare", cost: 1, text: "Destroy 1 scout." },
    { id: "wall", name: "Tidewall", cost: 1, text: "This land ignores one ravage." },
    { id: "fire", name: "Grove Fire", cost: 2, text: "Destroy a camp, or scouts." },
    { id: "ripple", name: "Moon Ripple", cost: 3, text: "Destroy a keep, or a camp." },
    { id: "flood", name: "Call the Flood", cost: 2, text: "Coast: sink scouts and a camp." },
  ];

  const canvas = document.getElementById("board");
  const board = ArcadeBoard3D.createTableScene(canvas, {
    bg: 0x063044,
    tableColor: 0x0e4d66,
    tableSize: 22,
    camDist: 13.2,
    camHeight: 11.0,
    fov: 44,
    minRadius: 5,
    maxRadius: 30,
  });
  const THREE = board.THREE;
  board.table.material.color.set(0x0c5570);
  board.table.material.roughness = 0.35;
  board.table.material.metalness = 0.18;

  const $ = (id) => document.getElementById(id);
  const logEl = $("log");
  const ritesEl = $("rites");
  const overlay = $("overlay");
  const screens = { menu: $("screenMenu"), how: $("screenHow"), pause: $("screenPause"), result: $("screenResult") };

  const fx = { motion: true, paused: false, arcade: null, reported: false, time: 0 };
  const jobs = [];
  let held = false;
  let runId = 0;
  let phase = "menu";
  let busy = false;
  let over = false;
  let round = 0;
  let energy = 1;
  let aiEnergy = 1;
  let fear = 0;
  let blightPool = BLIGHT_MAX;
  let plays = 0;
  let selected = null;
  let howFrom = "menu";
  const logLines = [];
  const lands = [];
  const landMap = new Map();
  const pickList = [];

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
      try { client.setStatus("Tide Spirits — Marrow Atoll"); } catch (err) { /* preview */ }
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
      osc.type = "triangle";
      gain.gain.value = 0.045;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.2);
      osc.stop(ctx.currentTime + 0.22);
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
  function landById(id) { return landMap.get(id); }
  function adj(id) { return ADJ[id] || []; }
  function pressureCount(land) { return land.scouts + land.camps * 2 + land.keeps * 3; }
  function presenceCount(key) { return lands.reduce((sum, land) => sum + land[key], 0); }
  function invadersLeft() { return lands.reduce((sum, land) => sum + land.scouts + land.camps + land.keeps, 0); }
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
    ctx.fillStyle = "rgba(4,16,24,0.72)";
    ctx.fillRect(0, 0, 256, 64);
    ctx.fillStyle = "#f3fff8";
    ctx.font = "bold 26px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 128, 32);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(stamp), transparent: true }));
    sprite.scale.set(1.8, 0.45, 1);
    sprite.position.y = 1.15;
    return sprite;
  }

  function tokenMesh(kind) {
    if (kind === "scout") {
      return new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 10), new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.35 }));
    }
    if (kind === "camp") {
      return new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.28), new THREE.MeshStandardMaterial({ color: 0xc9843a, roughness: 0.55 }));
    }
    if (kind === "keep") {
      return new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.62, 0.32), new THREE.MeshStandardMaterial({ color: 0x6e4a32, roughness: 0.5 }));
    }
    if (kind === "blight") {
      return new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.06, 14), new THREE.MeshStandardMaterial({ color: 0x2a2418, roughness: 0.9 }));
    }
    if (kind === "reed") {
      return new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.36, 8), new THREE.MeshStandardMaterial({ color: 0xffe14d, emissive: 0xffc14d, emissiveIntensity: 0.45 }));
    }
    return new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.36, 6), new THREE.MeshStandardMaterial({ color: 0x7cf0e4, emissive: 0x1aa39a, emissiveIntensity: 0.4 }));
  }

  function buildScene() {
    const island = new THREE.Mesh(
      new THREE.CylinderGeometry(7.4, 8.1, 0.7, 8),
      new THREE.MeshStandardMaterial({ color: 0x1d4a34, roughness: 0.92 }),
    );
    island.position.y = 0.12;
    island.receiveShadow = true;
    board.scene.add(island);
    const moon = new THREE.Mesh(
      new THREE.SphereGeometry(0.55, 20, 16),
      new THREE.MeshStandardMaterial({ color: 0xfff1c9, emissive: 0xffe2a0, emissiveIntensity: 0.7 }),
    );
    moon.position.set(4.2, 5.4, -3.2);
    board.scene.add(moon);
    fx.moon = moon;
    const wave = new THREE.Mesh(
      new THREE.TorusGeometry(7.8, 0.08, 8, 40),
      new THREE.MeshStandardMaterial({ color: 0x9ee7ff, transparent: true, opacity: 0.45 }),
    );
    wave.rotation.x = Math.PI / 2;
    wave.position.y = 0.2;
    board.scene.add(wave);
    fx.wave = wave;

    for (const def of DEFS) {
      const land = {
        ...def, scouts: 0, camps: 0, keeps: 0, blight: 0, reed: 0, brine: 0, defend: 0,
      };
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(2.05, 0.32, 1.65),
        new THREE.MeshStandardMaterial({ color: def.color, roughness: 0.72 }),
      );
      mesh.position.set(def.x, 0.62, def.z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData.landId = def.id;
      board.scene.add(mesh);
      pickList.push(mesh);
      const group = new THREE.Group();
      group.position.set(def.x, 0.8, def.z);
      group.userData.landId = def.id;
      board.scene.add(group);
      pickList.push(group);
      const label = makeLabel(def.name);
      label.position.set(def.x, 1.7, def.z);
      board.scene.add(label);
      land.mesh = mesh;
      land.pieces = group;
      lands.push(land);
      landMap.set(land.id, land);
    }
  }

  function paint(land, popKind) {
    const group = land.pieces;
    while (group.children.length) {
      const child = group.children.pop();
      if (child.geometry) child.geometry.dispose();
      if (child.material) child.material.dispose();
    }
    const spots = [];
    for (let i = 0; i < land.scouts; i += 1) spots.push(["scout", -0.62 + i * 0.28, 0.16, 0.38]);
    if (land.camps) spots.push(["camp", 0.5, 0.16, 0.28]);
    if (land.keeps) spots.push(["keep", 0.5, 0.34, -0.22]);
    if (land.blight) spots.push(["blight", 0.05, 0.05, 0.02]);
    if (land.reed) spots.push(["reed", -0.5, 0.2, -0.42]);
    if (land.reed > 1) spots.push(["reed", -0.28, 0.2, -0.42]);
    if (land.brine) spots.push(["brine", 0.05, 0.2, -0.42]);
    if (land.brine > 1) spots.push(["brine", 0.28, 0.2, -0.42]);
    let popped = false;
    for (const [kind, x, y, z] of spots) {
      const mesh = tokenMesh(kind);
      mesh.castShadow = true;
      const rise = !popped && kind === popKind;
      mesh.position.set(x, rise ? y + 1.25 : y, z);
      group.add(mesh);
      if (rise) {
        popped = true;
        void tweenTo(mesh.position, { x, y, z }, 0.35);
      }
    }
  }
  function paintAll() { for (const land of lands) paint(land, null); }

  function legalGrowth(id, key) {
    const land = landById(id);
    if (!land || land[key] >= 2) return false;
    if (land[key] > 0) return true;
    return adj(id).some((next) => landById(next)[key] > 0);
  }
  function gainFor(key) {
    const n = presenceCount(key);
    return 1 + (n >= 4 ? 1 : 0);
  }
  function ravagePower(land) {
    if (land.keeps > 0) return 2;
    if (land.camps > 0) return 1;
    if (land.scouts >= 3) return 1;
    return 0;
  }
  function legalTargets(riteId) {
    if (riteId === "wash") return lands.filter((land) => land.reed > 0 && land.scouts > 0).map((land) => land.id);
    if (riteId === "snare") return lands.filter((land) => land.scouts > 0).map((land) => land.id);
    if (riteId === "wall") return lands.map((land) => land.id);
    if (riteId === "fire") return lands.filter((land) => land.camps > 0 || land.scouts > 0).map((land) => land.id);
    if (riteId === "ripple") return lands.filter((land) => land.keeps > 0 || land.camps > 0).map((land) => land.id);
    if (riteId === "flood") return lands.filter((land) => land.coast && (land.scouts > 0 || land.camps > 0)).map((land) => land.id);
    return [];
  }
  function addFear(amount) {
    fear += amount;
    if (fear >= FEAR_GOAL && !over) {
      void endGame(true, "Tidefear crests. The salt kings flee.");
    }
  }
  function checkClear() {
    if (!over && invadersLeft() === 0) {
      void endGame(true, "The atoll is clear. Not a camp remains.");
      return true;
    }
    return over;
  }

  function cast(riteId, landId) {
    const land = landById(landId);
    if (!land || !legalTargets(riteId).includes(landId)) return false;
    if (riteId === "wash") {
      const options = adj(landId).map(landById).sort((a, b) => pressureCount(a) - pressureCount(b));
      land.scouts -= 1;
      if (!options.length || options[0].scouts >= 3) addFear(1);
      else {
        options[0].scouts += 1;
        paint(options[0], "scout");
      }
      log(`Lantern Wash pushes a scout from ${land.name}.`);
    } else if (riteId === "snare") {
      land.scouts -= 1;
      addFear(1);
      log(`Reed Snare takes a scout in ${land.name}.`);
    } else if (riteId === "wall") {
      land.defend += 3;
      log(`Tidewall rises over ${land.name}.`);
    } else if (riteId === "fire") {
      if (land.camps > 0) {
        land.camps -= 1;
        addFear(2);
        log(`Grove Fire burns a camp in ${land.name}.`);
      } else if (land.scouts >= 2) {
        land.scouts -= 2;
        addFear(2);
        log(`Grove Fire scatters scouts in ${land.name}.`);
      } else {
        land.scouts -= 1;
        addFear(1);
        log(`Grove Fire singes a scout in ${land.name}.`);
      }
    } else if (riteId === "ripple") {
      if (land.keeps > 0) {
        land.keeps -= 1;
        addFear(4);
        log(`Moon Ripple pulls down the keep in ${land.name}.`);
      } else {
        land.camps -= 1;
        addFear(2);
        if (land.scouts > 0) {
          land.scouts -= 1;
          addFear(1);
        }
        log(`Moon Ripple breaks the camp in ${land.name}.`);
      }
    } else if (riteId === "flood") {
      addFear(land.scouts + (land.camps > 0 ? 2 : 0));
      land.scouts = 0;
      if (land.camps > 0) land.camps -= 1;
      log(`The flood sweeps ${land.name}.`);
    }
    paint(land, null);
    return true;
  }

  function nearBrine(id) {
    if (landById(id).brine > 0) return true;
    return adj(id).some((next) => landById(next).brine > 0);
  }
  function aiGrow() {
    const options = lands.filter((land) => legalGrowth(land.id, "brine"));
    if (!options.length) return;
    options.sort((a, b) => pressureCount(b) - pressureCount(a));
    options[0].brine += 1;
    paint(options[0], "brine");
    log(`Brine Warden spreads into ${options[0].name}.`);
  }
  function aiRite() {
    const ravages = lands.filter((land) => ravagePower(land) > land.defend);
    const sacred = ravages.find((land) => land.id === "caldera" || land.brine > 0 || adj(land.id).some((id) => landById(id).brine > 0));
    if (sacred && aiEnergy >= 1) {
      aiEnergy -= 1;
      sacred.defend += 3;
      log(`Brine Warden shelters ${sacred.name}.`);
      return;
    }
    const camp = lands.find((land) => land.camps > 0 && nearBrine(land.id));
    if (camp && aiEnergy >= 2) {
      aiEnergy -= 2;
      camp.camps -= 1;
      addFear(2);
      paint(camp, null);
      log(`Salt Tomb sinks a camp in ${camp.name}.`);
      return;
    }
    const scout = lands.find((land) => land.scouts > 0 && nearBrine(land.id));
    if (scout && aiEnergy >= 1) {
      aiEnergy -= 1;
      scout.scouts -= 1;
      addFear(1);
      paint(scout, null);
      log(`Brine Grip takes a scout in ${scout.name}.`);
    } else {
      log("Brine Warden holds their strength.");
    }
  }

  function explore() {
    const coasts = lands.filter((land) => land.coast && land.scouts < 3).sort((a, b) => pressureCount(a) - pressureCount(b));
    let target = coasts.find((land) => land.scouts < 2) || coasts[0];
    if (!target) {
      const inland = lands.filter((land) => land.scouts < 3 && adj(land.id).some((id) => pressureCount(landById(id)) > 0));
      inland.sort((a, b) => pressureCount(a) - pressureCount(b));
      target = inland[0];
    }
    if (!target) return;
    target.scouts += 1;
    paint(target, "scout");
    log(`Scouts land in ${target.name}.`);
  }
  function build() {
    const upgrade = lands.filter((land) => land.camps > 0 && land.scouts >= 2 && land.keeps < 1);
    if (upgrade.length) {
      upgrade.sort((a, b) => pressureCount(b) - pressureCount(a));
      const land = upgrade[0];
      land.camps -= 1;
      land.scouts -= 1;
      land.keeps += 1;
      paint(land, "keep");
      log(`A keep rises in ${land.name}.`);
      return;
    }
    const camps = lands.filter((land) => land.scouts >= 1 && land.camps < 1 && land.keeps < 1);
    if (!camps.length) return;
    camps.sort((a, b) => b.scouts - a.scouts);
    camps[0].camps += 1;
    paint(camps[0], "camp");
    log(`A camp is pitched in ${camps[0].name}.`);
  }
  async function ravage(my) {
    for (const land of lands) {
      if (!(await gate(my))) return;
      const power = ravagePower(land);
      if (power <= 0) continue;
      const need = power >= 2 ? 2 : 1;
      if (land.defend >= need) {
        log(`${land.name} holds against the ravage.`);
        land.mesh.material.emissive.setHex(0x145544);
        await wait(220);
        continue;
      }
      const spilled = land.blight > 0;
      land.blight += 1;
      blightPool -= 1;
      paint(land, "blight");
      land.mesh.material.emissive.setHex(0x551818);
      log(`${land.name} takes blight.`);
      await wait(240);
      if (blightPool <= 0) {
        await endGame(false, "The blight pool is spent. The atoll sickens.");
        return;
      }
      if (spilled) {
        const neighbor = adj(land.id).map(landById).sort((a, b) => a.blight - b.blight)[0];
        if (neighbor) {
          neighbor.blight += 1;
          blightPool -= 1;
          paint(neighbor, "blight");
          log(`Blight spills into ${neighbor.name}.`);
          if (blightPool <= 0) {
            await endGame(false, "The blight pool is spent. The atoll sickens.");
            return;
          }
        }
      }
    }
    for (const land of lands) land.defend = 0;
  }

  function highlight() {
    const growth = phase === "growth";
    const targets = phase === "powers" && selected ? legalTargets(selected) : [];
    for (const land of lands) {
      const hot = (growth && legalGrowth(land.id, "reed")) || targets.includes(land.id);
      land.mesh.material.emissive.setHex(hot ? 0x244434 : 0x000000);
      land.mesh.material.emissiveIntensity = hot ? 0.7 : 0;
    }
  }

  function refresh() {
    $("hudRound").textContent = `Round ${Math.max(round, 1)}`;
    $("hudEnergy").textContent = `Energy ${energy}`;
    $("hudFear").textContent = `Tidefear ${fear}/${FEAR_GOAL}`;
    $("hudBlight").textContent = `Blight ${blightPool}`;
    $("hudAlly").textContent = `Brine ${aiEnergy}`;
    $("doneBtn").disabled = phase !== "powers" || busy || over;
    ritesEl.innerHTML = "";
    for (const rite of RITES) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `rite${selected === rite.id ? " selected" : ""}`;
      button.dataset.rite = rite.id;
      button.disabled = phase !== "powers" || busy || over || energy < rite.cost || plays >= 2;
      button.innerHTML = `${escapeHtml(rite.name)} · ${rite.cost}<small>${escapeHtml(rite.text)}</small>`;
      ritesEl.appendChild(button);
    }
    highlight();
  }

  function startRound() {
    round += 1;
    if (round > LAST_ROUND) {
      void endGame(true, "Six tides have passed. Marrow Atoll still stands.");
      return;
    }
    for (const land of lands) land.defend = 0;
    energy = Math.min(10, energy + gainFor("reed"));
    aiEnergy = Math.min(8, aiEnergy + gainFor("brine"));
    plays = 0;
    selected = null;
    phase = "growth";
    busy = false;
    statusEl.textContent = "Growth: tap a lit land to place Reed Lantern presence.";
    chime(540);
    refresh();
  }

  async function afterPowers() {
    if (phase !== "powers" || busy || over) return;
    const my = runId;
    busy = true;
    phase = "ally";
    selected = null;
    refresh();
    statusEl.textContent = "Brine Warden answers…";
    if (!(await gate(my))) return;
    aiGrow();
    aiRite();
    refresh();
    if (over || runId !== my) return;
    if (checkClear()) return;
    await wait(350);
    phase = "invaders";
    statusEl.textContent = "The salt kings move.";
    explore();
    refresh();
    await wait(280);
    if (runId !== my || over) return;
    build();
    refresh();
    await wait(280);
    if (runId !== my || over) return;
    await ravage(my);
    if (runId !== my || over) return;
    if (checkClear()) return;
    busy = false;
    startRound();
  }

  async function onLand(id) {
    if (over || busy) return;
    const land = landById(id);
    if (!land) return;
    if (phase === "growth") {
      if (!legalGrowth(id, "reed")) {
        statusEl.textContent = "Place presence on a lit land beside your own.";
        return;
      }
      busy = true;
      land.reed += 1;
      paint(land, "reed");
      log(`Reed Lantern spreads into ${land.name}.`);
      phase = "powers";
      plays = 0;
      selected = null;
      busy = false;
      statusEl.textContent = "Play up to 2 rites, then Done.";
      refresh();
      return;
    }
    if (phase === "powers" && selected) {
      const rite = RITES.find((item) => item.id === selected);
      if (!rite || energy < rite.cost || plays >= 2) return;
      if (!legalTargets(rite.id).includes(id)) {
        statusEl.textContent = `${rite.name} cannot target ${land.name}.`;
        return;
      }
      busy = true;
      energy -= rite.cost;
      cast(rite.id, id);
      plays += 1;
      selected = null;
      busy = false;
      refresh();
      if (over) return;
      if (checkClear()) return;
      if (plays >= 2) await afterPowers();
      else statusEl.textContent = plays ? "One rite left, or Done." : "Choose a rite.";
    }
  }

  function resetBoard() {
    for (const land of lands) {
      land.scouts = 0;
      land.camps = 0;
      land.keeps = 0;
      land.blight = 0;
      land.reed = 0;
      land.brine = 0;
      land.defend = 0;
      land.mesh.material.emissive.setHex(0x000000);
    }
    landById("lagoon").reed = 1;
    landById("grove").reed = 1;
    landById("mangrove").brine = 1;
    landById("reef").scouts = 2;
    landById("mangrove").scouts = 1;
    landById("mangrove").camps = 1;
    landById("cliff").scouts = 1;
    landById("grove").scouts = 1;
    paintAll();
  }

  function newGame() {
    runId += 1;
    clearJobs();
    over = false;
    busy = false;
    held = false;
    fx.reported = false;
    round = 0;
    energy = 1;
    aiEnergy = 1;
    fear = 0;
    blightPool = BLIGHT_MAX;
    plays = 0;
    selected = null;
    logLines.length = 0;
    resetBoard();
    log("Salt kings on the reef. Hold Marrow Atoll.");
    startRound();
  }

  async function endGame(win, message) {
    if (over) return;
    over = true;
    phase = "over";
    busy = false;
    const score = fear * 80 + round * 40 + presenceCount("reed") * 25 + (BLIGHT_MAX - Math.max(blightPool, 0)) * -10 + (win ? 700 : 0) + (invadersLeft() === 0 ? 300 : 0);
    $("resultTitle").textContent = win ? "The tide turns" : "The atoll sickens";
    $("resultSub").textContent = `${message} Score ${score}.`;
    show("result");
    statusEl.textContent = message;
    chime(win ? 760 : 150);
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
  function pickLand(event) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    ndc.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ndc, board.camera);
    const hits = raycaster.intersectObjects(pickList, true);
    for (const hit of hits) {
      let node = hit.object;
      while (node) {
        if (node.userData.landId) return node.userData.landId;
        node = node.parent;
      }
    }
    return null;
  }
  canvas.addEventListener("pointerup", (event) => {
    if (event.button !== 0) return;
    const id = pickLand(event);
    if (id) void onLand(id);
  });
  canvas.addEventListener("pointermove", (event) => {
    canvas.style.cursor = pickLand(event) ? "pointer" : "default";
  });
  ritesEl.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-rite]");
    if (!button || phase !== "powers" || busy || over) return;
    selected = selected === button.dataset.rite ? null : button.dataset.rite;
    const rite = RITES.find((item) => item.id === selected);
    statusEl.textContent = rite ? `${rite.name}: tap a lit land.` : "Rite cleared.";
    refresh();
  });
  $("doneBtn").addEventListener("click", () => { void afterPowers(); });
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
    if (phase === "powers" && event.key >= "1" && event.key <= "6") {
      const button = ritesEl.querySelectorAll("button")[Number(event.key) - 1];
      if (button && !button.disabled) button.click();
    }
    if ((event.key === "Enter" || event.key === "d" || event.key === "D") && phase === "powers") {
      event.preventDefault();
      $("doneBtn").click();
    }
  });

  buildScene();
  resetBoard();
  statusEl.textContent = "The atoll waits. Rise when you are ready.";
  refresh();
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    fx.time += dt;
    stepJobs(dt);
    if (fx.moon) fx.moon.position.y = 5.4 + Math.sin(fx.time * 0.6) * (fx.motion ? 0.18 : 0);
    if (fx.wave) {
      fx.wave.rotation.z += dt * 0.15;
      fx.wave.position.y = 0.18 + Math.sin(fx.time * 1.4) * (fx.motion ? 0.04 : 0);
    }
    for (const land of lands) {
      land.pieces.children.forEach((child, index) => {
        if (child.geometry && child.geometry.type === "ConeGeometry") {
          child.rotation.y += dt * (0.8 + index * 0.15);
        }
      });
    }
    board.render(dt);
    requestAnimationFrame(frame);
  }
  window.addEventListener("resize", () => board.resize());
  setTimeout(() => board.resize(), 0);
  requestAnimationFrame(frame);
})();

/* global ArcadeSDK, THREE */
/* Night Grid 3D — denser neon city, chase cam, NPCs, multiplayer. */
(async function () {
  if (!window.THREE) {
    document.getElementById("status").textContent = "3D engine failed to load.";
    return;
  }

  const WORLD_W = 1600;
  const WORLD_D = 1200;
  const TILE = 20;
  const FOOT_SPEED = 14;
  const CAR_SPEED = 34;
  const CAR_TURN = 2.6;

  const canvas = document.getElementById("view");
  const statusEl = document.getElementById("status");
  const hudCash = document.getElementById("hudCash");
  const hudHeat = document.getElementById("hudHeat");
  const hudMode = document.getElementById("hudMode");
  const hudPlayers = document.getElementById("hudPlayers");
  const promptEl = document.getElementById("prompt");
  const chatForm = document.getElementById("chatForm");
  const chatInput = document.getElementById("chatInput");

  /** @type {null | Awaited<ReturnType<typeof ArcadeSDK.init>>} */
  let arcade = null;
  let myId = "";
  let myName = "You";

  const keys = Object.create(null);
  const touchHeld = Object.create(null);
  let others = [];
  /** @type {Map<string, {root:THREE.Group, foot:THREE.Group, car:THREE.Group}>} */
  const remoteMeshes = new Map();
  let lastSend = 0;
  let lastTs = 0;
  let msgFlash = "";
  let msgTimer = 0;
  let camDist = 11;
  let bob = 0;
  let nearCar = null;

  // Spawn on a known road intersection (roads every 4 tiles).
  const me = {
    x: 12 * TILE + TILE / 2,
    z: 12 * TILE + TILE / 2,
    facing: "right",
    mode: "foot",
    angle: 0,
    cash: 0,
    heat: 0,
    heatCool: 0,
    carId: null,
    hue: 140 + Math.floor(Math.random() * 40),
  };

  /** @type {{id:number,x:number,z:number,angle:number,color:number,takenBy:string|null,mesh:THREE.Group}[]} */
  const cars = [];
  /** @type {{x:number,z:number,value:number,taken:boolean,mesh:THREE.Object3D}[]} */
  const crates = [];
  /** @type {{x:number,z:number,pay:number,label:string,done:boolean,beacon:THREE.Object3D,tag:THREE.Sprite}[]} */
  const jobs = [];
  /** @type {{x:number,z:number,angle:number,chase:boolean,mesh:THREE.Group}[]} */
  const patrols = [];
  /** @type {{x:number,z:number,angle:number,hue:number,mesh:THREE.Group,speed:number,wait:number}[]} */
  const npcs = [];
  /** @type {{minX:number,maxX:number,minZ:number,maxZ:number}[]} */
  const buildingBoxes = [];

  const cols = Math.ceil(WORLD_W / TILE);
  const rows = Math.ceil(WORLD_D / TILE);
  /** @type {Uint8Array} 0 road 1 sidewalk 2 building 3 park 4 plaza */
  const map = new Uint8Array(cols * rows);

  function cell(c, r) {
    if (c < 0 || r < 0 || c >= cols || r >= rows) return 2;
    return map[r * cols + c];
  }

  function hslHex(h, s, l) {
    const a = (s * Math.min(l, 1 - l)) / 100;
    const f = (n) => {
      const k = (n + h / 30) % 12;
      const color = l / 100 - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
      return Math.round(255 * color);
    };
    return (f(0) << 16) + (f(8) << 8) + f(4);
  }

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.setClearColor(0x12081f, 1);
  // Shadows off — dense city + many props; emissive neon carries the look.
  renderer.shadowMap.enabled = false;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x12081f, 90, 260);

  const camera = new THREE.PerspectiveCamera(62, 1, 0.15, 420);
  // THREE r15x+ uses physical light units — keep fills strong so meshes read clearly.
  scene.add(new THREE.AmbientLight(0x6a7aaa, 1.35));
  scene.add(new THREE.HemisphereLight(0xc8d6ff, 0x2a1838, 1.1));
  const moon = new THREE.DirectionalLight(0xdde8ff, 1.4);
  moon.position.set(-40, 60, -25);
  scene.add(moon);
  const key = new THREE.DirectionalLight(0xffd2a8, 2.2);
  key.position.set(32, 55, 28);
  scene.add(key);
  const followLight = new THREE.PointLight(0xff66cc, 3.2, 38, 2);
  scene.add(followLight);
  const streetGlow = new THREE.PointLight(0x44aaff, 2.4, 48, 2);
  streetGlow.position.set(me.x, 8, me.z);
  scene.add(streetGlow);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(WORLD_W + 80, WORLD_D + 80),
    new THREE.MeshStandardMaterial({ color: 0x1a1528, roughness: 0.95 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(WORLD_W / 2, 0, WORLD_D / 2);
  ground.receiveShadow = true;
  scene.add(ground);

  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(WORLD_W + 40, 90),
    new THREE.MeshStandardMaterial({
      color: 0x1450a0,
      roughness: 0.18,
      metalness: 0.55,
      emissive: 0x0a3060,
      emissiveIntensity: 0.35,
    }),
  );
  water.rotation.x = -Math.PI / 2;
  water.position.set(WORLD_W / 2, 0.05, WORLD_D + 30);
  scene.add(water);

  function makeLabelSprite(text, color) {
    const c = document.createElement("canvas");
    c.width = 384;
    c.height = 96;
    const g = c.getContext("2d");
    g.fillStyle = "rgba(0,0,0,0.8)";
    g.fillRect(0, 0, 384, 96);
    g.strokeStyle = color || "#ffe14d";
    g.lineWidth = 5;
    g.strokeRect(4, 4, 376, 88);
    g.fillStyle = color || "#ffe14d";
    g.font = "800 44px sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(String(text).slice(0, 22), 192, 52);
    const tex = new THREE.CanvasTexture(c);
    const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
    spr.scale.set(3.4, 0.85, 1);
    return spr;
  }

  function makeCharacter(hue, name, scale) {
    const s = scale || 1;
    const g = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28 * s, 0.32 * s, 0.95 * s, 8),
      new THREE.MeshLambertMaterial({ color: hslHex(hue, 72, 52) }),
    );
    body.position.y = 0.85 * s;
    g.add(body);
    const torso = new THREE.Mesh(
      new THREE.BoxGeometry(0.72 * s, 0.55 * s, 0.42 * s),
      new THREE.MeshLambertMaterial({ color: hslHex(hue, 55, 36) }),
    );
    torso.position.y = 1.15 * s;
    g.add(torso);
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.26 * s, 10, 8),
      new THREE.MeshLambertMaterial({ color: 0xf2c7a0 }),
    );
    head.position.y = 1.65 * s;
    g.add(head);
    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(
        new THREE.BoxGeometry(0.16 * s, 0.55 * s, 0.16 * s),
        new THREE.MeshLambertMaterial({ color: hslHex(hue, 60, 42) }),
      );
      arm.position.set(side * 0.42 * s, 1.05 * s, 0);
      g.add(arm);
    }
    if (name) {
      const tag = makeLabelSprite(name, "#ffffff");
      tag.position.y = 2.15 * s;
      g.add(tag);
    }
    return g;
  }

  function makeCarMesh(color, label) {
    const g = new THREE.Group();
    const chassis = new THREE.Mesh(
      new THREE.BoxGeometry(2.5, 0.5, 1.2),
      new THREE.MeshLambertMaterial({ color }),
    );
    chassis.position.y = 0.45;
    g.add(chassis);
    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.52, 1.05),
      new THREE.MeshLambertMaterial({ color: 0x1a2838 }),
    );
    cabin.position.set(-0.2, 0.95, 0);
    g.add(cabin);
    for (const z of [0.38, -0.38]) {
      const light = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.1, 0.26),
        new THREE.MeshBasicMaterial({ color: 0xfff4c8 }),
      );
      light.position.set(1.2, 0.45, z);
      g.add(light);
    }
    for (const [wx, wz] of [
      [-0.8, 0.62],
      [0.8, 0.62],
      [-0.8, -0.62],
      [0.8, -0.62],
    ]) {
      const wheel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.28, 0.22, 8),
        new THREE.MeshLambertMaterial({ color: 0x111111 }),
      );
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(wx, 0.28, wz);
      g.add(wheel);
    }
    if (label) {
      const tag = makeLabelSprite(label, "#ffe14d");
      tag.position.y = 2.0;
      g.add(tag);
    }
    return g;
  }

  function randomCellOf(types) {
    for (let tries = 0; tries < 120; tries += 1) {
      const c = 2 + Math.floor(Math.random() * (cols - 4));
      const r = 2 + Math.floor(Math.random() * (rows - 5));
      if (types.includes(cell(c, r))) {
        return { c, r, x: c * TILE + TILE / 2, z: r * TILE + TILE / 2 };
      }
    }
    return { c: 10, r: 8, x: 10 * TILE + TILE / 2, z: 8 * TILE + TILE / 2 };
  }

  function buildCity() {
    // denser street grid every 4 tiles
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        map[r * cols + c] = c % 4 === 0 || r % 4 === 0 ? 0 : 2;
      }
    }
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        if (map[r * cols + c] !== 2) continue;
        const near =
          cell(c - 1, r) === 0 ||
          cell(c + 1, r) === 0 ||
          cell(c, r - 1) === 0 ||
          cell(c, r + 1) === 0;
        if (near) map[r * cols + c] = 1;
      }
    }
    // parks
    for (let br = 2; br < rows - 4; br += 8) {
      for (let bc = 2; bc < cols - 4; bc += 8) {
        for (let dr = 0; dr < 2; dr += 1) {
          for (let dc = 0; dc < 2; dc += 1) {
            if (cell(bc + dc, br + dr) !== 0) map[(br + dr) * cols + (bc + dc)] = 3;
          }
        }
      }
    }
    // south plaza / docks
    for (let c = 0; c < cols; c += 1) {
      for (let r = rows - 3; r < rows; r += 1) {
        if (cell(c, r) !== 0) map[r * cols + c] = 4;
      }
    }

    const roadMat = new THREE.MeshLambertMaterial({ color: 0x343a4c });
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xffe08a });
    const walkMat = new THREE.MeshLambertMaterial({ color: 0x322c42 });
    const parkMat = new THREE.MeshLambertMaterial({ color: 0x1f5a38 });
    const plazaMat = new THREE.MeshLambertMaterial({ color: 0x3a3348 });
    const poleMat = new THREE.MeshLambertMaterial({ color: 0x555566 });
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xffe6a0 });
    const trunkMat = new THREE.MeshLambertMaterial({ color: 0x5a3a22 });
    const treeMat = new THREE.MeshLambertMaterial({ color: 0x2f9a55 });
    const roofMat = new THREE.MeshLambertMaterial({ color: 0x3a3a4a });

    const cx0 = Math.floor(cols * 0.3);
    const cx1 = Math.floor(cols * 0.7);
    const rz0 = Math.floor(rows * 0.25);
    const rz1 = Math.floor(rows * 0.55);

    // Continuous road ribbons (far fewer draw calls than per-tile boxes).
    for (let c = 0; c < cols; c += 4) {
      const x = c * TILE + TILE / 2;
      const strip = new THREE.Mesh(new THREE.BoxGeometry(TILE * 0.95, 0.06, WORLD_D), roadMat);
      strip.position.set(x, 0.03, WORLD_D / 2);
      scene.add(strip);
      for (let z = TILE; z < WORLD_D; z += TILE * 2) {
        const line = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.08, TILE * 0.45), lineMat);
        line.position.set(x, 0.08, z);
        scene.add(line);
      }
    }
    for (let r = 0; r < rows; r += 4) {
      const z = r * TILE + TILE / 2;
      const strip = new THREE.Mesh(new THREE.BoxGeometry(WORLD_W, 0.06, TILE * 0.95), roadMat);
      strip.position.set(WORLD_W / 2, 0.035, z);
      scene.add(strip);
    }

    let lampCount = 0;
    const maxLamps = 90;
    const buildingGeo = new THREE.BoxGeometry(TILE * 0.82, 1, TILE * 0.82);
    const winGeo = new THREE.PlaneGeometry(TILE * 0.68, 1);

    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const t = cell(c, r);
        const x = c * TILE + TILE / 2;
        const z = r * TILE + TILE / 2;
        if (t === 1) {
          const walk = new THREE.Mesh(new THREE.BoxGeometry(TILE * 0.92, 0.05, TILE * 0.92), walkMat);
          walk.position.set(x, 0.025, z);
          scene.add(walk);
          if (lampCount < maxLamps && (c + r) % 5 === 0) {
            lampCount += 1;
            const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.2, 5), poleMat);
            pole.position.set(x + 3, 1.6, z + 3);
            scene.add(pole);
            const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.24, 6, 6), lampMat);
            lamp.position.set(x + 3, 3.25, z + 3);
            scene.add(lamp);
          }
        } else if (t === 3) {
          const park = new THREE.Mesh(new THREE.BoxGeometry(TILE * 0.9, 0.08, TILE * 0.9), parkMat);
          park.position.set(x, 0.04, z);
          scene.add(park);
          if ((c + r) % 2 === 0) {
            const tree = new THREE.Mesh(new THREE.ConeGeometry(1.1, 2.8, 6), treeMat);
            tree.position.set(x, 1.9, z);
            scene.add(tree);
            const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.9, 5), trunkMat);
            trunk.position.set(x, 0.45, z);
            scene.add(trunk);
          }
        } else if (t === 4) {
          const plaza = new THREE.Mesh(new THREE.BoxGeometry(TILE * 0.94, 0.05, TILE * 0.94), plazaMat);
          plaza.position.set(x, 0.03, z);
          scene.add(plaza);
        } else if (t === 2) {
          const downtown = c >= cx0 && c <= cx1 && r >= rz0 && r <= rz1;
          const h = downtown ? 14 + ((c * 7 + r * 11) % 30) : 6 + ((c * 5 + r * 9) % 14);
          const hue = downtown ? 250 + ((c + r) % 40) : 210 + ((c * 3 + r) % 50);
          const building = new THREE.Mesh(
            buildingGeo,
            new THREE.MeshLambertMaterial({ color: hslHex(hue, 35, 22 + (h % 10)) }),
          );
          building.scale.y = h;
          building.position.set(x, h / 2, z);
          scene.add(building);
          // Neon window strip (unlit so it always pops).
          const win = new THREE.Mesh(
            winGeo,
            new THREE.MeshBasicMaterial({
              color: downtown ? 0x66ccff : 0xff66aa,
              transparent: true,
              opacity: 0.85,
            }),
          );
          win.scale.y = Math.max(2.2, h * 0.72);
          win.position.set(x, h * 0.48, z + TILE * 0.42);
          scene.add(win);
          if (downtown && h > 18) {
            const roof = new THREE.Mesh(new THREE.BoxGeometry(TILE * 0.32, 0.7, TILE * 0.32), roofMat);
            roof.position.set(x, h + 0.35, z);
            scene.add(roof);
          }
          buildingBoxes.push({
            minX: x - TILE * 0.4,
            maxX: x + TILE * 0.4,
            minZ: z - TILE * 0.4,
            maxZ: z + TILE * 0.4,
          });
        }
      }
    }

    // Neon billboards
    for (let i = 0; i < 14; i += 1) {
      const spot = randomCellOf([1]);
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(4.5, 2.6, 0.18),
        new THREE.MeshBasicMaterial({ color: i % 2 ? 0x44aaff : 0xff44aa }),
      );
      board.position.set(spot.x, 5.2, spot.z);
      scene.add(board);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 5, 5), poleMat);
      pole.position.set(spot.x, 2.5, spot.z);
      scene.add(pole);
    }

    for (let i = 0; i < 8; i += 1) {
      const pier = new THREE.Mesh(
        new THREE.BoxGeometry(10, 0.35, 3.5),
        new THREE.MeshLambertMaterial({ color: 0x6a4a2a }),
      );
      pier.position.set(80 + i * 180, 0.25, WORLD_D - 8);
      scene.add(pier);
    }

    const carColors = [0xff6b6b, 0x5dffa0, 0x7ec8ff, 0xffe14d, 0xe9a7ff, 0xff9f43, 0xffffff, 0x66ffcc, 0xff66aa];
    let cid = 1;
    for (let i = 0; i < 48; i += 1) {
      const spot = randomCellOf([0]);
      const mesh = makeCarMesh(carColors[i % carColors.length], null);
      const ang = Math.random() > 0.5 ? 0 : Math.PI / 2;
      mesh.position.set(spot.x, 0, spot.z);
      mesh.rotation.y = -ang + Math.PI / 2;
      scene.add(mesh);
      cars.push({ id: cid++, x: spot.x, z: spot.z, angle: ang, color: carColors[i % carColors.length], takenBy: null, mesh });
    }

    // Cars parked right by spawn so the street never feels empty.
    for (let i = 0; i < 8; i += 1) {
      const x = me.x + 8 + i * 4.5;
      const z = me.z + (i % 2 === 0 ? 5.5 : -5.5);
      const mesh = makeCarMesh(carColors[i % carColors.length], null);
      mesh.position.set(x, 0, z);
      mesh.rotation.y = Math.PI / 2;
      scene.add(mesh);
      cars.push({ id: cid++, x, z, angle: 0, color: carColors[i % carColors.length], takenBy: null, mesh });
    }

    for (let i = 0; i < 40; i += 1) {
      const spot = randomCellOf([0, 1]);
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.7, 0.7, 0.7),
        new THREE.MeshBasicMaterial({ color: 0x5dffa0 }),
      );
      mesh.position.set(spot.x, 0.45, spot.z);
      scene.add(mesh);
      crates.push({ x: spot.x, z: spot.z, value: 40 + Math.floor(Math.random() * 120), taken: false, mesh });
    }

    const jobLabels = ["Pier drop", "Rooftop bag", "Tunnel crate", "Neon tip", "Dock envelope", "Alley case"];
    for (let i = 0; i < jobLabels.length; i += 1) {
      const spot = randomCellOf([0, 1, 4]);
      const beacon = new THREE.Mesh(
        new THREE.CylinderGeometry(0.25, 0.55, 2.2, 8),
        new THREE.MeshBasicMaterial({ color: 0xffe14d }),
      );
      beacon.position.set(spot.x, 1.3, spot.z);
      scene.add(beacon);
      const tag = makeLabelSprite(jobLabels[i], "#ffe14d");
      tag.position.set(spot.x, 3.2, spot.z);
      scene.add(tag);
      jobs.push({ x: spot.x, z: spot.z, pay: 180 + i * 70, label: jobLabels[i], done: false, beacon, tag });
    }

    for (let i = 0; i < 7; i += 1) {
      const spot = randomCellOf([0]);
      const mesh = makeCarMesh(0x3355dd, "PATROL");
      mesh.position.set(spot.x, 0, spot.z);
      scene.add(mesh);
      patrols.push({ x: spot.x, z: spot.z, angle: Math.random() * Math.PI * 2, chase: false, mesh });
    }

    // Sidewalk NPCs clustered near spawn + citywide.
    for (let i = 0; i < 32; i += 1) {
      const spot =
        i < 10
          ? { x: me.x + (Math.random() - 0.5) * 40, z: me.z + 8 + Math.random() * 28 }
          : randomCellOf([1, 4]);
      const hue = Math.floor(Math.random() * 360);
      const mesh = makeCharacter(hue, null, 0.95);
      mesh.position.set(spot.x, 0, spot.z);
      scene.add(mesh);
      npcs.push({
        x: spot.x,
        z: spot.z,
        angle: Math.random() * Math.PI * 2,
        hue,
        mesh,
        speed: 2.2 + Math.random() * 2.5,
        wait: Math.random() * 2,
      });
    }
  }

  const localFoot = makeCharacter(me.hue, null, 1.05);
  const localCar = makeCarMesh(hslHex(me.hue, 75, 50), null);
  localCar.visible = false;
  scene.add(localFoot);
  scene.add(localCar);
  const nameTag = makeLabelSprite("You", "#ffffff");
  nameTag.position.y = 2.25;
  localFoot.add(nameTag);

  function blocked(x, z, radius) {
    if (x < 2 || z < 2 || x > WORLD_W - 2 || z > WORLD_D - 2) return true;
    for (const b of buildingBoxes) {
      if (x + radius > b.minX && x - radius < b.maxX && z + radius > b.minZ && z - radius < b.maxZ) return true;
    }
    return false;
  }

  function sfx(name) {
    try {
      window.ArcadeAudio?.play(name);
    } catch {
      /* optional */
    }
  }

  function flash(text) {
    msgFlash = text;
    msgTimer = 2.4;
  }

  function syncHud() {
    hudCash.textContent = `$${me.cash}`;
    hudHeat.textContent = `Heat ${me.heat}`;
    hudMode.textContent = me.mode === "car" ? "In car" : "On foot";
    const n = 1 + others.filter((o) => o.userId !== myId).length;
    hudPlayers.textContent = `${n} online`;
  }

  function raiseHeat(n) {
    me.heat = Math.min(5, me.heat + n);
    me.heatCool = 7;
    syncHud();
  }

  function findNearCar() {
    let best = null;
    let bestD = 4.2;
    for (const car of cars) {
      if (car.takenBy && car.takenBy !== myId) continue;
      const d = Math.hypot(car.x - me.x, car.z - me.z);
      if (d < bestD) {
        bestD = d;
        best = car;
      }
    }
    return best;
  }

  function tryEnterExit() {
    if (me.mode === "car" && me.carId != null) {
      const car = cars.find((c) => c.id === me.carId);
      if (car) {
        car.takenBy = null;
        car.x = me.x;
        car.z = me.z;
        car.angle = me.angle;
        car.mesh.visible = true;
        car.mesh.position.set(me.x, 0, me.z);
        car.mesh.rotation.y = -me.angle + Math.PI / 2;
      }
      me.mode = "foot";
      me.carId = null;
      localFoot.visible = true;
      localCar.visible = false;
      me.x += Math.cos(me.angle + Math.PI / 2) * 2.2;
      me.z += Math.sin(me.angle + Math.PI / 2) * 2.2;
      flash("On foot.");
      sfx("click");
      syncHud();
      return;
    }
    const best = findNearCar();
    if (!best) {
      flash("Walk closer to a parked car.");
      return;
    }
    best.takenBy = myId || "local";
    best.mesh.visible = false;
    me.mode = "car";
    me.carId = best.id;
    me.x = best.x;
    me.z = best.z;
    me.angle = best.angle;
    localFoot.visible = false;
    localCar.visible = true;
    raiseHeat(1);
    flash("In car — E to get out.");
    sfx("boost");
    syncHud();
  }

  function ensureRemote(o) {
    let pack = remoteMeshes.get(o.userId);
    if (!pack) {
      const hue = o.hue ?? 200;
      const foot = makeCharacter(hue, o.displayName, 1);
      const car = makeCarMesh(hslHex(hue, 70, 50), o.displayName);
      const root = new THREE.Group();
      root.add(foot);
      root.add(car);
      car.visible = false;
      scene.add(root);
      pack = { root, foot, car };
      remoteMeshes.set(o.userId, pack);
    }
    return pack;
  }

  function updateRemotes() {
    const seen = new Set();
    for (const o of others) {
      if (o.userId === myId) continue;
      seen.add(o.userId);
      const pack = ensureRemote(o);
      pack.root.position.set(o.x, 0, o.y);
      const driving = o.mode === "car";
      pack.foot.visible = !driving;
      pack.car.visible = driving;
      const ang =
        o.facing === "left" ? Math.PI : o.facing === "up" ? -Math.PI / 2 : o.facing === "down" ? Math.PI / 2 : 0;
      pack.root.rotation.y = -ang + Math.PI / 2;
    }
    for (const [id, pack] of remoteMeshes) {
      if (!seen.has(id)) {
        scene.remove(pack.root);
        remoteMeshes.delete(id);
      }
    }
  }

  function update(dt) {
    const up = keys.ArrowUp || keys.KeyW || touchHeld.up;
    const down = keys.ArrowDown || keys.KeyS || touchHeld.down;
    const left = keys.ArrowLeft || keys.KeyA || touchHeld.left;
    const right = keys.ArrowRight || keys.KeyD || touchHeld.right;

    if (me.mode === "foot") {
      let dx = 0;
      let dz = 0;
      if (up) dz -= 1;
      if (down) dz += 1;
      if (left) dx -= 1;
      if (right) dx += 1;
      if (dx || dz) {
        const len = Math.hypot(dx, dz) || 1;
        dx /= len;
        dz /= len;
        const nx = me.x + dx * FOOT_SPEED * dt;
        const nz = me.z + dz * FOOT_SPEED * dt;
        if (!blocked(nx, me.z, 0.45)) me.x = nx;
        if (!blocked(me.x, nz, 0.45)) me.z = nz;
        me.angle = Math.atan2(dz, dx);
        if (Math.abs(dx) > Math.abs(dz)) me.facing = dx > 0 ? "right" : "left";
        else me.facing = dz > 0 ? "down" : "up";
      }
    } else {
      if (left) me.angle -= CAR_TURN * dt;
      if (right) me.angle += CAR_TURN * dt;
      let throttle = 0;
      if (up) throttle = 1;
      if (down) throttle = -0.55;
      const speed = CAR_SPEED * throttle;
      const nx = me.x + Math.cos(me.angle) * speed * dt;
      const nz = me.z + Math.sin(me.angle) * speed * dt;
      if (!blocked(nx, nz, 1.1)) {
        me.x = nx;
        me.z = nz;
      }
      const car = cars.find((c) => c.id === me.carId);
      if (car) {
        car.x = me.x;
        car.z = me.z;
        car.angle = me.angle;
      }
      if (Math.abs(Math.cos(me.angle)) > Math.abs(Math.sin(me.angle))) {
        me.facing = Math.cos(me.angle) > 0 ? "right" : "left";
      } else {
        me.facing = Math.sin(me.angle) > 0 ? "down" : "up";
      }
    }

    me.x = Math.max(3, Math.min(WORLD_W - 3, me.x));
    me.z = Math.max(3, Math.min(WORLD_D - 3, me.z));

    nearCar = me.mode === "foot" ? findNearCar() : null;
    if (me.mode === "car") {
      promptEl.hidden = false;
      promptEl.textContent = "Press E to get out and walk";
    } else if (nearCar) {
      promptEl.hidden = false;
      promptEl.textContent = "Press E to enter car";
    } else {
      promptEl.hidden = true;
    }

    for (const crate of crates) {
      if (crate.taken) continue;
      if (Math.hypot(crate.x - me.x, crate.z - me.z) < 1.6) {
        crate.taken = true;
        crate.mesh.visible = false;
        me.cash += crate.value;
        flash(`+$${crate.value} cash`);
        sfx("score");
        syncHud();
      }
    }
    for (const job of jobs) {
      if (job.done) continue;
      if (Math.hypot(job.x - me.x, job.z - me.z) < 2.2) {
        job.done = true;
        job.beacon.visible = false;
        job.tag.visible = false;
        me.cash += job.pay;
        flash(`${job.label}: +$${job.pay}`);
        sfx("win");
        syncHud();
      }
    }

    for (const p of patrols) {
      const dist = Math.hypot(p.x - me.x, p.z - me.z);
      p.chase = me.heat >= 2 && dist < 55;
      if (p.chase) {
        const ang = Math.atan2(me.z - p.z, me.x - p.x);
        p.angle = ang;
        const speed = 16 + me.heat * 3;
        const nx = p.x + Math.cos(ang) * speed * dt;
        const nz = p.z + Math.sin(ang) * speed * dt;
        if (!blocked(nx, nz, 1.1)) {
          p.x = nx;
          p.z = nz;
        }
        if (dist < 2.4) {
          const fine = 40 + me.heat * 20;
          me.cash = Math.max(0, me.cash - fine);
          me.heat = Math.max(0, me.heat - 1);
          flash(`Grid Patrol fine −$${fine}`);
          sfx("lose");
          me.x += Math.cos(ang + Math.PI) * 4;
          me.z += Math.sin(ang + Math.PI) * 4;
          syncHud();
        }
      } else {
        p.angle += (Math.random() - 0.5) * 0.6 * dt;
        const nx = p.x + Math.cos(p.angle) * 8 * dt;
        const nz = p.z + Math.sin(p.angle) * 8 * dt;
        if (!blocked(nx, nz, 1.1)) {
          p.x = nx;
          p.z = nz;
        } else p.angle += Math.PI / 2;
      }
      p.mesh.position.set(p.x, 0, p.z);
      p.mesh.rotation.y = -p.angle + Math.PI / 2;
      const mat = p.mesh.children[0]?.material;
      if (mat?.color) mat.color.setHex(p.chase ? 0xff3355 : 0x3355dd);
    }

    // NPCs wander sidewalks
    for (const n of npcs) {
      n.wait -= dt;
      if (n.wait > 0) continue;
      const nx = n.x + Math.cos(n.angle) * n.speed * dt;
      const nz = n.z + Math.sin(n.angle) * n.speed * dt;
      const c = Math.floor(nx / TILE);
      const r = Math.floor(nz / TILE);
      const t = cell(c, r);
      if ((t === 1 || t === 4) && !blocked(nx, nz, 0.4)) {
        n.x = nx;
        n.z = nz;
      } else {
        n.angle += Math.PI / 2 + (Math.random() - 0.5);
        n.wait = 0.4 + Math.random();
      }
      if (Math.random() < 0.002) n.wait = 1 + Math.random() * 2;
      n.mesh.position.set(n.x, 0, n.z);
      n.mesh.rotation.y = -n.angle + Math.PI / 2;
      n.mesh.position.y = Math.sin(bob * 8 + n.hue) * 0.03;
    }

    if (me.heat > 0) {
      me.heatCool -= dt;
      if (me.heatCool <= 0) {
        me.heat = Math.max(0, me.heat - 1);
        me.heatCool = 8;
        syncHud();
      }
    }
    if (msgTimer > 0) msgTimer -= dt;
    bob += dt;

    if (me.mode === "foot") {
      localFoot.visible = true;
      localCar.visible = false;
      localFoot.position.set(me.x, Math.sin(bob * 9) * 0.04, me.z);
      localFoot.rotation.y = -me.angle + Math.PI / 2;
    } else {
      localFoot.visible = false;
      localCar.visible = true;
      localCar.position.set(me.x, 0, me.z);
      localCar.rotation.y = -me.angle + Math.PI / 2;
    }
    followLight.position.set(me.x, 5, me.z);
    streetGlow.position.set(me.x + 8, 7, me.z + 6);

    for (const car of cars) {
      if (car.id === me.carId) continue;
      car.mesh.visible = !car.takenBy;
      if (!car.takenBy) {
        car.mesh.position.set(car.x, 0, car.z);
        car.mesh.rotation.y = -car.angle + Math.PI / 2;
      }
    }

    updateRemotes();

    // Chase camera — over-the-shoulder, looking ahead (not top-down).
    const back = camDist;
    const height = 2.85 + camDist * 0.08;
    const lookY = me.mode === "car" ? 1.25 : 1.55;
    const lookAhead = 4.5;
    const targetCam = new THREE.Vector3(
      me.x - Math.cos(me.angle) * back,
      height,
      me.z - Math.sin(me.angle) * back,
    );
    camera.position.lerp(targetCam, Math.min(1, dt * 6));
    camera.lookAt(
      me.x + Math.cos(me.angle) * lookAhead,
      lookY,
      me.z + Math.sin(me.angle) * lookAhead,
    );

    if (arcade && performance.now() - lastSend > 50) {
      lastSend = performance.now();
      arcade.sendToRoom("move", {
        x: me.x,
        y: me.z,
        facing: me.facing,
        mode: me.mode,
        cash: me.cash,
        heat: me.heat,
      });
    }
  }

  const overlay = document.createElement("canvas");
  const octx = overlay.getContext("2d");
  function drawHudOverlay() {
    const w = canvas.clientWidth || 800;
    const h = canvas.clientHeight || 480;
    if (overlay.width !== w || overlay.height !== h) {
      overlay.width = w;
      overlay.height = h;
      overlay.style.cssText =
        "position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:1;";
      if (!overlay.parentElement) canvas.parentElement.appendChild(overlay);
    }
    octx.clearRect(0, 0, w, h);
    const mw = 158;
    const mh = 118;
    const mx = w - mw - 14;
    const my = 14;
    octx.fillStyle = "rgba(0,0,0,0.72)";
    octx.fillRect(mx, my, mw, mh);
    octx.strokeStyle = "rgba(255,225,77,0.5)";
    octx.lineWidth = 2;
    octx.strokeRect(mx, my, mw, mh);
    const sx = mw / WORLD_W;
    const sy = mh / WORLD_D;
    octx.fillStyle = "#5dffa0";
    octx.fillRect(mx + me.x * sx - 2.5, my + me.z * sy - 2.5, 5, 5);
    octx.fillStyle = "#7ec8ff";
    for (const o of others) {
      if (o.userId === myId) continue;
      octx.fillRect(mx + o.x * sx - 1.5, my + o.y * sy - 1.5, 3, 3);
    }
    octx.fillStyle = "#ff88cc";
    for (const n of npcs) {
      octx.fillRect(mx + n.x * sx - 1, my + n.z * sy - 1, 2, 2);
    }
    if (msgTimer > 0) {
      octx.fillStyle = `rgba(0,0,0,${Math.min(0.82, msgTimer)})`;
      octx.fillRect(w * 0.16, 18, w * 0.68, 44);
      octx.strokeStyle = "#ffe14d";
      octx.strokeRect(w * 0.16, 18, w * 0.68, 44);
      octx.fillStyle = "#ffe14d";
      octx.font = "800 20px sans-serif";
      octx.textAlign = "center";
      octx.fillText(msgFlash, w / 2, 48);
    }
  }

  function resize() {
    const w = canvas.clientWidth || canvas.width;
    const h = canvas.clientHeight || canvas.height;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  function frame(ts) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (ts - (lastTs || ts)) / 1000);
    lastTs = ts;
    resize();
    update(dt);
    renderer.render(scene, camera);
    drawHudOverlay();
  }

  window.addEventListener("keydown", (e) => {
    keys[e.code] = true;
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    if (e.code === "KeyE" || e.code === "Space") {
      e.preventDefault();
      tryEnterExit();
    }
    if (e.code === "KeyH" && me.mode === "car") {
      arcade?.sendToRoom("horn", {});
      sfx("click");
      flash("Horn");
    }
  });
  window.addEventListener("keyup", (e) => {
    keys[e.code] = false;
  });

  document.querySelectorAll("#touch .pad").forEach((btn) => {
    const act = btn.getAttribute("data-act");
    const down = (e) => {
      e.preventDefault();
      if (act === "enter") tryEnterExit();
      else if (act === "horn") {
        if (me.mode === "car") {
          arcade?.sendToRoom("horn", {});
          flash("Horn");
        }
      } else if (act) touchHeld[act] = true;
    };
    const up = (e) => {
      e.preventDefault();
      if (act && act !== "enter" && act !== "horn") touchHeld[act] = false;
    };
    btn.addEventListener("pointerdown", down);
    btn.addEventListener("pointerup", up);
    btn.addEventListener("pointerleave", up);
    btn.addEventListener("pointercancel", up);
  });

  document.getElementById("zoomIn").addEventListener("click", () => {
    camDist = Math.max(6, camDist * 0.85);
  });
  document.getElementById("zoomOut").addEventListener("click", () => {
    camDist = Math.min(28, camDist * 1.15);
  });
  document.getElementById("camReset").addEventListener("click", () => {
    camDist = 11;
  });

  chatForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const body = chatInput.value.trim();
    if (!body) return;
    arcade?.sendToRoom("chat", { body });
    chatInput.value = "";
    sfx("click");
  });
  document.getElementById("restartBtn").addEventListener("click", () => {
    if (me.mode === "car" && me.carId != null) {
      const car = cars.find((c) => c.id === me.carId);
      if (car) car.takenBy = null;
    }
    me.x = 12 * TILE + TILE / 2;
    me.z = 12 * TILE + TILE / 2;
    me.mode = "foot";
    me.carId = null;
    me.cash = 0;
    me.heat = 0;
    me.heatCool = 0;
    me.angle = 0;
    localFoot.visible = true;
    localCar.visible = false;
    flash("Run restarted.");
    syncHud();
  });
  document.getElementById("exitBtn").addEventListener("click", () => arcade?.exit());

  buildCity();
  // Place chase cam immediately so the first frame is over-the-shoulder.
  camera.position.set(me.x - Math.cos(me.angle) * camDist, 3.6, me.z - Math.sin(me.angle) * camDist);
  camera.lookAt(me.x + Math.cos(me.angle) * 4, 1.5, me.z + Math.sin(me.angle) * 4);
  localFoot.position.set(me.x, 0, me.z);
  syncHud();

  try {
    arcade = await ArcadeSDK.init();
    myName = arcade.player.displayName || "You";
    myId = arcade.player.id || "";
    const fresh = makeLabelSprite(myName, "#ffffff");
    nameTag.material.map = fresh.material.map;
    nameTag.material.needsUpdate = true;
    statusEl.textContent = `Welcome ${myName} — loading city…`;
    arcade.setStatus("Night Grid");
    arcade.onRoomEvent((event, payload) => {
      if (event === "players" && payload?.players) {
        others = payload.players;
        syncHud();
      }
      if (event === "bubble" && payload?.body) flash(`${payload.displayName}: ${payload.body}`);
      if (event === "horn") sfx("click");
    });
    await arcade.joinMatch({ roomName: "night_grid", mode: "quick" });
    statusEl.textContent = "Online — walk the neon streets, jack a ride, hop out anytime.";
    sfx("click");
  } catch (err) {
    statusEl.textContent = "Offline city — multiplayer unavailable, local streets still run.";
    console.warn(err);
  }

  requestAnimationFrame(frame);
})();

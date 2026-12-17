/* global ArcadeSDK, ArcadeBoard3D, THREE */
(() => {
  const SLOT_DEFS = [
    { id: "engL", name: "Port Engine", kind: "engine", x: -3.55, z: 2.3 },
    { id: "engR", name: "Star Engine", kind: "engine", x: -1.2, z: 2.3 },
    { id: "axisL", name: "Port Wing", kind: "axis", x: 1.2, z: 2.3 },
    { id: "axisR", name: "Star Wing", kind: "axis", x: 3.55, z: 2.3 },
    { id: "radio", name: "Tower", kind: "radio", x: 0, z: 0.65 },
    { id: "gear", name: "Gear", kind: "gear", x: -3.55, z: -0.9 },
    { id: "flaps", name: "Flaps", kind: "flaps", x: -1.2, z: -0.9 },
    { id: "brakes", name: "Brakes", kind: "brakes", x: 1.25, z: -0.9 },
    { id: "yawn", name: "Yawn", kind: "yawn", x: 3.55, z: -0.9 },
  ];

  const statusEl = document.getElementById("status");
  const hudEl = document.getElementById("hud");
  const dockEl = document.getElementById("dock");
  const overlay = document.getElementById("overlay");
  const screenMenu = document.getElementById("screenMenu");
  const screenHow = document.getElementById("screenHow");
  const screenResult = document.getElementById("screenResult");
  const pip = document.getElementById("pip");
  const canvas = document.getElementById("table");

  if (!window.ArcadeBoard3D || !window.THREE) {
    statusEl.textContent = "3D board failed to load.";
    return;
  }

  const board3 = ArcadeBoard3D.createTableScene(canvas, {
    bg: 0x070d14,
    tableColor: 0x1b2836,
    tableSize: 22,
    camDist: 12.0,
    minRadius: 5,
    maxRadius: 28,
    camHeight: 11.5,
    camTargetY: 0.2,
    fov: 48,
  });
  if (THREE.SRGBColorSpace && "outputColorSpace" in board3.renderer) {
    board3.renderer.outputColorSpace = THREE.SRGBColorSpace;
  }
  const { scene, camera } = board3;
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();

  let arcade = null;
  let slots = [];
  let youDice = [];
  let aiDice = [];
  let selected = null;
  let undoStack = [];
  let round = 1;
  let pos = 0;
  let tilt = 0;
  let maydays = 0;
  let gear = false;
  let flaps = false;
  let brakes = false;
  let tower = 4;
  let phase = "menu";
  let paused = false;
  let over = false;
  let clock = 0;
  let howFrom = "menu";
  let plane = null;
  let lights = [];
  let note = "Harbor Field is ahead.";

  function clamp(n, a, b) {
    return Math.max(a, Math.min(b, n));
  }

  function rollDie() {
    return 1 + Math.floor(Math.random() * 6);
  }

  function slotBy(id) {
    return slots.find((slot) => slot.id === id);
  }

  function slotOpen(slot) {
    if (slot.kind === "gear" && gear) return false;
    if (slot.kind === "flaps" && flaps) return false;
    if (slot.kind === "brakes" && brakes) return false;
    if (slot.kind === "yawn") return slot.dice.length < 4;
    return !slot.die;
  }

  function accepts(slot, value) {
    if (!slotOpen(slot)) return false;
    if (slot.kind === "radio") return value === tower;
    if (slot.kind === "gear") return value <= 3;
    if (slot.kind === "flaps") return value >= 4;
    if (slot.kind === "brakes") return value >= 5;
    return true;
  }

  function whyNot(slot, value) {
    if (!slotOpen(slot)) return `${slot.name} is already set.`;
    if (slot.kind === "radio") return `Tower wants ${tower}, not ${value}.`;
    if (slot.kind === "gear") return "Gear takes a 1, 2, or 3.";
    if (slot.kind === "flaps") return "Flaps take a 4, 5, or 6.";
    if (slot.kind === "brakes") return "Brakes take a 5 or 6.";
    return "That die does not fit.";
  }

  function wantSum() {
    const roundsLeft = Math.max(1, 5 - round);
    const need = Math.max(0, 16 - pos);
    const wantAdv = clamp(Math.round(need / roundsLeft), 1, 8);
    return wantAdv + 4;
  }

  function labelSprite(text, bg, fg) {
    const paint = document.createElement("canvas");
    paint.width = 256;
    paint.height = 64;
    const ctx = paint.getContext("2d");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 256, 64);
    ctx.fillStyle = fg;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    let size = 26;
    ctx.font = `700 ${size}px sans-serif`;
    while (ctx.measureText(text).width > 240 && size > 14) {
      size -= 1;
      ctx.font = `700 ${size}px sans-serif`;
    }
    ctx.fillText(text, 128, 32);
    const tex = new THREE.CanvasTexture(paint);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
    sprite.scale.set(1.35, 0.34, 1);
    return sprite;
  }

  function dieTexture(text, dark) {
    const paint = document.createElement("canvas");
    paint.width = 128;
    paint.height = 128;
    const ctx = paint.getContext("2d");
    ctx.fillStyle = dark ? "#1c2633" : "#f4efe4";
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = dark ? "#9fb0c4" : "#1a120c";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "700 72px sans-serif";
    ctx.fillText(text, 64, 68);
    const tex = new THREE.CanvasTexture(paint);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function buildScene() {
    SLOT_DEFS.forEach((def) => {
      const mesh = ArcadeBoard3D.makeRoundedBox(1.2, 0.22, 0.9, 0x243140);
      mesh.position.set(def.x, 0.12, def.z);
      mesh.userData.pick = { type: "slot", id: def.id };
      const tag = labelSprite(def.name, "#101820", "#ffd98a");
      tag.position.set(def.x, 0.85, def.z);
      scene.add(mesh);
      scene.add(tag);
      const lamp = new THREE.Mesh(
        new THREE.SphereGeometry(0.1, 16, 12),
        new THREE.MeshStandardMaterial({ color: 0x223044, emissive: 0x061018, roughness: 0.4 }),
      );
      lamp.position.set(def.x, 0.32, def.z + 0.34);
      scene.add(lamp);
      slots.push({ ...def, mesh, lamp, die: null, dice: [] });
    });

    plane = new THREE.Group();
    const body = ArcadeBoard3D.makeRoundedBox(0.42, 0.32, 1.7, 0xf7f4ee);
    const wing = ArcadeBoard3D.makeRoundedBox(2.3, 0.08, 0.4, 0xd5dbe6);
    const tail = ArcadeBoard3D.makeRoundedBox(0.72, 0.08, 0.26, 0xd5dbe6);
    const fin = ArcadeBoard3D.makeRoundedBox(0.08, 0.38, 0.28, 0xf0b429);
    const nose = ArcadeBoard3D.makeRoundedBox(0.28, 0.2, 0.36, 0xf0b429);
    wing.position.set(0, 0.02, 0.15);
    tail.position.set(0, 0.12, -0.72);
    fin.position.set(0, 0.28, -0.72);
    nose.position.set(0, 0, 0.95);
    plane.add(body, wing, tail, fin, nose);
    plane.position.set(0, 1.05, -1.7);
    scene.add(plane);

    const strip = ArcadeBoard3D.makeRoundedBox(2.4, 0.06, 5.2, 0x121a24);
    strip.position.set(0, 0.06, -4.1);
    scene.add(strip);
    for (let i = 0; i < 8; i += 1) {
      const lamp = ArcadeBoard3D.makeRoundedBox(0.12, 0.08, 0.28, 0xff5533);
      lamp.material.emissive = new THREE.Color(0xff2200);
      lamp.position.set(i % 2 === 0 ? -0.85 : 0.85, 0.14, -2.2 - i * 0.55);
      scene.add(lamp);
      lights.push(lamp);
    }
  }

  function makeDie(value, owner, index) {
    const dark = owner === "ai";
    const materials = [0, 1, 2, 3, 4, 5].map(() => new THREE.MeshStandardMaterial({
      map: dieTexture(dark ? "?" : String(value), dark),
      roughness: 0.45,
    }));
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.58, 0.58), materials);
    mesh.castShadow = true;
    mesh.userData.pick = { type: "die", owner, index };
    scene.add(mesh);
    const die = { value, owner, index, mesh, slot: null, hop: 1, home: { x: 0, y: 0.5, z: 0 } };
    mesh.position.set(0, 2.2, owner === "you" ? 4.5 : -1);
    return die;
  }

  function showDieFace(die) {
    const dark = die.owner === "ai" && !die.slot;
    const tex = dieTexture(dark ? "?" : String(die.value), dark);
    for (const material of die.mesh.material) {
      material.map = tex;
      material.needsUpdate = true;
    }
  }

  function dieHome(die) {
    if (!die.slot) {
      if (die.owner === "you") return { x: -2.4 + die.index * 1.6, y: 0.48, z: 4.5 };
      return { x: -7.15, y: 0.48, z: -0.55 + die.index * 0.85 };
    }
    const slot = slotBy(die.slot);
    if (slot.kind === "yawn") {
      const index = Math.max(0, slot.dice.indexOf(die));
      return { x: slot.x - 0.42 + index * 0.3, y: 0.55, z: slot.z };
    }
    return { x: slot.x, y: 0.52, z: slot.z };
  }

  function clearDice() {
    for (const die of [...youDice, ...aiDice]) scene.remove(die.mesh);
    youDice = [];
    aiDice = [];
    undoStack = [];
    selected = null;
  }

  function beginRound() {
    if (over) return;
    clearDice();
    for (const slot of slots) {
      slot.die = null;
      slot.dice = [];
    }
    tower = 2 + Math.floor(Math.random() * 4);
    youDice = [0, 1, 2, 3].map((index) => makeDie(rollDie(), "you", index));
    aiDice = [0, 1, 2, 3].map((index) => makeDie(rollDie(), "ai", index));
    phase = "place";
    note = round === 1
      ? "Co-pilot: match the tower and level the wings. I will chase the airspeed."
      : "Co-pilot: place what you can. I will fill the gaps.";
    statusEl.textContent = `Leg ${round}. Tower wants ${tower}. Aim the engines at ${wantSum()}.`;
    refresh();
  }

  function startFlight() {
    clearDice();
    round = 1;
    pos = 0;
    tilt = 0;
    maydays = 0;
    gear = false;
    flaps = false;
    brakes = false;
    over = false;
    paused = false;
    phase = "place";
    overlay.hidden = true;
    note = "Harbor Field, you are cleared for the approach.";
    beginRound();
    arcade?.setStatus("Flying Twin Cockpit");
  }

  function placeDie(die, slot) {
    if (phase !== "place" || die.owner !== "you" || die.slot) return;
    if (!accepts(slot, die.value)) {
      statusEl.textContent = whyNot(slot, die.value);
      return;
    }
    die.slot = slot.id;
    die.hop = 1;
    if (slot.kind === "yawn") slot.dice.push(die);
    else slot.die = die;
    undoStack.push(die);
    selected = null;
    if (youDice.every((item) => item.slot)) note = "All four dice are down. Hand off to your co-pilot.";
    else note = `${slot.name} takes ${die.value}.`;
    refresh();
  }

  function undo() {
    if (phase !== "place") return;
    const die = undoStack.pop();
    if (!die) return;
    const slot = slotBy(die.slot);
    if (slot.kind === "yawn") slot.dice = slot.dice.filter((item) => item !== die);
    else if (slot.die === die) slot.die = null;
    die.slot = null;
    die.hop = 0.6;
    selected = die;
    note = "Pulled that die back.";
    refresh();
  }

  function planAi() {
    const pool = aiDice.map((die) => ({ die, used: false }));
    const reserved = {};
    const moves = [];
    function take(pred) {
      const item = pool.find((entry) => !entry.used && pred(entry.die.value));
      if (!item) return null;
      item.used = true;
      return item.die;
    }
    function singleFree(id) {
      const slot = slotBy(id);
      if (!slotOpen(slot)) return false;
      if (reserved[id]) return false;
      return true;
    }
    function assign(id, die) {
      reserved[id] = die;
      moves.push({ die, id });
    }

    if (singleFree("radio")) {
      const die = take((value) => value === tower);
      if (die) assign("radio", die);
    }

    const eL = singleFree("engL");
    const eR = singleFree("engR");
    const want = wantSum();
    if (eL && eR) {
      const avail = pool.filter((entry) => !entry.used);
      let best = null;
      for (let i = 0; i < avail.length; i += 1) {
        for (let j = 0; j < avail.length; j += 1) {
          if (i === j) continue;
          const sum = avail[i].die.value + avail[j].die.value;
          const score = Math.abs(sum - want);
          if (!best || score < best.score) best = { i, j, score };
        }
      }
      if (best) {
        avail[best.i].used = true;
        avail[best.j].used = true;
        assign("engL", avail[best.i].die);
        assign("engR", avail[best.j].die);
      }
    } else if (eL || eR) {
      const other = (eL ? slotBy("engR").die : slotBy("engL").die)?.value;
      const target = other == null ? Math.round(want / 2) : want - other;
      const avail = pool.filter((entry) => !entry.used);
      let best = null;
      for (const entry of avail) {
        const score = Math.abs(entry.die.value - target);
        if (!best || score < best.score) best = { entry, score };
      }
      if (best) {
        best.entry.used = true;
        assign(eL ? "engL" : "engR", best.entry.die);
      }
    }

    const aL = singleFree("axisL");
    const aR = singleFree("axisR");
    if (aL && aR) {
      const avail = pool.filter((entry) => !entry.used);
      let best = null;
      for (let i = 0; i < avail.length; i += 1) {
        for (let j = 0; j < avail.length; j += 1) {
          if (i === j) continue;
          const left = avail[i].die.value;
          const right = avail[j].die.value;
          const nextTilt = clamp(tilt + (right - left), -5, 5);
          const score = Math.abs(nextTilt) * 5 + Math.abs(right - left);
          if (!best || score < best.score) best = { i, j, score };
        }
      }
      if (best) {
        avail[best.i].used = true;
        avail[best.j].used = true;
        assign("axisL", avail[best.i].die);
        assign("axisR", avail[best.j].die);
      }
    } else if (aL || aR) {
      const other = (aL ? slotBy("axisR").die : slotBy("axisL").die)?.value;
      const avail = pool.filter((entry) => !entry.used);
      let best = null;
      for (const entry of avail) {
        const nextTilt = aL
          ? clamp(tilt + ((other ?? entry.die.value) - entry.die.value), -5, 5)
          : clamp(tilt + (entry.die.value - (other ?? entry.die.value)), -5, 5);
        const score = Math.abs(nextTilt);
        if (!best || score < best.score) best = { entry, score };
      }
      if (best) {
        best.entry.used = true;
        assign(aL ? "axisL" : "axisR", best.entry.die);
      }
    }

    if (singleFree("gear")) {
      const die = take((value) => value <= 3);
      if (die) assign("gear", die);
    }
    if (singleFree("flaps")) {
      const die = take((value) => value >= 4);
      if (die) assign("flaps", die);
    }
    if (singleFree("brakes")) {
      const die = take((value) => value >= 5);
      if (die) assign("brakes", die);
    }

    for (const id of ["engL", "engR", "axisL", "axisR"]) {
      if (!singleFree(id)) continue;
      const die = take(() => true);
      if (die) assign(id, die);
    }

    while (pool.some((entry) => !entry.used)) {
      const yawnCount = slotBy("yawn").dice.length + moves.filter((move) => move.id === "yawn").length;
      if (yawnCount >= 4) break;
      const die = take(() => true);
      if (!die) break;
      moves.push({ die, id: "yawn" });
    }
    return moves;
  }

  function playMoves(moves, done) {
    let index = 0;
    const step = () => {
      if (over) return;
      if (index >= moves.length) {
        done();
        return;
      }
      const move = moves[index];
      index += 1;
      const slot = slotBy(move.id);
      move.die.slot = move.id;
      move.die.hop = 1;
      showDieFace(move.die);
      if (slot.kind === "yawn") slot.dice.push(move.die);
      else slot.die = move.die;
      note = `Co-pilot places ${move.die.value} on ${slot.name}.`;
      statusEl.textContent = note;
      refresh();
      window.setTimeout(step, 320);
    };
    step();
  }

  function handoff() {
    if (phase !== "place") return;
    if (!youDice.every((die) => die.slot)) {
      statusEl.textContent = "Place all four dice. The yawn tray takes leftovers.";
      return;
    }
    phase = "ai";
    selected = null;
    note = "Co-pilot is working the panel.";
    refresh();
    const moves = planAi();
    window.setTimeout(() => playMoves(moves, resolveRound), 280);
  }

  function finishFlight(success, message, score) {
    if (over) return;
    over = true;
    phase = "over";
    document.getElementById("resultTitle").textContent = success ? "Wheels on Harbor Field" : "Approach broken";
    document.getElementById("resultBody").textContent = `${message} Position ${pos}, tilt ${tilt}, maydays ${maydays}.`;
    screenMenu.hidden = true;
    screenHow.hidden = true;
    screenResult.hidden = false;
    overlay.hidden = false;
    dockEl.hidden = true;
    statusEl.textContent = message;
    if (arcade) arcade.submitScore(score).catch(() => {});
    arcade?.setStatus(success ? "Landed at Harbor Field" : "Approach broken");
    refresh();
  }

  function resolveRound() {
    if (over) return;
    phase = "resolve";
    const lines = [];
    const engL = slotBy("engL").die;
    const engR = slotBy("engR").die;
    const axisL = slotBy("axisL").die;
    const axisR = slotBy("axisR").die;
    if (!engL || !engR) {
      maydays += 1;
      lines.push("An engine sat empty.");
    }
    if (!axisL || !axisR) {
      tilt = clamp(tilt + (Math.random() < 0.5 ? -1 : 1), -5, 5);
      lines.push("A wing was open, so the nose wandered.");
    } else {
      tilt = clamp(tilt + (axisR.value - axisL.value), -5, 5);
    }
    if (Math.abs(tilt) >= 5) {
      finishFlight(false, "The wings stalled in a hard bank.", Math.max(1, pos * 25 + round * 10));
      return;
    }
    const radio = slotBy("radio").die;
    if (!radio || radio.value !== tower) {
      maydays += 1;
      lines.push(`Tower called ${tower} and did not hear it.`);
    } else lines.push("Tower cleared the leg.");
    if (maydays >= 2) {
      finishFlight(false, "Two maydays. Harbor Field waved you off.", Math.max(1, pos * 25 + round * 10));
      return;
    }
    if (slotBy("gear").die) gear = true;
    if (slotBy("flaps").die) flaps = true;
    if (slotBy("brakes").die) brakes = true;

    const sum = (engL ? engL.value : 0) + (engR ? engR.value : 0);
    let advance = clamp(sum - 4, 1, 8);
    if (round < 4) {
      if (pos + advance >= 13) {
        if (brakes) {
          pos = Math.min(pos + advance, 12);
          lines.push("Brakes held you short of the runway.");
        } else {
          pos += advance;
          finishFlight(false, "You reached the runway before the final leg.", Math.max(1, pos * 25));
          return;
        }
      } else {
        pos += advance;
        lines.push(`Engines ${sum} advance you ${advance}.`);
      }
    } else {
      pos += advance;
      if (!gear) {
        finishFlight(false, "The gear was still up at the threshold.", Math.max(1, pos * 20));
        return;
      }
      if (!flaps) {
        finishFlight(false, "The flaps were never set.", Math.max(1, pos * 20));
        return;
      }
      if (pos > 18) {
        if (brakes) {
          pos -= 4;
          lines.push("Brakes dumped the extra speed.");
          if (pos > 18) {
            finishFlight(false, "Even the brakes could not slow the landing.", Math.max(1, pos * 20));
            return;
          }
        } else {
          finishFlight(false, "Too fast over the numbers, and the brakes were off.", Math.max(1, pos * 20));
          return;
        }
      }
      if (pos < 13) {
        finishFlight(false, "Short of the runway.", Math.max(1, pos * 25));
        return;
      }
      let score = 1000 - maydays * 80 - Math.abs(tilt) * 35 - Math.abs(pos - 16) * 20;
      if (!brakes) score -= 40;
      score = Math.max(100, Math.round(score));
      finishFlight(true, `You roll it on. ${lines.join(" ")}`, score);
      return;
    }

    lines.push(`Position ${pos}. Tilt ${tilt}.`);
    note = lines.join(" ");
    statusEl.textContent = note;
    refresh();
    round += 1;
    window.setTimeout(() => {
      if (!over) beginRound();
    }, 900);
  }

  function renderHud() {
    hudEl.innerHTML = `
      <div class="stat"><span>Leg</span><b>${Math.min(round, 4)}/4</b></div>
      <div class="stat"><span>Tower</span><b>${phase === "menu" ? "—" : tower}</b></div>
      <div class="stat"><span>Engines</span><b>${wantSum()}</b></div>
      <div class="stat"><span>Tilt</span><b>${tilt}</b></div>
      <div class="stat"><span>Mayday</span><b>${maydays}</b></div>`;
    pip.style.left = `${clamp((pos / 18) * 100, 0, 96)}%`;
  }

  function refresh() {
    renderHud();
    if (phase !== "place" && phase !== "ai" && phase !== "resolve") {
      if (phase !== "over") dockEl.hidden = true;
      return;
    }
    dockEl.hidden = false;
    const diceButtons = youDice.map((die) => {
      const mark = die.slot ? `${die.value} ✓` : String(die.value);
      const on = selected === die ? "on" : "";
      return `<button type="button" class="${on}" data-act="die" data-i="${die.index}" ${die.slot ? "disabled" : ""}>${mark}</button>`;
    }).join("");
    const slotButtons = slots.map((slot) => {
      const closed = !slotOpen(slot) && !(selected && !accepts(slot, selected.value));
      const shown = slot.kind === "yawn"
        ? `${slot.name} ${slot.dice.length}`
        : `${slot.name}${slot.die ? ` · ${slot.die.value}` : ""}`;
      const legal = phase === "place" && selected && accepts(slot, selected.value);
      return `<button type="button" data-act="slot" data-id="${slot.id}" ${legal ? "" : "disabled"}>${shown}${closed && !slot.die && slot.kind !== "yawn" ? " · set" : ""}</button>`;
    }).join("");
    const ready = youDice.length > 0 && youDice.every((die) => die.slot);
    dockEl.innerHTML = `
      <p>${note}</p>
      <div class="dock-btns">${diceButtons}</div>
      <div class="dock-btns" style="margin-top:0.45rem">${slotButtons}</div>
      <div class="dock-btns" style="margin-top:0.45rem">
        <button type="button" class="ghost" data-act="undo" ${undoStack.length && phase === "place" ? "" : "disabled"}>Undo</button>
        <button type="button" data-act="hand" ${ready && phase === "place" ? "" : "disabled"}>Hand off</button>
      </div>`;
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
    if (phase !== "place" || paused || over) return;
    const hit = pickAt(event);
    if (!hit) return;
    if (hit.type === "die" && hit.owner === "you") {
      const die = youDice[hit.index];
      if (!die.slot) selected = die;
      refresh();
      return;
    }
    if (hit.type === "slot") {
      if (!selected) {
        statusEl.textContent = "Select one of your dice first.";
        return;
      }
      placeDie(selected, slotBy(hit.id));
    }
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
    canvas.style.cursor = hit ? "pointer" : "default";
  });

  dockEl.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button || phase !== "place" || paused) return;
    if (button.dataset.act === "die") {
      const die = youDice[Number(button.dataset.i)];
      if (die && !die.slot) selected = die;
      refresh();
    }
    if (button.dataset.act === "slot" && selected) placeDie(selected, slotBy(button.dataset.id));
    if (button.dataset.act === "undo") undo();
    if (button.dataset.act === "hand") handoff();
  });

  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      if (!screenHow.hidden) hideHow();
      else selected = null;
      refresh();
      return;
    }
    if (phase !== "place" || paused) return;
    if (event.key >= "1" && event.key <= "4") {
      const die = youDice[Number(event.key) - 1];
      if (die && !die.slot) selected = die;
      refresh();
    }
    if (event.key === "u" || event.key === "U") undo();
    if (event.key === "Enter") handoff();
  });

  function showMenu() {
    phase = "menu";
    overlay.hidden = false;
    screenMenu.hidden = false;
    screenHow.hidden = true;
    screenResult.hidden = true;
    dockEl.hidden = true;
    statusEl.textContent = "Four legs to Harbor Field. Your co-pilot has the other yoke.";
    renderHud();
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
    if (howFrom === "play" && !over && phase !== "menu") {
      overlay.hidden = true;
      paused = false;
      return;
    }
    if (over) {
      screenResult.hidden = false;
      return;
    }
    showMenu();
  }

  function leave() {
    if (arcade) arcade.exit();
    else statusEl.textContent = "Exit is available when launched from ArcadeHub.";
  }

  document.getElementById("playBtn").addEventListener("click", startFlight);
  document.getElementById("howBtn").addEventListener("click", () => showHow(phase === "menu" || over ? "menu" : "play"));
  document.getElementById("howBackBtn").addEventListener("click", hideHow);
  document.getElementById("exitBtn").addEventListener("click", leave);
  document.getElementById("againBtn").addEventListener("click", startFlight);
  document.getElementById("restartBtn")?.addEventListener("click", startFlight);
  document.getElementById("resultExit").addEventListener("click", leave);

  buildScene();
  new ResizeObserver(() => board3.resize()).observe(canvas);
  board3.resize();
  showMenu();

  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    clock += dt;
    for (const die of [...youDice, ...aiDice]) {
      die.home = dieHome(die);
      if (die.hop > 0) die.hop = Math.max(0, die.hop - dt * 1.6);
      const arc = Math.sin(Math.min(1, die.hop) * Math.PI) * 0.9;
      const lift = selected === die ? 0.28 : 0;
      ArcadeBoard3D.animateTo(die.mesh, { x: die.home.x, y: die.home.y + arc + lift, z: die.home.z }, 0.2);
      if (selected === die) ArcadeBoard3D.pulseScale(die.mesh, clock, 1, 0.06);
      else die.mesh.scale.set(1, 1, 1);
    }
    for (const slot of slots) {
      let color = 0x223044;
      let glow = 0x061018;
      if ((slot.kind === "gear" && gear) || (slot.kind === "flaps" && flaps) || (slot.kind === "brakes" && brakes)) {
        color = 0x1f8f56;
        glow = 0x1f8f56;
      } else if (slot.die || slot.dice.length) {
        color = 0xc48a2a;
        glow = 0xffaa33;
      } else if (selected && accepts(slot, selected.value)) {
        color = 0x2f6f4a;
        glow = 0x39d98a;
      }
      slot.lamp.material.color.set(color);
      slot.lamp.material.emissive.set(glow);
      slot.mesh.material.emissive = slot.mesh.material.emissive || new THREE.Color();
      slot.mesh.material.emissive.set(selected && accepts(slot, selected.value) ? 0x143222 : 0x000000);
    }
    if (plane) {
      const travel = clamp(pos / 16, 0, 1.15);
      ArcadeBoard3D.animateTo(plane, {
        x: tilt * 0.08,
        y: 1.12 - travel * 0.55,
        z: -1.7 - travel * 4.6,
      }, 0.08);
      plane.rotation.z = -tilt * 0.07;
      plane.rotation.x = 0.08 + travel * 0.12;
    }
    lights.forEach((lamp, index) => {
      const on = Math.sin(clock * 5 + index) > 0;
      lamp.material.emissive.set(on ? 0xff3300 : 0x2a0a00);
      lamp.material.color.set(on ? 0xff7744 : 0x551100);
    });
    board3.render(dt);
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
      arcade.setStatus("Twin Cockpit");
      if (phase === "menu") statusEl.textContent = `Hi ${arcade.player.displayName} — take the left seat.`;
    } catch {
      /* Playable outside the ArcadeHub iframe. */
    }
  })();
})();

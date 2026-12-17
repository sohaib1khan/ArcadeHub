/* global ArcadeSDK, ArcadeBoard3D, THREE */
(() => {
  const COLORS = [
    { id: "coral", hex: 0xe85d4c, name: "Coral" },
    { id: "azure", hex: 0x3aa0e8, name: "Azure" },
    { id: "amber", hex: 0xf0b429, name: "Amber" },
    { id: "jade", hex: 0x3cba7a, name: "Jade" },
  ];
  const FACTORIES = [
    { x: -2.55, z: -2.35 },
    { x: 2.55, z: -2.35 },
    { x: 2.55, z: 1.45 },
    { x: -2.55, z: 1.45 },
  ];
  const CENTER = { x: 0, z: -0.45 };
  const FLOOR_PENALTY = [1, 1, 2, 2, 3, 3];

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

  const board3 = ArcadeBoard3D.createTableScene(canvas, {
    bg: 0x102033,
    tableColor: 0xd5d0c6,
    tableSize: 22,
    camDist: 12.2,
    camHeight: 14.2,
    camTargetY: 0,
    fov: 46,
    minRadius: 6,
    maxRadius: 30,
  });
  board3.key.intensity = 1.35;
  if (THREE.SRGBColorSpace && "outputColorSpace" in board3.renderer) {
    board3.renderer.outputColorSpace = THREE.SRGBColorSpace;
  }
  const { scene, camera } = board3;
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();

  let arcade = null;
  let you = null;
  let rival = null;
  let bag = [];
  let lid = [];
  let factories = [[], [], [], []];
  let center = [];
  let tiles = [];
  let dawnInCenter = true;
  let first = "you";
  let turn = "you";
  let round = 1;
  let phase = "menu";
  let selection = null;
  let paused = false;
  let over = false;
  let clock = 0;
  let aiTimer = 0;
  let tid = 1;
  let howFrom = "menu";
  let dawnMesh = null;
  let dawnHome = { x: 0.85, y: 0.36, z: -0.45 };

  function colorOf(id) {
    return COLORS.find((color) => color.id === id);
  }

  function colorIndex(id) {
    return COLORS.findIndex((color) => color.id === id);
  }

  function shuffle(list) {
    for (let i = list.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  function makeBoard() {
    return {
      lines: [[], [], [], []],
      wall: [
        [null, null, null, null],
        [null, null, null, null],
        [null, null, null, null],
        [null, null, null, null],
      ],
      floor: [],
      marker: false,
      score: 0,
    };
  }

  function wallXZ(side, row, col) {
    return { x: 4.15 + col * 0.78, z: side * (4.35 + row * 0.78) };
  }

  function lineXZ(side, row, index) {
    return { x: 3.25 - index * 0.72, z: side * (4.35 + row * 0.78) };
  }

  function colFor(row, color) {
    const idx = colorIndex(color);
    for (let col = 0; col < 4; col += 1) if ((col + row) % 4 === idx) return col;
    return 0;
  }

  function lineAccepts(board, row, color) {
    const line = board.lines[row];
    if (line.length >= row + 1) return false;
    if (line.length && line[0].color !== color) return false;
    for (let col = 0; col < 4; col += 1) {
      if (board.wall[row][col] && board.wall[row][col].color === color) return false;
    }
    return true;
  }

  function rejectReason(board, row, color) {
    const line = board.lines[row];
    if (line.length && line[0].color !== color) return `That row already holds ${colorOf(line[0].color).name}.`;
    if (line.length >= row + 1) return "That row is full.";
    for (let col = 0; col < 4; col += 1) {
      if (board.wall[row][col] && board.wall[row][col].color === color) return `${colorOf(color).name} is already on that wall row.`;
    }
    return "Those tiles cannot go there.";
  }

  function scoreCell(board, row, col) {
    let horizontal = 0;
    let vertical = 0;
    for (let c = col; c >= 0 && board.wall[row][c]; c -= 1) horizontal += 1;
    for (let c = col + 1; c < 4 && board.wall[row][c]; c += 1) horizontal += 1;
    for (let r = row; r >= 0 && board.wall[r][col]; r -= 1) vertical += 1;
    for (let r = row + 1; r < 4 && board.wall[r][col]; r += 1) vertical += 1;
    if (horizontal === 1 && vertical === 1) return 1;
    if (horizontal === 1) return vertical;
    if (vertical === 1) return horizontal;
    return horizontal + vertical;
  }

  function rowComplete(board) {
    return board.wall.some((row) => row.every(Boolean));
  }

  function bonuses(board) {
    let bonus = 0;
    for (let row = 0; row < 4; row += 1) if (board.wall[row].every(Boolean)) bonus += 2;
    for (let col = 0; col < 4; col += 1) if (board.wall.every((row) => row[col])) bonus += 4;
    for (const color of COLORS) {
      let count = 0;
      for (let row = 0; row < 4; row += 1) {
        for (let col = 0; col < 4; col += 1) if (board.wall[row][col]?.color === color.id) count += 1;
      }
      if (count === 4) bonus += 6;
    }
    return bonus;
  }

  function supplyCount() {
    return bag.length + lid.length;
  }

  function supplyLeft() {
    return factories.some((group) => group.length) || center.length > 0;
  }

  function activeBoard() {
    return turn === "you" ? you : rival;
  }

  function spawnTile(color) {
    const mesh = ArcadeBoard3D.makeToken(0.36, 0.18, colorOf(color).hex);
    mesh.userData.pick = { type: "tile", tile: null };
    mesh.visible = false;
    scene.add(mesh);
    const tile = {
      id: tid,
      color,
      mesh,
      home: { x: 0, y: 1.6, z: 0 },
      hop: 0,
      punch: 0,
      slot: "",
      seen: false,
    };
    tid += 1;
    mesh.userData.pick.tile = tile;
    tiles.push(tile);
    return tile;
  }

  function drawTile() {
    if (!bag.length) {
      bag = lid;
      lid = [];
      shuffle(bag);
    }
    return bag.pop() || null;
  }

  function buildProps() {
    FACTORIES.forEach((pos, index) => {
      const dish = new THREE.Mesh(
        new THREE.CylinderGeometry(1.05, 1.12, 0.16, 28),
        new THREE.MeshStandardMaterial({ color: 0xc8c2b4, roughness: 0.62 }),
      );
      dish.position.set(pos.x, 0.12, pos.z);
      dish.receiveShadow = true;
      dish.castShadow = true;
      scene.add(dish);
      const tag = labelSprite(String(index + 1), "#1b2430", "#f4f7fb");
      tag.position.set(pos.x, 0.55, pos.z - 0.85);
      scene.add(tag);
    });
    const plaza = new THREE.Mesh(
      new THREE.CylinderGeometry(1.35, 1.4, 0.12, 32),
      new THREE.MeshStandardMaterial({ color: 0xb7c3cf, roughness: 0.55 }),
    );
    plaza.position.set(CENTER.x, 0.1, CENTER.z);
    plaza.receiveShadow = true;
    scene.add(plaza);
    dawnMesh = ArcadeBoard3D.makeToken(0.2, 0.18, 0xf6e27a);
    dawnMesh.position.set(CENTER.x, 0.4, CENTER.z);
    scene.add(dawnMesh);
    const dawnTag = labelSprite("Dawn", "#3a3114", "#ffe9a0");
    dawnMesh.add(dawnTag);
    dawnTag.position.y = 0.45;

    for (const side of [1, -1]) {
      for (let row = 0; row < 4; row += 1) {
        for (let col = 0; col < 4; col += 1) {
          const spot = wallXZ(side, row, col);
          const ghost = new THREE.Mesh(
            new THREE.CylinderGeometry(0.26, 0.26, 0.05, 20),
            new THREE.MeshStandardMaterial({
              color: COLORS[(col + row) % 4].hex,
              transparent: true,
              opacity: 0.28,
              roughness: 0.7,
            }),
          );
          ghost.position.set(spot.x, 0.08, spot.z);
          scene.add(ghost);
        }
        if (side === 1) {
          const spot = lineXZ(1, row, 0);
          const hit = new THREE.Mesh(
            new THREE.BoxGeometry(3.1, 0.18, 0.66),
            new THREE.MeshBasicMaterial({ transparent: true, opacity: 0 }),
          );
          hit.position.set(spot.x - 0.7, 0.16, spot.z);
          hit.userData.pick = { type: "line", row };
          scene.add(hit);
        }
      }
      const name = labelSprite(side === 1 ? "Your wall" : "Rival wall", "#102033", "#f4f7fb");
      name.position.set(5.3, 0.7, side * 3.55);
      scene.add(name);
    }
    const floorHit = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 0.16, 0.55),
      new THREE.MeshStandardMaterial({ color: 0x8d6a58, roughness: 0.8 }),
    );
    floorHit.position.set(5.2, 0.1, 7.15);
    floorHit.userData.pick = { type: "floor" };
    scene.add(floorHit);
    const floorTag = labelSprite("Floor", "#3a241c", "#ffe7d2");
    floorTag.position.set(5.2, 0.45, 7.15);
    scene.add(floorTag);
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
    ctx.font = "800 36px sans-serif";
    ctx.fillText(text, 128, 32);
    const tex = new THREE.CanvasTexture(paint);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
    sprite.scale.set(1.7, 0.42, 1);
    return sprite;
  }

  function placeTile(tile, x, y, z, slot) {
    const changed = tile.slot !== slot;
    if (changed && slot.startsWith("wall")) tile.punch = 0.45;
    if (changed && tile.seen) tile.hop = Math.max(tile.hop, 0.7);
    tile.slot = slot;
    tile.home = { x, y, z };
    tile.mesh.visible = true;
    if (!tile.seen) {
      tile.mesh.position.set(x, y + 1.5, z);
      tile.seen = true;
    }
  }

  function layout() {
    const held = new Set();
    const selected = new Set(selection ? selection.tiles : []);
    factories.forEach((group, index) => {
      group.forEach((tile, k) => {
        const ox = (k % 2 === 0 ? -0.32 : 0.32);
        const oz = k < 2 ? -0.32 : 0.32;
        const lift = selected.has(tile) ? 0.32 : 0;
        placeTile(tile, FACTORIES[index].x + ox, 0.32 + lift, FACTORIES[index].z + oz, `factory-${index}`);
        held.add(tile.id);
      });
    });
    center.forEach((tile, index) => {
      const angle = (index / Math.max(center.length, 1)) * Math.PI * 2;
      const radius = center.length > 6 ? 0.85 : 0.55;
      const lift = selected.has(tile) ? 0.32 : 0;
      placeTile(tile, CENTER.x + Math.cos(angle) * radius, 0.32 + lift, CENTER.z + Math.sin(angle) * radius, "center");
      held.add(tile.id);
    });
    layoutBoard(you, 1, held);
    layoutBoard(rival, -1, held);
    lid.forEach((tile, index) => {
      placeTile(tile, -8.6, 0.2, -1.2 + (index % 6) * 0.15, "lid");
      held.add(tile.id);
    });
    for (const tile of bag) {
      if (!held.has(tile.id)) tile.mesh.visible = false;
    }
    if (you && rival) {
      dawnHome = { x: CENTER.x + 0.85, y: 0.36, z: CENTER.z };
      if (!dawnInCenter && you.marker) dawnHome = { x: 6.5, y: 0.36, z: 7.15 };
      if (!dawnInCenter && rival.marker) dawnHome = { x: 6.5, y: 0.36, z: -7.05 };
    }
  }

  function layoutBoard(board, side, held) {
    for (let row = 0; row < 4; row += 1) {
      board.lines[row].forEach((tile, index) => {
        const spot = lineXZ(side, row, index);
        placeTile(tile, spot.x, 0.28, spot.z, `line-${side}-${row}`);
        held.add(tile.id);
      });
      for (let col = 0; col < 4; col += 1) {
        const tile = board.wall[row][col];
        if (!tile) continue;
        const spot = wallXZ(side, row, col);
        placeTile(tile, spot.x, 0.24, spot.z, `wall-${side}-${row}-${col}`);
        held.add(tile.id);
      }
    }
    board.floor.forEach((tile, index) => {
      const z = side * 7.15;
      placeTile(tile, 3.6 + index * 0.55, 0.24, z, `floor-${side}`);
      held.add(tile.id);
    });
  }

  function refill() {
    dawnInCenter = true;
    factories = [[], [], [], []];
    center = [];
    for (let f = 0; f < 4; f += 1) {
      for (let k = 0; k < 4; k += 1) {
        const tile = drawTile();
        if (!tile) break;
        factories[f].push(tile);
      }
    }
    return factories.some((group) => group.length);
  }

  function startRound() {
    if (!refill()) {
      endGame("The tile supply ran out.");
      return;
    }
    turn = first;
    selection = null;
    phase = turn === "you" ? "pick" : "ai";
    statusEl.textContent = turn === "you"
      ? `Round ${round}. Take a color from a factory or the center.`
      : `Round ${round}. The rival reaches first.`;
    layout();
    refresh();
    if (turn === "rival") scheduleAi();
  }

  function startGame() {
    clearTimeout(aiTimer);
    for (const tile of tiles) scene.remove(tile.mesh);
    tiles = [];
    bag = [];
    lid = [];
    tid = 1;
    for (const color of COLORS) {
      for (let i = 0; i < 12; i += 1) bag.push(spawnTile(color.id));
    }
    shuffle(bag);
    you = makeBoard();
    rival = makeBoard();
    round = 1;
    first = "you";
    over = false;
    paused = false;
    phase = "pick";
    selection = null;
    overlay.hidden = true;
    startRound();
    arcade?.setStatus("Playing Mosaic Plaza");
  }

  function selectGroup(tile) {
    for (let index = 0; index < factories.length; index += 1) {
      if (!factories[index].includes(tile)) continue;
      selection = {
        tiles: factories[index].filter((other) => other.color === tile.color),
        source: "factory",
        index,
        color: tile.color,
      };
      phase = "place";
      statusEl.textContent = `${selection.tiles.length} ${colorOf(tile.color).name}. Choose a pattern row or the floor.`;
      refresh();
      return;
    }
    if (!center.includes(tile)) return;
    selection = {
      tiles: center.filter((other) => other.color === tile.color),
      source: "center",
      index: -1,
      color: tile.color,
    };
    phase = "place";
    statusEl.textContent = `${selection.tiles.length} ${colorOf(tile.color).name} from the center. Place them.`;
    refresh();
  }

  function commitPlace(row) {
    if (!selection || (phase !== "place" && phase !== "ai")) return;
    const board = activeBoard();
    const tilesTaken = selection.tiles.slice();
    if (!tilesTaken.length) return;
    if (row !== "floor" && !lineAccepts(board, row, selection.color)) {
      statusEl.textContent = rejectReason(board, row, selection.color);
      return;
    }
    if (row === "floor") {
      board.floor.push(...tilesTaken);
    } else {
      const space = row + 1 - board.lines[row].length;
      board.lines[row].push(...tilesTaken.slice(0, space));
      board.floor.push(...tilesTaken.slice(space));
    }
    const moving = new Set(tilesTaken);
    if (selection.source === "factory") {
      const stay = factories[selection.index].filter((tile) => !moving.has(tile));
      factories[selection.index] = [];
      center.push(...stay);
    } else {
      center = center.filter((tile) => !moving.has(tile));
      if (dawnInCenter) {
        dawnInCenter = false;
        board.marker = true;
      }
    }
    selection = null;
    layout();
    if (!supplyLeft()) {
      resolveRound();
      return;
    }
    turn = turn === "you" ? "rival" : "you";
    phase = turn === "you" ? "pick" : "ai";
    statusEl.textContent = turn === "you"
      ? "Your turn. Take a color."
      : "Rival is choosing tiles…";
    refresh();
    if (turn === "rival") scheduleAi();
  }

  function scoreBoard(board) {
    for (let row = 0; row < 4; row += 1) {
      const line = board.lines[row];
      if (line.length !== row + 1 || !line.length) continue;
      const color = line[0].color;
      const col = colFor(row, color);
      board.wall[row][col] = line[0];
      for (let i = 1; i < line.length; i += 1) lid.push(line[i]);
      board.lines[row] = [];
      board.score += scoreCell(board, row, col);
    }
    const count = board.floor.length + (board.marker ? 1 : 0);
    let loss = 0;
    for (let i = 0; i < count && i < FLOOR_PENALTY.length; i += 1) loss += FLOOR_PENALTY[i];
    board.score = Math.max(0, board.score - loss);
    for (const tile of board.floor) lid.push(tile);
    board.floor = [];
  }

  function resolveRound() {
    phase = "resolve";
    scoreBoard(you);
    scoreBoard(rival);
    if (you.marker) first = "you";
    else if (rival.marker) first = "rival";
    you.marker = false;
    rival.marker = false;
    layout();
    const reason = rowComplete(you) || rowComplete(rival)
      ? "A wall row is complete."
      : round >= 5
        ? "Five rounds are done."
        : supplyCount() < 4
          ? "The tile supply ran out."
          : "";
    if (reason) {
      endGame(reason);
      return;
    }
    round += 1;
    window.setTimeout(() => {
      if (!over) startRound();
    }, 650);
  }

  function endGame(reason) {
    if (over) return;
    over = true;
    phase = "over";
    clearTimeout(aiTimer);
    const yourBonus = bonuses(you);
    const rivalBonus = bonuses(rival);
    you.score += yourBonus;
    rival.score += rivalBonus;
    const winner = you.score === rival.score ? "draw" : you.score > rival.score ? "you" : "rival";
    const title = winner === "you" ? "Your plaza shines" : winner === "rival" ? "The rival plaza shines" : "The plazas tie";
    document.getElementById("resultTitle").textContent = title;
    document.getElementById("resultBody").textContent =
      `${reason} You ${you.score} (bonus +${yourBonus}). Rival ${rival.score} (bonus +${rivalBonus}).`;
    screenMenu.hidden = true;
    screenHow.hidden = true;
    screenResult.hidden = false;
    overlay.hidden = false;
    dockEl.hidden = true;
    statusEl.textContent = `${title}. ${you.score} to ${rival.score}.`;
    const score = winner === "you" ? you.score * 10 + 30 : Math.max(1, you.score * 5);
    if (arcade) arcade.submitScore(score).catch(() => {});
    arcade?.setStatus(title);
    renderHud();
  }

  function evalMove(board, group, row) {
    if (row === "floor") return -group.tiles.length * 1.5;
    const line = board.lines[row];
    const space = row + 1 - line.length;
    const fit = Math.min(space, group.tiles.length);
    const overflow = group.tiles.length - fit;
    let score = fit * 0.45 - overflow * 1.7;
    if (line.length + fit === row + 1) {
      const col = colFor(row, group.color);
      const previous = board.wall[row][col];
      board.wall[row][col] = { color: group.color };
      score += scoreCell(board, row, col) * 1.35 + 1.6;
      board.wall[row][col] = previous;
    }
    for (let r = 0; r < 4; r += 1) {
      const theirs = you.lines[r];
      if (theirs.length && theirs[0].color === group.color && theirs.length === r) score += 2.4;
    }
    if (group.source === "center" && dawnInCenter) score += 0.35;
    return score;
  }

  function groupsNow() {
    const groups = [];
    factories.forEach((group, index) => {
      const colors = [...new Set(group.map((tile) => tile.color))];
      for (const color of colors) {
        groups.push({
          tiles: group.filter((tile) => tile.color === color),
          source: "factory",
          index,
          color,
        });
      }
    });
    const colors = [...new Set(center.map((tile) => tile.color))];
    for (const color of colors) {
      groups.push({
        tiles: center.filter((tile) => tile.color === color),
        source: "center",
        index: -1,
        color,
      });
    }
    return groups;
  }

  function scheduleAi() {
    clearTimeout(aiTimer);
    aiTimer = window.setTimeout(function tick() {
      if (over || phase !== "ai") return;
      if (paused) {
        aiTimer = window.setTimeout(tick, 180);
        return;
      }
      aiAct();
    }, 560);
  }

  function aiAct() {
    const groups = groupsNow();
    if (!groups.length) {
      resolveRound();
      return;
    }
    let best = null;
    for (const group of groups) {
      for (let row = 0; row < 4; row += 1) {
        if (!lineAccepts(rival, row, group.color)) continue;
        const score = evalMove(rival, group, row);
        if (!best || score > best.score) best = { group, row, score };
      }
      const floorScore = evalMove(rival, group, "floor");
      if (!best || floorScore > best.score) best = { group, row: "floor", score: floorScore };
    }
    selection = best.group;
    phase = "ai";
    statusEl.textContent = `Rival takes ${best.group.tiles.length} ${colorOf(best.group.color).name}.`;
    commitPlace(best.row);
  }

  function renderHud() {
    if (!you || !rival) {
      hudEl.innerHTML = "";
      return;
    }
    hudEl.innerHTML = `
      <div class="stat"><span>You</span><b>${you.score}</b></div>
      <div class="stat"><span>Round</span><b>${Math.min(round, 5)}</b></div>
      <div class="stat"><span>Rival</span><b>${rival.score}</b></div>`;
  }

  function refresh() {
    renderHud();
    layout();
    if (phase !== "pick" && phase !== "place") {
      if (phase === "ai") {
        dockEl.hidden = false;
        dockEl.innerHTML = "<p>The rival artisan is placing tiles.</p>";
      } else dockEl.hidden = true;
      return;
    }
    dockEl.hidden = false;
    if (phase === "pick" || !selection) {
      dockEl.innerHTML = "<p>Tap one tile to take every tile of that color.</p>";
      return;
    }
    const buttons = [0, 1, 2, 3]
      .map((row) => {
        const ok = lineAccepts(you, row, selection.color);
        return `<button type="button" data-act="row" data-row="${row}" ${ok ? "" : "disabled"}>Row ${row + 1}</button>`;
      })
      .join("");
    dockEl.innerHTML = `
      <p>${selection.tiles.length} ${colorOf(selection.color).name}. Pattern row or floor.</p>
      <div class="dock-btns">
        ${buttons}
        <button type="button" data-act="floor">Floor</button>
        <button type="button" class="ghost" data-act="cancel">Cancel</button>
      </div>`;
  }

  function yourTurn() {
    return !over && !paused && turn === "you" && (phase === "pick" || phase === "place");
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
    if (!yourTurn()) return;
    const hit = pickAt(event);
    if (!hit) return;
    if (hit.type === "tile") {
      if (phase === "place" && selection) {
        for (let row = 0; row < 4; row += 1) {
          if (you.lines[row].includes(hit.tile)) {
            commitPlace(row);
            return;
          }
        }
        if (you.floor.includes(hit.tile)) {
          commitPlace("floor");
          return;
        }
      }
      selectGroup(hit.tile);
    }
    if (phase === "place" && hit.type === "line") commitPlace(hit.row);
    if (phase === "place" && hit.type === "floor") commitPlace("floor");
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
    if (!button || !yourTurn() || phase !== "place") return;
    if (button.dataset.act === "row") commitPlace(Number(button.dataset.row));
    if (button.dataset.act === "floor") commitPlace("floor");
    if (button.dataset.act === "cancel") {
      selection = null;
      phase = "pick";
      statusEl.textContent = "Selection cleared.";
      refresh();
    }
  });

  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      if (!screenHow.hidden) hideHow();
      else if (phase === "place") {
        selection = null;
        phase = "pick";
        refresh();
      }
      return;
    }
    if (!yourTurn() || phase !== "place") return;
    if (event.key >= "1" && event.key <= "4") commitPlace(Number(event.key) - 1);
    if (event.key === "f" || event.key === "F") commitPlace("floor");
  });

  function showMenu() {
    phase = "menu";
    overlay.hidden = false;
    screenMenu.hidden = false;
    screenHow.hidden = true;
    screenResult.hidden = true;
    dockEl.hidden = true;
    statusEl.textContent = "Draft tiles, fill the pattern, snap the wall.";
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

  document.getElementById("playBtn").addEventListener("click", startGame);
  document.getElementById("howBtn").addEventListener("click", () => showHow(phase === "menu" || over ? "menu" : "play"));
  document.getElementById("howBackBtn").addEventListener("click", hideHow);
  document.getElementById("exitBtn").addEventListener("click", leave);
  document.getElementById("againBtn").addEventListener("click", startGame);
  document.getElementById("restartBtn")?.addEventListener("click", startGame);
  document.getElementById("resultExit").addEventListener("click", leave);

  buildProps();
  new ResizeObserver(() => board3.resize()).observe(canvas);
  board3.resize();
  showMenu();

  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    clock += dt;
    const selected = new Set(selection ? selection.tiles : []);
    for (const tile of tiles) {
      if (!tile.mesh.visible) continue;
      if (tile.hop > 0) tile.hop = Math.max(0, tile.hop - dt * 1.8);
      const arc = Math.sin(Math.min(1, tile.hop) * Math.PI) * 0.85;
      ArcadeBoard3D.animateTo(tile.mesh, { x: tile.home.x, y: tile.home.y + arc, z: tile.home.z }, 0.18);
      if (tile.punch > 0) {
        tile.punch -= dt;
        const pop = 1 + Math.sin(Math.max(0, tile.punch) * 12) * 0.28;
        tile.mesh.scale.set(pop, pop, pop);
      } else if (selected.has(tile)) {
        ArcadeBoard3D.pulseScale(tile.mesh, clock, 1, 0.08);
      } else {
        tile.mesh.scale.set(1, 1, 1);
      }
    }
    if (dawnMesh) ArcadeBoard3D.animateTo(dawnMesh, dawnHome, 0.14);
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
      arcade.setStatus("Mosaic Plaza");
      if (phase === "menu") statusEl.textContent = `Hi ${arcade.player.displayName} — the plaza is open.`;
    } catch {
      /* Playable outside the ArcadeHub iframe. */
    }
  })();
})();

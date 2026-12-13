/* global ArcadeSDK, ArcadeBoard3D, THREE */
(function () {
  const LEX = [
    ["HARBOR", ["COAST", "CITY"]],
    ["LIGHTHOUSE", ["COAST", "LIGHT"]],
    ["ANCHOR", ["COAST", "METAL"]],
    ["SAIL", ["COAST", "CLOTH"]],
    ["REEF", ["COAST", "WATER"]],
    ["GULL", ["COAST", "FLIGHT"]],
    ["LANTERN", ["LIGHT", "TOOL"]],
    ["CANDLE", ["LIGHT", "FIRE"]],
    ["MIRROR", ["LIGHT", "METAL"]],
    ["BEACON", ["LIGHT", "SKY"]],
    ["FORGE", ["METAL", "FIRE"]],
    ["SWORD", ["METAL", "ROYAL"]],
    ["BELL", ["METAL", "MUSIC"]],
    ["NAIL", ["METAL", "TOOL"]],
    ["EAGLE", ["FLIGHT", "ANIMAL"]],
    ["KITE", ["FLIGHT", "CLOTH"]],
    ["ARROW", ["FLIGHT", "TOOL"]],
    ["CLOUD", ["FLIGHT", "SKY"]],
    ["THUNDER", ["STORM", "SKY"]],
    ["UMBRELLA", ["STORM", "CLOTH"]],
    ["MUD", ["STORM", "ROAD"]],
    ["PINE", ["FOREST", "PLANT"]],
    ["MOSS", ["FOREST", "PLANT"]],
    ["OWL", ["FOREST", "NIGHT"]],
    ["CABIN", ["FOREST", "CITY"]],
    ["DRUM", ["MUSIC", "TOOL"]],
    ["FLUTE", ["MUSIC", "ROYAL"]],
    ["CHOIR", ["MUSIC", "CITY"]],
    ["CROWN", ["ROYAL", "GEM"]],
    ["CASTLE", ["ROYAL", "CITY"]],
    ["FEAST", ["ROYAL", "FOOD"]],
    ["BREAD", ["FOOD", "HEAT"]],
    ["PEPPER", ["FOOD", "HEAT"]],
    ["HONEY", ["FOOD", "PLANT"]],
    ["FROST", ["COLD", "SKY"]],
    ["SLED", ["COLD", "ROAD"]],
    ["WOOL", ["COLD", "CLOTH"]],
    ["EMBER", ["HEAT", "FIRE"]],
    ["KILN", ["HEAT", "TOOL"]],
    ["CLOCK", ["TIME", "METAL"]],
    ["HOURGLASS", ["TIME", "GEM"]],
    ["DAWN", ["TIME", "SKY"]],
    ["HAMMER", ["TOOL", "METAL"]],
    ["WOLF", ["ANIMAL", "FOREST"]],
    ["OTTER", ["ANIMAL", "WATER"]],
    ["BRIDGE", ["ROAD", "CITY"]],
    ["WAGON", ["ROAD", "TOOL"]],
    ["RUBY", ["GEM", "ROYAL"]],
    ["PEARL", ["GEM", "WATER"]],
    ["RIVER", ["WATER", "ROAD"]],
    ["MOON", ["NIGHT", "SKY"]],
    ["MASK", ["NIGHT", "CLOTH"]],
    ["INK", ["PAPER", "NIGHT"]],
    ["SCROLL", ["PAPER", "ROYAL"]],
    ["MAP", ["PAPER", "ROAD"]],
    ["SPARK", ["FIRE", "LIGHT"]],
    ["IVY", ["PLANT", "CITY"]],
    ["STADIUM", ["SPORT", "CITY"]],
    ["RACKET", ["SPORT", "TOOL"]],
    ["GOAL", ["SPORT", "ROAD"]],
  ];

  const LOOK = {
    signal: ["#2f6fe0", "#f5f8ff", "SIGNAL"],
    echo: ["#d64545", "#fff6f6", "ECHO"],
    neutral: ["#cbb892", "#2a2116", "NEUTRAL"],
    shadow: ["#161616", "#f3f3f3", "SHADOW"],
  };

  const canvas = document.getElementById("board");
  const statusEl = document.getElementById("status");
  const hud = document.getElementById("hud");
  const hudClue = document.getElementById("hudClue");
  const hudGuess = document.getElementById("hudGuess");
  const hudYou = document.getElementById("hudYou");
  const hudEcho = document.getElementById("hudEcho");
  const overlay = document.getElementById("overlay");
  const screenMenu = document.getElementById("screenMenu");
  const screenHow = document.getElementById("screenHow");
  const screenResult = document.getElementById("screenResult");
  const resultTitle = document.getElementById("resultTitle");
  const resultSub = document.getElementById("resultSub");
  const touch = document.getElementById("touch");
  const chips = document.getElementById("chips");
  const passBtn = document.getElementById("passBtn");

  let arcade = null;
  let paused = false;
  let board = null;
  let raycaster = null;
  /** @type {'menu'|'deal'|'guess'|'echo'|'over'} */
  let phase = "menu";
  let tiles = [];
  let turns = 0;
  let guessesLeft = 0;
  let clueText = "—";
  let lock = false;
  let reported = false;
  let time = 0;
  let dealResolve = null;
  const THREE_NS = window.THREE;

  try {
    board = ArcadeBoard3D.createTableScene(canvas, {
      tableColor: 0x1c4a38,
      camDist: 7.8,
      minRadius: 4,
      maxRadius: 22,
      camHeight: 7.8,
      tableSize: 13,
    });
    raycaster = new board.THREE.Raycaster();
    const felt = ArcadeBoard3D.makeRoundedBox(8.2, 0.1, 7.2, 0x6b3f22);
    felt.position.y = 0.06;
    board.scene.add(felt);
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

  function labelTexture(text, bg, fg) {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 160;
    const g = c.getContext("2d");
    g.fillStyle = bg;
    g.fillRect(0, 0, 256, 160);
    g.fillStyle = fg;
    g.textAlign = "center";
    g.textBaseline = "middle";
    let size = 36;
    g.font = `700 ${size}px sans-serif`;
    while (g.measureText(text).width > 236 && size > 16) {
      size -= 2;
      g.font = `700 ${size}px sans-serif`;
    }
    g.fillText(text, 128, 80);
    const tex = new THREE_NS.CanvasTexture(c);
    if (THREE_NS.SRGBColorSpace) tex.colorSpace = THREE_NS.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  function paintFace(tile, text, bg, fg) {
    const face = tile.group.children[1];
    if (!face) return;
    if (face.material.map) face.material.map.dispose();
    face.material.map = labelTexture(text, bg, fg);
    face.material.color.setHex(0xffffff);
    face.material.needsUpdate = true;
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
      ? `Hi, ${arcade.player.displayName}. A signal is waiting.`
      : "One clue, then flip the tiles that match.";
  }

  function countTeam(team, revealed) {
    return tiles.filter((t) => t.team === team && t.revealed === revealed).length;
  }

  function syncHud() {
    const sig = tiles.filter((t) => t.team === "signal" && t.revealed).length;
    const echo = tiles.filter((t) => t.team === "echo" && t.revealed).length;
    hudClue.textContent = `Clue ${clueText}`;
    hudGuess.textContent = phase === "guess" ? `Guesses ${guessesLeft}` : phase === "echo" ? "Echo plays" : "—";
    hudYou.textContent = `Signal ${sig}/9`;
    hudEcho.textContent = `Echo ${echo}/8`;
    chips.querySelectorAll("button").forEach((btn) => {
      const tile = tiles[Number(btn.dataset.i)];
      if (!tile) return;
      btn.className = `chip${tile.revealed ? ` ${tile.team}` : ""}`;
      btn.disabled = tile.revealed || phase !== "guess" || lock;
    });
    passBtn.disabled = phase !== "guess" || lock;
  }

  function buildChips() {
    chips.innerHTML = "";
    tiles.forEach((tile, i) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "chip";
      btn.textContent = tile.word;
      btn.dataset.i = String(i);
      btn.addEventListener("click", () => void onGuess(tile));
      chips.appendChild(btn);
    });
  }

  function clearTiles() {
    for (const tile of tiles) {
      board.scene.remove(tile.group);
      disposeObj(tile.group);
    }
    tiles = [];
  }

  function makeTile(word, tags, team, col, row) {
    const gapX = 1.42;
    const gapZ = 1.22;
    const home = { x: (col - 2) * gapX, y: 0.18, z: (row - 2) * gapZ };
    const group = ArcadeBoard3D.makeCard(1.26, 1.02, 0xf6f1e6, 0xffffff);
    group.position.set(home.x, 2.6 + row * 0.08, home.z);
    group.userData.ref = word;
    paintFace({ group }, word, "#f6f1e6", "#1b140c");
    board.scene.add(group);
    const tile = { word, tags, team, group, home, revealed: false, anim: null, pulse: 0, deal: { delay: (row * 5 + col) * 0.028, left: 0.45 } };
    group.userData.ref = tile;
    return tile;
  }

  function dealIn() {
    return new Promise((resolve) => {
      dealResolve = resolve;
    });
  }

  function clueLegal(tag) {
    const u = tag.toUpperCase();
    return tiles.every((t) => {
      const w = t.word.toUpperCase();
      return w !== u && !w.includes(u) && !u.includes(w);
    });
  }

  function bestClue(team) {
    const foe = team === "signal" ? "echo" : "signal";
    const open = tiles.filter((t) => !t.revealed);
    const mine = open.filter((t) => t.team === team);
    const danger = open.filter((t) => t.team === foe || t.team === "shadow");
    if (!mine.length) return { word: "NONE", count: 0, targets: [] };
    const buckets = new Map();
    for (const t of mine) {
      for (const tag of t.tags) {
        if (!clueLegal(tag)) continue;
        if (!buckets.has(tag)) buckets.set(tag, []);
        buckets.get(tag).push(t);
      }
    }
    let best = null;
    for (const [tag, group] of buckets) {
      if (danger.some((d) => d.tags.includes(tag))) continue;
      const neutrals = open.filter((t) => t.team === "neutral" && t.tags.includes(tag)).length;
      const count = Math.min(3, group.length);
      const score = count * 10 - neutrals * 2;
      if (!best || score > best.score) best = { tag, group: group.slice(0, count), score };
    }
    if (best) return { word: best.tag, count: best.group.length, targets: best.group };
    for (const t of mine) {
      for (const tag of t.tags) {
        if (!clueLegal(tag)) continue;
        if (!danger.some((d) => d.tags.includes(tag))) return { word: tag, count: 1, targets: [t] };
      }
    }
    const tag = mine[0].tags.find((t) => clueLegal(t)) || "ALLY";
    return { word: tag, count: 1, targets: [mine[0]] };
  }

  function beginPlayerTurn() {
    if (countTeam("signal", true) >= 9) return endGame(true);
    if (countTeam("echo", true) >= 8) return endGame(false);
    const clue = bestClue("signal");
    turns += 1;
    clueText = `${clue.word} ${clue.count}`;
    guessesLeft = clue.count + 1;
    phase = "guess";
    lock = false;
    statusEl.textContent = `Ally signals “${clue.word} ${clue.count}”. You may flip ${guessesLeft}.`;
    arcade?.setStatus(`Word Signal ${clue.word} ${clue.count}`);
    syncHud();
  }

  function revealTile(tile) {
    if (tile.revealed) return Promise.resolve();
    tile.revealed = true;
    return new Promise((resolve) => {
      tile.anim = { t: 0, stage: "down", resolve, baseY: tile.home.y };
    });
  }

  function paintRevealed(tile) {
    const [bg, fg, name] = LOOK[tile.team];
    paintFace(tile, `${tile.word}`, bg, fg);
    tile.group.children[0].material.color.set(bg);
    tile.caption = name;
  }

  async function onGuess(tile) {
    if (phase !== "guess" || lock || !tile || tile.revealed) return;
    lock = true;
    syncHud();
    await revealTile(tile);
    const sig = countTeam("signal", true);
    const echo = countTeam("echo", true);
    if (tile.team === "shadow") {
      statusEl.textContent = "Shadow tile. The assassin ends the signal.";
      lock = false;
      return endGame(false, true);
    }
    if (tile.team === "signal") {
      if (sig >= 9) {
        lock = false;
        return endGame(true);
      }
      guessesLeft -= 1;
      if (guessesLeft <= 0) {
        statusEl.textContent = "No guesses left.";
        lock = false;
        syncHud();
        return echoTurn();
      }
      statusEl.textContent = `Signal tile. ${guessesLeft} guess${guessesLeft === 1 ? "" : "es"} left.`;
      lock = false;
      syncHud();
      return;
    }
    if (tile.team === "echo") {
      statusEl.textContent = echo >= 8 ? "That was Echo’s last tile." : "Echo tile. Your turn ends.";
      lock = false;
      if (echo >= 8) return endGame(false);
      return echoTurn();
    }
    statusEl.textContent = "Neutral tile. Your turn ends.";
    lock = false;
    return echoTurn();
  }

  async function echoTurn() {
    if (phase === "over") return;
    phase = "echo";
    lock = true;
    syncHud();
    if (countTeam("echo", true) >= 8) return endGame(false);
    const clue = bestClue("echo");
    statusEl.textContent = `Echo answers “${clue.word} ${clue.count}”…`;
    arcade?.setStatus("Word Signal — Echo answering");
    for (const tile of clue.targets) {
      if (tile.revealed) continue;
      await sleep(480);
      if (phase === "over") return;
      await revealTile(tile);
      if (countTeam("echo", true) >= 8) {
        lock = false;
        return endGame(false);
      }
    }
    lock = false;
    beginPlayerTurn();
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function scoreOf(won) {
    const sig = countTeam("signal", true);
    const echo = countTeam("echo", true);
    if (!won) return sig * 30;
    return 480 + (8 - echo) * 25 + Math.max(0, 10 - turns) * 12;
  }

  function endGame(won, shadow) {
    phase = "over";
    lock = false;
    clueText = won ? "CLEAR" : "LOST";
    guessesLeft = 0;
    syncHud();
    const score = scoreOf(won);
    const sig = countTeam("signal", true);
    const echo = countTeam("echo", true);
    resultTitle.textContent = won ? "Signal clear" : shadow ? "Shadow hit" : "Echo finished";
    resultSub.textContent = won
      ? `All 9 Signal tiles found in ${turns} clue${turns === 1 ? "" : "s"}. Score ${score}.`
      : shadow
        ? `The assassin tile ends it. Signal ${sig}/9. Score ${score}.`
        : `Echo reached 8 first. You found ${sig}. Score ${score}.`;
    hidePanels();
    screenResult.hidden = false;
    overlay.hidden = false;
    statusEl.textContent = resultSub.textContent;
    arcade?.setStatus(won ? "Word Signal clear" : "Word Signal over");
    if (!reported) {
      reported = true;
      void arcade?.submitScore(score)?.catch(() => {});
    }
  }

  async function startGame() {
    if (!board) {
      statusEl.textContent = "WebGL is unavailable, so the table cannot start.";
      return;
    }
    reported = false;
    turns = 0;
    clearTiles();
    const words = shuffle(LEX).slice(0, 25);
    const bag = shuffle([
      ...Array(9).fill("signal"),
      ...Array(8).fill("echo"),
      ...Array(7).fill("neutral"),
      "shadow",
    ]);
    tiles = words.map((entry, i) => makeTile(entry[0], entry[1], bag[i], i % 5, Math.floor(i / 5)));
    buildChips();
    hidePanels();
    overlay.hidden = true;
    hud.hidden = false;
    touch.hidden = false;
    phase = "deal";
    clueText = "…";
    guessesLeft = 0;
    syncHud();
    statusEl.textContent = "Dealing the signal grid…";
    arcade?.setStatus("Word Signal dealing");
    await dealIn();
    beginPlayerTurn();
  }

  function onPointer(ev) {
    if (!board || phase !== "guess" || lock) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
    const y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera({ x, y }, board.camera);
    const hits = raycaster.intersectObjects(tiles.map((t) => t.group), true);
    if (!hits.length) return;
    let obj = hits[0].object;
    while (obj && !obj.userData.ref) obj = obj.parent;
    if (obj && obj.userData.ref) void onGuess(obj.userData.ref);
  }

  function tick(dt) {
    let dealing = false;
    for (const tile of tiles) {
      if (tile.deal) {
        dealing = true;
        if (tile.deal.delay > 0) tile.deal.delay -= dt;
        else {
          ArcadeBoard3D.animateTo(tile.group, tile.home, 0.22);
          tile.deal.left -= dt;
          if (tile.deal.left <= 0) {
            tile.group.position.set(tile.home.x, tile.home.y, tile.home.z);
            tile.deal = null;
          }
        }
      }
      if (!tile.anim) continue;
      const a = tile.anim;
      a.t += dt * 3.4;
      const p = Math.min(1, a.t);
      if (a.stage === "down") {
        tile.group.rotation.x = p * (Math.PI / 2);
        tile.group.position.y = a.baseY + Math.sin(p * Math.PI) * 0.45;
        if (p >= 1) {
          paintRevealed(tile);
          a.stage = "up";
          a.t = 0;
          tile.group.rotation.x = -Math.PI / 2;
        }
      } else {
        tile.group.rotation.x = (-Math.PI / 2) * (1 - p);
        tile.group.position.y = a.baseY + Math.sin((1 - p) * Math.PI) * 0.28;
        if (p >= 1) {
          tile.group.rotation.x = 0;
          tile.group.position.y = a.baseY;
          const done = a.resolve;
          tile.anim = null;
          tile.pulse = 0.8;
          done();
        }
      }
    }
    for (const tile of tiles) {
      if (tile.pulse > 0 && !tile.anim) {
        ArcadeBoard3D.pulseScale(tile.group, time, 1, 0.045);
        tile.pulse -= dt;
        if (tile.pulse <= 0) tile.group.scale.set(1, 1, 1);
      }
    }
    if (dealResolve && !tiles.some((t) => t.deal)) {
      const done = dealResolve;
      dealResolve = null;
      done();
    }
    return dealing;
  }

  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!paused && board) {
      time += dt;
      tick(dt);
      board.render(dt);
    }
    requestAnimationFrame(loop);
  }

  function onExit() {
    if (arcade) arcade.exit();
    else statusEl.textContent = "Exit returns you to ArcadeHub when you play from the hub.";
  }

  canvas.addEventListener("pointerdown", onPointer);
  document.getElementById("playBtn").addEventListener("click", () => void startGame());
  document.getElementById("howBtn").addEventListener("click", () => {
    screenMenu.hidden = true;
    screenHow.hidden = false;
  });
  document.getElementById("howBackBtn").addEventListener("click", () => {
    screenHow.hidden = true;
    screenMenu.hidden = false;
  });
  document.getElementById("againBtn").addEventListener("click", () => void startGame());
  document.getElementById("newBtn").addEventListener("click", () => void startGame());
  passBtn.addEventListener("click", () => {
    if (phase !== "guess" || lock) return;
    statusEl.textContent = "You pass the wire to Echo.";
    void echoTurn();
  });
  document.getElementById("exitBtn").addEventListener("click", onExit);
  document.getElementById("resultExitBtn").addEventListener("click", onExit);
  document.getElementById("touchExitBtn").addEventListener("click", onExit);
  window.addEventListener("resize", () => board?.resize());

  showMenu();
  board?.resize();
  if (board) requestAnimationFrame(loop);

  void (async () => {
    try {
      arcade = await ArcadeSDK.init();
      arcade.setStatus("Word Signal");
      arcade.onPause(() => {
        paused = true;
      });
      arcade.onResume(() => {
        paused = false;
      });
      if (phase === "menu") statusEl.textContent = `Hi, ${arcade.player.displayName}. A signal is waiting.`;
    } catch {
      /* playable outside the hub iframe */
    }
  })();
})();

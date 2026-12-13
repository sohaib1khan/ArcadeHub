/* global ArcadeSDK */
(async function () {
  const status = document.getElementById("status");
  const canvas = document.getElementById("board");
  const ctx = canvas.getContext("2d");
  const dialogEl = document.getElementById("dialog");
  const touch = document.getElementById("touch");
  const actBtn = document.getElementById("actBtn");
  const overlay = document.getElementById("overlay");
  const panelTitle = document.getElementById("panelTitle");
  const panelBody = document.getElementById("panelBody");
  const panelClose = document.getElementById("panelClose");
  const menuBtn = document.getElementById("menuBtn");
  const missionsBtn = document.getElementById("missionsBtn");
  const bagBtn = document.getElementById("bagBtn");

  const FALLBACK_MISSIONS = [
    { id: "welcome", title: "Town greeting", description: "Talk to Mayor Pip near the fountain.", type: "talk", npcId: "mayor", requires: [], reward: { itemId: "town_badge", qty: 1 } },
    { id: "fetch_herbs", title: "Herb run", description: "Collect 3 glowing herbs in the park.", type: "collect", itemId: "herb", count: 3, requires: ["welcome"], reward: { itemId: "coin", qty: 5 } },
    { id: "deliver_herbs", title: "Healer delivery", description: "Bring 2 herbs to Healer Fern.", type: "fetch", npcId: "healer", giveItemId: "herb", giveCount: 2, requires: ["fetch_herbs"], reward: { itemId: "salve", qty: 1 } },
    { id: "meet_smith", title: "Meet the smith", description: "Say hello to Forge near the east houses.", type: "talk", npcId: "smith", requires: ["welcome"], reward: { itemId: "coin", qty: 2 } },
    { id: "scrap_hunt", title: "Scrap hunt", description: "Pick up 2 scrap bits around the forge yard.", type: "collect", itemId: "scrap", count: 2, requires: ["meet_smith"], reward: { itemId: "coin", qty: 4 } },
    { id: "deliver_scrap", title: "Anvil order", description: "Bring 2 scrap to Forge.", type: "fetch", npcId: "smith", giveItemId: "scrap", giveCount: 2, requires: ["scrap_hunt"], reward: { itemId: "iron_charm", qty: 1 } },
    { id: "baker_hello", title: "Sweet introduction", description: "Talk to Baker Crumb by the bakery.", type: "talk", npcId: "baker", requires: ["welcome"], reward: { itemId: "cookie", qty: 1 } },
    { id: "berry_pick", title: "Berry basket", description: "Collect 3 berries near the south bushes.", type: "collect", itemId: "berry", count: 3, requires: ["baker_hello"], reward: { itemId: "coin", qty: 3 } },
    { id: "deliver_berries", title: "Pie day", description: "Bring 3 berries to Baker Crumb.", type: "fetch", npcId: "baker", giveItemId: "berry", giveCount: 3, requires: ["berry_pick"], reward: { itemId: "pie", qty: 1 } },
    { id: "guard_report", title: "Gate report", description: "Check in with Guard Rell on the south path.", type: "talk", npcId: "guard", requires: ["deliver_herbs", "deliver_scrap"], reward: { itemId: "coin", qty: 8 } },
  ];

  let arcade = null;
  let map = null;
  let missions = [];
  let progress = { active: ["welcome"], completed: [], inventory: {}, flags: {} };
  let me = { x: 380, y: 300, facing: "down", speed: 2.6, bob: 0 };
  let others = [];
  let keys = Object.create(null);
  let touchDir = Object.create(null);
  let picked = Object.create(null);
  let saveTimer = 0;
  let lastMoveSend = 0;
  let trees = [];

  try {
    arcade = await ArcadeSDK.init();
    status.textContent = `Hi ${arcade.player.displayName} — explore & open Menu for quests.`;
    arcade.onRoomEvent(onRoomEvent);
    const bundle = await arcade.getQuestBundle();
    if (bundle.missions?.missions?.length) missions = bundle.missions.missions;
    if (bundle.progress) progress = normalizeProgress(bundle.progress);
  } catch {
    status.textContent = "Open from ArcadeHub Play.";
  }

  if (typeof window.QUEST_TOWN_MAP === "object" && window.QUEST_TOWN_MAP) {
    map = window.QUEST_TOWN_MAP;
    canvas.width = map.width * map.tileSize;
    canvas.height = map.height * map.tileSize;
  } else {
    status.textContent = "Town map missing from package.";
  }
  if (!missions.length) missions = FALLBACK_MISSIONS;

  // scatter decorative trees on grass
  if (map) {
    for (let y = 1; y < map.height - 1; y += 1) {
      for (let x = 1; x < map.width - 1; x += 1) {
        const t = map.tiles[y * map.width + x];
        if (t === 0 && (x * 17 + y * 31) % 11 === 0) trees.push({ x: x + 0.5, y: y + 0.5 });
      }
    }
  }

  if (Number.isFinite(progress.x) && Number.isFinite(progress.y)) {
    me.x = progress.x;
    me.y = progress.y;
  }

  if (arcade) {
    try {
      await arcade.joinMatch({ roomName: "quest_town", mode: "quick" });
      arcade.sendToRoom("move", { x: me.x, y: me.y, facing: me.facing });
      arcade.setStatus("In Quest Town");
    } catch (err) {
      status.textContent = err instanceof Error ? err.message : "Solo town mode.";
    }
  }

  setupInput();
  menuBtn.addEventListener("click", () => openPanel("menu"));
  missionsBtn.addEventListener("click", () => openPanel("missions"));
  bagBtn.addEventListener("click", () => openPanel("bag"));
  panelClose.addEventListener("click", closePanel);
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) closePanel();
  });
  actBtn.addEventListener("click", () => tryInteract());
  window.addEventListener("keydown", (e) => {
    if (e.code === "Escape") {
      if (!overlay.hidden) closePanel();
      else openPanel("menu");
    }
  });

  requestAnimationFrame(loop);

  function normalizeProgress(raw) {
    return {
      active: Array.isArray(raw.active) ? raw.active : ["welcome"],
      completed: Array.isArray(raw.completed) ? raw.completed : [],
      inventory: raw.inventory && typeof raw.inventory === "object" ? raw.inventory : {},
      flags: raw.flags && typeof raw.flags === "object" ? raw.flags : {},
      x: raw.x,
      y: raw.y,
    };
  }

  function setupInput() {
    const coarse = window.matchMedia("(pointer: coarse)").matches || window.innerWidth < 900;
    touch.hidden = !coarse;
    window.addEventListener("keydown", (e) => {
      keys[e.code] = true;
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) e.preventDefault();
      if (e.code === "KeyE" || e.code === "Space") tryInteract();
      if (e.code === "KeyM") openPanel("missions");
      if (e.code === "KeyI") openPanel("bag");
    });
    window.addEventListener("keyup", (e) => {
      keys[e.code] = false;
    });
    touch.querySelectorAll("button[data-dir]").forEach((btn) => {
      const dir = btn.getAttribute("data-dir");
      const on = (ev) => {
        ev.preventDefault();
        touchDir[dir] = true;
      };
      const off = (ev) => {
        ev.preventDefault();
        touchDir[dir] = false;
      };
      btn.addEventListener("pointerdown", on);
      btn.addEventListener("pointerup", off);
      btn.addEventListener("pointerleave", off);
      btn.addEventListener("pointercancel", off);
    });
  }

  function openPanel(kind) {
    overlay.hidden = false;
    if (kind === "menu") {
      panelTitle.textContent = "Menu";
      panelBody.innerHTML = `
        <div class="menu-actions">
          <button type="button" data-go="missions">Missions</button>
          <button type="button" data-go="bag">Inventory</button>
          <button type="button" data-go="chat">Chat</button>
          <button type="button" data-go="help" class="ghost">How to play</button>
          <button type="button" id="exitBtn" class="ghost">Exit town</button>
        </div>
        <p class="muted">WASD move · E talk/take · Esc menu · M missions · I bag</p>`;
      panelBody.querySelectorAll("[data-go]").forEach((b) => {
        b.addEventListener("click", () => openPanel(b.getAttribute("data-go")));
      });
      panelBody.querySelector("#exitBtn")?.addEventListener("click", () => {
        void persist(true).finally(() => arcade?.exit());
      });
    } else if (kind === "missions") {
      panelTitle.textContent = "Missions";
      const ul = document.createElement("ul");
      for (const m of missions) {
        const li = document.createElement("li");
        const done = progress.completed.includes(m.id);
        const active = progress.active.includes(m.id);
        li.className = done ? "done" : active ? "active" : "";
        li.innerHTML = `<strong>${m.title}</strong><br/><span class="muted">${m.description}</span>`;
        if (!done && !active) li.style.opacity = "0.45";
        ul.appendChild(li);
      }
      panelBody.innerHTML = "";
      panelBody.appendChild(ul);
    } else if (kind === "bag") {
      panelTitle.textContent = "Inventory";
      const ul = document.createElement("ul");
      const entries = Object.entries(progress.inventory).filter(([, n]) => n > 0);
      if (!entries.length) {
        const li = document.createElement("li");
        li.textContent = "Empty — pick up glowing items around town.";
        ul.appendChild(li);
      } else {
        for (const [id, n] of entries) {
          const li = document.createElement("li");
          li.textContent = `${id.replace(/_/g, " ")} × ${n}`;
          ul.appendChild(li);
        }
      }
      panelBody.innerHTML = "";
      panelBody.appendChild(ul);
    } else if (kind === "chat") {
      panelTitle.textContent = "Chat";
      panelBody.innerHTML = `
        <p class="muted">Send a short bubble other explorers can see.</p>
        <form id="chatForm" class="chat-row">
          <input id="chatInput" maxlength="80" placeholder="Say something…" autocomplete="off" />
          <button type="submit">Send</button>
        </form>`;
      panelBody.querySelector("#chatForm")?.addEventListener("submit", (event) => {
        event.preventDefault();
        const input = panelBody.querySelector("#chatInput");
        const body = input?.value.trim();
        if (!body) return;
        input.value = "";
        arcade?.sendToRoom("chat", { body });
        status.textContent = `You: ${body}`;
        closePanel();
      });
    } else if (kind === "help") {
      panelTitle.textContent = "How to play";
      panelBody.innerHTML = `
        <p>Walk the town, talk to gold-named townsfolk (E), and collect glowing pickups.</p>
        <p>Open <strong>Missions</strong> for your quest chain — bakery, forge, healer, and the gate guard each have jobs.</p>
        <p>Progress saves automatically. Menu → Exit town when you're done.</p>`;
    }
  }

  function closePanel() {
    overlay.hidden = true;
  }

  function onRoomEvent(event, payload) {
    if (event === "players" && payload?.players) {
      others = payload.players.filter((p) => p.userId !== arcade?.player?.id);
    }
  }

  function tileAt(px, py) {
    const ts = map.tileSize;
    const tx = Math.floor(px / ts);
    const ty = Math.floor(py / ts);
    if (tx < 0 || ty < 0 || tx >= map.width || ty >= map.height) return 1;
    return map.collision[ty * map.width + tx] || 0;
  }

  function canMove(nx, ny) {
    const r = 10;
    return (
      tileAt(nx - r, ny - r) === 0 &&
      tileAt(nx + r, ny - r) === 0 &&
      tileAt(nx - r, ny + r) === 0 &&
      tileAt(nx + r, ny + r) === 0
    );
  }

  function loop() {
    requestAnimationFrame(loop);
    if (!map) {
      draw();
      return;
    }
    if (overlay.hidden) {
      let dx = 0;
      let dy = 0;
      if (keys.KeyA || keys.ArrowLeft || touchDir.left) dx -= 1;
      if (keys.KeyD || keys.ArrowRight || touchDir.right) dx += 1;
      if (keys.KeyW || keys.ArrowUp || touchDir.up) dy -= 1;
      if (keys.KeyS || keys.ArrowDown || touchDir.down) dy += 1;
      if (dx || dy) {
        const len = Math.hypot(dx, dy) || 1;
        const nx = me.x + (dx / len) * me.speed;
        const ny = me.y + (dy / len) * me.speed;
        if (canMove(nx, me.y)) me.x = nx;
        if (canMove(me.x, ny)) me.y = ny;
        if (Math.abs(dx) > Math.abs(dy)) me.facing = dx > 0 ? "right" : "left";
        else me.facing = dy > 0 ? "down" : "up";
        me.bob += 0.35;
        const now = performance.now();
        if (now - lastMoveSend > 50) {
          lastMoveSend = now;
          arcade?.sendToRoom("move", { x: me.x, y: me.y, facing: me.facing });
        }
        scheduleSave();
      }
    }
    draw();
  }

  function scheduleSave() {
    window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => void persist(false), 800);
  }

  async function persist(force) {
    if (!arcade) return;
    progress.x = Math.round(me.x);
    progress.y = Math.round(me.y);
    try {
      await arcade.saveQuestProgress(progress);
      if (force) status.textContent = "Progress saved.";
    } catch {
      if (force) status.textContent = "Could not save progress.";
    }
  }

  function near(ax, ay, bx, by, dist) {
    return Math.hypot(ax - bx, ay - by) <= dist;
  }

  function tryInteract() {
    if (!map || !overlay.hidden) return;
    const ts = map.tileSize;
    for (const npc of map.npcs) {
      if (!near(me.x, me.y, npc.x * ts, npc.y * ts, 40)) continue;
      const line = npc.lines[Math.floor(Math.random() * npc.lines.length)];
      dialogEl.hidden = false;
      dialogEl.textContent = `${npc.name}: ${line}`;
      progress.flags[`talked:${npc.id}`] = true;
      advanceTalkMissions(npc.id);
      scheduleSave();
      return;
    }
    for (const item of map.items) {
      if (picked[item.id]) continue;
      if (!near(me.x, me.y, item.x * ts, item.y * ts, 30)) continue;
      picked[item.id] = true;
      progress.inventory[item.itemId] = (progress.inventory[item.itemId] || 0) + 1;
      status.textContent = `Picked up ${item.itemId}.`;
      advanceCollectMissions();
      scheduleSave();
      return;
    }
    dialogEl.hidden = true;
  }

  function missionById(id) {
    return missions.find((m) => m.id === id);
  }

  function completeMission(id) {
    if (progress.completed.includes(id)) return;
    progress.completed.push(id);
    progress.active = progress.active.filter((x) => x !== id);
    const m = missionById(id);
    if (m?.reward) {
      progress.inventory[m.reward.itemId] = (progress.inventory[m.reward.itemId] || 0) + (m.reward.qty || 1);
    }
    for (const next of missions) {
      if (progress.completed.includes(next.id) || progress.active.includes(next.id)) continue;
      const req = next.requires || [];
      if (req.every((r) => progress.completed.includes(r))) progress.active.push(next.id);
    }
    status.textContent = `Mission complete: ${m?.title || id}`;
  }

  function advanceTalkMissions(npcId) {
    for (const id of [...progress.active]) {
      const m = missionById(id);
      if (m?.type === "talk" && m.npcId === npcId) completeMission(id);
      if (m?.type === "fetch" && m.npcId === npcId) {
        const need = m.giveCount || 1;
        const have = progress.inventory[m.giveItemId] || 0;
        if (have >= need) {
          progress.inventory[m.giveItemId] = have - need;
          completeMission(id);
        } else {
          dialogEl.textContent = `${dialogEl.textContent} (Need ${need} ${m.giveItemId}, have ${have})`;
        }
      }
    }
  }

  function advanceCollectMissions() {
    for (const id of [...progress.active]) {
      const m = missionById(id);
      if (m?.type !== "collect") continue;
      const have = progress.inventory[m.itemId] || 0;
      if (have >= (m.count || 1)) completeMission(id);
    }
  }

  function draw() {
    if (!map) {
      ctx.fillStyle = "#14301c";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = "#ffe14d";
      ctx.font = "bold 22px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("Loading town…", canvas.width / 2, canvas.height / 2);
      return;
    }
    const ts = map.tileSize;
    const colors = ["#3f9a55", "#c9b07a", "#8a5a3a", "#1a6bb5", "#4fb86a"];
    for (let y = 0; y < map.height; y += 1) {
      for (let x = 0; x < map.width; x += 1) {
        const t = map.tiles[y * map.width + x];
        ctx.fillStyle = colors[t] || "#333";
        ctx.fillRect(x * ts, y * ts, ts, ts);
        if (t === 0 && (x + y) % 2 === 0) {
          ctx.fillStyle = "rgba(255,255,255,0.04)";
          ctx.fillRect(x * ts + 2, y * ts + 2, ts - 4, ts - 4);
        }
        if (t === 1) {
          ctx.fillStyle = "rgba(0,0,0,0.08)";
          ctx.fillRect(x * ts, y * ts + ts - 4, ts, 4);
        }
        if (t === 2) {
          ctx.fillStyle = "#6a4030";
          ctx.fillRect(x * ts, y * ts, ts, 6);
          ctx.fillStyle = "#3d2218";
          ctx.fillRect(x * ts + 10, y * ts + 14, 12, 16);
        }
        if (t === 3) {
          ctx.fillStyle = "rgba(255,255,255,0.12)";
          ctx.fillRect(x * ts + 4, y * ts + 8, ts - 8, 6);
        }
      }
    }

    // fountain
    ctx.fillStyle = "#7adfff";
    ctx.beginPath();
    ctx.arc(12.5 * ts, 9.2 * ts, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#1a6bb5";
    ctx.beginPath();
    ctx.arc(12.5 * ts, 9.2 * ts, 8, 0, Math.PI * 2);
    ctx.fill();

    for (const tr of trees) {
      const tx = tr.x * ts;
      const ty = tr.y * ts;
      ctx.fillStyle = "#5a3a22";
      ctx.fillRect(tx - 3, ty - 4, 6, 14);
      ctx.fillStyle = "#2f7a3a";
      ctx.beginPath();
      ctx.arc(tx, ty - 10, 12, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const item of map.items) {
      if (picked[item.id]) continue;
      const ix = item.x * ts;
      const iy = item.y * ts;
      const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 280 + ix);
      ctx.fillStyle = item.itemId === "berry" ? "#ff5a8a" : item.itemId === "scrap" ? "#c0c8d0" : "#ffe14d";
      ctx.beginPath();
      ctx.arc(ix, iy, 7 + pulse * 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#0b0d12";
      ctx.font = "bold 10px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("!", ix, iy + 3);
    }

    for (const npc of map.npcs) {
      drawPerson(npc.x * ts, npc.y * ts, npc.color || "#fff", npc.name, "Talk · E", 0);
    }
    for (const p of others) {
      drawPerson(p.x, p.y, "#ff7ad9", p.displayName, p.bubble || "", 0);
    }
    const bob = Math.sin(me.bob) * 2;
    drawPerson(me.x, me.y + bob, "#22e4ff", arcade?.player?.displayName || "You", "", me.facing);

    // active mission chip
    const active = missions.filter((m) => progress.active.includes(m.id)).slice(0, 2);
    if (active.length) {
      ctx.fillStyle = "rgba(0,0,0,0.55)";
      ctx.fillRect(10, 10, 320, 18 + active.length * 18);
      ctx.fillStyle = "#ffe14d";
      ctx.font = "bold 12px sans-serif";
      ctx.textAlign = "left";
      ctx.fillText("Active quests", 18, 24);
      ctx.fillStyle = "#d7ffe8";
      active.forEach((m, i) => ctx.fillText("• " + m.title, 18, 42 + i * 18));
    }
  }

  function drawPerson(x, y, color, name, tag, facing) {
    ctx.fillStyle = "#111";
    ctx.beginPath();
    ctx.ellipse(x, y + 10, 12, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.fillRect(x - 9, y - 16, 18, 22);
    ctx.fillStyle = "#f0c8a8";
    ctx.beginPath();
    ctx.arc(x, y - 22, 9, 0, Math.PI * 2);
    ctx.fill();
    if (facing === "left" || facing === "right") {
      ctx.fillStyle = "#111";
      ctx.fillRect(x + (facing === "right" ? 2 : -6), y - 24, 4, 4);
    }
    ctx.fillStyle = "#ffe14d";
    ctx.font = "bold 11px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(name || "", x, y - 36);
    if (tag) {
      ctx.fillStyle = "rgba(255,225,77,0.9)";
      ctx.font = "10px sans-serif";
      ctx.fillText(tag, x, y + 24);
    }
  }
})();

/* global ArcadeSDK */
(function () {
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const W = canvas.width;
  const H = canvas.height;
  const overlay = document.getElementById("overlay");
  const overlayMsg = document.getElementById("overlayMsg");
  const howPanel = document.getElementById("howPanel");
  const mainMenu = document.getElementById("mainMenu");
  const pauseMenu = document.getElementById("pauseMenu");
  const status = document.getElementById("status");
  const touchUi = document.getElementById("touchUi");

  let arcade = null;
  const keys = Object.create(null);
  const touch = { steer: 0, gas: 0, drift: false, item: false, brake: false };
  /** Arcade-style: kart rolls forward unless you brake. */
  let autoGas = true;

  const ROAD_W = 1.0; // normalized half-width in player-x units (±1 ≈ road edge)
  const TRACK_LEN = 12000;
  const LAP_GOAL = 3;
  const HORIZON = Math.floor(H * 0.42);
  const CAM_D = 0.55; // perspective strength
  const ITEMS = ["Nitro Pulse", "Slime Patch", "Photon Shield"];
  const AI = [
    { name: "Volt", color: "#00f5ff" },
    { name: "Ember", color: "#ff6b2a" },
    { name: "Glitch", color: "#c44dff" },
  ];

  /** Curve samples along the circuit (amount of road bend). */
  const curveAt = new Float32Array(TRACK_LEN);
  const hillAt = new Float32Array(TRACK_LEN);
  for (let i = 0; i < TRACK_LEN; i += 1) {
    const t = i / TRACK_LEN;
    let c = 0;
    if (t > 0.1 && t < 0.25) c = 0.9;
    else if (t > 0.3 && t < 0.48) c = -1.1;
    else if (t > 0.55 && t < 0.7) c = 0.7;
    else if (t > 0.78 && t < 0.95) c = -0.85;
    curveAt[i] = c;
    hillAt[i] = Math.sin(t * Math.PI * 8) * 0.35;
  }

  const crates = new Set([800, 1600, 2800, 4200, 5600, 7200, 9000, 10500]);
  const oils = [];
  let phase = "menu";
  let countdown = 0;
  let raceMs = 0;
  let playerDoneAt = 0;
  let submitted = false;
  let lastLapZ = 0;

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }
  function wrap(z) {
    return ((z % TRACK_LEN) + TRACK_LEN) % TRACK_LEN;
  }

  function makeKart(name, color, isPlayer, z, lane) {
    return {
      name,
      color,
      player: isPlayer,
      z,
      x: lane,
      speed: 0,
      max: isPlayer ? 280 : 230 + Math.random() * 30,
      accel: isPlayer ? 140 : 110,
      steer: 0,
      drifting: false,
      driftCharge: 0,
      boost: 0,
      lap: 0,
      finished: false,
      place: 4,
      item: null,
      shield: 0,
      aiOff: (Math.random() - 0.5) * 0.4,
    };
  }

  let karts = [];
  let player = null;

  function resetRace() {
    submitted = false;
    raceMs = 0;
    playerDoneAt = 0;
    oils.length = 0;
    crates.clear();
    [800, 1600, 2800, 4200, 5600, 7200, 9000, 10500].forEach((z) => crates.add(z));
    player = makeKart(arcade?.player?.displayName || "Nova", "#a8ff3e", true, 0, -0.15);
    lastLapZ = 0;
    karts = [player];
    AI.forEach((a, i) => {
      karts.push(makeKart(a.name, a.color, false, TRACK_LEN - (i + 1) * 280, 0.12 + i * 0.1));
    });
    phase = "countdown";
    countdown = 3.1;
    autoGas = true;
    overlay.classList.add("hidden");
    canvas.focus();
    status.textContent = "Auto-accel ON · steer ◀▶ / A D · BRK slows · E item";
  }

  function openMenu(msg, paused) {
    overlay.classList.remove("hidden");
    mainMenu.classList.toggle("hidden", !!paused);
    pauseMenu.classList.toggle("hidden", !paused);
    overlayMsg.textContent = msg || "";
    document.getElementById("menuTitle").textContent = paused ? "Paused" : "Neon Kart Rally";
  }

  function useItem(k) {
    if (!k.item) return;
    if (k.item === "Nitro Pulse") k.boost = Math.max(k.boost, 1.5);
    else if (k.item === "Slime Patch") oils.push({ z: wrap(k.z - 40), x: k.x, life: 7 });
    else if (k.item === "Photon Shield") k.shield = 4;
    k.item = null;
  }

  function updatePlayer(dt) {
    const wantGas =
      autoGas ||
      keys.w ||
      keys.ArrowUp ||
      keys.KeyW ||
      keys[" "] ||
      keys.Space ||
      touch.gas > 0;
    const brake =
      keys.s || keys.ArrowDown || keys.KeyS || touch.gas < 0 || touch.brake;
    let steer =
      (keys.a || keys.ArrowLeft || keys.KeyA ? -1 : 0) +
      (keys.d || keys.ArrowRight || keys.KeyD ? 1 : 0) +
      touch.steer;

    if (brake) {
      player.speed -= player.accel * 1.6 * dt;
    } else if (wantGas) {
      player.speed += player.accel * dt;
    } else {
      player.speed -= 55 * dt;
    }

    const drifting =
      !!(keys.ShiftLeft || keys.ShiftRight || keys.Shift || touch.drift) &&
      Math.abs(steer) > 0.1 &&
      player.speed > 80;
    player.drifting = drifting;
    if (drifting) {
      player.driftCharge = Math.min(1.2, player.driftCharge + dt * 0.9);
      steer *= 1.25;
    } else if (player.driftCharge > 0.3) {
      player.boost = Math.max(player.boost, player.driftCharge);
      player.driftCharge = 0;
    } else player.driftCharge = 0;

    if (keys.e || keys.Enter || keys.KeyE || touch.item) {
      useItem(player);
      touch.item = false;
      keys.e = keys.Enter = keys.KeyE = false;
    }

    if (player.boost > 0) {
      player.speed += 220 * dt;
      player.boost -= dt;
    }

    for (const o of oils) {
      if (Math.abs(wrap(o.z - player.z)) < 30 && Math.abs(o.x - player.x) < 0.35) {
        player.speed *= 0.92;
      }
    }

    const curve = curveAt[Math.floor(player.z) % TRACK_LEN];
    const grip = drifting ? 0.65 : 1;
    player.x += steer * 1.8 * dt * grip;
    player.x -= curve * player.speed * 0.0009 * dt;
    if (Math.abs(player.x) > ROAD_W) player.speed *= 1 - 2.2 * dt;
    player.x = clamp(player.x, -1.6, 1.6);

    player.speed = clamp(player.speed, 0, player.max + (player.boost > 0 ? 60 : 0));
    const prev = player.z;
    player.z = wrap(player.z + player.speed * dt);
    player.steer = steer;

    if (prev > TRACK_LEN - 200 && player.z < 200) {
      player.lap += 1;
      if (player.lap >= LAP_GOAL) {
        player.finished = true;
        playerDoneAt = raceMs;
      }
    }
    lastLapZ = player.z;

    for (const cz of [...crates]) {
      if (Math.abs(wrap(cz - player.z)) < 25 && Math.abs(player.x) < 0.35) {
        crates.delete(cz);
        player.item = ITEMS[Math.floor(Math.random() * ITEMS.length)];
        status.textContent = `${player.item} — press E`;
      }
    }
    if (player.shield > 0) player.shield -= dt;
  }

  function updateAI(dt) {
    for (const k of karts) {
      if (k.player || k.finished) continue;
      const steer = clamp(k.aiOff - k.x, -1, 1);
      k.x = clamp(k.x + steer * dt * 1.6, -0.95, 0.95);
      const curve = curveAt[Math.floor(k.z) % TRACK_LEN];
      k.x -= curve * k.speed * 0.0007 * dt;
      if (k.speed < k.max * 0.9) k.speed += k.accel * dt;
      else k.speed -= 40 * dt;
      if (k.boost > 0) {
        k.speed += 180 * dt;
        k.boost -= dt;
      }
      k.speed = clamp(k.speed, 0, k.max);
      const prev = k.z;
      k.z = wrap(k.z + k.speed * dt);
      if (prev > TRACK_LEN - 200 && k.z < 200) {
        k.lap += 1;
        if (k.lap >= LAP_GOAL) k.finished = true;
      }
      if (k.item && Math.random() < 0.01) useItem(k);
      for (const cz of [...crates]) {
        if (Math.abs(wrap(cz - k.z)) < 25 && Math.abs(k.x) < 0.35 && Math.random() < 0.04) {
          crates.delete(cz);
          k.item = ITEMS[Math.floor(Math.random() * ITEMS.length)];
        }
      }
      if (k.shield > 0) k.shield -= dt;
    }
  }

  function rankKarts() {
    const rows = karts
      .map((k) => ({ k, s: k.lap * TRACK_LEN + k.z }))
      .sort((a, b) => b.s - a.s);
    rows.forEach((r, i) => {
      r.k.place = i + 1;
    });
    return rows;
  }

  function drawKart(x, y, scale, color, shield) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.shadowColor = color;
    ctx.shadowBlur = 14;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-16, 6);
    ctx.lineTo(-12, -10);
    ctx.lineTo(12, -10);
    ctx.lineTo(16, 6);
    ctx.lineTo(10, 12);
    ctx.lineTo(-10, 12);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#152033";
    ctx.fillRect(-7, -7, 14, 9);
    ctx.fillStyle = "rgba(180,240,255,0.55)";
    ctx.fillRect(-6, -5, 12, 4);
    ctx.fillStyle = "#111";
    ctx.fillRect(-18, 2, 6, 9);
    ctx.fillRect(12, 2, 6, 9);
    ctx.fillStyle = "#ffe14d";
    ctx.fillRect(-10, -11, 4, 3);
    ctx.fillRect(6, -11, 4, 3);
    if (shield > 0) {
      ctx.strokeStyle = "rgba(0,245,255,0.9)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * Scanline Mode-7 style road — reliable filled track with neon edges.
   */
  function render() {
    const sky = ctx.createLinearGradient(0, 0, 0, HORIZON);
    sky.addColorStop(0, "#12082c");
    sky.addColorStop(0.6, "#2a1070");
    sky.addColorStop(1, "#1a0a40");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, HORIZON);
    ctx.fillStyle = "rgba(255,255,255,0.5)";
    for (let i = 0; i < 40; i += 1) {
      ctx.fillRect((i * 79 + raceMs * 0.02) % W, (i * 37) % (HORIZON - 4), 2, 2);
    }

    // accumulate curve offset for foreshortening
    let bend = 0;
    const rows = [];
    for (let y = H - 1; y >= HORIZON; y -= 1) {
      const perspective = CAM_D / ((y - HORIZON) / (H - HORIZON) + 0.05);
      const dz = perspective * 28;
      const z = wrap(player.z + dz);
      const zi = Math.floor(z) % TRACK_LEN;
      bend += curveAt[zi] * 0.04 * perspective;
      const roadW = ((y - HORIZON) / (H - HORIZON)) * 0.55 + 0.08;
      const cx = W / 2 + bend * 40 - player.x * roadW * W * 0.55;
      rows.push({ y, z, zi, roadW, cx, perspective });
    }

    for (let i = 0; i < rows.length; i += 1) {
      const r = rows[i];
      const stripe = Math.floor(r.z / 40) % 2 === 0;
      const grass = stripe ? "#0a1830" : "#071020";
      const road = stripe ? "#2c2660" : "#1c1844";
      const rumble = stripe ? "#ff00aa" : "#f5f5f5";
      const half = (r.roadW * W) / 2;
      const rumW = half * 0.12;

      ctx.fillStyle = grass;
      ctx.fillRect(0, r.y, W, 1);
      ctx.fillStyle = rumble;
      ctx.fillRect(r.cx - half - rumW, r.y, rumW, 1);
      ctx.fillRect(r.cx + half, r.y, rumW, 1);
      ctx.fillStyle = road;
      ctx.fillRect(r.cx - half, r.y, half * 2, 1);
      if (stripe) {
        ctx.fillStyle = "#00f5ff";
        ctx.fillRect(r.cx - 2, r.y, 4, 1);
      }
    }

    // roadside pylons
    for (let d = 30; d < 900; d += 70) {
      const z = wrap(player.z + d);
      const y = HORIZON + ((H - HORIZON) * (1 - 18 / (d * 0.04 + 18)));
      if (y < HORIZON || y > H) continue;
      const roadW = ((y - HORIZON) / (H - HORIZON)) * 0.55 + 0.08;
      let b = 0;
      for (let s = 0; s < d; s += 20) b += curveAt[Math.floor(wrap(player.z + s)) % TRACK_LEN] * 0.04;
      const cx = W / 2 + b * 40 - player.x * roadW * W * 0.55;
      const half = (roadW * W) / 2;
      const sc = Math.max(0.2, (y - HORIZON) / (H - HORIZON));
      ctx.fillStyle = "#ff00aa";
      ctx.shadowColor = "#ff00aa";
      ctx.shadowBlur = 8;
      ctx.fillRect(cx - half - 14 * sc, y - 40 * sc, 6 * sc, 40 * sc);
      ctx.fillRect(cx + half + 8 * sc, y - 40 * sc, 6 * sc, 40 * sc);
      ctx.shadowBlur = 0;
    }

    // crates
    for (const cz of crates) {
      let d = wrap(cz - player.z);
      if (d > TRACK_LEN / 2) continue;
      if (d < 20 || d > 900) continue;
      const y = HORIZON + ((H - HORIZON) * (1 - 18 / (d * 0.04 + 18)));
      const roadW = ((y - HORIZON) / (H - HORIZON)) * 0.55 + 0.08;
      let b = 0;
      for (let s = 0; s < d; s += 20) b += curveAt[Math.floor(wrap(player.z + s)) % TRACK_LEN] * 0.04;
      const cx = W / 2 + b * 40 - player.x * roadW * W * 0.55;
      const sc = Math.max(0.15, (y - HORIZON) / (H - HORIZON));
      const s = 22 * sc;
      ctx.fillStyle = "#ffe14d";
      ctx.shadowColor = "#ffe14d";
      ctx.shadowBlur = 10;
      ctx.fillRect(cx - s / 2, y - s, s, s);
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#ff00aa";
      ctx.fillRect(cx - s / 4, y - s * 0.75, s / 2, s / 2);
    }

    // AI karts
    const rivals = karts
      .filter((k) => !k.player)
      .map((k) => ({ k, d: wrap(k.z - player.z) }))
      .filter((o) => o.d > 25 && o.d < 900)
      .sort((a, b) => b.d - a.d);
    for (const { k, d } of rivals) {
      const y = HORIZON + ((H - HORIZON) * (1 - 18 / (d * 0.04 + 18)));
      const roadW = ((y - HORIZON) / (H - HORIZON)) * 0.55 + 0.08;
      let b = 0;
      for (let s = 0; s < d; s += 20) b += curveAt[Math.floor(wrap(player.z + s)) % TRACK_LEN] * 0.04;
      const cx = W / 2 + b * 40 + (k.x - player.x) * roadW * W * 0.55;
      const sc = Math.max(0.25, ((y - HORIZON) / (H - HORIZON)) * 2.2);
      drawKart(cx, y, sc, k.color, k.shield);
    }

    // player
    drawKart(W / 2 + player.steer * 10, H - 64, 1.75, player.color, player.shield);
    if (player.boost > 0 || player.speed > 180) {
      ctx.fillStyle = "rgba(0,245,255,0.5)";
      for (let i = 0; i < 6; i += 1) {
        ctx.fillRect(W / 2 - 10 + Math.random() * 20, H - 48 + Math.random() * 14, 3, 10);
      }
    }
  }

  function drawHud() {
    rankKarts();
    const spd = Math.round(player.speed * 0.85);
    const lapShow = Math.min(LAP_GOAL, player.lap + 1);
    const place =
      player.place === 1 ? "1st" : player.place === 2 ? "2nd" : player.place === 3 ? "3rd" : `${player.place}th`;

    ctx.fillStyle = "rgba(0,0,0,0.55)";
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(10, 10, 220, 70, 10);
    else ctx.rect(10, 10, 220, 70);
    ctx.fill();
    ctx.fillStyle = "#00f5ff";
    ctx.font = "bold 16px Segoe UI,system-ui,sans-serif";
    ctx.fillText(`Lap ${lapShow}/${LAP_GOAL}`, 22, 36);
    ctx.fillText(`${place}  ·  ${spd} km/h`, 22, 58);
    if (player.item) {
      ctx.fillStyle = "#a8ff3e";
      ctx.font = "12px Segoe UI,system-ui,sans-serif";
      ctx.fillText(player.item, 22, 74);
    }

    const mx = W - 70;
    const my = 70;
    ctx.strokeStyle = "rgba(0,245,255,0.45)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(mx, my, 46, 0, Math.PI * 2);
    ctx.stroke();
    for (const k of karts) {
      const a = (k.z / TRACK_LEN) * Math.PI * 2 - Math.PI / 2;
      ctx.fillStyle = k.player ? "#a8ff3e" : k.color;
      ctx.beginPath();
      ctx.arc(mx + Math.cos(a) * 34, my + Math.sin(a) * 34, k.player ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    if (player.driftCharge > 0) {
      ctx.fillStyle = "rgba(0,245,255,0.25)";
      ctx.fillRect(W / 2 - 50, H - 22, 100, 8);
      ctx.fillStyle = "#00f5ff";
      ctx.fillRect(W / 2 - 50, H - 22, 100 * (player.driftCharge / 1.2), 8);
    }

    if (phase === "race" && raceMs < 4000) {
      ctx.fillStyle = "rgba(255,225,77,0.95)";
      ctx.font = "bold 15px Segoe UI,system-ui,sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("Auto-accel on · steer A/D or ◀ ▶ · BRK to slow", W / 2, H - 105);
      ctx.textAlign = "left";
    }
  }

  function finishRace() {
    phase = "finish";
    const order = rankKarts().map((r) => r.k);
    overlayMsg.textContent =
      order.map((k, i) => `${i + 1}. ${k.name}${k.player ? " (you)" : ""}`).join(" · ") +
      ` — ${(raceMs / 1000).toFixed(1)}s`;
    openMenu("", true);
    document.getElementById("menuTitle").textContent = "Podium";
    try { window.ArcadeAudio?.play("win"); } catch {}
    if (!submitted && arcade) {
      submitted = true;
      const score = Math.max(0, Math.floor((5 - player.place) * 50000 - raceMs / 10));
      arcade.submitScore(score).catch(() => undefined);
      status.textContent = `Score ${score}`;
    }
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;

    if (phase === "countdown") {
      countdown -= dt;
      ctx.fillStyle = "#08051a";
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "#00f5ff";
      ctx.font = "bold 80px Segoe UI,system-ui,sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(countdown > 0 ? String(Math.ceil(countdown)) : "GO!", W / 2, H / 2);
      ctx.textAlign = "left";
      if (countdown <= 0) {
        phase = "race";
        canvas.focus();
      }
    } else if (phase === "race") {
      raceMs += dt * 1000;
      updatePlayer(dt);
      updateAI(dt);
      for (let i = oils.length - 1; i >= 0; i -= 1) {
        oils[i].life -= dt;
        if (oils[i].life <= 0) oils.splice(i, 1);
      }
      render();
      drawHud();
      if (
        karts.every((k) => k.finished) ||
        (player.finished && raceMs - playerDoneAt > 6000)
      ) {
        finishRace();
      }
    } else if (phase === "menu") {
      ctx.fillStyle = "#08051a";
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "#00f5ff";
      ctx.font = "bold 28px Segoe UI,system-ui,sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("Neon Kart Rally", W / 2, H / 2);
      ctx.textAlign = "left";
    } else if ((phase === "pause" || phase === "finish") && player) {
      render();
      drawHud();
    }
    requestAnimationFrame(frame);
  }

  function bindKey(e, on) {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    keys[k] = on;
    if (e.code) keys[e.code] = on;
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].includes(e.key)) e.preventDefault();
  }
  window.addEventListener("keydown", (e) => {
    bindKey(e, true);
    if (e.key === "Escape" && phase === "race") {
      phase = "pause";
      openMenu("Paused", true);
    }
  });
  window.addEventListener("keyup", (e) => bindKey(e, false));
  canvas.tabIndex = 0;
  canvas.addEventListener("pointerdown", () => canvas.focus());
  document.querySelector(".stage")?.addEventListener("pointerdown", () => {
    canvas.focus();
    window.focus();
  });

  document.getElementById("raceBtn").addEventListener("click", () => resetRace());
  document.getElementById("restartBtn").addEventListener("click", () => resetRace());
  document.getElementById("liveRestartBtn")?.addEventListener("click", () => resetRace());
  document.getElementById("resumeBtn").addEventListener("click", () => {
    if (phase === "pause") {
      phase = "race";
      overlay.classList.add("hidden");
      canvas.focus();
    }
  });
  document.getElementById("howBtn").addEventListener("click", () => howPanel.classList.toggle("hidden"));
  document.getElementById("pauseHowBtn").addEventListener("click", () => howPanel.classList.toggle("hidden"));
  document.getElementById("exitBtn").addEventListener("click", () => arcade?.exit());
  document.getElementById("pauseExitBtn").addEventListener("click", () => arcade?.exit());

  touchUi.classList.remove("hidden");
  touchUi.setAttribute("aria-hidden", "false");
  touchUi.querySelectorAll("button").forEach((btn) => {
    const apply = (on) => {
      if (btn.dataset.steer) touch.steer = on ? Number(btn.dataset.steer) : 0;
      if (btn.dataset.gas) {
        const v = Number(btn.dataset.gas);
        if (v < 0) touch.brake = on;
        else {
          touch.gas = on ? v : 0;
          if (on) autoGas = true;
        }
      }
      if (btn.dataset.drift) touch.drift = on;
      if (btn.dataset.item && on) touch.item = true;
    };
    btn.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      try {
        btn.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      apply(true);
    });
    btn.addEventListener("pointerup", (e) => {
      e.preventDefault();
      apply(false);
    });
    btn.addEventListener("pointercancel", () => apply(false));
    btn.addEventListener("lostpointercapture", () => apply(false));
  });

  // Click/drag on the canvas itself: left third steer L, right third steer R, hold = focus.
  let canvasPtr = null;
  canvas.addEventListener("pointerdown", (e) => {
    canvas.focus();
    canvasPtr = e.pointerId;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    const rect = canvas.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    if (nx < 0.33) touch.steer = -1;
    else if (nx > 0.66) touch.steer = 1;
    else touch.steer = 0;
    autoGas = true;
  });
  canvas.addEventListener("pointermove", (e) => {
    if (canvasPtr !== e.pointerId) return;
    const rect = canvas.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    if (nx < 0.33) touch.steer = -1;
    else if (nx > 0.66) touch.steer = 1;
    else touch.steer = 0;
  });
  const endCanvasPtr = (e) => {
    if (canvasPtr !== null && e.pointerId !== canvasPtr) return;
    canvasPtr = null;
    touch.steer = 0;
  };
  canvas.addEventListener("pointerup", endCanvasPtr);
  canvas.addEventListener("pointercancel", endCanvasPtr);
  canvas.addEventListener("lostpointercapture", () => {
    canvasPtr = null;
    touch.steer = 0;
  });

  phase = "menu";
  openMenu("", false);
  status.textContent = "Loading…";
  requestAnimationFrame(frame);

  void (async () => {
    try {
      arcade = await ArcadeSDK.init();
      status.textContent = `Welcome, ${arcade.player.displayName}! Race — auto-accel, steer to race.`;
    } catch {
      status.textContent = "Tap Race — kart auto-accelerates; steer with ◀ ▶";
    }
  })();
})();

/**
 * ArcadeHub Board3D — lightweight Three.js helpers for tabletop games.
 * Load after /sdk/three.min.js. Exposes window.ArcadeBoard3D.
 *
 * Camera: spherical orbit + zoom. Left-click stays free for game picks.
 * Right-drag / two-finger drag rotates; wheel zooms; large HUD buttons for a11y.
 */
(function (global) {
  const THREE = global.THREE;
  if (!THREE) {
    console.error("ArcadeBoard3D requires THREE (load /sdk/three.min.js first)");
    return;
  }

  const HUD_STYLE_ID = "arcade-board3d-cam-style";

  function ensureHudStyles() {
    if (global.document.getElementById(HUD_STYLE_ID)) return;
    const style = global.document.createElement("style");
    style.id = HUD_STYLE_ID;
    style.textContent = `
.arcade-cam-hud {
  position: absolute;
  right: 0.55rem;
  bottom: 0.55rem;
  z-index: 4;
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
  max-width: min(100%, 22rem);
  justify-content: flex-end;
  pointer-events: none;
}
.arcade-cam-hud button {
  pointer-events: auto;
  min-width: 3rem;
  min-height: 2.75rem;
  padding: 0.45rem 0.7rem;
  border-radius: 10px;
  border: 2px solid rgba(255, 230, 150, 0.55);
  background: rgba(8, 10, 18, 0.88);
  color: #ffe9a8;
  font-weight: 800;
  font-size: 0.95rem;
  letter-spacing: 0.02em;
  cursor: pointer;
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.45);
}
.arcade-cam-hud button:hover,
.arcade-cam-hud button:focus-visible {
  border-color: #ffe14d;
  outline: 2px solid #ffe14d;
  outline-offset: 2px;
}
.arcade-cam-hud button[aria-pressed="true"] {
  background: rgba(80, 60, 10, 0.95);
}
@media (max-width: 640px) {
  .arcade-cam-hud button {
    min-width: 2.7rem;
    min-height: 2.6rem;
    font-size: 0.88rem;
    padding: 0.35rem 0.55rem;
  }
}
`;
    global.document.head.appendChild(style);
  }

  function createTableScene(canvas, opts) {
    const options = Object.assign(
      {
        bg: 0x0b1020,
        tableColor: 0x1a5c3a,
        tableSize: 22,
        camDist: 18,
        camHeight: 14,
        camTargetY: 0,
        fov: 42,
        orbit: true,
        orbitHud: true,
        minRadius: 4,
        maxRadius: 42,
        minPitch: 0.18,
        maxPitch: 1.45,
      },
      opts || {},
    );

    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(canvas.clientWidth || canvas.width, canvas.clientHeight || canvas.height, false);
    renderer.setClearColor(options.bg, 1);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(options.bg, 28, 55);

    const camera = new THREE.PerspectiveCamera(
      options.fov,
      (canvas.clientWidth || canvas.width) / (canvas.clientHeight || canvas.height),
      0.1,
      120,
    );

    const hemi = new THREE.HemisphereLight(0xb8d4ff, 0x2a1a0a, 0.85);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xfff2dd, 1.15);
    key.position.set(8, 16, 6);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 40;
    key.shadow.camera.left = -14;
    key.shadow.camera.right = 14;
    key.shadow.camera.top = 14;
    key.shadow.camera.bottom = -14;
    scene.add(key);
    const fill = new THREE.DirectionalLight(0x88aaff, 0.35);
    fill.position.set(-10, 8, -6);
    scene.add(fill);

    const tableMat = new THREE.MeshStandardMaterial({
      color: options.tableColor,
      roughness: 0.72,
      metalness: 0.08,
    });
    const table = new THREE.Mesh(
      new THREE.BoxGeometry(options.tableSize, 0.45, options.tableSize * 0.72),
      tableMat,
    );
    table.position.y = -0.22;
    table.receiveShadow = true;
    table.castShadow = true;
    scene.add(table);

    const rim = new THREE.Mesh(
      new THREE.BoxGeometry(options.tableSize + 0.6, 0.35, options.tableSize * 0.72 + 0.6),
      new THREE.MeshStandardMaterial({ color: 0x3a2414, roughness: 0.65, metalness: 0.15 }),
    );
    rim.position.y = -0.55;
    rim.receiveShadow = true;
    scene.add(rim);

    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(40, 48),
      new THREE.MeshStandardMaterial({ color: 0x10141c, roughness: 0.95 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -1.2;
    floor.receiveShadow = true;
    scene.add(floor);

    const target = new THREE.Vector3(0, options.camTargetY, 0);
    const baseRadius = Math.hypot(options.camDist, options.camHeight);
    const orbit = {
      enabled: options.orbit !== false,
      yaw: 0,
      pitch: Math.atan2(options.camHeight, options.camDist),
      radius: baseRadius,
      baseYaw: 0,
      basePitch: Math.atan2(options.camHeight, options.camDist),
      baseRadius: baseRadius,
      userMoved: false,
      bob: 0,
    };

    function applyCamera() {
      const pitch = THREE.MathUtils.clamp(orbit.pitch, options.minPitch, options.maxPitch);
      orbit.pitch = pitch;
      orbit.radius = THREE.MathUtils.clamp(orbit.radius, options.minRadius, options.maxRadius);
      const cosP = Math.cos(pitch);
      const sinP = Math.sin(pitch);
      const x = target.x + orbit.radius * cosP * Math.sin(orbit.yaw);
      const y = target.y + orbit.radius * sinP;
      const z = target.z + orbit.radius * cosP * Math.cos(orbit.yaw);
      camera.position.set(x, y, z);
      camera.lookAt(target);
    }
    applyCamera();

    function resize() {
      const w = canvas.clientWidth || canvas.width;
      const h = canvas.clientHeight || canvas.height;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }

    function resetCamera() {
      orbit.yaw = orbit.baseYaw;
      orbit.pitch = orbit.basePitch;
      orbit.radius = orbit.baseRadius;
      orbit.userMoved = false;
      applyCamera();
    }

    function setOrbitEnabled(on) {
      orbit.enabled = Boolean(on);
      if (hudRoot) hudRoot.hidden = !orbit.enabled;
    }

    function nudgeYaw(delta) {
      if (!orbit.enabled) return;
      orbit.yaw += delta;
      orbit.userMoved = true;
      applyCamera();
    }

    function nudgeZoom(factor) {
      if (!orbit.enabled) return;
      orbit.radius *= factor;
      orbit.userMoved = true;
      applyCamera();
    }

    let drag = null;
    let pinchStart = null;

    function onPointerDown(event) {
      if (!orbit.enabled) return;
      if (event.pointerType === "touch") return;
      // Right button (or middle) for orbit — left stays for game picks.
      if (event.button !== 2 && event.button !== 1) return;
      event.preventDefault();
      canvas.setPointerCapture(event.pointerId);
      drag = { x: event.clientX, y: event.clientY, pointerId: event.pointerId };
      orbit.userMoved = true;
    }

    function onPointerMove(event) {
      if (!orbit.enabled || !drag || drag.pointerId !== event.pointerId) return;
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      drag.x = event.clientX;
      drag.y = event.clientY;
      orbit.yaw -= dx * 0.0075;
      orbit.pitch += dy * 0.0055;
      applyCamera();
    }

    function onPointerUp(event) {
      if (drag && drag.pointerId === event.pointerId) drag = null;
    }

    function onWheel(event) {
      if (!orbit.enabled) return;
      event.preventDefault();
      const factor = event.deltaY > 0 ? 1.08 : 0.92;
      nudgeZoom(factor);
    }

    function onContextMenu(event) {
      if (!orbit.enabled) return;
      event.preventDefault();
    }

    // Two-finger rotate / pinch-zoom for touch (does not block single-finger picks).
    const touches = new Map();
    function onTouchStart(event) {
      if (!orbit.enabled) return;
      for (const t of event.changedTouches) touches.set(t.identifier, { x: t.clientX, y: t.clientY });
      if (touches.size === 2) {
        const pts = [...touches.values()];
        const dx = pts[1].x - pts[0].x;
        const dy = pts[1].y - pts[0].y;
        pinchStart = {
          dist: Math.hypot(dx, dy),
          angle: Math.atan2(dy, dx),
          midX: (pts[0].x + pts[1].x) / 2,
          midY: (pts[0].y + pts[1].y) / 2,
          yaw: orbit.yaw,
          pitch: orbit.pitch,
          radius: orbit.radius,
        };
        orbit.userMoved = true;
      }
    }
    function onTouchMove(event) {
      if (!orbit.enabled || touches.size < 2 || !pinchStart) return;
      for (const t of event.changedTouches) {
        if (touches.has(t.identifier)) touches.set(t.identifier, { x: t.clientX, y: t.clientY });
      }
      if (touches.size < 2) return;
      event.preventDefault();
      const pts = [...touches.values()];
      const dx = pts[1].x - pts[0].x;
      const dy = pts[1].y - pts[0].y;
      const dist = Math.hypot(dx, dy);
      const angle = Math.atan2(dy, dx);
      const midY = (pts[0].y + pts[1].y) / 2;
      orbit.yaw = pinchStart.yaw - (angle - pinchStart.angle);
      orbit.pitch = pinchStart.pitch + (midY - pinchStart.midY) * 0.004;
      if (pinchStart.dist > 8) {
        orbit.radius = pinchStart.radius * (pinchStart.dist / Math.max(8, dist));
      }
      applyCamera();
    }
    function onTouchEnd(event) {
      for (const t of event.changedTouches) touches.delete(t.identifier);
      if (touches.size < 2) pinchStart = null;
    }

    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerUp);
    canvas.addEventListener("wheel", onWheel, { passive: false });
    canvas.addEventListener("contextmenu", onContextMenu);
    canvas.addEventListener("touchstart", onTouchStart, { passive: true });
    canvas.addEventListener("touchmove", onTouchMove, { passive: false });
    canvas.addEventListener("touchend", onTouchEnd);
    canvas.addEventListener("touchcancel", onTouchEnd);

    let hudRoot = null;
    if (options.orbitHud !== false && global.document) {
      ensureHudStyles();
      const parent = canvas.parentElement;
      if (parent) {
        if (global.getComputedStyle(parent).position === "static") {
          parent.style.position = "relative";
        }
        hudRoot = global.document.createElement("div");
        hudRoot.className = "arcade-cam-hud";
        hudRoot.setAttribute("role", "group");
        hudRoot.setAttribute("aria-label", "Board camera controls");
        const specs = [
          { label: "Zoom −", title: "Zoom out", action: () => nudgeZoom(1.18) },
          { label: "Zoom +", title: "Zoom in", action: () => nudgeZoom(0.85) },
          { label: "⟲", title: "Rotate left", action: () => nudgeYaw(0.35) },
          { label: "⟳", title: "Rotate right", action: () => nudgeYaw(-0.35) },
          { label: "Reset", title: "Reset camera", action: () => resetCamera() },
        ];
        for (const spec of specs) {
          const btn = global.document.createElement("button");
          btn.type = "button";
          btn.textContent = spec.label;
          btn.title = spec.title;
          btn.setAttribute("aria-label", spec.title);
          btn.addEventListener("click", (e) => {
            e.preventDefault();
            e.stopPropagation();
            spec.action();
          });
          hudRoot.appendChild(btn);
        }
        parent.appendChild(hudRoot);
        if (!orbit.enabled) hudRoot.hidden = true;
      }
    }

    function render(dt) {
      if (orbit.enabled && !orbit.userMoved) {
        orbit.bob += dt;
        const wobble = Math.sin(orbit.bob * 0.15) * 0.08;
        const pitch = orbit.pitch;
        const cosP = Math.cos(pitch);
        const sinP = Math.sin(pitch);
        const x = target.x + orbit.radius * cosP * Math.sin(orbit.yaw) + wobble;
        const y = target.y + orbit.radius * sinP;
        const z = target.z + orbit.radius * cosP * Math.cos(orbit.yaw);
        camera.position.set(x, y, z);
        camera.lookAt(target);
      } else if (orbit.enabled) {
        applyCamera();
      }
      renderer.render(scene, camera);
    }

    return {
      THREE,
      renderer,
      scene,
      camera,
      table,
      rim,
      floor,
      resize,
      render,
      key,
      hemi,
      orbit,
      target,
      resetCamera,
      setOrbitEnabled,
      nudgeYaw,
      nudgeZoom,
    };
  }

  function makeRoundedBox(w, h, d, color, opts) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshStandardMaterial(
        Object.assign(
          { color, roughness: 0.45, metalness: 0.12 },
          opts || {},
        ),
      ),
    );
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  function makeCard(w, h, color, faceColor) {
    const group = new THREE.Group();
    const body = makeRoundedBox(w, 0.06, h, color || 0xf4f0e6);
    group.add(body);
    if (faceColor != null) {
      const face = new THREE.Mesh(
        new THREE.PlaneGeometry(w * 0.86, h * 0.86),
        new THREE.MeshStandardMaterial({ color: faceColor, roughness: 0.55 }),
      );
      face.rotation.x = -Math.PI / 2;
      face.position.y = 0.035;
      group.add(face);
    }
    return group;
  }

  function makeToken(r, h, color) {
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(r, r * 0.95, h, 24),
      new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.25 }),
    );
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  function makeLabelSprite(text, opts) {
    const o = Object.assign(
      {
        fontSize: 64,
        color: "#ffffff",
        bg: "rgba(0,0,0,0.72)",
        padX: 28,
        padY: 16,
        scale: 1.6,
      },
      opts || {},
    );
    const canvas = global.document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    ctx.font = `bold ${o.fontSize}px sans-serif`;
    const metrics = ctx.measureText(String(text));
    const w = Math.ceil(metrics.width + o.padX * 2);
    const h = Math.ceil(o.fontSize + o.padY * 2);
    canvas.width = w;
    canvas.height = h;
    ctx.font = `bold ${o.fontSize}px sans-serif`;
    ctx.fillStyle = o.bg;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = o.color;
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";
    ctx.fillText(String(text), w / 2, h / 2 + 2);
    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    const sprite = new THREE.Sprite(mat);
    const aspect = w / h;
    sprite.scale.set(o.scale * aspect, o.scale, 1);
    return sprite;
  }

  function animateTo(obj, target, t) {
    obj.position.x += (target.x - obj.position.x) * t;
    obj.position.y += (target.y - obj.position.y) * t;
    obj.position.z += (target.z - obj.position.z) * t;
  }

  function pulseScale(obj, time, base, amp) {
    const s = base + Math.sin(time * 6) * amp;
    obj.scale.set(s, s, s);
  }

  global.ArcadeBoard3D = {
    createTableScene,
    makeRoundedBox,
    makeCard,
    makeToken,
    makeLabelSprite,
    animateTo,
    pulseScale,
  };
})(typeof window !== "undefined" ? window : globalThis);

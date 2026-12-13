/* global ArcadeSDK */
/**
 * Stand-in for Godot's web engine bootstrap.
 * A real export would load Godot.js + wasm + pck; the Arcade SDK call is identical.
 */
(async function () {
  const canvas = document.getElementById("canvas");
  const ctx = canvas.getContext("2d");
  const status = document.getElementById("status");
  const exitBtn = document.getElementById("exitBtn");

  let arcade = null;
  try {
    arcade = await ArcadeSDK.init();
    status.textContent = `Engine ready · player ${arcade.player.displayName} (${arcade.player.id.slice(0, 8)}…)`;
    arcade.setStatus("Playing Godot Hello");
  } catch (err) {
    status.textContent = "Open this package from ArcadeHub Play so the SDK can handshake.";
  }

  exitBtn.addEventListener("click", () => arcade?.exit());

  function frame(t) {
    const w = canvas.width;
    const h = canvas.height;
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, "#12182b");
    g.addColorStop(1, "#1a0f24");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // Fake "Godot" splash mark
    ctx.fillStyle = "#478cbf";
    ctx.beginPath();
    ctx.moveTo(w / 2, 80);
    ctx.lineTo(w / 2 + 80, 200);
    ctx.lineTo(w / 2 - 80, 200);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.font = "bold 28px Arial";
    ctx.textAlign = "center";
    ctx.fillText("Godot → ArcadeHub", w / 2, 250);

    const name = arcade?.player?.displayName || "…";
    const scale = arcade?.player?.prefs?.textScale || 100;
    ctx.font = `bold ${Math.round(22 * (scale / 100))}px Arial`;
    ctx.fillStyle = "#ffe14d";
    ctx.fillText(`arcade.player = ${name}`, w / 2, 300);
    ctx.font = "16px Arial";
    ctx.fillStyle = "#22e4ff";
    ctx.fillText(`serverUrl: ${arcade?.serverUrl || "n/a"}`, w / 2, 330);

    // Pulse so it feels alive
    const pulse = 8 + Math.sin(t / 300) * 4;
    ctx.strokeStyle = "#22e4ff";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(w / 2, 160, 40 + pulse, 0, Math.PI * 2);
    ctx.stroke();

    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();

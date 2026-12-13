/**
 * Include this script in your Godot 4 web export (or paste into the generated index.html)
 * AFTER /sdk/arcade-sdk.js. It exposes window.__arcadeHub for ArcadeSDK.gd.
 */
(async function () {
  const hub = {
    ready: false,
    player: null,
    serverUrl: "",
    lastToken: "",
    async refreshToken() {
      if (!window.ArcadeSDK || !hub._client) return;
      hub.lastToken = await hub._client.getGameToken();
    },
    submitScore(score) {
      hub._client?.submitScore(Number(score)).catch(() => undefined);
    },
    exit() {
      hub._client?.exit();
    },
  };
  window.__arcadeHub = hub;
  window.__arcadeHubEnsure = async function () {
    if (hub.ready) return;
    const client = await window.ArcadeSDK.init();
    hub._client = client;
    hub.player = client.player;
    hub.serverUrl = client.serverUrl;
    try {
      hub.lastToken = await client.getGameToken();
    } catch {
      hub.lastToken = "";
    }
    hub.ready = true;
  };
})();

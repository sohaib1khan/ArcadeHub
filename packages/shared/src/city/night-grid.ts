/** Night Grid — original open-city sandbox (3D, multiplayer). */
export const NIGHT_GRID_ROOM = "night_grid";
export const NIGHT_GRID_SLUG = "night-grid";

/** World bounds on the XZ ground plane (server clamp + client map). */
export const NIGHT_GRID_WORLD = {
  width: 1600,
  height: 1200,
  spawnX: 220,
  spawnY: 180,
} as const;

// Tumbleworks — tuning numbers, palette and field size in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to
// the window, so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 720, groundY: 664 };

/** The simulation's fixed step, in seconds: 60 updates a second. */
export const STEP = 1 / 60;

/** Gravity presets, in px/s^2. Flip is Earth upside down. */
export const GRAVITY = {
  moon: 220,
  earth: 980,
  zero: 0,
  flip: -980,
};
export const GRAVITY_ORDER = ['earth', 'moon', 'zero', 'flip'];
export const GRAVITY_LABEL = { earth: 'Earth', moon: 'Moon', zero: 'Zero-G', flip: 'Flipped' };

/** Spawnable tools, in toolbar order. */
export const TOOLS = ['ball', 'box', 'plank', 'star', 'bomb', 'grab', 'pin', 'erase'];
export const TOOL_LABEL = {
  ball: 'Ball',
  box: 'Box',
  plank: 'Plank',
  star: 'Star',
  bomb: 'Bomb',
  grab: 'Grab',
  pin: 'Pin',
  erase: 'Erase',
};
export const TOOL_KEY = { ball: '1', box: '2', plank: '3', star: '4', bomb: '5', grab: '6', pin: '7', erase: '8' };

/** Materials for spawned parts: how bouncy, how heavy, what colour. */
export const MATERIALS = {
  rubber: { restitution: 0.86, friction: 0.55, density: 0.7, color: '#ff5d8f', dark: '#c22e63' },
  wood: { restitution: 0.25, friction: 0.7, density: 1.0, color: '#e8a04c', dark: '#a86f24' },
  steel: { restitution: 0.12, friction: 0.35, density: 2.4, color: '#9fb4c8', dark: '#5d7186' },
};
export const MATERIAL_ORDER = ['rubber', 'wood', 'steel'];

/** Sizes of the spawned parts, in px. */
export const SPAWN = {
  ball: { r: 22 },
  box: { w: 52, h: 52 },
  plank: { w: 150, h: 16 },
  star: { r: 20 },
};

/** The golden bucket that scores: a U of three static walls. */
export const BUCKET = { x: 1050, y: 600, w: 150, h: 64, wall: 12 };

/** How many dynamic bodies may exist at once; the pool is allocated once. */
export const MAX_BODIES = 140;

/** Points for one star landing in the bucket. */
export const STAR_POINTS = 100;

export const PALETTE = {
  backdrop: '#141821',
  skyTop: '#1d2436',
  skyBottom: '#12151d',
  ground: '#2b3245',
  groundTop: '#3a435c',
  panel: '#202634',
  panelEdge: '#39415a',
  text: '#eef1f5',
  muted: '#9aa3b5',
  accent: '#ffd166',
  star: '#ffd166',
  bucket: '#f2c94c',
  bomb: '#3a3f4a',
  pin: '#e5534b',
  toolbarActive: '#ffd166',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'tumbleworks.best';

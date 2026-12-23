// Senja Kart GP — every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it
// to the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** Fixed simulation step: 60 updates a second whatever the display rate. */
export const STEP = 1 / 60;

export const RACE = {
  laps: 3,
  kartCount: 8,
  countdownSeconds: 3.6,
};

/** Track geometry, in world units. The loop is a closed spline through
 *  TRACK_POINTS (see track.js); width is the full asphalt width. */
export const TRACK = {
  width: 196,
  kerb: 16,
  samplesPerSegment: 90,
};

// Control points of the "Sunset Bay" loop, counter-clockwise from the
// start straight at the bottom. Hand-placed so the lap mixes a long
// harbour straight, a hairpin, an S-bend and a fast sweeping top.
export const TRACK_POINTS = [
  [1650, 2260], // start/finish, middle of the bottom straight
  [2450, 2260],
  [3100, 2115],
  [3540, 1625],
  [3305, 1100],
  [2700, 900],
  [2350, 435], // hairpin approach
  [1710, 305],
  [1305, 680], // S-bend dip
  [810, 480],
  [435, 900],
  [480, 1510],
  [700, 1980],
  [950, 2240],
];

export const WORLD = { width: 4000, height: 2720 };

export const KART = {
  length: 52,
  width: 34,
  accel: 430,
  brake: 620,
  reverseMax: 150,
  topSpeed: 560,
  boostTopSpeed: 790,
  offRoadTopSpeed: 235,
  drag: 0.55, // per-second velocity retention loss factor (linearised)
  steerRate: 2.55, // radians per second at full lock, scaled by speed
  grip: 9.5, // lateral velocity kill rate per second
  driftGrip: 2.1,
  driftSteerBonus: 1.45,
  driftChargeSeconds: 0.85, // hold a drift this long for a mini-turbo
  miniTurboSeconds: 0.9,
};

export const ITEM = {
  boxRadius: 26,
  boxRespawnSeconds: 6,
  boostSeconds: 2.1,
  shieldSeconds: 9,
  oilLifeSeconds: 25,
  oilRadius: 30,
  rocketSpeed: 880,
  rocketLifeSeconds: 6,
  spinSeconds: 1.15,
};

// Item kinds, by id. `label` is what the HUD slot shows.
export const ITEM_KINDS = [
  { id: 'boost', label: 'NITRO', icon: '»', color: '#ff9f2e' },
  { id: 'shield', label: 'SHIELD', icon: '◯', color: '#57c8ff' },
  { id: 'oil', label: 'OIL SLICK', icon: '●', color: '#b78bff' },
  { id: 'rocket', label: 'ROCKET', icon: '➤', color: '#ff5d6c' },
];

// The eight racers. The player is always index 0 ("YOU"); the rest are
// AI with their own pace, aggression and favourite racing line offset.
export const RACERS = [
  { name: 'YOU', color: '#ffd23e', accent: '#1d4ed8', helmet: '#ffffff', skill: 1.0, line: 0 },
  { name: 'SARI', color: '#ff5d6c', accent: '#7f1d2d', helmet: '#ffe3e8', skill: 0.985, line: -34 },
  { name: 'BIMO', color: '#38bdf8', accent: '#0c4a6e', helmet: '#e0f2fe', skill: 0.972, line: 30 },
  { name: 'LARAS', color: '#a78bfa', accent: '#4c1d95', helmet: '#ede9fe', skill: 0.96, line: -14 },
  { name: 'DEWA', color: '#34d399', accent: '#065f46', helmet: '#d1fae5', skill: 0.95, line: 44 },
  { name: 'NINA', color: '#fb923c', accent: '#7c2d12', helmet: '#ffedd5', skill: 0.94, line: -46 },
  { name: 'Raka'.toUpperCase(), color: '#f472b6', accent: '#831843', helmet: '#fce7f3', skill: 0.93, line: 12 },
  { name: 'PUTRA', color: '#94a3b8', accent: '#1e293b', helmet: '#f1f5f9', skill: 0.918, line: -24 },
];

export const PALETTE = {
  backdrop: '#0e2a3a',
  grass: '#3e9e4f',
  grassDark: '#358a44',
  asphalt: '#3d4451',
  asphaltLight: '#49515f',
  kerbRed: '#e23b3b',
  kerbWhite: '#f5f2ea',
  line: '#f8fafc',
  sand: '#ecd9a0',
  water: '#2e9bc6',
  waterDeep: '#1d7ba6',
  tree: '#1f7a3d',
  treeDark: '#166534',
  trunk: '#7c4a21',
  ink: '#12212e',
  panel: 'rgba(13, 32, 46, 0.88)',
  panelEdge: 'rgba(255, 210, 62, 0.85)',
  text: '#f8fafc',
  muted: '#b9c9d6',
  gold: '#ffd23e',
};

export const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';
export const FONT_DISPLAY = '"Arial Black", "Trebuchet MS", "Segoe UI", sans-serif';

/** Where the best total time is kept between visits (this browser only). */
export const BEST_KEY = 'senja-kart-gp-best-ms';

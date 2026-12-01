// LAST EMBER — every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical view; the renderer scales it to the
// window, and the camera scrolls over a larger world, so no rule below depends
// on the screen size.

export const VIEW = { width: 1280, height: 720 };
export const WORLD = { width: 2400, height: 1800 };

/** The simulation's fixed step, in seconds: 60 updates a second. */
export const STEP = 1 / 60;

/** Length of one full day, in seconds: daylight, then night. */
export const DAY_SECONDS = 75;
export const NIGHT_SECONDS = 45;
export const CYCLE_SECONDS = DAY_SECONDS + NIGHT_SECONDS;
/** Survive this many full days (dawn of day DAYS_TO_WIN + 1) to win. */
export const DAYS_TO_WIN = 3;

export const PLAYER = {
  radius: 16,
  speed: 205,
  maxHealth: 100,
  maxHunger: 100,
  maxWarmth: 100,
  /** Hunger lost per second; an empty belly starts eating health. */
  hungerDrain: 0.85,
  hungerHealthDrain: 1.6,
  /** Warmth lost per second at night, away from fire or shelter. */
  nightWarmthDrain: 2.6,
  warmthHealthDrain: 2.0,
  /** Health regained per second while warm, fed and sheltered. */
  shelterHeal: 2.5,
  gatherRange: 78,
  /** Seconds of work per gather hit. */
  gatherTime: 0.42,
  attackRange: 82,
  attackArc: 1.9,
  attackDamage: 15,
  attackCooldown: 0.35,
  hurtCooldown: 0.9,
};

export const TREE = { radius: 20, hp: 3, woodPerHit: 2 };
export const ROCK = { radius: 22, hp: 3, stonePerHit: 2 };
export const BUSH = { radius: 18, hp: 2, berriesPerHit: 3 };

export const CAMPFIRE = {
  woodCost: 5,
  stoneCost: 3,
  lightRadius: 290,
  /** Wolves keep at least this far from a lit campfire. */
  wolfKeepOut: 205,
  warmRadius: 240,
};

export const SHELTER = {
  woodCost: 8,
  stoneCost: 2,
  healRadius: 130,
};

export const FOOD = {
  berryHunger: 26,
  mealHunger: 48,
  mealHeal: 12,
  berriesPerMeal: 2,
};

export const WOLF = {
  radius: 15,
  speed: 148,
  hp: 30,
  damage: 12,
  attackCooldown: 1.0,
  /** Wolves per night: night 1 has 2, then one more each night. */
  baseCount: 2,
  perNight: 1,
};

export const PALETTE = {
  skyDay: '#8ec9e8',
  skyDusk: '#e8975a',
  skyNight: '#0d1526',
  grassDay: '#5da24a',
  grassDusk: '#6d7a44',
  grassNight: '#1d2f22',
  dirt: '#8a6b48',
  water: '#3f7fae',
  treeTrunk: '#6b4a2b',
  treeLeaf: '#2f7a33',
  treeLeafDark: '#256b2c',
  rock: '#8d8d94',
  rockDark: '#6f6f76',
  berry: '#c94f6d',
  player: '#e8b34b',
  playerDark: '#8a6d3b',
  wolf: '#3a3f4a',
  wolfEye: '#ff5340',
  fireCore: '#ffd23f',
  fireMid: '#ff8c2e',
  fireEdge: '#e5532e',
  shelterWood: '#7a5a34',
  shelterLeaf: '#3d6b2f',
  panel: 'rgba(12, 18, 26, 0.78)',
  panelEdge: '#3d4a5c',
  text: '#f2f0e4',
  muted: '#b9c2cc',
  health: '#e5534b',
  hunger: '#f2a541',
  warmth: '#4fc3f7',
  danger: '#ff5340',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best result is kept between visits (this browser only). */
export const BEST_KEY = 'last-ember.best';

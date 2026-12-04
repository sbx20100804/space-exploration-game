// STAR CHART — survey of the Veil Sector.
// config.js: every tunable number, name and colour of the game in one place.
// Nothing here is copied from any other game: the sector, its planets and its
// fiction are invented for this entry.

export const VIEW = { width: 1280, height: 720 };
export const WORLD = { width: 4600, height: 3200 };
export const SECTOR_SEED = 20261204;
export const SECTOR_NAME = 'Veil Sector';
export const SHIP_NAME = 'SSV Kestrel';

export const SHIP = {
  radius: 14,
  thrustAccel: 260,
  boostAccel: 520,
  turnSpeed: 3.4,
  drag: 0.35,
  maxSpeed: 340,
  boostMaxSpeed: 520,
  hull: 100,
};

export const FUEL = {
  max: 100,
  thrustDrain: 1.1,
  boostDrain: 4.5,
  idleDrain: 0.02,
  scanCost: 2,
  refuelPrice: 12,
  refuelAmount: 40,
};

export const SCAN = { range: 260, time: 1.6, cost: 2 };
export const MINE = { range: 90, rate: 9, holdSeconds: 1.2 };
export const CHART_RANGE = 300;
export const DOCK_RANGE = 120;

export const SCORE = { chartPlanet: 50, scanAnomaly: 40, scanStation: 30, mineral: 1, data: 2 };

// The six planets of the Veil Sector: name, kind, colour, radius, chart reward.
export const PLANETS = [
  { name: 'Aurelia', kind: 'Terran World', color: '#4fae5f', glow: '#7fe08a', radius: 74, fuelDepot: true, blurb: 'Blue-green oceans under thin cloud. The sector’s only fuel depot.' },
  { name: 'Kharos', kind: 'Volcanic World', color: '#c65a2e', glow: '#ff9a55', radius: 58, fuelDepot: false, blurb: 'Lava rivers glow through cracks in a black basalt crust.' },
  { name: 'Thessaly', kind: 'Ringed Giant', color: '#d8b06a', glow: '#f2d491', radius: 96, ringed: true, fuelDepot: false, blurb: 'A banded gas giant wearing a bright ring of ice and rock.' },
  { name: 'Nivalis', kind: 'Ice World', color: '#9fd4e8', glow: '#d6f2ff', radius: 62, fuelDepot: false, blurb: 'Frozen seas, blue crevasses, and auroras that never switch off.' },
  { name: 'Ember Hollow', kind: 'Desert World', color: '#d08a4a', glow: '#f0b878', radius: 66, fuelDepot: true, blurb: 'Dune seas and a lonely refuelling post on the equator.' },
  { name: 'Vesper', kind: 'Ocean World', color: '#3f7fc9', glow: '#7fb8f0', radius: 70, fuelDepot: false, blurb: 'One unbroken ocean. Something glints far below the waves.' },
];

// Fixed planet positions (hand-placed so the sector reads as a map, not a scatter).
export const PLANET_SPOTS = [
  { x: 640, y: 620 },
  { x: 1580, y: 420 },
  { x: 2680, y: 760 },
  { x: 3720, y: 480 },
  { x: 1180, y: 2260 },
  { x: 3480, y: 2380 },
];

export const ANOMALY_NAMES = [
  'Whisper Signal',
  'Cold Light',
  'The Hollow Echo',
  'Drift Beacon',
  'Glass Storm',
];

export const ANOMALY_SPOTS = [
  { x: 1080, y: 1250 },
  { x: 2150, y: 1560 },
  { x: 3050, y: 1620 },
  { x: 3980, y: 1450 },
  { x: 2280, y: 2580 },
];

export const STATIONS = [
  { name: 'Waystation Meridian', x: 2050, y: 980, blurb: 'A silent relay station. Its log core still answers a scan.' },
  { name: 'Wreck of the Halcyon', x: 4150, y: 2050, blurb: 'A survey hauler, dark for eleven years. Her manifest is intact.' },
];

export const ASTEROID_COUNT = 26;
export const STAR_COUNT = 420;
export const NEBULA_COUNT = 9;

export const KEYS = {
  thrust: ['KeyW', 'ArrowUp'],
  brake: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  boost: ['Space'],
  scan: ['KeyE'],
  interact: ['KeyF'],
  pause: ['KeyP'],
  mute: ['KeyM'],
  restart: ['KeyR'],
  confirm: ['Enter'],
};

export const LOG_LINES = 6;
export const WIN_TEXT = 'Sector fully charted';

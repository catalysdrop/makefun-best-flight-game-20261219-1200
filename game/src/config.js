// Sunda Sky Courier — shared constants for the flight model and the world.
//
// The world is a fictional volcanic archipelago measured in metres. The
// plane flies a courier route: twelve glowing sky-rings strung over the
// islands, then a landing on the home runway at Port Arunika. Everything
// is deterministic from the seed so screenshots and replays agree.

export const VIEW_W = 1280;
export const VIEW_H = 720;

// Flight envelope (knots for the gauges, metres for the world).
export const MIN_SPEED_KT = 42;      // below this the wing stalls
export const CRUISE_KT = 118;
export const MAX_SPEED_KT = 196;
export const KT_TO_MS = 0.514444;
export const CEILING_M = 2600;
export const START_ALT_M = 640;

// The courier route: ring centres in world metres (x east, z north, y up).
// They arc from the home island, over the lagoon, around the volcano cone,
// across the harbour city and back down the final approach.
export const RINGS = [
  { x: 0,     z: 1400,  y: 640,  r: 95 },
  { x: -650,  z: 2600,  y: 720,  r: 95 },
  { x: -1700, z: 3400,  y: 860,  r: 100 },
  { x: -2800, z: 3000,  y: 1020, r: 100 },
  { x: -3400, z: 1500,  y: 1150, r: 105 },
  { x: -2900, z: -200,  y: 1080, r: 105 },
  { x: -1500, z: -1300, y: 940,  r: 100 },
  { x: 200,   z: -1900, y: 820,  r: 100 },
  { x: 1900,  z: -1600, y: 740,  r: 95 },
  { x: 2900,  z: -400,  y: 680,  r: 95 },
  { x: 2400,  z: 1100,  y: 560,  r: 90 },
  { x: 900,   z: 1500,  y: 420,  r: 90 },
];

// Home runway at Port Arunika: a north-facing strip on the south shore.
// The plane starts airborne south of it, heading north over the field.
export const RUNWAY = {
  x: 0, z: 0, headingDeg: 0, length: 1500, width: 90, elevM: 18,
};

// Island peaks that shape the terrain height field: centre, radius, height.
// The big cone north-west is Mount Laras, snow-capped and smoking.
export const ISLANDS = [
  { x: 0,     z: -600,  r: 2600, h: 150,  name: 'Port Arunika' },
  { x: -3300, z: 1700,  r: 2100, h: 1180, name: 'Mount Laras', volcano: true },
  { x: -1500, z: 3600,  r: 1700, h: 420,  name: 'Kala Island' },
  { x: 2600,  z: 2400,  r: 1900, h: 360,  name: 'Rinca Verde' },
  { x: 3300,  z: -900,  r: 1600, h: 300,  name: 'Sago Cay' },
  { x: 600,   z: -3200, r: 2000, h: 260,  name: 'Tidewater' },
  { x: -2600, z: -2400, r: 1500, h: 340,  name: 'Batu Reef' },
  { x: 1200,  z: 5200,  r: 2200, h: 520,  name: 'Far Palms' },
  { x: -5200, z: -600,  r: 1800, h: 480,  name: 'West Watch' },
  { x: 5600,  z: 900,   r: 2000, h: 440,  name: 'East Watch' },
];

// Harbour city blocks on the home island's east shore, drawn as lit boxes.
export const CITY = { x: 1250, z: -500, spreadX: 900, spreadZ: 1300, blocks: 90 };

export const SCORE = {
  ring: 1000,
  ringCentreBonus: 500,
  landing: 2500,
  smoothLanding: 1500,
  timeBonusPerSecond: 12,
  parSeconds: 300,
};

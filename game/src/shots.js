// shots.js: the screenshot scenes behind ?shot=cover|scan|map|victory|title.
// Each one plays the real rules forward from a fresh sector with a simple
// autopilot (turn toward the target, thrust when lined up, brake to arrive),
// so the frame is what a short game really looks like and the same seed always
// gives the same frame. No state is faked: planets chart, anomalies scan and
// fuel drains through the same stepGame the player uses.

import { MINE } from './config.js';
import {
  SCREEN_PLAY, distance, logLine, newGame, stepGame,
} from './world.js';

const STEP = 1 / 60;
const MAX_STEPS = 60 * 300;

/** A blank step input. */
function blankInput() {
  return { thrust: false, brake: false, left: false, right: false, boost: false, scan: false, interact: false };
}

/**
 * Steer the ship toward (tx, ty): turn to face it, thrust when lined up, brake
 * when arriving fast. Returns the step input for one fixed step.
 */
function steerTo(state, tx, ty, arriveRadius) {
  const ship = state.ship;
  const input = blankInput();
  const dx = tx - ship.x;
  const dy = ty - ship.y;
  const dist = Math.hypot(dx, dy);
  const speed = Math.hypot(ship.vx, ship.vy);
  if (dist < arriveRadius) return input;
  const want = Math.atan2(dy, dx);
  let diff = want - ship.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  if (Math.abs(diff) > 0.3) {
    if (diff > 0) input.right = true; else input.left = true;
    if (speed > 220) input.brake = true;
    return input;
  }
  const desiredSpeed = Math.min(300, 60 + dist * 0.45);
  if (speed > desiredSpeed + 40) input.brake = true;
  else input.thrust = true;
  return input;
}

/** Run steps until `done(state)` is true or the step cap hits. Returns steps run. */
function driveUntil(state, done, makeInput) {
  let steps = 0;
  while (steps < MAX_STEPS && !done(state)) {
    stepGame(state, makeInput(state), STEP);
    steps += 1;
    if (state.screen !== SCREEN_PLAY) break;
  }
  return steps;
}

/** Fly to a planet and wait until it charts. */
function flyToPlanet(state, planet) {
  driveUntil(
    state,
    (s) => planet.charted,
    (s) => steerTo(s, planet.x, planet.y, planet.radius + 120),
  );
}

/** Fly to an anomaly and scan it. */
function flyToAnomaly(state, anomaly) {
  driveUntil(
    state,
    (s) => anomaly.scanned,
    (s) => {
      const input = steerTo(s, anomaly.x, anomaly.y, 150);
      if (!s.scan && distance(s.ship.x, s.ship.y, anomaly.x, anomaly.y) < 240) input.scan = true;
      return input;
    },
  );
}

/** Fly to a station and survey it. */
function flyToStation(state, station) {
  driveUntil(
    state,
    (s) => station.scanned,
    (s) => {
      const input = steerTo(s, station.x, station.y, 130);
      if (!s.scan && distance(s.ship.x, s.ship.y, station.x, station.y) < 240) input.scan = true;
      return input;
    },
  );
}

/** The nearest fuel-depot planet to the ship. */
function nearestDepot(state) {
  let best = null;
  for (const p of state.sector.planets) {
    if (!p.fuelDepot) continue;
    const d = distance(state.ship.x, state.ship.y, p.x, p.y);
    if (best === null || d < best.d) best = { planet: p, d };
  }
  return best.planet;
}

/** Fly to a depot, dock, and refuel to full (or as far as credits allow). */
function refuelStop(state) {
  const depot = nearestDepot(state);
  driveUntil(
    state,
    (s) => s.ship.fuel > 85 || (s.docked === depot && s.ship.fuel >= 99),
    (s) => {
      const input = steerTo(s, depot.x, depot.y, depot.radius + 40);
      if (s.docked === depot) input.interact = true;
      return input;
    },
  );
  // Hold F a moment longer so the refuel actually lands.
  for (let i = 0; i < 30; i++) {
    const input = blankInput();
    input.interact = true;
    stepGame(state, input, STEP);
    if (state.ship.fuel >= 99) break;
  }
}

/** Fly to an asteroid and mine it until it gives up `amount` minerals. */
function mineRock(state, amount) {
  const startMinerals = state.minerals;
  const rock = state.sector.asteroids.find((r) => r.mined < r.minerals);
  if (!rock) return;
  driveUntil(
    state,
    (s) => s.minerals >= startMinerals + amount || rock.mined >= rock.minerals,
    (s) => {
      const input = steerTo(s, rock.x, rock.y, rock.r + 30);
      if (distance(s.ship.x, s.ship.y, rock.x, rock.y) - rock.r < MINE.range) input.interact = true;
      return input;
    },
  );
}

/** Launch a fresh game into play, with the opening log line. */
function launchFresh() {
  const state = newGame();
  state.screen = SCREEN_PLAY;
  logLine(state, 'Survey launched. Chart 6 planets, scan 5 anomalies.');
  return state;
}

/** The cover: chart Aurelia, scan the Whisper Signal, mine a rock, then close on Kharos. */
function stageCover() {
  const state = launchFresh();
  const [aurelia, kharos] = [state.sector.planets[0], state.sector.planets[1]];
  flyToPlanet(state, aurelia);
  flyToAnomaly(state, state.sector.anomalies[0]);
  mineRock(state, 4);
  driveUntil(
    state,
    (s) => distance(s.ship.x, s.ship.y, kharos.x, kharos.y) < kharos.radius + 170,
    (s) => steerTo(s, kharos.x, kharos.y, kharos.radius + 120),
  );
  return state;
}

/** Mid-scan: the beam on the Whisper Signal, Aurelia already charted. */
function stageScan() {
  const state = launchFresh();
  flyToPlanet(state, state.sector.planets[0]);
  const anomaly = state.sector.anomalies[0];
  driveUntil(
    state,
    (s) => s.scan && s.scan.t > 0.9,
    (s) => {
      const input = steerTo(s, anomaly.x, anomaly.y, 150);
      if (!s.scan && distance(s.ship.x, s.ship.y, anomaly.x, anomaly.y) < 240) input.scan = true;
      return input;
    },
  );
  return state;
}

/** Docked at the Aurelia fuel depot after surveying Waystation Meridian. */
function stageMap() {
  const state = launchFresh();
  flyToPlanet(state, state.sector.planets[0]);
  flyToStation(state, state.sector.stations[0]);
  const aurelia = state.sector.planets[0];
  driveUntil(
    state,
    (s) => s.docked === aurelia,
    (s) => steerTo(s, aurelia.x, aurelia.y, aurelia.radius + 40),
  );
  // Top the tanks up so the docked prompt reads as a refuel stop.
  for (let i = 0; i < 40; i++) {
    const input = blankInput();
    input.interact = true;
    stepGame(state, input, STEP);
    if (state.ship.fuel >= 99) break;
  }
  return state;
}

/** The full survey: every planet charted, every anomaly scanned — the win screen. */
function stageVictory() {
  const state = launchFresh();
  const planets = state.sector.planets;
  const anomalies = state.sector.anomalies;
  const stations = state.sector.stations;
  // Route: sweep the sector west to east, refuelling when the tanks run low.
  const route = [
    { kind: 'planet', at: planets[0] },
    { kind: 'anomaly', at: anomalies[0] },
    { kind: 'planet', at: planets[1] },
    { kind: 'station', at: stations[0] },
    { kind: 'planet', at: planets[2] },
    { kind: 'anomaly', at: anomalies[1] },
    { kind: 'anomaly', at: anomalies[2] },
    { kind: 'planet', at: planets[3] },
    { kind: 'anomaly', at: anomalies[3] },
    { kind: 'station', at: stations[1] },
    { kind: 'planet', at: planets[5] },
    { kind: 'anomaly', at: anomalies[4] },
    { kind: 'planet', at: planets[4] },
  ];
  for (const leg of route) {
    if (state.screen !== SCREEN_PLAY) break;
    if (state.ship.fuel < 35) refuelStop(state);
    if (leg.kind === 'planet') flyToPlanet(state, leg.at);
    else if (leg.kind === 'anomaly') flyToAnomaly(state, leg.at);
    else flyToStation(state, leg.at);
    if (state.ship.fuel < 30) refuelStop(state);
  }
  return state;
}

/**
 * Set `state` to the named scene and return the state (and the input, unchanged)
 * for main.js to keep running. Unknown names stage the title screen.
 */
export function stageShot(name, state, input) {
  let staged = state;
  if (name === 'cover') staged = stageCover();
  else if (name === 'scan') staged = stageScan();
  else if (name === 'map') staged = stageMap();
  else if (name === 'victory') staged = stageVictory();
  else staged = newGame();
  return { state: staged, input };
}

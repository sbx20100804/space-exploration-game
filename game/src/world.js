// world.js: the sector itself — planets, anomalies, stations, asteroids — and the
// rules that move the ship through it. Pure state and stepping: no drawing here,
// no input here, so the screenshot stager can drive it with an autopilot.

import {
  ANOMALY_NAMES, ANOMALY_SPOTS, ASTEROID_COUNT, CHART_RANGE, DOCK_RANGE, FUEL,
  MINE, NEBULA_COUNT, PLANETS, PLANET_SPOTS, SCAN, SCORE, SECTOR_SEED, SHIP,
  STAR_COUNT, STATIONS, WIN_TEXT, WORLD,
} from './config.js';
import { intRange, range, rngFor } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSE = 'pause';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

/** The nearest rock to the ship, with its surface distance. */
function nearestRock(state) {
  let best = null;
  for (const rock of state.sector.asteroids) {
    const d = distance(state.ship.x, state.ship.y, rock.x, rock.y) - rock.r;
    if (best === null || d < best.d) best = { rock, d };
  }
  return best;
}

/**
 * Turn-and-thrust steering toward (tx, ty): turn to face it, thrust when lined
 * up, brake to arrive. Slows near rocks so an approach never slams into one.
 */
export function steerToward(state, tx, ty, arriveRadius) {
  const ship = state.ship;
  const dx = tx - ship.x;
  const dy = ty - ship.y;
  const dist = Math.hypot(dx, dy);
  const input = { thrust: false, brake: false, left: false, right: false };
  if (dist < arriveRadius) return input;
  const want = Math.atan2(dy, dx);
  let diff = want - ship.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (Math.abs(diff) > 0.3) {
    if (diff > 0) input.right = true; else input.left = true;
    if (speed > 220) input.brake = true;
    return input;
  }
  let desiredSpeed = Math.min(300, 60 + dist * 0.45);
  const near = nearestRock(state);
  if (near && near.d < 260) desiredSpeed = Math.min(desiredSpeed, 150);
  if (speed > desiredSpeed + 40) input.brake = true;
  else input.thrust = true;
  return input;
}

/**
 * A sidestep point around a rock dead ahead of the ship, or null when the way
 * is clear. Keeps autopilot courses (click-to-fly and the screenshot pilot)
 * from flying straight through the asteroid field.
 */
export function rockSidestep(state) {
  const ship = state.ship;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed < 40) return null;
  for (const rock of state.sector.asteroids) {
    const d = distance(ship.x, ship.y, rock.x, rock.y) - rock.r;
    if (d > 200) continue;
    const ang = Math.atan2(rock.y - ship.y, rock.x - ship.x);
    let diff = ang - ship.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    if (Math.abs(diff) >= 1.1) continue;
    const side = diff >= 0 ? -1 : 1;
    const a = ship.angle + side * (Math.PI / 2);
    return { x: ship.x + Math.cos(a) * 220, y: ship.y + Math.sin(a) * 220 };
  }
  return null;
}

/** Steer toward a point, sidestepping around any rock dead ahead first. */
export function steerWithAvoidance(state, tx, ty, arriveRadius) {
  const side = rockSidestep(state);
  if (side) return steerToward(state, side.x, side.y, 0);
  return steerToward(state, tx, ty, arriveRadius);
}

/** A fresh, empty log entry list. */
export function newLog() {
  return [];
}

/**
 * Build a whole sector from one seed: the starfield, the nebulae, the six
 * planets at their fixed spots, five anomalies, two stations and the asteroid
 * belt. The same seed always builds the same sector.
 */
export function buildSector(seed = SECTOR_SEED) {
  const rng = rngFor(seed);
  const stars = [];
  for (let i = 0; i < STAR_COUNT; i++) {
    stars.push({
      x: rng() * WORLD.width,
      y: rng() * WORLD.height,
      r: range(rng, 0.5, 2.2),
      tw: range(rng, 0, Math.PI * 2),
      layer: rng() < 0.5 ? 0.3 : 0.7,
    });
  }
  const nebulae = [];
  const nebulaColors = ['#2b3a6e', '#5a2b6e', '#1d4a4a', '#6e3a2b', '#3a2b5e'];
  for (let i = 0; i < NEBULA_COUNT; i++) {
    nebulae.push({
      x: rng() * WORLD.width,
      y: rng() * WORLD.height,
      r: range(rng, 320, 620),
      color: nebulaColors[i % nebulaColors.length],
    });
  }
  const planets = PLANETS.map((def, i) => {
    const spot = PLANET_SPOTS[i];
    const craters = [];
    const craterRng = rngFor(seed + 100 + i);
    const craterCount = intRange(craterRng, 4, 8);
    for (let c = 0; c < craterCount; c++) {
      const a = craterRng() * Math.PI * 2;
      const d = craterRng() * def.radius * 0.55;
      craters.push({ x: Math.cos(a) * d, y: Math.sin(a) * d, r: range(craterRng, 4, def.radius * 0.22) });
    }
    return {
      ...def,
      x: spot.x,
      y: spot.y,
      charted: false,
      craters,
      spin: range(rng, 0.02, 0.12),
      phase: rng() * Math.PI * 2,
    };
  });
  const anomalies = ANOMALY_NAMES.map((name, i) => ({
    name,
    x: ANOMALY_SPOTS[i].x,
    y: ANOMALY_SPOTS[i].y,
    scanned: false,
    phase: rng() * Math.PI * 2,
    found: pickFinding(rng, name),
  }));
  const stations = STATIONS.map((def) => ({ ...def, scanned: false, phase: rng() * Math.PI * 2 }));
  const asteroids = [];
  for (let i = 0; i < ASTEROID_COUNT; i++) {
    const aRng = rngFor(seed + 500 + i);
    const verts = [];
    const n = intRange(aRng, 7, 10);
    for (let v = 0; v < n; v++) {
      const a = (v / n) * Math.PI * 2;
      verts.push({ a, d: range(aRng, 0.65, 1.15) });
    }
    asteroids.push({
      x: range(rng, 200, WORLD.width - 200),
      y: range(rng, 200, WORLD.height - 200),
      r: range(rng, 14, 34),
      verts,
      rot: rng() * Math.PI * 2,
      spin: range(rng, -0.4, 0.4),
      minerals: intRange(rng, 8, 26),
      mined: 0,
    });
  }
  return { stars, nebulae, planets, anomalies, stations, asteroids };
}

/** The flavour line a scanned anomaly reveals. */
function pickFinding(rng, name) {
  const findings = {
    'Whisper Signal': 'A repeating prime-number pulse. No sender. It answers back when scanned twice.',
    'Cold Light': 'Light with no source, cold to every sensor. It bends around the ship like water.',
    'The Hollow Echo': 'Radar returns from a ship that is not there. The echo is three seconds old, forever.',
    'Drift Beacon': 'An old survey beacon, still broadcasting a star chart of a sector nobody has named.',
    'Glass Storm': 'A cloud of frozen vapour that sings when the scan beam crosses it.',
  };
  return findings[name] ?? 'Something the charts never mentioned.';
}

/** A fresh game state: ship at the Aurelia launch lane, full tanks, empty log. */
export function newGame() {
  const sector = buildSector(SECTOR_SEED);
  return {
    sector,
    screen: SCREEN_TITLE,
    time: 0,
    ship: {
      x: 640, y: 1150, vx: 0, vy: 0, angle: -Math.PI / 2,
      fuel: FUEL.max, hull: SHIP.hull, thrusting: false, boosting: false, invulnUntil: 0,
    },
    credits: 40,
    minerals: 0,
    data: 0,
    charted: 0,
    anomaliesFound: 0,
    stationsFound: 0,
    score: 0,
    scan: null, // { kind, target, t, total } while a scan is running
    mine: null, // { asteroid, t } while mining
    docked: null, // planet the ship is docked at, or null
    log: newLog(),
    message: '',
    messageUntil: 0,
    muted: false,
    stats: { scans: 0, mined: 0, distance: 0 },
    endReason: '',
  };
}

/** Push a line into the discovery log (newest last, capped). */
export function logLine(state, text) {
  state.log.push({ time: state.time, text });
  if (state.log.length > 40) state.log.shift();
}

/** A short-lived hint above the HUD. */
export function flashMessage(state, text, seconds = 3) {
  state.message = text;
  state.messageUntil = state.time + seconds;
}

export function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** The nearest planet, anomaly, station or asteroid within `range` of the ship. */
export function nearestTarget(state, range) {
  const { ship, sector } = state;
  let best = null;
  const consider = (kind, obj, d) => {
    if (d <= range && (best === null || d < best.d)) best = { kind, obj, d };
  };
  for (const p of sector.planets) consider('planet', p, distance(ship.x, ship.y, p.x, p.y) - p.radius);
  for (const a of sector.anomalies) consider('anomaly', a, distance(ship.x, ship.y, a.x, a.y));
  for (const s of sector.stations) consider('station', s, distance(ship.x, ship.y, s.x, s.y));
  for (const a of sector.asteroids) {
    if (a.mined < a.minerals) consider('asteroid', a, distance(ship.x, ship.y, a.x, a.y) - a.r);
  }
  return best;
}

/** Chart a planet the ship is close to. Returns true when it charted. */
export function chartPlanet(state, planet) {
  if (planet.charted) return false;
  planet.charted = true;
  state.charted += 1;
  state.score += SCORE.chartPlanet;
  state.data += 5;
  logLine(state, `Charted ${planet.name} — ${planet.kind}. ${planet.blurb}`);
  flashMessage(state, `${planet.name} charted! +${SCORE.chartPlanet} pts`);
  return true;
}

/** Finish a scan: anomaly or station, with its reward and log line. */
export function finishScan(state) {
  const scan = state.scan;
  if (!scan) return;
  state.scan = null;
  state.stats.scans += 1;
  if (scan.kind === 'anomaly') {
    const a = scan.target;
    if (a.scanned) return;
    a.scanned = true;
    state.anomaliesFound += 1;
    state.data += 10;
    state.credits += 25;
    state.score += SCORE.scanAnomaly;
    logLine(state, `Anomaly scanned: ${a.name}. ${a.found}`);
    flashMessage(state, `${a.name} — data +10, credits +25`);
  } else if (scan.kind === 'station') {
    const s = scan.target;
    if (s.scanned) return;
    s.scanned = true;
    state.stationsFound += 1;
    state.data += 8;
    state.credits += 20;
    state.score += SCORE.scanStation;
    logLine(state, `Station surveyed: ${s.name}. ${s.blurb}`);
    flashMessage(state, `${s.name} surveyed — data +8, credits +20`);
  }
}

/** Start a scan of the target in front of the ship, if one is in range. */
export function startScan(state) {
  if (state.scan || state.screen !== SCREEN_PLAY) return false;
  const target = nearestTarget(state, SCAN.range);
  if (!target || (target.kind !== 'anomaly' && target.kind !== 'station')) return false;
  if (target.kind === 'anomaly' && target.obj.scanned) return false;
  if (target.kind === 'station' && target.obj.scanned) return false;
  if (state.ship.fuel < SCAN.cost) {
    flashMessage(state, 'Not enough fuel to run a scan.');
    return false;
  }
  state.ship.fuel -= SCAN.cost;
  state.scan = { kind: target.kind, target: target.obj, t: 0, total: SCAN.time };
  return true;
}

/** Refuel at a docked fuel-depot planet, paying credits. */
export function refuel(state) {
  const planet = state.docked;
  if (!planet || !planet.fuelDepot) return false;
  if (state.ship.fuel >= FUEL.max) {
    flashMessage(state, 'Tanks already full.');
    return false;
  }
  if (state.credits < FUEL.refuelPrice) {
    flashMessage(state, `Refuel costs ${FUEL.refuelPrice} credits — not enough.`);
    return false;
  }
  state.credits -= FUEL.refuelPrice;
  state.ship.fuel = Math.min(FUEL.max, state.ship.fuel + FUEL.refuelAmount);
  logLine(state, `Refuelled at ${planet.name} (+${FUEL.refuelAmount} fuel, -${FUEL.refuelPrice} cr).`);
  flashMessage(state, `Refuelled +${FUEL.refuelAmount} fuel`);
  return true;
}

/** Sell mined minerals at a docked planet for credits. */
export function sellMinerals(state) {
  if (!state.docked || state.minerals <= 0) return false;
  const earned = state.minerals * 2;
  state.credits += earned;
  logLine(state, `Sold ${state.minerals} minerals at ${state.docked.name} for ${earned} credits.`);
  flashMessage(state, `Sold minerals: +${earned} credits`);
  state.minerals = 0;
  return true;
}

export function hasWon(state) {
  return state.charted >= state.sector.planets.length
    && state.anomaliesFound >= state.sector.anomalies.length;
}

/**
 * One fixed step of the simulation. `input` is { thrust, brake, left, right,
 * boost, scan, interact } booleans (scan/interact are edge-triggered by the
 * caller: they arrive true for exactly one step). Returns event flags.
 */
export function stepGame(state, input, dt) {
  const ship = state.ship;
  if (state.screen !== SCREEN_PLAY) return 0;
  state.time += dt;

  // Steering: turn, then thrust along the nose.
  if (input.left) ship.angle -= SHIP.turnSpeed * dt;
  if (input.right) ship.angle += SHIP.turnSpeed * dt;
  const boosting = input.boost && ship.fuel > 0;
  ship.boosting = boosting;
  ship.thrusting = false;
  if (input.thrust && ship.fuel > 0) {
    const accel = boosting ? SHIP.boostAccel : SHIP.thrustAccel;
    ship.vx += Math.cos(ship.angle) * accel * dt;
    ship.vy += Math.sin(ship.angle) * accel * dt;
    ship.fuel -= (boosting ? FUEL.boostDrain : FUEL.thrustDrain) * dt;
    ship.thrusting = true;
  }
  if (input.brake) {
    ship.vx *= Math.max(0, 1 - 2.2 * dt);
    ship.vy *= Math.max(0, 1 - 2.2 * dt);
  }
  // Gentle drag and a speed cap, so drift stays readable.
  const drag = Math.max(0, 1 - SHIP.drag * dt);
  ship.vx *= drag;
  ship.vy *= drag;
  const speed = Math.hypot(ship.vx, ship.vy);
  const cap = boosting ? SHIP.boostMaxSpeed : SHIP.maxSpeed;
  if (speed > cap) {
    ship.vx = (ship.vx / speed) * cap;
    ship.vy = (ship.vy / speed) * cap;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  state.stats.distance += speed * dt;

  // World bounds: a soft wall that turns the ship back.
  if (ship.x < 40) { ship.x = 40; ship.vx = Math.abs(ship.vx) * 0.5; }
  if (ship.x > WORLD.width - 40) { ship.x = WORLD.width - 40; ship.vx = -Math.abs(ship.vx) * 0.5; }
  if (ship.y < 40) { ship.y = 40; ship.vy = Math.abs(ship.vy) * 0.5; }
  if (ship.y > WORLD.height - 40) { ship.y = WORLD.height - 40; ship.vy = -Math.abs(ship.vy) * 0.5; }
  if (ship.fuel < 0) ship.fuel = 0;
  ship.fuel = Math.max(0, ship.fuel - FUEL.idleDrain * dt);

  // Planets: gravity-free, but close approach charts them and allows docking.
  state.docked = null;
  for (const planet of state.sector.planets) {
    const d = distance(ship.x, ship.y, planet.x, planet.y) - planet.radius;
    if (d < CHART_RANGE) chartPlanet(state, planet);
    if (d < DOCK_RANGE) state.docked = planet;
    // A hard bump into a planet costs hull.
    if (d < SHIP.radius) {
      const nx = (ship.x - planet.x) / Math.max(1, distance(ship.x, ship.y, planet.x, planet.y));
      const ny = (ship.y - planet.y) / Math.max(1, distance(ship.x, ship.y, planet.x, planet.y));
      ship.x = planet.x + nx * (planet.radius + SHIP.radius + 1);
      ship.y = planet.y + ny * (planet.radius + SHIP.radius + 1);
      const vn = ship.vx * nx + ship.vy * ny;
      // Reflect only the inward normal component: a bounce must send the ship
      // away from the planet, never accelerate it further inward.
      if (vn < 0) {
        ship.vx -= nx * vn * 1.6;
        ship.vy -= ny * vn * 1.6;
      }
      const impact = -vn;
      if (impact > 120 && state.time > ship.invulnUntil) {
        ship.hull -= Math.min(8, (impact - 120) * 0.08);
        ship.invulnUntil = state.time + 1.0;
        flashMessage(state, 'Hull impact! Slow down near planets.');
      }
    }
  }

  // Asteroids: mineable up close, dangerous at speed.
  for (const rock of state.sector.asteroids) {
    rock.rot += rock.spin * dt;
    const d = distance(ship.x, ship.y, rock.x, rock.y) - rock.r;
    if (d < SHIP.radius && speed > 120) {
      const nx = (ship.x - rock.x) / Math.max(1, distance(ship.x, ship.y, rock.x, rock.y));
      const ny = (ship.y - rock.y) / Math.max(1, distance(ship.x, ship.y, rock.x, rock.y));
      ship.x = rock.x + nx * (rock.r + SHIP.radius + 1);
      ship.y = rock.y + ny * (rock.r + SHIP.radius + 1);
      const vn = ship.vx * nx + ship.vy * ny;
      // Reflect only the inward normal component (see the planet bounce above).
      if (vn < 0) {
        ship.vx -= nx * vn * 1.7;
        ship.vy -= ny * vn * 1.7;
      }
      const impact = -vn;
      if (impact > 100 && state.time > ship.invulnUntil) {
        ship.hull -= Math.min(6, (impact - 100) * 0.08);
        ship.invulnUntil = state.time + 1.0;
        flashMessage(state, 'Asteroid strike! Hull damaged.');
      }
    }
  }

  // Scanning: hold still-ish and let the beam finish.
  if (state.scan) {
    state.scan.t += dt;
    if (state.scan.t >= state.scan.total) finishScan(state);
  } else if (input.scan) {
    startScan(state);
  }

  // Mining: hold F near a rock to chip minerals off it.
  const nearRock = nearestTarget(state, MINE.range);
  if (input.interact && nearRock && nearRock.kind === 'asteroid' && state.mine === null) {
    state.mine = { asteroid: nearRock.obj, t: 0 };
  }
  if (state.mine) {
    const rock = state.mine.asteroid;
    const stillNear = distance(ship.x, ship.y, rock.x, rock.y) - rock.r <= MINE.range + 10;
    if (!stillNear || rock.mined >= rock.minerals) {
      state.mine = null;
    } else {
      state.mine.t += dt;
      if (state.mine.t >= MINE.holdSeconds) {
        const yieldAmount = Math.min(4, rock.minerals - rock.mined);
        rock.mined += yieldAmount;
        state.minerals += yieldAmount;
        state.score += yieldAmount * SCORE.mineral;
        state.stats.mined += yieldAmount;
        state.mine.t = 0;
        logLine(state, `Mined ${yieldAmount} minerals from an asteroid (${rock.mined}/${rock.minerals}).`);
        if (rock.mined >= rock.minerals) {
          flashMessage(state, 'Asteroid depleted.');
          state.mine = null;
        }
      }
    }
  }

  // Interact key: docked actions (refuel / sell) when not mining.
  if (input.interact && state.docked && !state.mine) {
    if (state.minerals > 0) sellMinerals(state);
    else if (state.docked.fuelDepot) refuel(state);
  }

  // End states.
  if (ship.hull <= 0) {
    ship.hull = 0;
    state.screen = SCREEN_OVER;
    state.endReason = 'Hull destroyed. The Kestrel breaks apart over the Veil Sector.';
    logLine(state, 'Ship lost. The survey ends here.');
    return 2;
  }
  if (ship.fuel <= 0 && speed < 12 && !state.docked) {
    state.screen = SCREEN_OVER;
    state.endReason = 'Out of fuel, adrift between the stars. The survey ends here.';
    logLine(state, 'Fuel exhausted. The Kestrel drifts, silent.');
    return 2;
  }
  if (hasWon(state)) {
    state.screen = SCREEN_WIN;
    state.endReason = WIN_TEXT;
    logLine(state, 'Sector fully charted. The Veil Sector is on the maps now.');
    return 1;
  }
  return 0;
}

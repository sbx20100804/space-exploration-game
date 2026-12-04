// render.js: everything the player sees — the starfield, the planets, the ship,
// the HUD (fuel, credits, minerals, data, chart count), the discovery log, the
// sector minimap, and the title / pause / end screens. Canvas 2D only.

import { CHART_RANGE, DOCK_RANGE, LOG_LINES, MINE, SCAN, SECTOR_NAME, SHIP_NAME, VIEW, WORLD } from './config.js';
import { SCREEN_OVER, SCREEN_PAUSE, SCREEN_TITLE, SCREEN_WIN, distance } from './world.js';

const TAU = Math.PI * 2;

/** The camera: follow the ship, clamped inside the world. */
export function cameraFor(ship) {
  const x = Math.max(0, Math.min(WORLD.width - VIEW.width, ship.x - VIEW.width / 2));
  const y = Math.max(0, Math.min(WORLD.height - VIEW.height, ship.y - VIEW.height / 2));
  return { x, y };
}

/** Convert a screen point (CSS pixels on the canvas) to world coordinates. */
export function screenToWorld(cam, sx, sy, scale) {
  return { x: cam.x + sx / scale, y: cam.y + sy / scale };
}

/** Word-wrap a line to a maximum width, using the context's current font. */
function wrapText(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line === '' ? word : `${line} ${word}`;
    if (ctx.measureText(test).width > maxWidth && line !== '') {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line !== '') lines.push(line);
  return lines;
}

function drawPanel(ctx, x, y, w, h, alpha = 0.72) {
  ctx.fillStyle = `rgba(8, 14, 30, ${alpha})`;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(120, 180, 255, 0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w, h);
}

function drawBar(ctx, x, y, w, h, frac, fill, label) {
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w * Math.max(0, Math.min(1, frac)), h);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.strokeRect(x + 0.5, y + 0.5, w, h);
  if (label) {
    ctx.fillStyle = '#dfe9ff';
    ctx.font = '11px monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + 6, y + h / 2 + 0.5);
  }
}

function drawStarfield(ctx, cam, sector, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  grad.addColorStop(0, '#050914');
  grad.addColorStop(1, '#0a0f24');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  for (const n of sector.nebulae) {
    const sx = (n.x - cam.x * 0.5) % VIEW.width;
    const sy = (n.y - cam.y * 0.5) % VIEW.height;
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, n.r);
    g.addColorStop(0, `${n.color}55`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(sx - n.r, sy - n.r, n.r * 2, n.r * 2);
  }
  for (const s of sector.stars) {
    const sx = (s.x - cam.x * s.layer) % VIEW.width;
    const sy = (s.y - cam.y * s.layer) % VIEW.height;
    const px = sx < 0 ? sx + VIEW.width : sx;
    const py = sy < 0 ? sy + VIEW.height : sy;
    const alpha = 0.45 + 0.45 * Math.sin(time * 1.5 + s.tw);
    ctx.fillStyle = `rgba(255,255,255,${alpha.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(px, py, s.r, 0, TAU);
    ctx.fill();
  }
}

function drawPlanet(ctx, cam, planet, time) {
  const sx = planet.x - cam.x;
  const sy = planet.y - cam.y;
  if (sx < -planet.radius - 140 || sx > VIEW.width + planet.radius + 140
    || sy < -planet.radius - 140 || sy > VIEW.height + planet.radius + 140) return;
  // Atmosphere glow.
  const glow = ctx.createRadialGradient(sx, sy, planet.radius * 0.7, sx, sy, planet.radius * 1.6);
  glow.addColorStop(0, `${planet.glow}44`);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(sx, sy, planet.radius * 1.6, 0, TAU);
  ctx.fill();
  // Body with a light side.
  const light = ctx.createRadialGradient(
    sx - planet.radius * 0.4, sy - planet.radius * 0.4, planet.radius * 0.1,
    sx, sy, planet.radius,
  );
  light.addColorStop(0, planet.glow);
  light.addColorStop(0.55, planet.color);
  light.addColorStop(1, '#0a0d18');
  ctx.fillStyle = light;
  ctx.beginPath();
  ctx.arc(sx, sy, planet.radius, 0, TAU);
  ctx.fill();
  // Craters / surface marks.
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  for (const c of planet.craters) {
    ctx.beginPath();
    ctx.arc(sx + c.x, sy + c.y, c.r, 0, TAU);
    ctx.fill();
  }
  // Rings for the ringed giant.
  if (planet.ringed) {
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(-0.35);
    ctx.strokeStyle = 'rgba(240, 210, 140, 0.75)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.ellipse(0, 0, planet.radius * 1.7, planet.radius * 0.42, 0, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(240, 210, 140, 0.35)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, 0, planet.radius * 1.95, planet.radius * 0.5, 0, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }
  // Chart ring + label.
  ctx.font = 'bold 13px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillStyle = planet.charted ? '#8dff9a' : '#cfe0ff';
  ctx.fillText(`${planet.name}${planet.charted ? ' ✓' : ''}`, sx, sy - planet.radius - 10);
  ctx.font = '11px monospace';
  ctx.fillStyle = 'rgba(207,224,255,0.75)';
  ctx.fillText(planet.kind, sx, sy - planet.radius + 4 + 0);
  if (!planet.charted) {
    ctx.strokeStyle = 'rgba(255, 220, 120, 0.8)';
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.arc(sx, sy, planet.radius + 14, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (planet.fuelDepot) {
    ctx.fillStyle = '#ffd76a';
    ctx.font = '11px monospace';
    ctx.fillText('⛽ FUEL DEPOT', sx, sy + planet.radius + 18);
  }
}

function drawAnomaly(ctx, cam, anomaly, time) {
  const sx = anomaly.x - cam.x;
  const sy = anomaly.y - cam.y;
  if (sx < -60 || sx > VIEW.width + 60 || sy < -60 || sy > VIEW.height + 60) return;
  const pulse = 0.6 + 0.4 * Math.sin(time * 2.4 + anomaly.phase);
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(time * 0.6 + anomaly.phase);
  ctx.strokeStyle = anomaly.scanned ? 'rgba(120,255,170,0.8)' : `rgba(190,140,255,${0.5 + 0.4 * pulse})`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -16 - 6 * pulse);
  ctx.lineTo(12 + 4 * pulse, 0);
  ctx.lineTo(0, 16 + 6 * pulse);
  ctx.lineTo(-12 - 4 * pulse, 0);
  ctx.closePath();
  ctx.stroke();
  ctx.rotate(-time * 1.2);
  ctx.beginPath();
  ctx.arc(0, 0, 24 + 4 * pulse, 0, TAU);
  ctx.stroke();
  ctx.restore();
  ctx.font = '11px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = anomaly.scanned ? '#8dff9a' : '#d9bfff';
  ctx.fillText(anomaly.scanned ? `${anomaly.name} ✓` : '? ANOMALY', sx, sy + 30);
}

function drawStation(ctx, cam, station, time) {
  const sx = station.x - cam.x;
  const sy = station.y - cam.y;
  if (sx < -80 || sx > VIEW.width + 80 || sy < -80 || sy > VIEW.height + 80) return;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.fillStyle = '#8a94a8';
  ctx.fillRect(-26, -8, 52, 16);
  ctx.fillStyle = '#5a6478';
  ctx.fillRect(-8, -20, 16, 40);
  ctx.fillStyle = '#c8d2e8';
  ctx.fillRect(20, -4, 14, 8);
  ctx.fillRect(-34, -4, 14, 8);
  const blink = Math.sin(time * 3 + station.phase) > 0;
  ctx.fillStyle = blink ? '#ff5a5a' : '#7a2020';
  ctx.beginPath();
  ctx.arc(0, -24, 3, 0, TAU);
  ctx.fill();
  ctx.restore();
  ctx.font = '11px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = station.scanned ? '#8dff9a' : '#ffd76a';
  ctx.fillText(station.scanned ? `${station.name} ✓` : station.name, sx, sy + 30);
}

function drawAsteroid(ctx, cam, rock) {
  const sx = rock.x - cam.x;
  const sy = rock.y - cam.y;
  if (sx < -60 || sx > VIEW.width + 60 || sy < -60 || sy > VIEW.height + 60) return;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(rock.rot);
  ctx.fillStyle = rock.mined >= rock.minerals ? '#4a4238' : '#8a7a66';
  ctx.strokeStyle = '#c9b896';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  rock.verts.forEach((v, i) => {
    const px = Math.cos(v.a) * v.d * rock.r;
    const py = Math.sin(v.a) * v.d * rock.r;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  if (rock.mined > 0 && rock.mined < rock.minerals) {
    ctx.fillStyle = '#ffd76a';
    ctx.font = '10px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${rock.mined}/${rock.minerals}`, sx, sy + rock.r + 12);
  }
}

function drawShip(ctx, cam, ship, time) {
  const sx = ship.x - cam.x;
  const sy = ship.y - cam.y;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(ship.angle + Math.PI / 2);
  if (ship.thrusting) {
    const flick = 14 + Math.random() * 10 + (ship.boosting ? 14 : 0);
    const flame = ctx.createLinearGradient(0, 10, 0, 10 + flick);
    flame.addColorStop(0, 'rgba(255, 220, 120, 0.95)');
    flame.addColorStop(1, 'rgba(255, 90, 40, 0)');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.moveTo(-6, 10);
    ctx.lineTo(0, 10 + flick);
    ctx.lineTo(6, 10);
    ctx.closePath();
    ctx.fill();
  }
  // Hull: a swept survey ship silhouette.
  ctx.fillStyle = '#dfe7f5';
  ctx.strokeStyle = '#7f8ba3';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, -18);
  ctx.lineTo(11, 10);
  ctx.lineTo(5, 6);
  ctx.lineTo(0, 10);
  ctx.lineTo(-5, 6);
  ctx.lineTo(-11, 10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#57c8ff';
  ctx.beginPath();
  ctx.arc(0, -6, 3.5, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#ff9a55';
  ctx.fillRect(-13, 4, 4, 6);
  ctx.fillRect(9, 4, 4, 6);
  ctx.restore();
  // Scan beam while scanning.
  if (ship.scanBeam) {
    ctx.strokeStyle = `rgba(140, 220, 255, ${0.5 + 0.3 * Math.sin(time * 10)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(ship.scanBeam.x - cam.x, ship.scanBeam.y - cam.y);
    ctx.stroke();
  }
}

function drawWaypoint(ctx, cam, waypoint) {
  if (!waypoint) return;
  const sx = waypoint.x - cam.x;
  const sy = waypoint.y - cam.y;
  ctx.strokeStyle = 'rgba(120, 220, 255, 0.9)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(sx, sy, 10, 0, TAU);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(sx - 16, sy);
  ctx.lineTo(sx - 6, sy);
  ctx.moveTo(sx + 6, sy);
  ctx.lineTo(sx + 16, sy);
  ctx.moveTo(sx, sy - 16);
  ctx.lineTo(sx, sy - 6);
  ctx.moveTo(sx, sy + 6);
  ctx.lineTo(sx, sy + 16);
  ctx.stroke();
}

/** The top HUD bar: ship name, fuel, hull, credits, minerals, data, chart, score, time. */
function drawHud(ctx, state) {
  const ship = state.ship;
  drawPanel(ctx, 0, 0, VIEW.width, 52, 0.78);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 15px monospace';
  ctx.fillText(`${SHIP_NAME}  ·  ${SECTOR_NAME}`, 16, 18);
  ctx.font = '11px monospace';
  ctx.fillStyle = '#9fb4d8';
  ctx.fillText('SURVEY SHIP — CHART THE SECTOR', 16, 38);

  let x = 330;
  ctx.fillStyle = '#9fb4d8';
  ctx.font = '11px monospace';
  ctx.fillText('FUEL', x, 16);
  drawBar(ctx, x, 24, 130, 12, ship.fuel / 100, ship.fuel < 25 ? '#ff5a5a' : '#57c8ff', `${Math.ceil(ship.fuel)}`);
  x = 480;
  ctx.fillText('HULL', x, 16);
  drawBar(ctx, x, 24, 90, 12, ship.hull / 100, ship.hull < 30 ? '#ff5a5a' : '#8dff9a', `${Math.ceil(ship.hull)}`);

  const stats = [
    [`CREDITS ${state.credits}`, '#ffd76a'],
    [`MINERALS ${state.minerals}`, '#e8b06a'],
    [`DATA ${state.data}`, '#b78cff'],
    [`CHARTED ${state.charted}/${state.sector.planets.length}`, '#8dff9a'],
    [`SCORE ${state.score}`, '#ffffff'],
  ];
  x = 600;
  ctx.font = 'bold 13px monospace';
  for (const [text, color] of stats) {
    ctx.fillStyle = color;
    ctx.fillText(text, x, 30);
    x += ctx.measureText(text).width + 22;
  }
  ctx.fillStyle = '#9fb4d8';
  ctx.font = '12px monospace';
  const mins = Math.floor(state.time / 60);
  const secs = Math.floor(state.time % 60);
  ctx.fillText(`T+${mins}:${String(secs).padStart(2, '0')}`, VIEW.width - 90, 30);
}

/** The discovery log panel, bottom-left: what the survey has found so far. */
function drawLog(ctx, state) {
  const w = 430;
  const h = 158;
  const x = 16;
  const y = VIEW.height - h - 16;
  drawPanel(ctx, x, y, w, h);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 12px monospace';
  ctx.fillText('DISCOVERY LOG', x + 12, y + 10);
  ctx.font = '12px monospace';
  const lines = state.log.slice(-LOG_LINES);
  let ly = y + 32;
  if (lines.length === 0) {
    ctx.fillStyle = 'rgba(207,224,255,0.6)';
    ctx.fillText('No discoveries yet. Fly to a planet, scan an anomaly, mine a rock.', x + 12, ly);
  }
  for (const entry of lines) {
    ctx.fillStyle = '#cfe0ff';
    const wrapped = wrapText(ctx, entry.text, w - 24);
    for (const line of wrapped.slice(0, 2)) {
      ctx.fillText(line, x + 12, ly);
      ly += 15;
    }
    if (wrapped.length > 2) ly += 0;
  }
}

/** The sector minimap, bottom-right: planets, sites, ship, and the view rect. */
function drawMinimap(ctx, state, cam) {
  const w = 210;
  const h = 146;
  const x = VIEW.width - w - 16;
  const y = VIEW.height - h - 16;
  drawPanel(ctx, x, y, w, h);
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 11px monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('SECTOR MAP', x + 10, y + 8);
  const sx = (wx) => x + 10 + (wx / WORLD.width) * (w - 20);
  const sy = (wy) => y + 26 + (wy / WORLD.height) * (h - 36);
  ctx.strokeStyle = 'rgba(120,180,255,0.25)';
  ctx.strokeRect(x + 10.5, y + 26.5, w - 20, h - 36);
  for (const p of state.sector.planets) {
    ctx.fillStyle = p.charted ? '#8dff9a' : p.color;
    ctx.beginPath();
    ctx.arc(sx(p.x), sy(p.y), p.charted ? 4 : 3, 0, TAU);
    ctx.fill();
  }
  for (const a of state.sector.anomalies) {
    ctx.fillStyle = a.scanned ? '#8dff9a' : '#b78cff';
    ctx.fillRect(sx(a.x) - 2, sy(a.y) - 2, 4, 4);
  }
  for (const s of state.sector.stations) {
    ctx.fillStyle = s.scanned ? '#8dff9a' : '#ffd76a';
    ctx.fillRect(sx(s.x) - 2, sy(s.y) - 2, 4, 4);
  }
  // Ship.
  ctx.fillStyle = '#ffffff';
  ctx.save();
  ctx.translate(sx(state.ship.x), sy(state.ship.y));
  ctx.rotate(state.ship.angle + Math.PI / 2);
  ctx.beginPath();
  ctx.moveTo(0, -6);
  ctx.lineTo(4, 5);
  ctx.lineTo(-4, 5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  // View rectangle.
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.strokeRect(sx(cam.x), sy(cam.y), (VIEW.width / WORLD.width) * (w - 20), (VIEW.height / WORLD.height) * (h - 36));
}

/** The contextual prompt: what the player can do right here, right now. */
function drawPrompt(ctx, state, prompt) {
  if (!prompt) return;
  ctx.font = 'bold 14px monospace';
  const w = ctx.measureText(prompt).width + 28;
  const x = (VIEW.width - w) / 2;
  const y = VIEW.height - 40;
  drawPanel(ctx, x, y, w, 30, 0.8);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(prompt, VIEW.width / 2, y + 15);
}

/** What the prompt line should say, from the nearest target and the dock state. */
export function promptFor(state, target) {
  if (state.screen !== 'play') return '';
  if (state.scan) return `Scanning… ${Math.ceil(state.scan.total - state.scan.t)}s`;
  if (state.mine) return 'Mining… hold F';
  if (state.docked) {
    const parts = [];
    if (state.docked.fuelDepot) parts.push('F — Refuel (12 cr)');
    if (state.minerals > 0) parts.push('F — Sell minerals');
    parts.push(`${state.docked.name} — docked`);
    return parts.join('  ·  ');
  }
  if (!target) return 'WASD fly · Click to set course · E scan · F mine / dock';
  if (target.kind === 'planet') {
    return target.obj.charted
      ? `${target.obj.name} charted — fly closer to dock`
      : `Approaching ${target.obj.name} — charting…`;
  }
  if (target.kind === 'anomaly') return target.obj.scanned ? 'Anomaly already scanned' : 'E — Scan anomaly';
  if (target.kind === 'station') return target.obj.scanned ? 'Station already surveyed' : 'E — Survey station';
  if (target.kind === 'asteroid') return 'F — Hold to mine this asteroid';
  return '';
}

function drawTitle(ctx, state, time) {
  const cam = { x: 900, y: 500 };
  drawStarfield(ctx, cam, state.sector, time);
  for (const p of state.sector.planets) drawPlanet(ctx, cam, p, time);
  ctx.fillStyle = 'rgba(4, 8, 18, 0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 64px monospace';
  ctx.fillText('STAR CHART', VIEW.width / 2, 150);
  ctx.fillStyle = '#8fd0ff';
  ctx.font = '20px monospace';
  ctx.fillText(`Survey of the ${SECTOR_NAME}`, VIEW.width / 2, 205);
  ctx.fillStyle = '#cfe0ff';
  ctx.font = '15px monospace';
  const lines = [
    'Pilot the survey ship SSV Kestrel across an uncharted sector.',
    'Chart all 6 planets, scan all 5 anomalies, mine what you can carry.',
    'Fuel is life: refuel at depots, sell minerals, and mind your hull.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, 270 + i * 26));
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 16px monospace';
  const blink = Math.sin(time * 3) > -0.2;
  if (blink) ctx.fillText('— PRESS ENTER OR CLICK TO LAUNCH —', VIEW.width / 2, 400);
  ctx.fillStyle = '#9fb4d8';
  ctx.font = '13px monospace';
  const controls = [
    'W / ↑ thrust      A D / ← → steer      S / ↓ brake      SPACE boost',
    'Click — set autopilot course      E — scan      F — mine / dock / refuel',
    'P — pause      M — sound      R — restart',
  ];
  controls.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, 470 + i * 24));
  ctx.fillStyle = 'rgba(207,224,255,0.6)';
  ctx.font = '12px monospace';
  ctx.fillText('A complete original game — no network, no files beyond this folder.', VIEW.width / 2, 580);
}

function drawEnd(ctx, state, won) {
  ctx.fillStyle = 'rgba(4, 8, 18, 0.72)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = won ? '#8dff9a' : '#ff8a7a';
  ctx.font = 'bold 44px monospace';
  ctx.fillText(won ? 'SECTOR FULLY CHARTED' : 'SURVEY ENDED', VIEW.width / 2, 200);
  ctx.fillStyle = '#cfe0ff';
  ctx.font = '16px monospace';
  const wrapped = wrapText(ctx, state.endReason, 760);
  wrapped.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, 260 + i * 26));
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 18px monospace';
  const mins = Math.floor(state.time / 60);
  const secs = Math.floor(state.time % 60);
  const stats = `SCORE ${state.score}   ·   CHARTED ${state.charted}/${state.sector.planets.length}   ·   ANOMALIES ${state.anomaliesFound}/${state.sector.anomalies.length}   ·   MINERALS MINED ${state.stats.mined}   ·   TIME ${mins}:${String(secs).padStart(2, '0')}`;
  ctx.fillText(stats, VIEW.width / 2, 340);
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 16px monospace';
  ctx.fillText('— PRESS R TO SURVEY AGAIN —', VIEW.width / 2, 420);
}

/** Draw one frame of the game. `view` carries the canvas scale and the prompt. */
export function drawGame(ctx, state, view) {
  const { cam, prompt, time } = view;
  ctx.clearRect(0, 0, VIEW.width, VIEW.height);
  if (state.screen === SCREEN_TITLE) {
    drawTitle(ctx, state, time);
    return;
  }
  drawStarfield(ctx, cam, state.sector, time);
  // World border.
  ctx.strokeStyle = 'rgba(120,180,255,0.35)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1 - cam.x, 1 - cam.y, WORLD.width, WORLD.height);
  ctx.fillStyle = 'rgba(207,224,255,0.6)';
  ctx.font = '12px monospace';
  ctx.textAlign = 'left';
  ctx.fillText('— EDGE OF CHARTED SPACE —', 20 - cam.x, 24 - cam.y);
  for (const p of state.sector.planets) drawPlanet(ctx, cam, p, time);
  for (const s of state.sector.stations) drawStation(ctx, cam, s, time);
  for (const a of state.sector.anomalies) drawAnomaly(ctx, cam, a, time);
  for (const r of state.sector.asteroids) drawAsteroid(ctx, cam, r);
  drawWaypoint(ctx, cam, view.waypoint);
  drawShip(ctx, cam, state.ship, time);
  drawHud(ctx, state);
  drawLog(ctx, state);
  drawMinimap(ctx, state, cam);
  if (state.message && state.time < state.messageUntil) {
    ctx.font = 'bold 14px monospace';
    const w = ctx.measureText(state.message).width + 28;
    drawPanel(ctx, (VIEW.width - w) / 2, 64, w, 30, 0.85);
    ctx.fillStyle = '#ffd76a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(state.message, VIEW.width / 2, 79);
  }
  drawPrompt(ctx, state, prompt);
  if (state.screen === SCREEN_PAUSE) {
    ctx.fillStyle = 'rgba(4, 8, 18, 0.6)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 40px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('PAUSED', VIEW.width / 2, VIEW.height / 2 - 20);
    ctx.fillStyle = '#9fb4d8';
    ctx.font = '15px monospace';
    ctx.fillText('Press P to resume · M sound · R restart', VIEW.width / 2, VIEW.height / 2 + 24);
  }
  if (state.screen === SCREEN_OVER) drawEnd(ctx, state, false);
  if (state.screen === SCREEN_WIN) drawEnd(ctx, state, true);
}

/** The nearest target for the prompt line, from the ship's position. */
export function nearestForPrompt(state) {
  const ship = state.ship;
  let best = null;
  const consider = (kind, obj, d) => {
    if (d <= 420 && (best === null || d < best.d)) best = { kind, obj, d };
  };
  for (const p of state.sector.planets) consider('planet', p, distance(ship.x, ship.y, p.x, p.y) - p.radius);
  for (const a of state.sector.anomalies) consider('anomaly', a, distance(ship.x, ship.y, a.x, a.y));
  for (const s of state.sector.stations) consider('station', s, distance(ship.x, ship.y, s.x, s.y));
  for (const r of state.sector.asteroids) {
    if (r.mined < r.minerals) consider('asteroid', r, distance(ship.x, ship.y, r.x, r.y) - r.r);
  }
  return best;
}

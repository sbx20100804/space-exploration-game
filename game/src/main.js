// main.js: the game loop — screens, input, the fixed-step simulation, sound cues,
// and the ?shot= staging hook the screenshots use. Everything the player does
// flows through here; the rules themselves live in world.js.

import { FUEL, VIEW } from './config.js';
import {
  attachInput, clearEdges, newInput, toStepInput,
} from './input.js';
import {
  resumeAudio, setMuted, sfxAlarm, sfxChart, sfxClick, sfxMine, sfxRefuel,
  sfxScan, sfxWin, thrustHum, newAudio,
} from './audio.js';
import {
  cameraFor, drawGame, nearestForPrompt, promptFor, screenToWorld,
} from './render.js';
import {
  SCREEN_OVER, SCREEN_PAUSE, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN,
  logLine, newGame, stepGame,
} from './world.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

canvas.width = VIEW.width;
canvas.height = VIEW.height;

let state = newGame();
let input = newInput();
const audio = newAudio();
const detach = attachInput(input, canvas);
void detach;

const STEP = 1 / 60;
let last = performance.now();
let acc = 0;
let time = 0;
let lowFuelWarned = false;
let lowHullWarned = false;

/** Resize the canvas element to the window while keeping the 1280x720 playfield. */
function fitCanvas() {
  const scale = Math.min(window.innerWidth / VIEW.width, window.innerHeight / VIEW.height);
  canvas.style.width = `${Math.floor(VIEW.width * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW.height * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

function setStatus(text) {
  if (statusEl) statusEl.textContent = text;
}

/** Start a fresh survey from the title screen. */
function launch() {
  state = newGame();
  state.screen = SCREEN_PLAY;
  logLine(state, 'Survey launched. Chart 6 planets, scan 5 anomalies.');
  setStatus('Survey launched. Chart the planets and scan the anomalies.');
  sfxClick(audio);
}

/** Restart after an end screen. */
function restart() {
  state = newGame();
  state.screen = SCREEN_PLAY;
  logLine(state, 'Survey relaunched. The sector waits.');
  sfxClick(audio);
}

/** Handle one frame's screen-level keys (title / pause / end). */
function handleScreens() {
  if (input.confirmPressed || input.mouse.clicked) {
    if (state.screen === SCREEN_TITLE) {
      resumeAudio(audio);
      launch();
    }
  }
  if (input.mouse.clicked && state.screen === SCREEN_PLAY) {
    // Click sets an autopilot waypoint in world space.
    const scale = canvas.width / canvas.getBoundingClientRect().width;
    const cam = cameraFor(state.ship);
    const world = screenToWorld(cam, input.mouse.x, input.mouse.y, scale);
    input.waypoint = { x: world.x, y: world.y };
    sfxClick(audio);
  }
  if (input.pausePressed) {
    if (state.screen === SCREEN_PLAY) state.screen = SCREEN_PAUSE;
    else if (state.screen === SCREEN_PAUSE) state.screen = SCREEN_PLAY;
  }
  if (input.mutePressed) {
    state.muted = !state.muted;
    setMuted(audio, state.muted);
  }
  if (input.restartPressed && (state.screen === SCREEN_OVER || state.screen === SCREEN_WIN || state.screen === SCREEN_PAUSE)) {
    restart();
  }
}

function frame(now) {
  requestAnimationFrame(frame);
  const elapsed = Math.min(0.1, (now - last) / 1000);
  last = now;
  time += elapsed;

  handleScreens();

  // In ?shot= mode the frame is staged and frozen: render it, never advance it.
  if (state.screen === SCREEN_PLAY && !shotName) {
    acc += elapsed;
    let guard = 0;
    const beforeCharted = state.charted;
    const beforeMinerals = state.minerals;
    const beforeScans = state.stats.scans;
    const beforeFuel = state.ship.fuel;
    while (acc >= STEP && guard < 5) {
      stepGame(state, toStepInput(input, state.ship), STEP);
      acc -= STEP;
      guard += 1;
      if (state.screen !== SCREEN_PLAY) break;
    }
    // Sound cues for what just happened.
    if (state.charted > beforeCharted) sfxChart(audio);
    if (state.minerals > beforeMinerals) sfxMine(audio);
    if (state.stats.scans > beforeScans) sfxScan(audio);
    if (state.docked && state.ship.fuel > beforeFuel) sfxRefuel(audio);
    if (state.ship.fuel < 20 && !lowFuelWarned) {
      lowFuelWarned = true;
      sfxAlarm(audio);
    }
    if (state.ship.fuel > 30) lowFuelWarned = false;
    if (state.ship.hull < 30 && !lowHullWarned) {
      lowHullWarned = true;
      sfxAlarm(audio);
    }
    if (state.ship.hull > 40) lowHullWarned = false;
    if (state.screen === SCREEN_WIN) sfxWin(audio);
    if (state.screen === SCREEN_OVER) sfxAlarm(audio);
    thrustHum(audio, state.ship.thrusting);
  } else {
    thrustHum(audio, false);
  }

  // Scan beam endpoint for the renderer.
  state.ship.scanBeam = state.scan
    ? { x: state.scan.target.x, y: state.scan.target.y }
    : null;

  const cam = cameraFor(state.ship);
  const target = nearestForPrompt(state);
  drawGame(ctx, state, {
    cam,
    prompt: promptFor(state, target),
    time,
    waypoint: input.waypoint,
  });

  // Keep the screen-reader status line fresh.
  if (state.screen === SCREEN_PLAY) {
    setStatus(`Fuel ${Math.ceil(state.ship.fuel)}, credits ${state.credits}, minerals ${state.minerals}, charted ${state.charted} of 6. ${state.log.length ? state.log[state.log.length - 1].text : ''}`);
  }

  clearEdges(input);
}

// ---- screenshot staging: ?shot=<name> plays the real game forward and freezes it.
const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
if (shotName) {
  const staged = stageShot(shotName, state, input);
  state = staged.state;
  input = staged.input;
  window.__shotReady = true;
  window.__shot = { name: shotName, screen: state.screen };
}

requestAnimationFrame(frame);

// input.js: keyboard + mouse, kept apart from the simulation so the game loop
// reads one small object. Keys are edge-triggered where the game needs a single
// press (scan, pause, confirm) and held where it needs a hold (thrust, mine).

import { KEYS } from './config.js';

/** A fresh input state. */
export function newInput() {
  return {
    thrust: false,
    brake: false,
    left: false,
    right: false,
    boost: false,
    interact: false,
    scanPressed: false,
    pausePressed: false,
    mutePressed: false,
    restartPressed: false,
    confirmPressed: false,
    mouse: { x: 0, y: 0, down: false, clicked: false, worldX: 0, worldY: 0 },
    waypoint: null, // { x, y } in world coordinates, or null
  };
}

function has(list, code) {
  return list.indexOf(code) !== -1;
}

/** Wire the listeners onto the window; returns a detach function. */
export function attachInput(input, canvas) {
  const onKeyDown = (event) => {
    if (event.repeat) return;
    const code = event.code;
    if (has(KEYS.thrust, code)) input.thrust = true;
    if (has(KEYS.brake, code)) input.brake = true;
    if (has(KEYS.left, code)) input.left = true;
    if (has(KEYS.right, code)) input.right = true;
    if (has(KEYS.boost, code)) input.boost = true;
    if (has(KEYS.interact, code)) input.interact = true;
    if (has(KEYS.scan, code)) input.scanPressed = true;
    if (has(KEYS.pause, code)) input.pausePressed = true;
    if (has(KEYS.mute, code)) input.mutePressed = true;
    if (has(KEYS.restart, code)) input.restartPressed = true;
    if (has(KEYS.confirm, code)) input.confirmPressed = true;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) event.preventDefault();
  };
  const onKeyUp = (event) => {
    const code = event.code;
    if (has(KEYS.thrust, code)) input.thrust = false;
    if (has(KEYS.brake, code)) input.brake = false;
    if (has(KEYS.left, code)) input.left = false;
    if (has(KEYS.right, code)) input.right = false;
    if (has(KEYS.boost, code)) input.boost = false;
    if (has(KEYS.interact, code)) input.interact = false;
  };
  const onMouseMove = (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouse.x = event.clientX - rect.left;
    input.mouse.y = event.clientY - rect.top;
  };
  const onMouseDown = (event) => {
    if (event.button !== 0) return;
    input.mouse.down = true;
    input.mouse.clicked = true;
    const rect = canvas.getBoundingClientRect();
    input.mouse.x = event.clientX - rect.left;
    input.mouse.y = event.clientY - rect.top;
  };
  const onMouseUp = () => {
    input.mouse.down = false;
  };
  const onBlur = () => {
    input.thrust = false;
    input.brake = false;
    input.left = false;
    input.right = false;
    input.boost = false;
    input.interact = false;
  };
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  return () => {
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', onBlur);
    canvas.removeEventListener('mousemove', onMouseMove);
    canvas.removeEventListener('mousedown', onMouseDown);
    window.removeEventListener('mouseup', onMouseUp);
  };
}

/** Clear the one-step edge flags after the game loop has read them. */
export function clearEdges(input) {
  input.scanPressed = false;
  input.pausePressed = false;
  input.mutePressed = false;
  input.restartPressed = false;
  input.confirmPressed = false;
  input.mouse.clicked = false;
}

/**
 * The shape stepGame wants, built from the held keys plus one-step edges.
 * A set waypoint steers the ship for the player: thrust and turn toward it.
 */
export function toStepInput(input, ship) {
  let thrust = input.thrust;
  let left = input.left;
  let right = input.right;
  if (input.waypoint && !input.thrust && !input.left && !input.right) {
    const dx = input.waypoint.x - ship.x;
    const dy = input.waypoint.y - ship.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 30) {
      input.waypoint = null;
    } else {
      const want = Math.atan2(dy, dx);
      let diff = want - ship.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      if (Math.abs(diff) > 0.25) {
        if (diff > 0) right = true; else left = true;
      } else {
        thrust = true;
      }
    }
  }
  return {
    thrust,
    brake: input.brake,
    left,
    right,
    boost: input.boost,
    scan: input.scanPressed,
    interact: input.interact,
  };
}

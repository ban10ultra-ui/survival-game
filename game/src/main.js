// LAST EMBER's loop: a fixed-step simulation at 60 updates a second, a canvas
// that scales the 1280x720 view to the window, and the screens — title, play,
// paused, game over, win. With ?shot=<name> in the URL it stages one
// screenshot scene and draws a single frame instead of playing.

import { BEST_KEY, STEP, VIEW } from './config.js';
import { createInput, ACTION_CONFIRM, ACTION_PAUSE } from './input.js';
import { createAudio } from './audio.js';
import { createWorld, EVENT_CHOP, EVENT_CRAFT, EVENT_DAWN, EVENT_EAT, EVENT_HOWL, EVENT_HURT, EVENT_LOSE, EVENT_NIGHT, EVENT_PICKUP, EVENT_WIN, EVENT_WOLF_DIE } from './world.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const renderer = createRenderer(canvas);
const input = createInput(canvas);
const audio = createAudio();
const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') || '1') || 1;
const world = createWorld(seed);
let state = world.state;

let best = 0;
try {
  best = Number(window.localStorage.getItem(BEST_KEY) || '0') || 0;
} catch {
  best = 0;
}
state.best = best;

let screen = SCREEN_TITLE;
let last = performance.now();
let accumulator = 0;

function saveBest() {
  const days = state.phase === 'win' ? 3 : state.day - 1;
  if (days > best) {
    best = days;
    state.best = best;
    try {
      window.localStorage.setItem(BEST_KEY, String(best));
    } catch {
      // Best score is a nicety, not the game.
    }
  }
}

function handleEvents(events) {
  for (const event of events) {
    if (event === EVENT_CHOP) audio.chop();
    else if (event === EVENT_PICKUP) audio.pickup();
    else if (event === EVENT_CRAFT) audio.craft();
    else if (event === EVENT_EAT) audio.eat();
    else if (event === EVENT_HURT) audio.hurt();
    else if (event === EVENT_WOLF_DIE) audio.wolfDie();
    else if (event === EVENT_HOWL) audio.howl();
    else if (event === EVENT_DAWN) audio.dawn();
    else if (event === EVENT_WIN) { audio.win(); saveBest(); }
    else if (event === EVENT_LOSE) { audio.lose(); saveBest(); }
    else if (event === EVENT_NIGHT) { /* the howl says it */ }
  }
}

function aimAngle() {
  const pointer = input.pointer();
  if (!pointer) return null;
  const px = (pointer.x / canvas.clientWidth) * VIEW.width;
  const py = (pointer.y / canvas.clientHeight) * VIEW.height;
  return Math.atan2(py - VIEW.height / 2, px - VIEW.width / 2);
}

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(VIEW.width * dpr);
  canvas.height = Math.round(VIEW.height * dpr);
  canvas.style.width = '100vw';
  canvas.style.height = '100vh';
  // The renderer draws in the 1280x720 view; scale the view to the canvas.
  const ctx = canvas.getContext('2d');
  ctx.setTransform(canvas.width / VIEW.width, 0, 0, canvas.height / VIEW.height, 0, 0);
}

function frame(now) {
  const elapsed = Math.min((now - last) / 1000, 0.25);
  last = now;
  const actions = input.takeActions();
  if (actions & ACTION_PAUSE) {
    if (screen === SCREEN_PLAY) screen = SCREEN_PAUSED;
    else if (screen === SCREEN_PAUSED) screen = SCREEN_PLAY;
  }
  if (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN) {
    if (actions & ACTION_CONFIRM) {
      audio.unlock();
      world.reset();
      state = world.state;
      state.best = best;
      screen = SCREEN_PLAY;
      status.textContent = 'Day 1. Gather wood, stone and berries before dark.';
    }
  }
  if (screen === SCREEN_PLAY) {
    accumulator += elapsed;
    let guard = 0;
    while (accumulator >= STEP && guard < 8) {
      accumulator -= STEP;
      guard += 1;
      const attack = actions & ACTION_CONFIRM ? 8 : 0;
      const events = world.step(STEP, {
        move: () => input.move(),
        gatherHeld: input.gatherHeld(),
        actions: (guard === 0 ? actions : 0) | attack,
        aimAngle: aimAngle(),
      });
      handleEvents(events);
      if (world.state.phase === 'over') screen = SCREEN_OVER;
      else if (world.state.phase === 'win') screen = SCREEN_WIN;
    }
    if (guard >= 8) accumulator = 0;
  } else {
    // Title, over, win and paused screens consume nothing else.
  }
  renderer.draw(state, screen, now / 1000);
  requestAnimationFrame(frame);
}

const shot = params.get('shot');
if (shot) {
  // One staged frame, then stop: this is how the screenshots are taken.
  resize();
  const staged = stageShot(shot, world);
  state = world.state;
  state.best = best;
  renderer.draw(state, staged.screen, 4);
  status.textContent = `Screenshot scene: ${shot}.`;
} else {
  resize();
  window.addEventListener('resize', resize);
  requestAnimationFrame(frame);
}

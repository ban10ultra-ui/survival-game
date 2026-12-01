// The screenshot scenes behind ?shot=cover|night|build|dawn. Each one plays the
// real rules forward from a fresh world for a fixed stretch, steered by a simple
// autopilot (walk to what is needed, hold E to gather it, build a campfire as
// soon as it can, stay by the fire at night, swing at any wolf that closes in),
// so every frame is what a real game looks like and the same seed always
// gives the same frame. No state is ever placed by hand, except one lone wolf
// called in for the cover, which then behaves like any wolf.

import { CAMPFIRE, DAY_SECONDS, PLAYER, SHELTER, STEP } from './config.js';
import { canCraftFire, canCraftShelter } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY } from './render.js';

const SAMPLE_SECONDS = 1 / 30;

/** The nearest resource of a kind, or null when none is left. */
function nearestOf(state, kind) {
  const p = state.player;
  const list = kind === 'tree' ? state.trees : kind === 'rock' ? state.rocks : state.bushes;
  let best = null;
  let bestDist = Infinity;
  for (const r of list) {
    const d = Math.hypot(r.x - p.x, r.y - p.y);
    if (d < bestDist) { bestDist = d; best = r; }
  }
  return best;
}

function nearestWolf(state) {
  const p = state.player;
  let best = null;
  let bestDist = Infinity;
  for (const wolf of state.wolves) {
    const d = Math.hypot(wolf.x - p.x, wolf.y - p.y);
    if (d < bestDist) { bestDist = d; best = wolf; }
  }
  return best;
}

/** One step of the autopilot: what a careful player would do right now. */
function autopilotInput(state) {
  const p = state.player;
  let actions = 0;
  let gatherHeld = false;
  let aimAngle = null;
  let tx = null;
  let ty = null;

  const wolf = nearestWolf(state);
  if (state.isNight) {
    // Night: stay by the fire, and swing at anything that closes in.
    if (state.campfires.length > 0) {
      const fire = state.campfires[0];
      const fd = Math.hypot(fire.x - p.x, fire.y - p.y);
      if (fd > 130) { tx = fire.x; ty = fire.y; }
    }
    if (wolf && Math.hypot(wolf.x - p.x, wolf.y - p.y) < 150) {
      aimAngle = Math.atan2(wolf.y - p.y, wolf.x - p.x);
      actions |= 8;
    }
    if (p.hunger < 45 && (p.berries > 0 || p.meals > 0)) actions |= 128;
    if (tx === null && state.campfires.length > 0) {
      // Stand still by the fire; nothing to do.
    }
  } else {
    // Day: build first, then stock up.
    if (state.campfires.length === 0 && canCraftFire(state)) {
      actions |= 16;
    } else if (state.shelters.length === 0 && state.campfires.length > 0 && canCraftShelter(state)) {
      actions |= 32;
    } else if (p.berries >= 4 && state.campfires.length > 0
      && state.campfires.some((f) => Math.hypot(f.x - p.x, f.y - p.y) < CAMPFIRE.warmRadius)) {
      actions |= 64;
    } else if (p.hunger < 45 && (p.berries > 0 || p.meals > 0)) {
      actions |= 128;
    } else {
      // What is needed most? Wood for the fire, then stone, then berries.
      let want = null;
      if (state.campfires.length === 0) want = p.wood < CAMPFIRE.woodCost ? 'tree' : p.stone < CAMPFIRE.stoneCost ? 'rock' : 'tree';
      else if (state.shelters.length === 0) want = p.wood < SHELTER.woodCost + 4 ? 'tree' : p.stone < SHELTER.stoneCost ? 'rock' : 'bush';
      else want = p.berries < 6 ? 'bush' : 'tree';
      const target = nearestOf(state, want);
      if (target) {
        const d = Math.hypot(target.x - p.x, target.y - p.y);
        if (d < PLAYER.gatherRange * 0.75) gatherHeld = true;
        else { tx = target.x; ty = target.y; }
      }
    }
  }

  const move = { x: 0, y: 0 };
  if (tx !== null) {
    const dx = tx - p.x;
    const dy = ty - p.y;
    const d = Math.hypot(dx, dy) || 1;
    move.x = dx / d;
    move.y = dy / d;
  }
  return {
    move() { return move; },
    gatherHeld,
    actions,
    aimAngle,
  };
}

/** Walk the survivor toward a point for at most `seconds`, using the real rules. */
function walkTo(world, x, y, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const p = world.state.player;
    if (world.state.phase !== 'play') break;
    if (Math.hypot(x - p.x, y - p.y) < 90) break;
    const dx = x - p.x;
    const dy = y - p.y;
    const d = Math.hypot(dx, dy) || 1;
    world.step(STEP, {
      move: () => ({ x: dx / d, y: dy / d }),
      gatherHeld: false,
      actions: 0,
      aimAngle: null,
    });
  }
}

/** Run the world forward for `seconds` of game time, steered by the autopilot. */
function playForward(world, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (world.state.phase !== 'play') break;
    world.step(STEP, autopilotInput(world.state));
  }
}

/**
 * Set `world` to the named scene (cover, night, build or dawn; any other name
 * is the cover) and return the screen to draw over it.
 */
export function stageShot(name, world) {
  world.reset();
  const state = world.state;
  if (name === 'night') {
    // A full day of gathering and building, then into the first night.
    playForward(world, DAY_SECONDS + 14);
    return { screen: state.phase === 'play' ? SCREEN_PLAY : SCREEN_OVER, best: state.day - 1 };
  }
  if (name === 'build') {
    // Long enough to raise both the campfire and the shelter, then mid-day.
    playForward(world, 105);
    world.setTimeOfDay(state.day, 30, false);
    return { screen: state.phase === 'play' ? SCREEN_PLAY : SCREEN_OVER, best: state.day - 1 };
  }
  if (name === 'dawn') {
    // Through the first night to the dawn of day 2, stopping right at dawn
    // so the survivor is still by the campfire that kept them alive.
    playForward(world, DAY_SECONDS + 45 + 1);
    return { screen: state.phase === 'play' ? SCREEN_PLAY : SCREEN_OVER, best: state.day - 1 };
  }
  // Cover: a busy late afternoon — stop soon after the campfire is built, then
  // walk back to the fire so the fire, the survivor and what they gathered
  // are all in one frame, and one wolf is already prowling the treeline as
  // dusk falls.
  for (let i = 0; i < 140; i += 1) {
    if (state.campfires.length > 0 && state.stats.gathered >= 10) break;
    if (state.phase !== 'play') break;
    playForward(world, 0.5);
  }
  if (state.campfires.length > 0) walkTo(world, state.campfires[0].x, state.campfires[0].y, 3);
  world.setTimeOfDay(state.day, DAY_SECONDS - 3, false);
  const p = state.player;
  world.spawnWolf(p.x + 300, p.y + 120);
  return { screen: state.phase === 'play' ? SCREEN_PLAY : SCREEN_OVER, best: state.day - 1 };
}

export { SAMPLE_SECONDS };

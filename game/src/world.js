// LAST EMBER's world: one survivor, a seeded island of trees, rocks and berry
// bushes, a day that turns to night, wolves that come with the dark, and the
// campfire and shelter the survivor builds to live through it.
//
// The world is a pure simulation: createWorld(seed) makes it, step(dt, input)
// moves it one fixed step, and everything the renderer draws comes from state.
// The same seed and the same inputs always give the same game.

import {
  BUSH, CAMPFIRE, CYCLE_SECONDS, DAY_SECONDS, DAYS_TO_WIN, FOOD,
  NIGHT_SECONDS, PLAYER, ROCK, SHELTER, STEP, TREE, WOLF, WORLD,
} from './config.js';
import { createRandom, range, rangeInt } from './random.js';

export const EVENT_CHOP = 'chop';
export const EVENT_PICKUP = 'pickup';
export const EVENT_CRAFT = 'craft';
export const EVENT_EAT = 'eat';
export const EVENT_HURT = 'hurt';
export const EVENT_WOLF_DIE = 'wolf-die';
export const EVENT_HOWL = 'howl';
export const EVENT_NIGHT = 'night';
export const EVENT_DAWN = 'dawn';
export const EVENT_WIN = 'win';
export const EVENT_LOSE = 'lose';

const SPAWN = { x: WORLD.width / 2, y: WORLD.height / 2 };

function scatter(random, count, minDist, avoid) {
  const placed = [];
  let guard = 0;
  while (placed.length < count && guard < count * 60) {
    guard += 1;
    const x = range(random, 90, WORLD.width - 90);
    const y = range(random, 90, WORLD.height - 90);
    if (Math.hypot(x - SPAWN.x, y - SPAWN.y) < 220) continue;
    let ok = true;
    for (const other of avoid) {
      if (Math.hypot(x - other.x, y - other.y) < minDist) { ok = false; break; }
    }
    if (!ok) continue;
    const point = { x, y };
    placed.push(point);
    avoid.push(point);
  }
  return placed;
}

function makeResources(random) {
  const taken = [];
  const trees = scatter(random, 15, 90, taken).map((p) => ({
    kind: 'tree', x: p.x, y: p.y, radius: TREE.radius, hp: TREE.hp, maxHp: TREE.hp,
    sway: random() * Math.PI * 2,
  }));
  const rocks = scatter(random, 11, 110, taken).map((p) => ({
    kind: 'rock', x: p.x, y: p.y, radius: ROCK.radius, hp: ROCK.hp, maxHp: ROCK.hp,
    sway: random() * Math.PI * 2,
  }));
  const bushes = scatter(random, 9, 100, taken).map((p) => ({
    kind: 'bush', x: p.x, y: p.y, radius: BUSH.radius, hp: BUSH.hp, maxHp: BUSH.hp,
    sway: random() * Math.PI * 2,
  }));
  const grass = [];
  for (let i = 0; i < 160; i += 1) {
    grass.push({ x: range(random, 30, WORLD.width - 30), y: range(random, 30, WORLD.height - 30), sway: random() * Math.PI * 2 });
  }
  const pond = { x: range(random, 300, WORLD.width - 500), y: range(random, 300, WORLD.height - 500), rx: range(random, 130, 190), ry: range(random, 90, 130) };
  return { trees, rocks, bushes, grass, pond };
}

function freshState(seed) {
  const random = createRandom(seed);
  const { trees, rocks, bushes, grass, pond } = makeResources(random);
  return {
    seed,
    random,
    time: 0,
    day: 1,
    cycleTime: 0,
    isNight: false,
    phase: 'play',
    cause: '',
    player: {
      x: SPAWN.x, y: SPAWN.y, angle: -Math.PI / 2,
      health: PLAYER.maxHealth, hunger: PLAYER.maxHunger, warmth: PLAYER.maxWarmth,
      wood: 0, stone: 0, berries: 0, meals: 0,
      attackCooldown: 0, hurtCooldown: 0, gatherProgress: 0, gatherTarget: null,
      swing: 0, moving: false,
    },
    trees, rocks, bushes, grass, pond,
    campfires: [],
    shelters: [],
    wolves: [],
    particles: [],
    messages: [],
    stats: { wood: 0, stone: 0, berries: 0, wolves: 0, gathered: 0, crafted: 0 },
  };
}

function say(state, text) {
  state.messages.push({ text, ttl: 4 });
  if (state.messages.length > 3) state.messages.shift();
}

function burst(state, x, y, color, count, speed) {
  for (let i = 0; i < count; i += 1) {
    const a = state.random() * Math.PI * 2;
    const v = range(state.random, speed * 0.4, speed);
    state.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: range(state.random, 0.3, 0.7), maxLife: 0.7, color, size: range(state.random, 2, 5) });
  }
  if (state.particles.length > 220) state.particles.splice(0, state.particles.length - 220);
}

function nearFire(state, x, y, radius) {
  for (const fire of state.campfires) {
    if (Math.hypot(x - fire.x, y - fire.y) < radius) return true;
  }
  return false;
}

function nearShelter(state, x, y, radius) {
  for (const shelter of state.shelters) {
    if (Math.hypot(x - shelter.x, y - shelter.y) < radius) return true;
  }
  return false;
}

export function lightLevel(state) {
  const t = state.cycleTime;
  if (t < DAY_SECONDS - 10) return 1;
  if (t < DAY_SECONDS) return 1 - (0.55 * (t - (DAY_SECONDS - 10))) / 10;
  if (t < DAY_SECONDS + 8) return 0.45 - (0.3 * (t - DAY_SECONDS)) / 8;
  if (t < CYCLE_SECONDS - 8) return 0.15;
  return 0.15 + (0.85 * (t - (CYCLE_SECONDS - 8))) / 8;
}

export function canCraftFire(state) {
  const p = state.player;
  return p.wood >= CAMPFIRE.woodCost && p.stone >= CAMPFIRE.stoneCost;
}

export function canCraftShelter(state) {
  const p = state.player;
  return p.wood >= SHELTER.woodCost && p.stone >= SHELTER.stoneCost;
}

/** A clear spot near (x, y) for a building: no tree or rock within 42px. */
function clearSpot(state, x, y) {
  const blocked = [...state.trees, ...state.rocks];
  const clear = (cx, cy) => blocked.every((r) => Math.hypot(r.x - cx, r.y - cy) > r.radius + 42);
  if (clear(x, y)) return { x, y };
  for (let ring = 1; ring <= 3; ring += 1) {
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2 + ring;
      const cx = x + Math.cos(a) * ring * 34;
      const cy = y + Math.sin(a) * ring * 34;
      if (clear(cx, cy)) return { x: cx, y: cy };
    }
  }
  return { x, y };
}

export function craftFire(state) {
  const p = state.player;
  if (!canCraftFire(state)) return false;
  p.wood -= CAMPFIRE.woodCost;
  p.stone -= CAMPFIRE.stoneCost;
  const spot = clearSpot(state, p.x + Math.cos(p.angle) * 52, p.y + Math.sin(p.angle) * 52);
  state.campfires.push({ x: spot.x, y: spot.y, lit: true });
  state.stats.crafted += 1;
  burst(state, spot.x, spot.y, '#ff8c2e', 16, 120);
  say(state, 'Campfire built — its light keeps the wolves back.');
  return true;
}

export function craftShelter(state) {
  const p = state.player;
  if (!canCraftShelter(state)) return false;
  p.wood -= SHELTER.woodCost;
  p.stone -= SHELTER.stoneCost;
  const spot = clearSpot(state, p.x - Math.cos(p.angle) * 70, p.y - Math.sin(p.angle) * 70);
  const x = spot.x;
  const y = spot.y;
  state.shelters.push({ x, y });
  state.stats.crafted += 1;
  burst(state, x, y, '#8a6b48', 14, 90);
  say(state, 'Shelter built — rest here at night to heal.');
  return true;
}

export function cookMeal(state) {
  const p = state.player;
  if (p.berries < FOOD.berriesPerMeal) return false;
  if (!nearFire(state, p.x, p.y, CAMPFIRE.warmRadius)) return false;
  p.berries -= FOOD.berriesPerMeal;
  p.meals += 1;
  say(state, 'Cooked a meal at the campfire.');
  return true;
}

export function eatFood(state) {
  const p = state.player;
  if (p.meals > 0) {
    p.meals -= 1;
    p.hunger = Math.min(PLAYER.maxHunger, p.hunger + FOOD.mealHunger);
    p.health = Math.min(PLAYER.maxHealth, p.health + FOOD.mealHeal);
    say(state, 'Ate a cooked meal. Warm and filling.');
    return true;
  }
  if (p.berries > 0) {
    p.berries -= 1;
    p.hunger = Math.min(PLAYER.maxHunger, p.hunger + FOOD.berryHunger);
    say(state, 'Ate berries.');
    return true;
  }
  say(state, 'Nothing to eat — gather berries from a bush.');
  return false;
}

function nearestResource(state) {
  const p = state.player;
  let best = null;
  let bestDist = PLAYER.gatherRange;
  for (const list of [state.trees, state.rocks, state.bushes]) {
    for (const r of list) {
      const d = Math.hypot(r.x - p.x, r.y - p.y) - r.radius;
      if (d < bestDist) { bestDist = d; best = r; }
    }
  }
  return best;
}

function gatherHit(state, resource, events) {
  const p = state.player;
  if (resource.kind === 'tree') {
    p.wood += TREE.woodPerHit;
    state.stats.wood += TREE.woodPerHit;
    burst(state, resource.x, resource.y - 10, '#2f7a33', 8, 110);
    events.push(EVENT_CHOP);
  } else if (resource.kind === 'rock') {
    p.stone += ROCK.stonePerHit;
    state.stats.stone += ROCK.stonePerHit;
    burst(state, resource.x, resource.y - 8, '#8d8d94', 8, 110);
    events.push(EVENT_CHOP);
  } else {
    p.berries += BUSH.berriesPerHit;
    state.stats.berries += BUSH.berriesPerHit;
    burst(state, resource.x, resource.y - 6, '#c94f6d', 8, 90);
    events.push(EVENT_PICKUP);
  }
  state.stats.gathered += 1;
  resource.hp -= 1;
  resource.sway = 0.6;
  if (resource.hp <= 0) {
    const list = resource.kind === 'tree' ? state.trees : resource.kind === 'rock' ? state.rocks : state.bushes;
    const index = list.indexOf(resource);
    if (index >= 0) list.splice(index, 1);
    burst(state, resource.x, resource.y, '#f2f0e4', 10, 130);
  }
}

function swingAxe(state, angle, events) {
  const p = state.player;
  if (p.attackCooldown > 0) return;
  p.attackCooldown = PLAYER.attackCooldown;
  p.swing = 0.22;
  p.angle = angle;
  let hitAny = false;
  for (const wolf of state.wolves) {
    const dx = wolf.x - p.x;
    const dy = wolf.y - p.y;
    const dist = Math.hypot(dx, dy);
    if (dist > PLAYER.attackRange + wolf.radius) continue;
    let diff = Math.atan2(dy, dx) - angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    if (Math.abs(diff) > PLAYER.attackArc) continue;
    wolf.hp -= PLAYER.attackDamage;
    wolf.flash = 0.18;
    const kb = 160;
    wolf.x += (dx / (dist || 1)) * kb * 0.12;
    wolf.y += (dy / (dist || 1)) * kb * 0.12;
    burst(state, wolf.x, wolf.y, '#ff5340', 8, 140);
    hitAny = true;
    if (wolf.hp <= 0) {
      wolf.dead = true;
      state.stats.wolves += 1;
      events.push(EVENT_WOLF_DIE);
      say(state, 'Wolf driven off!');
    }
  }
  if (hitAny) events.push(EVENT_CHOP);
}

function spawnWolves(state, events) {
  const count = Math.min(WOLF.baseCount + (state.day - 1) * WOLF.perNight, 6);
  for (let i = 0; i < count; i += 1) {
    const side = rangeInt(state.random, 0, 3);
    let x;
    let y;
    if (side === 0) { x = range(state.random, 100, WORLD.width - 100); y = 80; }
    else if (side === 1) { x = range(state.random, 100, WORLD.width - 100); y = WORLD.height - 80; }
    else if (side === 2) { x = 80; y = range(state.random, 100, WORLD.height - 100); }
    else { x = WORLD.width - 80; y = range(state.random, 100, WORLD.height - 100); }
    state.wolves.push({
      x, y, radius: WOLF.radius, hp: WOLF.hp, attackCooldown: 0,
      flash: 0, phase: state.random() * Math.PI * 2, dead: false,
    });
  }
  say(state, `Night falls — ${count} ${count === 1 ? 'wolf' : 'wolves'} are coming!`);
  events.push(EVENT_HOWL);
  events.push(EVENT_NIGHT);
}

function stepWolves(state, dt, events) {
  const p = state.player;
  for (const wolf of state.wolves) {
    if (wolf.dead) continue;
    wolf.flash = Math.max(0, wolf.flash - dt);
    wolf.attackCooldown = Math.max(0, wolf.attackCooldown - dt);
    const dx = p.x - wolf.x;
    const dy = p.y - wolf.y;
    const dist = Math.hypot(dx, dy) || 1;
    if (!state.isNight) {
      // Dawn: run for the nearest edge and vanish.
      const ex = wolf.x < WORLD.width / 2 ? 0 : WORLD.width;
      const ey = wolf.y < WORLD.height / 2 ? 0 : WORLD.height;
      const exx = Math.abs(wolf.x - ex) < Math.abs(wolf.y - ey) ? ex : wolf.x;
      const eyy = Math.abs(wolf.x - ex) < Math.abs(wolf.y - ey) ? wolf.y : ey;
      const mx = exx - wolf.x;
      const my = eyy - wolf.y;
      const ml = Math.hypot(mx, my) || 1;
      wolf.x += (mx / ml) * WOLF.speed * 1.2 * dt;
      wolf.y += (my / ml) * WOLF.speed * 1.2 * dt;
      if (wolf.x < 30 || wolf.x > WORLD.width - 30 || wolf.y < 30 || wolf.y > WORLD.height - 30) wolf.dead = true;
      continue;
    }
    let moveX = dx / dist;
    let moveY = dy / dist;
    // A lit campfire holds them off: keep their distance.
    for (const fire of state.campfires) {
      const fd = Math.hypot(wolf.x - fire.x, wolf.y - fire.y);
      if (fd < CAMPFIRE.wolfKeepOut) {
        moveX = (wolf.x - fire.x) / (fd || 1);
        moveY = (wolf.y - fire.y) / (fd || 1);
        break;
      }
    }
    wolf.x += moveX * WOLF.speed * dt;
    wolf.y += moveY * WOLF.speed * dt;
    wolf.x = Math.max(20, Math.min(WORLD.width - 20, wolf.x));
    wolf.y = Math.max(20, Math.min(WORLD.height - 20, wolf.y));
    if (dist < wolf.radius + PLAYER.radius + 6 && wolf.attackCooldown <= 0 && p.hurtCooldown <= 0) {
      wolf.attackCooldown = WOLF.attackCooldown;
      p.hurtCooldown = PLAYER.hurtCooldown;
      p.health -= WOLF.damage;
      burst(state, p.x, p.y, '#ff5340', 10, 150);
      events.push(EVENT_HURT);
      say(state, 'A wolf bites you!');
      if (p.health <= 0) {
        p.health = 0;
        state.phase = 'over';
        state.cause = 'Torn apart by wolves on night ' + state.day + '.';
        events.push(EVENT_LOSE);
      }
    }
  }
  state.wolves = state.wolves.filter((w) => !w.dead);
}

function stepPlayer(state, dt, input, events) {
  const p = state.player;
  if (state.phase !== 'play') return;
  p.attackCooldown = Math.max(0, p.attackCooldown - dt);
  p.hurtCooldown = Math.max(0, p.hurtCooldown - dt);
  p.swing = Math.max(0, p.swing - dt);

  const move = input.move();
  p.moving = move.x !== 0 || move.y !== 0;
  if (p.moving) {
    p.angle = Math.atan2(move.y, move.x);
    p.x += move.x * PLAYER.speed * dt;
    p.y += move.y * PLAYER.speed * dt;
  }
  if (input.aimAngle !== null && input.aimAngle !== undefined) p.angle = input.aimAngle;
  p.x = Math.max(PLAYER.radius, Math.min(WORLD.width - PLAYER.radius, p.x));
  p.y = Math.max(PLAYER.radius, Math.min(WORLD.height - PLAYER.radius, p.y));

  // Solid trunks and boulders push the survivor out.
  for (const list of [state.trees, state.rocks]) {
    for (const r of list) {
      const dx = p.x - r.x;
      const dy = p.y - r.y;
      const dist = Math.hypot(dx, dy);
      const min = r.radius * 0.8 + PLAYER.radius;
      if (dist > 0 && dist < min) {
        p.x = r.x + (dx / dist) * min;
        p.y = r.y + (dy / dist) * min;
      }
    }
  }

  // Gathering: hold E near a tree, rock or bush to work it.
  const target = nearestResource(state);
  p.gatherTarget = target;
  if (target && input.gatherHeld) {
    p.gatherProgress += dt;
    if (p.gatherProgress >= PLAYER.gatherTime) {
      p.gatherProgress = 0;
      gatherHit(state, target, events);
    }
  } else {
    p.gatherProgress = 0;
  }

  // One-shot actions.
  const actions = input.actions;
  if (actions & 8) swingAxe(state, p.angle, events);
  if (actions & 16) { if (craftFire(state)) events.push(EVENT_CRAFT); }
  if (actions & 32) { if (craftShelter(state)) events.push(EVENT_CRAFT); }
  if (actions & 64) { if (cookMeal(state)) events.push(EVENT_CRAFT); }
  if (actions & 128) { if (eatFood(state)) events.push(EVENT_EAT); }

  // Hunger, warmth and health.
  p.hunger = Math.max(0, p.hunger - PLAYER.hungerDrain * dt);
  const warm = state.isNight
    ? nearFire(state, p.x, p.y, CAMPFIRE.warmRadius) || nearShelter(state, p.x, p.y, SHELTER.healRadius + 60)
    : true;
  if (state.isNight && !warm) {
    p.warmth = Math.max(0, p.warmth - PLAYER.nightWarmthDrain * dt);
  } else {
    p.warmth = Math.min(PLAYER.maxWarmth, p.warmth + (state.isNight ? 6 : 14) * dt);
  }
  if (p.hunger <= 0) p.health -= PLAYER.hungerHealthDrain * dt;
  if (p.warmth <= 0) p.health -= PLAYER.warmthHealthDrain * dt;
  if (state.isNight && nearShelter(state, p.x, p.y, SHELTER.healRadius) && p.hunger > 0 && p.warmth > 0) {
    p.health = Math.min(PLAYER.maxHealth, p.health + PLAYER.shelterHeal * dt);
  }
  if (p.health <= 0) {
    p.health = 0;
    state.phase = 'over';
    state.cause = p.hunger <= 0
      ? 'Starved on day ' + state.day + '.'
      : p.warmth <= 0 ? 'Froze in the dark of night ' + state.day + '.' : 'The wild claimed you on day ' + state.day + '.';
    events.push(EVENT_LOSE);
  }
}

function stepTime(state, dt, events) {
  if (state.phase !== 'play') return;
  const before = state.cycleTime;
  state.cycleTime += dt;
  state.time += dt;
  if (!state.isNight && before < DAY_SECONDS && state.cycleTime >= DAY_SECONDS) {
    state.isNight = true;
    spawnWolves(state, events);
  }
  if (state.cycleTime >= CYCLE_SECONDS) {
    state.cycleTime -= CYCLE_SECONDS;
    state.isNight = false;
    state.day += 1;
    events.push(EVENT_DAWN);
    if (state.day > DAYS_TO_WIN) {
      state.phase = 'win';
      events.push(EVENT_WIN);
      say(state, 'Dawn of day ' + (DAYS_TO_WIN + 1) + ' — you survived!');
    } else {
      say(state, 'Day ' + state.day + ' dawns — you survived the night!');
    }
  }
}

export function createWorld(seed) {
  let state = freshState(seed);

  return {
    get state() { return state; },
    reset() { state = freshState(seed); },
    /** Spawn one wolf at a point (used by the screenshot scenes). */
    spawnWolf(x, y) {
      state.wolves.push({
        x, y, radius: WOLF.radius, hp: WOLF.hp, attackCooldown: 0,
        flash: 0, phase: state.random() * Math.PI * 2, dead: false,
      });
    },
    /** Jump the clock to a point in the cycle (used by the screenshot scenes). */
    setTimeOfDay(day, cycleTime, isNight) {
      state.day = day;
      state.cycleTime = cycleTime;
      state.isNight = isNight;
    },
    /** Run one fixed step. `input` is { move(), gatherHeld, actions, aimAngle }. Returns event names. */
    step(dt, input) {
      const events = [];
      if (state.phase !== 'play') return events;
      stepTime(state, dt, events);
      if (state.phase !== 'play') return events;
      stepPlayer(state, dt, input, events);
      stepWolves(state, dt, events);
      for (const m of state.messages) m.ttl -= dt;
      state.messages = state.messages.filter((m) => m.ttl > 0);
      for (const pt of state.particles) {
        pt.life -= dt;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vx *= 0.98;
        pt.vy *= 0.98;
      }
      state.particles = state.particles.filter((pt) => pt.life > 0);
      for (const list of [state.trees, state.rocks, state.bushes]) {
        for (const r of list) r.sway = Math.max(0, r.sway - dt * 2);
      }
      return events;
    },
  };
}

// Re-exported for the autopilot in shots.js.
export { STEP };

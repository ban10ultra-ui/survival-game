// LAST EMBER's renderer: one 2D canvas, a camera that follows the survivor,
// and light that changes with the day — bright at noon, orange at dusk, and a
// dark night lit only by the campfire and the survivor's lantern.
// The HUD is drawn in the same art as the world: health, hunger and warmth
// bars, a day dial, an inventory strip and the crafting costs.

import {
  CAMPFIRE, CYCLE_SECONDS, DAY_SECONDS, DAYS_TO_WIN, FONT, NIGHT_SECONDS,
  PALETTE, PLAYER, SHELTER, VIEW, WOLF, WORLD,
} from './config.js';
import { lightLevel } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function mix(a, b, t) {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const r = Math.round(((pa >> 16) & 255) + (((pb >> 16) & 255) - ((pa >> 16) & 255)) * t);
  const g = Math.round(((pa >> 8) & 255) + (((pb >> 8) & 255) - ((pa >> 8) & 255)) * t);
  const bl = Math.round((pa & 255) + ((pb & 255) - (pa & 255)) * t);
  return `rgb(${r},${g},${bl})`;
}

function bar(ctx, x, y, w, h, frac, color, label) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
  ctx.fillStyle = '#2a2f38';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, Math.max(0, w * clamp(frac, 0, 1)), h);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `bold 13px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + 6, y + h / 2 + 0.5);
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const nightCanvas = document.createElement('canvas');
  nightCanvas.width = VIEW.width;
  nightCanvas.height = VIEW.height;
  const nightCtx = nightCanvas.getContext('2d');

  function camera(state) {
    const p = state.player;
    return {
      x: clamp(p.x - VIEW.width / 2, 0, WORLD.width - VIEW.width),
      y: clamp(p.y - VIEW.height / 2, 0, WORLD.height - VIEW.height),
    };
  }

  function drawGround(state, cam, light, t) {
    const grass = light > 0.7 ? PALETTE.grassDay : light > 0.35 ? PALETTE.grassDusk : PALETTE.grassNight;
    ctx.fillStyle = grass;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    // Dirt patches.
    ctx.fillStyle = light > 0.5 ? 'rgba(138,107,72,0.5)' : 'rgba(90,70,50,0.4)';
    for (let i = 0; i < 9; i += 1) {
      const px = ((i * 397) % WORLD.width) - cam.x;
      const py = ((i * 631) % WORLD.height) - cam.y;
      ctx.beginPath();
      ctx.ellipse(px, py, 70 + (i % 3) * 26, 46 + (i % 2) * 18, i, 0, Math.PI * 2);
      ctx.fill();
    }
    // The pond.
    const pond = state.pond;
    ctx.fillStyle = light > 0.5 ? PALETTE.water : '#1d3a52';
    ctx.beginPath();
    ctx.ellipse(pond.x - cam.x, pond.y - cam.y, pond.rx, pond.ry, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Grass tufts.
    ctx.strokeStyle = light > 0.5 ? 'rgba(30,90,40,0.7)' : 'rgba(20,50,30,0.7)';
    ctx.lineWidth = 2;
    for (const tuft of state.grass) {
      const x = tuft.x - cam.x;
      const y = tuft.y - cam.y;
      if (x < -20 || x > VIEW.width + 20 || y < -20 || y > VIEW.height + 20) continue;
      const sway = Math.sin(t * 1.4 + tuft.sway) * 3;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - 4 + sway, y - 10);
      ctx.moveTo(x + 3, y);
      ctx.lineTo(x + 6 + sway, y - 12);
      ctx.stroke();
    }
  }

  function drawResource(state, cam, r, t) {
    const x = r.x - cam.x;
    const y = r.y - cam.y;
    if (x < -80 || x > VIEW.width + 80 || y < -80 || y > VIEW.height + 80) return;
    const shake = r.sway > 0 ? Math.sin(t * 30) * r.sway * 6 : 0;
    if (r.kind === 'tree') {
      ctx.fillStyle = PALETTE.treeTrunk;
      ctx.fillRect(x - 5, y - 6, 10, 26);
      ctx.fillStyle = r.hp < r.maxHp ? PALETTE.treeLeafDark : PALETTE.treeLeaf;
      ctx.beginPath();
      ctx.arc(x + shake, y - 30, 30, 0, Math.PI * 2);
      ctx.arc(x - 18 + shake, y - 14, 20, 0, Math.PI * 2);
      ctx.arc(x + 18 + shake, y - 14, 20, 0, Math.PI * 2);
      ctx.fill();
    } else if (r.kind === 'rock') {
      ctx.fillStyle = PALETTE.rockDark;
      ctx.beginPath();
      ctx.moveTo(x - 24, y + 10);
      ctx.lineTo(x - 12, y - 16);
      ctx.lineTo(x + 10, y - 20);
      ctx.lineTo(x + 24, y + 8);
      ctx.lineTo(x + 6, y + 14);
      ctx.lineTo(x - 14, y + 14);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = PALETTE.rock;
      ctx.beginPath();
      ctx.moveTo(x - 18, y + 6);
      ctx.lineTo(x - 10, y - 12);
      ctx.lineTo(x + 8, y - 15);
      ctx.lineTo(x + 16, y + 4);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = '#2c5e2f';
      ctx.beginPath();
      ctx.arc(x, y, 20, 0, Math.PI * 2);
      ctx.arc(x - 13, y + 6, 13, 0, Math.PI * 2);
      ctx.arc(x + 13, y + 6, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.berry;
      for (let i = 0; i < 5; i += 1) {
        const a = (i / 5) * Math.PI * 2 + 0.5;
        ctx.beginPath();
        ctx.arc(x + Math.cos(a) * 11, y + Math.sin(a) * 8, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Worked resource: a shrinking ring shows its remaining hits.
    if (r.hp < r.maxHp) {
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, y - 6, r.radius + 8, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * r.hp) / r.maxHp);
      ctx.stroke();
    }
  }

  function drawCampfire(state, cam, fire, t) {
    const x = fire.x - cam.x;
    const y = fire.y - cam.y;
    const flicker = Math.sin(t * 9) * 2 + Math.sin(t * 13.7) * 1.5;
    ctx.fillStyle = PALETTE.rockDark;
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * 20, y + Math.sin(a) * 14, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#3a2a18';
    ctx.beginPath();
    ctx.ellipse(x, y, 16, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.fireEdge;
    ctx.beginPath();
    ctx.moveTo(x - 9, y);
    ctx.quadraticCurveTo(x - 4, y - 26 - flicker, x, y - 30 - flicker);
    ctx.quadraticCurveTo(x + 5, y - 24 - flicker, x + 9, y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.fireMid;
    ctx.beginPath();
    ctx.moveTo(x - 6, y);
    ctx.quadraticCurveTo(x - 2, y - 18 - flicker, x, y - 21 - flicker);
    ctx.quadraticCurveTo(x + 3, y - 16 - flicker, x + 6, y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.fireCore;
    ctx.beginPath();
    ctx.arc(x, y - 4, 4.5 + flicker * 0.2, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawShelter(state, cam, shelter) {
    const x = shelter.x - cam.x;
    const y = shelter.y - cam.y;
    ctx.fillStyle = PALETTE.shelterWood;
    ctx.fillRect(x - 34, y - 6, 68, 7);
    ctx.fillStyle = PALETTE.shelterLeaf;
    ctx.beginPath();
    ctx.moveTo(x - 38, y - 4);
    ctx.lineTo(x, y - 44);
    ctx.lineTo(x + 38, y - 4);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#2c4a22';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x - 26, y - 14);
    ctx.lineTo(x, y - 40);
    ctx.lineTo(x + 26, y - 14);
    ctx.stroke();
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(x - 16, y - 14, 32, 12);
  }

  function drawWolf(state, cam, wolf, t) {
    const x = wolf.x - cam.x;
    const y = wolf.y - cam.y;
    const bob = Math.sin(t * 6 + wolf.phase) * 1.5;
    ctx.fillStyle = wolf.flash > 0 ? '#8a8f9a' : PALETTE.wolf;
    ctx.beginPath();
    ctx.ellipse(x, y + bob, 22, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    const dir = wolf.x < state.player.x ? 1 : -1;
    ctx.beginPath();
    ctx.arc(x + dir * 18, y - 6 + bob, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x + dir * 14, y - 12 + bob);
    ctx.lineTo(x + dir * 18, y - 20 + bob);
    ctx.lineTo(x + dir * 22, y - 12 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = wolf.flash > 0 ? '#8a8f9a' : PALETTE.wolf;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x - dir * 20, y + bob);
    ctx.lineTo(x - dir * 30, y - 6 + bob);
    ctx.stroke();
    ctx.fillStyle = PALETTE.wolfEye;
    ctx.beginPath();
    ctx.arc(x + dir * 21, y - 8 + bob, 2.2, 0, Math.PI * 2);
    ctx.fill();
    // Health pips above a hurt wolf.
    if (wolf.hp < WOLF.hp) {
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(x - 16, y - 30 + bob, 32, 5);
      ctx.fillStyle = PALETTE.danger;
      ctx.fillRect(x - 16, y - 30 + bob, 32 * (wolf.hp / WOLF.hp), 5);
    }
  }

  function drawPlayer(state, cam, t) {
    const p = state.player;
    const x = p.x - cam.x;
    const y = p.y - cam.y;
    const walk = p.moving ? Math.sin(t * 10) * 2 : 0;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(x, y + 14, 15, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Body: a hooded survivor in a yellow cloak.
    ctx.fillStyle = p.hurtCooldown > 0 && Math.floor(t * 12) % 2 === 0 ? '#f2f0e4' : PALETTE.player;
    ctx.beginPath();
    ctx.arc(x, y + walk * 0.3, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d9a03c';
    ctx.beginPath();
    ctx.arc(x, y - 2 + walk * 0.3, 15, Math.PI, 0);
    ctx.fill();
    // Hood and face.
    ctx.fillStyle = '#8a6d3b';
    ctx.beginPath();
    ctx.arc(x, y - 12 + walk * 0.3, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f2d8a0';
    ctx.beginPath();
    ctx.arc(x + Math.cos(p.angle) * 3, y - 12 + walk * 0.3 + Math.sin(p.angle) * 3, 5.5, 0, Math.PI * 2);
    ctx.fill();
    // The axe, swinging when the player attacks.
    const swingAngle = p.swing > 0 ? p.angle - 1.2 + ((0.22 - p.swing) / 0.22) * 2.4 : p.angle - 0.5;
    ctx.strokeStyle = '#6b4a2b';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(swingAngle) * 10, y + Math.sin(swingAngle) * 10);
    ctx.lineTo(x + Math.cos(swingAngle) * 26, y + Math.sin(swingAngle) * 26);
    ctx.stroke();
    ctx.fillStyle = '#c8ccd4';
    ctx.beginPath();
    ctx.arc(x + Math.cos(swingAngle) * 28, y + Math.sin(swingAngle) * 28, 6, 0, Math.PI * 2);
    ctx.fill();
    // Gathering progress ring.
    if (p.gatherTarget && p.gatherProgress > 0) {
      ctx.strokeStyle = '#ffd23f';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(x, y - 24, 12, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (p.gatherProgress / PLAYER.gatherTime));
      ctx.stroke();
    }
  }

  function drawNight(state, cam, light) {
    const darkness = clamp(1 - light, 0, 1) * 0.82;
    if (darkness <= 0.02) return;
    nightCtx.clearRect(0, 0, VIEW.width, VIEW.height);
    nightCtx.globalCompositeOperation = 'source-over';
    nightCtx.fillStyle = `rgba(4, 8, 20, ${darkness})`;
    nightCtx.fillRect(0, 0, VIEW.width, VIEW.height);
    nightCtx.globalCompositeOperation = 'destination-out';
    const p = state.player;
    const holes = [{ x: p.x - cam.x, y: p.y - cam.y, r: 150 }];
    for (const fire of state.campfires) {
      holes.push({ x: fire.x - cam.x, y: fire.y - cam.y, r: CAMPFIRE.lightRadius });
    }
    for (const hole of holes) {
      const grad = nightCtx.createRadialGradient(hole.x, hole.y, 10, hole.x, hole.y, hole.r);
      grad.addColorStop(0, 'rgba(0,0,0,1)');
      grad.addColorStop(0.7, 'rgba(0,0,0,0.85)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      nightCtx.fillStyle = grad;
      nightCtx.beginPath();
      nightCtx.arc(hole.x, hole.y, hole.r, 0, Math.PI * 2);
      nightCtx.fill();
    }
    ctx.drawImage(nightCanvas, 0, 0);
    // Warm firelight tint over the holes.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const fire of state.campfires) {
      const x = fire.x - cam.x;
      const y = fire.y - cam.y;
      const grad = ctx.createRadialGradient(x, y, 8, x, y, CAMPFIRE.lightRadius * 0.7);
      grad.addColorStop(0, 'rgba(255,140,46,0.20)');
      grad.addColorStop(1, 'rgba(255,140,46,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, CAMPFIRE.lightRadius * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawHud(state, screen) {
    const p = state.player;
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(10, 10, 400, 86);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    ctx.strokeRect(10.5, 10.5, 400, 86);
    // Day dial: a small sun/moon arc with a marker for the time of day.
    const cx = 44;
    const cy = 52;
    ctx.strokeStyle = PALETTE.muted;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 24, Math.PI, 0);
    ctx.stroke();
    const frac = state.cycleTime / CYCLE_SECONDS;
    const a = Math.PI + frac * Math.PI;
    const mx = cx + Math.cos(a) * 24;
    const my = cy - Math.sin(a) * 24;
    ctx.fillStyle = state.isNight ? '#e8e4c8' : '#ffd23f';
    ctx.beginPath();
    ctx.arc(mx, my, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 17px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(`Day ${state.day} of ${DAYS_TO_WIN} — ${state.isNight ? 'NIGHT' : 'DAY'}`, 78, 38);
    ctx.font = `13px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(state.isNight ? 'Wolves hunt in the dark. Stay by the fire.' : 'Gather wood, stone and berries before dark.', 78, 58);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 13px ${FONT}`;
    ctx.fillText(`Score: ${state.stats.gathered} gathered · ${state.stats.wolves} wolves driven off`, 78, 80);

    // Vitals.
    bar(ctx, 424, 18, 220, 18, p.health / PLAYER.maxHealth, PALETTE.health, `HEALTH ${Math.ceil(p.health)}`);
    bar(ctx, 424, 42, 220, 18, p.hunger / PLAYER.maxHunger, PALETTE.hunger, `HUNGER ${Math.ceil(p.hunger)}`);
    bar(ctx, 424, 66, 220, 18, p.warmth / PLAYER.maxWarmth, PALETTE.warmth, `WARMTH ${Math.ceil(p.warmth)}`);

    // Inventory strip.
    const inv = [
      ['WOOD', p.wood, '#8a6b48'],
      ['STONE', p.stone, '#9a9aa2'],
      ['BERRIES', p.berries, '#c94f6d'],
      ['MEALS', p.meals, '#f2a541'],
    ];
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(10, VIEW.height - 58, 430, 48);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.strokeRect(10.5, VIEW.height - 57.5, 430, 48);
    ctx.font = `bold 15px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    let ix = 24;
    for (const [label, count, color] of inv) {
      ctx.fillStyle = color;
      ctx.fillRect(ix, VIEW.height - 44, 12, 12);
      ctx.fillStyle = PALETTE.text;
      ctx.fillText(`${label} ${count}`, ix + 18, VIEW.height - 37);
      ix += 102;
    }

    // Crafting panel.
    const fireOk = p.wood >= CAMPFIRE.woodCost && p.stone >= CAMPFIRE.stoneCost;
    const shelterOk = p.wood >= SHELTER.woodCost && p.stone >= SHELTER.stoneCost;
    const cookOk = p.berries >= 2 && state.campfires.some((f) => Math.hypot(f.x - p.x, f.y - p.y) < CAMPFIRE.warmRadius);
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(VIEW.width - 430, VIEW.height - 58, 420, 48);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.strokeRect(VIEW.width - 429.5, VIEW.height - 57.5, 420, 48);
    ctx.font = `13px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const crafts = [
      [`[1] Fire ${CAMPFIRE.woodCost}W ${CAMPFIRE.stoneCost}S`, fireOk],
      [`[2] Shelter ${SHELTER.woodCost}W ${SHELTER.stoneCost}S`, shelterOk],
      [`[3] Cook`, cookOk],
      [`[4] Eat`, p.berries > 0 || p.meals > 0],
    ];
    let cx2 = VIEW.width - 416;
    for (const [label, ok] of crafts) {
      ctx.fillStyle = ok ? '#9fe08a' : PALETTE.muted;
      ctx.fillText(label, cx2, VIEW.height - 33);
      cx2 += label.length * 7.4 + 14;
    }

    // Messages.
    ctx.textAlign = 'center';
    ctx.font = `bold 16px ${FONT}`;
    state.messages.forEach((m, i) => {
      ctx.fillStyle = `rgba(242,240,228,${clamp(m.ttl / 1.2, 0, 1)})`;
      ctx.fillText(m.text, VIEW.width / 2, 118 + i * 24);
    });
    ctx.textAlign = 'left';
  }

  function drawTitle(state) {
    ctx.fillStyle = 'rgba(8, 14, 22, 0.72)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd23f';
    ctx.font = `bold 84px ${FONT}`;
    ctx.fillText('LAST EMBER', VIEW.width / 2, 220);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 26px ${FONT}`;
    ctx.fillText('Survive three days and three nights on a wild island.', VIEW.width / 2, 268);
    ctx.font = `19px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('Gather wood, stone and berries by day. Build a campfire and a shelter.', VIEW.width / 2, 312);
    ctx.fillText('At night the wolves come — firelight holds them back, your axe drives them off.', VIEW.width / 2, 342);
    ctx.fillText('Eat to stay fed. Stay warm. See the dawn of day 4 and you live.', VIEW.width / 2, 372);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 20px ${FONT}`;
    ctx.fillText('WASD / arrows — move      E (hold) — gather      Click / Space — swing axe', VIEW.width / 2, 436);
    ctx.fillText('1 campfire   2 shelter   3 cook   4 eat      P — pause', VIEW.width / 2, 470);
    ctx.fillStyle = '#ffd23f';
    ctx.font = `bold 24px ${FONT}`;
    ctx.fillText('Press Enter or click to begin', VIEW.width / 2, 540);
    if (state.best > 0) {
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `16px ${FONT}`;
      ctx.fillText(`Best so far: survived ${state.best} day${state.best === 1 ? '' : 's'}`, VIEW.width / 2, 580);
    }
    ctx.textAlign = 'left';
  }

  function drawEnd(state, won) {
    ctx.fillStyle = won ? 'rgba(20, 40, 20, 0.78)' : 'rgba(30, 10, 10, 0.78)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = won ? '#9fe08a' : '#ff8a7a';
    ctx.font = `bold 64px ${FONT}`;
    ctx.fillText(won ? 'YOU SURVIVED' : 'THE WILD CLAIMED YOU', VIEW.width / 2, 260);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `24px ${FONT}`;
    ctx.fillText(won ? 'Three nights by the last ember — dawn of day 4 is yours.' : state.cause, VIEW.width / 2, 320);
    ctx.font = `19px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    const s = state.stats;
    ctx.fillText(`Days survived: ${state.day - 1}   ·   Gathered: ${s.gathered}   ·   Built: ${s.crafted}   ·   Wolves driven off: ${s.wolves}`, VIEW.width / 2, 372);
    ctx.fillStyle = '#ffd23f';
    ctx.font = `bold 22px ${FONT}`;
    ctx.fillText('Press Enter to play again', VIEW.width / 2, 440);
    ctx.textAlign = 'left';
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(8, 14, 22, 0.66)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 52px ${FONT}`;
    ctx.fillText('PAUSED', VIEW.width / 2, 330);
    ctx.font = `20px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('Press P to carry on', VIEW.width / 2, 380);
    ctx.textAlign = 'left';
  }

  return {
    draw(state, screen, t) {
      const light = lightLevel(state);
      const cam = camera(state);
      // Sky tint behind the grass at dusk and night edges.
      const sky = light > 0.7 ? PALETTE.skyDay : light > 0.35 ? PALETTE.skyDusk : PALETTE.skyNight;
      ctx.fillStyle = mix(PALETTE.grassDay, sky, 0.12);
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
      drawGround(state, cam, light, t);
      for (const fire of state.campfires) drawCampfire(state, cam, fire, t);
      for (const shelter of state.shelters) drawShelter(state, cam, shelter);
      for (const r of [...state.bushes, ...state.rocks, ...state.trees]) drawResource(state, cam, r, t);
      // Particles.
      for (const pt of state.particles) {
        ctx.globalAlpha = clamp(pt.life / pt.maxLife, 0, 1);
        ctx.fillStyle = pt.color;
        ctx.fillRect(pt.x - cam.x - pt.size / 2, pt.y - cam.y - pt.size / 2, pt.size, pt.size);
      }
      ctx.globalAlpha = 1;
      for (const wolf of state.wolves) drawWolf(state, cam, wolf, t);
      drawPlayer(state, cam, t);
      drawNight(state, cam, light);
      if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) drawHud(state, screen);
      if (screen === SCREEN_TITLE) drawTitle(state);
      if (screen === SCREEN_OVER) drawEnd(state, false);
      if (screen === SCREEN_WIN) drawEnd(state, true);
      if (screen === SCREEN_PAUSED) drawPaused();
    },
  };
}

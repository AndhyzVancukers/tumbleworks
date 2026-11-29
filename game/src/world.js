// The sandbox itself: the fixed scenery, the spawned parts, the tools, the
// golden bucket that scores stars, and the confetti that celebrates them.
import {
  BUCKET, FIELD, GRAVITY, GRAVITY_ORDER, GRAVITY_LABEL, MATERIALS, MATERIAL_ORDER,
  MAX_BODIES, SPAWN, STAR_POINTS, STEP, TOOLS,
} from './config.js';
import { explode, makeBox, makeCircle, makeStatic, stepPhysics } from './physics.js';
import { pick, range } from './random.js';

export const EVENT_SCORED = 1;
export const EVENT_BOMB = 2;

const CONFETTI_COLORS = ['#ffd166', '#ff5d8f', '#4fc3f7', '#7ee081', '#e8a04c', '#c792ea'];

/** A static peg circle for the scenery. */
function peg(x, y, r = 10) {
  return makeStatic('circle', x, y, { r }, 0, '#4a5470');
}

/** Build the fixed scenery: ground, walls, ceiling, ramps, pegs, seesaw, bucket. */
function buildScenery() {
  const statics = [];
  // Ground, ceiling (for flipped gravity) and side walls keep parts in play.
  statics.push(makeStatic('box', FIELD.width / 2, FIELD.groundY + 28, { w: FIELD.width, h: 56 }, 0, '#2b3245'));
  statics.push(makeStatic('box', FIELD.width / 2, -28, { w: FIELD.width, h: 56 }, 0, '#2b3245'));
  statics.push(makeStatic('box', -4, FIELD.height / 2, { w: 8, h: FIELD.height }, 0, '#2b3245'));
  statics.push(makeStatic('box', FIELD.width + 4, FIELD.height / 2, { w: 8, h: FIELD.height }, 0, '#2b3245'));
  // Two ramps that feed rolling balls toward the middle.
  statics.push(makeStatic('box', 300, 560, { w: 320, h: 18 }, -0.5, '#3a435c'));
  statics.push(makeStatic('box', 920, 470, { w: 300, h: 18 }, 0.45, '#3a435c'));
  // A shelf to build on, high on the left.
  statics.push(makeStatic('box', 190, 300, { w: 210, h: 14 }, 0, '#3a435c'));
  // A row of pegs that balls bounce through like a plinko board.
  for (const x of [420, 560, 700, 840]) statics.push(peg(x, 300));
  for (const x of [490, 630, 770]) statics.push(peg(x, 390));
  // The golden bucket: a U of three walls at the bottom right.
  statics.push(makeStatic('box', BUCKET.x + BUCKET.wall / 2, BUCKET.y + BUCKET.h / 2, { w: BUCKET.wall, h: BUCKET.h }, 0, '#f2c94c'));
  statics.push(makeStatic('box', BUCKET.x + BUCKET.w - BUCKET.wall / 2, BUCKET.y + BUCKET.h / 2, { w: BUCKET.wall, h: BUCKET.h }, 0, '#f2c94c'));
  statics.push(makeStatic('box', BUCKET.x + BUCKET.w / 2, BUCKET.y + BUCKET.h - BUCKET.wall / 2, { w: BUCKET.w, h: BUCKET.wall }, 0, '#f2c94c'));
  return statics;
}

/** A seesaw plank balanced on a peg: dynamic, so it tips when parts land on it. */
function buildSeesaw() {
  const fulcrum = peg(640, 585, 14);
  // The plank rests exactly on the peg's top (peg top 571, plank bottom 571).
  const plank = makeBox(640, 564, 280, 14, 0, MATERIALS.wood);
  plank.color = '#e8a04c';
  plank.dark = '#a86f24';
  return { fulcrum, plank };
}

export function createWorld(random) {
  const world = {
    random,
    statics: [],
    bodies: [],
    particles: [],
    rings: [],
    score: 0,
    starsScored: 0,
    placed: 0,
    tool: 'ball',
    material: 'rubber',
    gravityName: 'earth',
    gravity: GRAVITY.earth,
    time: 0,
    steps: 0,
    paused: false,
    shake: 0,
    flash: 0,
    message: 'Build something — then drop a star in the golden bucket!',
    messageUntil: 0,
    grab: null,
    over: false,
  };

  world.reset = function reset() {
    world.statics = buildScenery();
    world.bodies = [];
    world.particles = [];
    world.rings = [];
    world.score = 0;
    world.starsScored = 0;
    world.placed = 0;
    world.time = 0;
    world.steps = 0;
    world.paused = false;
    world.shake = 0;
    world.flash = 0;
    world.grab = null;
    world.over = false;
    const seesaw = buildSeesaw();
    world.statics.push(seesaw.fulcrum);
    world.bodies.push(seesaw.plank);
    world.say('Build something — then drop a star in the golden bucket!');
  };

  world.say = function say(text, seconds = 4) {
    world.message = text;
    world.messageUntil = world.time + seconds;
  };

  world.allBodies = function allBodies() {
    return world.statics.concat(world.bodies);
  };

  /** The topmost dynamic body whose shape holds (x, y), or null. */
  world.bodyAt = function bodyAt(x, y) {
    for (let i = world.bodies.length - 1; i >= 0; i -= 1) {
      const body = world.bodies[i];
      if (body.dead) continue;
      if (body.kind === 'circle') {
        const dx = x - body.x;
        const dy = y - body.y;
        if (dx * dx + dy * dy <= body.r * body.r) return body;
      } else {
        const c = Math.cos(-body.angle);
        const s = Math.sin(-body.angle);
        const lx = (x - body.x) * c - (y - body.y) * s;
        const ly = (x - body.x) * s + (y - body.y) * c;
        if (Math.abs(lx) <= body.w / 2 && Math.abs(ly) <= body.h / 2) return body;
      }
    }
    return null;
  };

  world.spawn = function spawn(tool, x, y, opts = {}) {
    if (world.bodies.length >= MAX_BODIES) {
      world.say('Too many parts — erase some first!');
      return null;
    }
    const material = MATERIALS[world.material];
    let body = null;
    if (tool === 'ball') body = makeCircle(x, y, SPAWN.ball.r, material);
    else if (tool === 'box') body = makeBox(x, y, SPAWN.box.w, SPAWN.box.h, opts.angle ?? (world.random() - 0.5) * 0.4, material);
    else if (tool === 'plank') body = makeBox(x, y, SPAWN.plank.w, SPAWN.plank.h, opts.angle ?? (world.random() - 0.5) * 0.3, material);
    else if (tool === 'star') {
      body = makeCircle(x, y, SPAWN.star.r, { restitution: 0.55, friction: 0.4, density: 0.9, color: '#ffd166', dark: '#b8912a' });
      body.star = true;
    }
    if (body) {
      body.vx = opts.vx ?? range(world.random, -30, 30);
      world.bodies.push(body);
      world.placed += 1;
    }
    return body;
  };

  world.detonate = function detonate(x, y) {
    explode(world.allBodies(), x, y, 260, 950);
    world.rings.push({ x, y, r: 12, life: 0.45, maxLife: 0.45 });
    world.shake = 14;
    world.flash = 0.35;
    world.say('Boom! Everything flies.');
    return EVENT_BOMB;
  };

  world.togglePin = function togglePin(body) {
    if (body.pinned) {
      body.pinned = false;
      body.invMass = body.savedInvMass;
      body.invInertia = body.savedInvInertia;
      world.say('Unpinned — it can move again.');
    } else {
      body.savedInvMass = body.invMass;
      body.savedInvInertia = body.invInertia;
      body.invMass = 0;
      body.invInertia = 0;
      body.vx = 0;
      body.vy = 0;
      body.angVel = 0;
      body.pinned = true;
      world.say('Pinned in place — build on it!');
    }
  };

  world.cycleGravity = function cycleGravity() {
    const index = GRAVITY_ORDER.indexOf(world.gravityName);
    world.gravityName = GRAVITY_ORDER[(index + 1) % GRAVITY_ORDER.length];
    world.gravity = GRAVITY[world.gravityName];
    world.say(`Gravity: ${GRAVITY_LABEL[world.gravityName]} — everything ${world.gravityName === 'flip' ? 'falls up!' : world.gravityName === 'zero' ? 'floats!' : 'feels different.'}`);
  };

  world.cycleMaterial = function cycleMaterial() {
    const index = MATERIAL_ORDER.indexOf(world.material);
    world.material = MATERIAL_ORDER[(index + 1) % MATERIAL_ORDER.length];
    world.say(`Material: ${world.material}.`);
  };

  world.setTool = function setTool(tool) {
    if (TOOLS.includes(tool)) {
      world.tool = tool;
      world.grab = null;
    }
  };

  world.pointerDown = function pointerDown(x, y) {
    if (world.tool === 'bomb') return world.detonate(x, y);
    if (world.tool === 'erase') {
      const body = world.bodyAt(x, y);
      if (body) {
        body.dead = true;
        world.say('Erased.');
      }
      return 0;
    }
    if (world.tool === 'pin') {
      const body = world.bodyAt(x, y);
      if (body) world.togglePin(body);
      return 0;
    }
    if (world.tool === 'grab') {
      const body = world.bodyAt(x, y);
      if (body) {
        body.sleeping = false;
        body.sleepTimer = 0;
        world.grab = { body, x, y };
      }
      return 0;
    }
    return world.spawn(world.tool, x, y) ? 0 : 0;
  };

  world.pointerMove = function pointerMove(x, y) {
    if (world.grab) {
      world.grab.x = x;
      world.grab.y = y;
    }
  };

  world.pointerUp = function pointerUp() {
    world.grab = null;
  };

  /** Burst of confetti at (x, y). */
  world.confetti = function confetti(x, y, count = 26) {
    for (let i = 0; i < count; i += 1) {
      world.particles.push({
        x, y,
        vx: range(world.random, -260, 260),
        vy: range(world.random, -420, -60),
        life: range(world.random, 0.7, 1.4),
        maxLife: 1.4,
        color: pick(world.random, CONFETTI_COLORS),
        size: range(world.random, 4, 8),
        rot: range(world.random, 0, Math.PI),
        vr: range(world.random, -8, 8),
      });
    }
    if (world.particles.length > 320) world.particles.splice(0, world.particles.length - 320);
  };

  /** A star inside the bucket scores: points, confetti, and it vanishes. */
  world.checkBucket = function checkBucket() {
    const inner = {
      x0: BUCKET.x + BUCKET.wall + 4,
      x1: BUCKET.x + BUCKET.w - BUCKET.wall - 4,
      y0: BUCKET.y + 4,
      y1: BUCKET.y + BUCKET.h - BUCKET.wall,
    };
    let events = 0;
    for (const body of world.bodies) {
      if (body.dead || !body.star || body.scored) continue;
      if (body.x > inner.x0 && body.x < inner.x1 && body.y > inner.y0 && body.y < inner.y1) {
        body.scored = true;
        body.dead = true;
        world.score += STAR_POINTS;
        world.starsScored += 1;
        world.confetti(body.x, body.y - 10, 30);
        world.say(`Star in the bucket! +${STAR_POINTS} — ${world.starsScored} so far.`, 3);
        events |= EVENT_SCORED;
      }
    }
    return events;
  };

  world.step = function step(dt = STEP) {
    if (world.paused) return 0;
    world.time += dt;
    world.steps += 1;
    // The grab spring: drag the held body toward the pointer.
    if (world.grab) {
      const { body, x, y } = world.grab;
      if (body.dead) world.grab = null;
      else {
        const dx = x - body.x;
        const dy = y - body.y;
        body.vx = Math.max(-900, Math.min(900, dx * 14));
        body.vy = Math.max(-900, Math.min(900, dy * 14));
        body.angVel *= 0.9;
      }
    }
    stepPhysics(world.allBodies(), world.gravity, dt);
    world.bodies = world.bodies.filter((body) => !body.dead);
    let events = world.checkBucket();
    // Particles fall and fade; rings expand and fade; shake and flash decay.
    for (const p of world.particles) {
      p.vy += 500 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      p.life -= dt;
    }
    world.particles = world.particles.filter((p) => p.life > 0 && p.y < FIELD.height + 20);
    for (const ring of world.rings) {
      ring.r += 900 * dt;
      ring.life -= dt;
    }
    world.rings = world.rings.filter((ring) => ring.life > 0);
    world.shake = Math.max(0, world.shake - 40 * dt);
    world.flash = Math.max(0, world.flash - dt);
    return events;
  };

  world.reset();
  return world;
}

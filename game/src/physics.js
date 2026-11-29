// A small original 2D rigid-body engine: circles and rotated boxes, gravity,
// impulses with restitution and friction, and a few solver iterations so
// stacks settle instead of jittering. No library, no network.
import { FIELD, STEP } from './config.js';

let nextId = 1;

/** Make a dynamic circle body. `material` carries restitution/friction/density. */
export function makeCircle(x, y, r, material, opts = {}) {
  const density = material.density;
  const mass = density * Math.PI * r * r * 0.001;
  return {
    id: nextId++,
    kind: 'circle',
    x, y, vx: 0, vy: 0, angle: 0, angVel: 0,
    r, w: 0, h: 0,
    mass, invMass: 1 / mass,
    inertia: 0.5 * mass * r * r, invInertia: 1 / (0.5 * mass * r * r),
    restitution: material.restitution, friction: material.friction,
    color: material.color, dark: material.dark,
    static: false, pinned: false, dead: false,
    sleeping: false, sleepTimer: 0,
    ...opts,
  };
}

/** Make a dynamic box body (planks are thin boxes). */
export function makeBox(x, y, w, h, angle, material, opts = {}) {
  const density = material.density;
  const mass = density * w * h * 0.001;
  const inertia = (mass * (w * w + h * h)) / 12;
  return {
    id: nextId++,
    kind: 'box',
    x, y, vx: 0, vy: 0, angle, angVel: 0,
    r: 0, w, h,
    mass, invMass: 1 / mass,
    inertia, invInertia: 1 / inertia,
    restitution: material.restitution, friction: material.friction,
    color: material.color, dark: material.dark,
    static: false, pinned: false, dead: false,
    sleeping: false, sleepTimer: 0,
    ...opts,
  };
}

/** Make an immovable body: ground, walls, ramps, pegs, the bucket. */
export function makeStatic(kind, x, y, size, angle = 0, color = '#3a435c') {
  const body = kind === 'circle'
    ? makeCircle(x, y, size.r, { restitution: 0.4, friction: 0.6, density: 1, color, dark: color })
    : makeBox(x, y, size.w, size.h, angle, { restitution: 0.4, friction: 0.6, density: 1, color, dark: color });
  body.invMass = 0;
  body.invInertia = 0;
  body.mass = Infinity;
  body.inertia = Infinity;
  body.static = true;
  return body;
}

/** The four corners of a box body, in world space. */
export function boxCorners(body) {
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  const hw = body.w / 2;
  const hh = body.h / 2;
  const pts = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]];
  return pts.map(([px, py]) => ({ x: body.x + px * c - py * s, y: body.y + px * s + py * c }));
}

/** Closest point on a box body to (px, py), in world space. */
function closestPointOnBox(body, px, py) {
  const c = Math.cos(-body.angle);
  const s = Math.sin(-body.angle);
  const dx = px - body.x;
  const dy = py - body.y;
  const lx = dx * c - dy * s;
  const ly = dx * s + dy * c;
  const cx = Math.max(-body.w / 2, Math.min(body.w / 2, lx));
  const cy = Math.max(-body.h / 2, Math.min(body.h / 2, ly));
  const wc = Math.cos(body.angle);
  const ws = Math.sin(body.angle);
  return { x: body.x + cx * wc - cy * ws, y: body.y + cx * ws + cy * wc, inside: lx === cx && ly === cy };
}

/** Project a box's corners on an axis; returns [min, max]. */
function projectBox(body, ax, ay) {
  let min = Infinity;
  let max = -Infinity;
  for (const p of boxCorners(body)) {
    const d = p.x * ax + p.y * ay;
    if (d < min) min = d;
    if (d > max) max = d;
  }
  return [min, max];
}

/** Apply an impulse at a world point, including its torque. */
function applyImpulse(body, ix, iy, px, py, invMass, invInertia) {
  if (invMass === 0) return;
  body.vx += ix * invMass;
  body.vy += iy * invMass;
  const rx = px - body.x;
  const ry = py - body.y;
  body.angVel += invInertia * (rx * iy - ry * ix);
}

/**
 * Resolve one contact: push the bodies apart and bounce them, with friction.
 * `nx, ny` is the unit normal from A to B, `depth` the overlap, `px, py` the
 * contact point. Returns true when the pair was touching.
 */
function solveContact(a, b, nx, ny, depth, px, py) {
  if (depth <= 0) return false;
  // A sleeping body is treated as immovable until something wakes it.
  const aInvMass = a.sleeping ? 0 : a.invMass;
  const bInvMass = b.sleeping ? 0 : b.invMass;
  const aInvInertia = a.sleeping ? 0 : a.invInertia;
  const bInvInertia = b.sleeping ? 0 : b.invInertia;
  const totalInv = aInvMass + bInvMass;
  if (totalInv === 0) return false;
  // Positional correction: split the overlap by inverse mass, with a little slop.
  const slop = 0.5;
  const correction = Math.max(depth - slop, 0) / totalInv;
  const percent = 0.8;
  a.x -= nx * correction * percent * aInvMass;
  a.y -= ny * correction * percent * aInvMass;
  b.x += nx * correction * percent * bInvMass;
  b.y += ny * correction * percent * bInvMass;
  // Relative velocity at the contact point.
  const rax = px - a.x;
  const ray = py - a.y;
  const rbx = px - b.x;
  const rby = py - b.y;
  const avx = a.vx - a.angVel * ray;
  const avy = a.vy + a.angVel * rax;
  const bvx = b.vx - b.angVel * rby;
  const bvy = b.vy + b.angVel * rbx;
  const rvx = bvx - avx;
  const rvy = bvy - avy;
  const vn = rvx * nx + rvy * ny;
  if (vn >= 0) return true;
  const restitution = Math.min(a.restitution, b.restitution);
  const rnA = rax * ny - ray * nx;
  const rnB = rbx * ny - rby * nx;
  const kn = totalInv + aInvInertia * rnA * rnA + bInvInertia * rnB * rnB;
  let jn = (-(1 + restitution) * vn) / kn;
  // Restitution only for a real impact; resting contacts stay calm.
  if (vn > -60) jn = -vn / kn;
  const jnx = jn * nx;
  const jny = jn * ny;
  applyImpulse(a, -jnx, -jny, px, py, aInvMass, aInvInertia);
  applyImpulse(b, jnx, jny, px, py, bInvMass, bInvInertia);
  // Friction along the tangent, capped by the normal impulse.
  const tx = -ny;
  const ty = nx;
  const vt = rvx * tx + rvy * ty;
  const rtA = rax * ty - ray * tx;
  const rtB = rbx * ty - rby * tx;
  const kt = totalInv + aInvInertia * rtA * rtA + bInvInertia * rtB * rtB;
  let jt = -vt / kt;
  const mu = Math.sqrt(a.friction * b.friction);
  const maxFriction = Math.abs(jn) * mu;
  jt = Math.max(-maxFriction, Math.min(maxFriction, jt));
  applyImpulse(a, -jt * tx, -jt * ty, px, py, aInvMass, aInvInertia);
  applyImpulse(b, jt * tx, jt * ty, px, py, bInvMass, bInvInertia);
  return true;
}

function collideCircleCircle(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const distSq = dx * dx + dy * dy;
  const radius = a.r + b.r;
  if (distSq >= radius * radius || distSq === 0) return false;
  const dist = Math.sqrt(distSq);
  const nx = dx / dist;
  const ny = dy / dist;
  return solveContact(a, b, nx, ny, radius - dist, a.x + nx * a.r, a.y + ny * a.r);
}

function collideCircleBox(circle, box) {
  const closest = closestPointOnBox(box, circle.x, circle.y);
  let dx = circle.x - closest.x;
  let dy = circle.y - closest.y;
  const distSq = dx * dx + dy * dy;
  if (distSq >= circle.r * circle.r) return false;
  let nx;
  let ny;
  let depth;
  let px;
  let py;
  if (distSq > 0.0001) {
    const dist = Math.sqrt(distSq);
    nx = dx / dist;
    ny = dy / dist;
    depth = circle.r - dist;
    px = closest.x;
    py = closest.y;
  } else {
    // Centre inside the box: push out along the smallest penetration axis.
    const c = Math.cos(-box.angle);
    const s = Math.sin(-box.angle);
    const lx = (circle.x - box.x) * c - (circle.y - box.y) * s;
    const ly = (circle.x - box.x) * s + (circle.y - box.y) * c;
    const ox = box.w / 2 - Math.abs(lx);
    const oy = box.h / 2 - Math.abs(ly);
    if (ox < oy) {
      nx = Math.sign(lx) * Math.cos(box.angle);
      ny = Math.sign(lx) * Math.sin(box.angle);
      depth = circle.r + ox;
    } else {
      nx = -Math.sign(ly) * Math.sin(box.angle);
      ny = Math.sign(ly) * Math.cos(box.angle);
      depth = circle.r + oy;
    }
    px = circle.x;
    py = circle.y;
  }
  // Normal must point from the box to the circle.
  return solveContact(box, circle, nx, ny, depth, px, py);
}

function collideBoxBox(a, b) {
  const axes = [];
  for (const body of [a, b]) {
    const c = Math.cos(body.angle);
    const s = Math.sin(body.angle);
    axes.push([c, s]);
    axes.push([-s, c]);
  }
  let minOverlap = Infinity;
  let bestAxis = null;
  for (const [ax, ay] of axes) {
    const [minA, maxA] = projectBox(a, ax, ay);
    const [minB, maxB] = projectBox(b, ax, ay);
    const overlap = Math.min(maxA, maxB) - Math.max(minA, minB);
    if (overlap <= 0) return false;
    if (overlap < minOverlap) {
      minOverlap = overlap;
      bestAxis = [ax, ay];
    }
  }
  let [nx, ny] = bestAxis;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (dx * nx + dy * ny < 0) {
    nx = -nx;
    ny = -ny;
  }
  // Contact points: the corners of each box sunk deepest into the other, up
  // to two of them. One corner alone would tip a resting box over — a face
  // needs two contacts to sit still, so a stack of boxes stays a stack.
  // A corner only counts when it is really inside the other box: it must
  // sink in along the normal AND lie within the other box's face along the
  // tangent, or a far corner of a long floor would push at a huge lever arm.
  const tx = -ny;
  const ty = nx;
  function halfExtentAlong(body, ax, ay) {
    const c = Math.cos(-body.angle);
    const s = Math.sin(-body.angle);
    const lx = ax * c - ay * s;
    const ly = ax * s + ay * c;
    return (body.w * Math.abs(lx) + body.h * Math.abs(ly)) / 2;
  }
  const contacts = [];
  const [minA, maxA] = projectBox(a, nx, ny);
  for (const p of boxCorners(b)) {
    const depth = maxA - (p.x * nx + p.y * ny);
    const along = (p.x - a.x) * tx + (p.y - a.y) * ty;
    if (depth > 0 && Math.abs(along) <= halfExtentAlong(a, tx, ty) + 2) {
      contacts.push({ x: p.x, y: p.y, depth });
    }
  }
  const [minB] = projectBox(b, nx, ny);
  for (const p of boxCorners(a)) {
    const depth = p.x * nx + p.y * ny - minB;
    const along = (p.x - b.x) * tx + (p.y - b.y) * ty;
    if (depth > 0 && Math.abs(along) <= halfExtentAlong(b, tx, ty) + 2) {
      contacts.push({ x: p.x, y: p.y, depth });
    }
  }
  contacts.sort((p, q) => q.depth - p.depth);
  const chosen = [];
  for (const c of contacts) {
    if (chosen.length >= 2) break;
    if (chosen.some((o) => Math.hypot(o.x - c.x, o.y - c.y) < 4)) continue;
    chosen.push(c);
  }
  let hit = false;
  for (const c of chosen) {
    hit = solveContact(a, b, nx, ny, Math.min(c.depth, minOverlap + 2), c.x, c.y) || hit;
  }
  return hit;
}

/** Find and solve every touching pair once. */
function collidePair(a, b) {
  if (a.dead || b.dead || (a.static && b.static)) return;
  if (a.sleeping && b.sleeping) return;
  // Cheap broad phase: two bodies further apart than their bounding circles
  // cannot touch, so the SAT work below is skipped for most pairs.
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const reachA = a.kind === 'circle' ? a.r : Math.hypot(a.w, a.h) / 2;
  const reachB = b.kind === 'circle' ? b.r : Math.hypot(b.w, b.h) / 2;
  if (dx * dx + dy * dy > (reachA + reachB) * (reachA + reachB)) return;
  // A fast body wakes a sleeping one it hits; a slow touch does not.
  if (a.sleeping || b.sleeping) {
    const mover = a.sleeping ? b : a;
    const sleeper = a.sleeping ? a : b;
    const speedSq = mover.vx * mover.vx + mover.vy * mover.vy;
    if (speedSq > 80 * 80) {
      sleeper.sleeping = false;
      sleeper.sleepTimer = 0;
    }
  }
  if (a.kind === 'circle' && b.kind === 'circle') return collideCircleCircle(a, b);
  if (a.kind === 'circle' && b.kind === 'box') return collideCircleBox(a, b);
  if (a.kind === 'box' && b.kind === 'circle') return collideCircleBox(b, a);
  return collideBoxBox(a, b);
}

/**
 * Advance all bodies one fixed step: gravity, velocity, position, then the
 * solver runs several passes so stacks and piles settle.
 */
export function stepPhysics(bodies, gravity, dt = STEP) {
  const sub = 2;
  const h = dt / sub;
  for (let s = 0; s < sub; s += 1) {
    for (const body of bodies) {
      if (body.dead || body.static || body.pinned || body.sleeping) continue;
      body.vy += gravity * h;
      // Gentle air drag, so thrown parts slow down instead of sliding forever.
      body.vx *= 0.999;
      body.vy *= 0.9995;
      body.angVel *= 0.995;
      body.x += body.vx * h;
      body.y += body.vy * h;
      body.angle += body.angVel * h;
      // Keep parts inside the field: the walls are bodies too, this is a net.
      if (body.y > FIELD.height + 200 || body.y < -400 || body.x < -400 || body.x > FIELD.width + 400) {
        body.dead = true;
      }
    }
    // Several solver passes so stacks and piles settle: a tall stack is a
    // chain of contacts, and one pass leaves the top boxes still sinking.
    // With a very full sandbox the pile is low and wide, so fewer passes
    // keep the frame rate up without losing stability.
    const iterations = bodies.length > 80 ? 6 : 12;
    for (let iter = 0; iter < iterations; iter += 1) {
      for (let i = 0; i < bodies.length; i += 1) {
        for (let j = i + 1; j < bodies.length; j += 1) {
          collidePair(bodies[i], bodies[j]);
        }
      }
    }
    // Let nearly still bodies rest: zero out tiny motion so piles sleep.
    for (const body of bodies) {
      if (body.dead || body.static || body.pinned || body.sleeping) continue;
      const speedSq = body.vx * body.vx + body.vy * body.vy;
      if (speedSq < 4 && Math.abs(body.angVel) < 0.02) {
        body.vx *= 0.9;
        body.vy *= 0.9;
        body.angVel *= 0.9;
      }
    }
    // Sleep: a body that has sat almost still for half a second freezes, so
    // a tall stack stops accumulating solver error and stands indefinitely.
    // A hit, a grab or a blast wakes it again (see collidePair, explode).
    for (const body of bodies) {
      if (body.dead || body.static || body.pinned || body.sleeping) continue;
      const speedSq = body.vx * body.vx + body.vy * body.vy;
      if (speedSq < 9 && Math.abs(body.angVel) < 0.05) {
        body.sleepTimer += 1;
        if (body.sleepTimer > 30) {
          body.sleeping = true;
          body.vx = 0;
          body.vy = 0;
          body.angVel = 0;
        }
      } else {
        body.sleepTimer = 0;
      }
    }
  }
}

/** A radial blast: push every dynamic body away from (x, y). */
export function explode(bodies, x, y, radius, power) {
  for (const body of bodies) {
    if (body.dead || body.static || body.pinned) continue;
    body.sleeping = false;
    body.sleepTimer = 0;
    const dx = body.x - x;
    const dy = body.y - y;
    const dist = Math.sqrt(dx * dx + dy * dy) || 1;
    if (dist > radius) continue;
    const falloff = 1 - dist / radius;
    const force = power * falloff;
    body.vx += (dx / dist) * force;
    body.vy += (dy / dist) * force - force * 0.35;
    body.angVel += (Math.random() - 0.5) * 6 * falloff;
    body.sleeping = false;
  }
}

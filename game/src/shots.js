// The screenshot scenes behind ?shot=start|play|end. Each one builds a real
// sandbox with the same tools the player has — a tower of boxes, balls on the
// ramps, stars dropping toward the bucket — then plays the real physics
// forward for a fixed number of steps, so the frame is what a short game
// really looks like and the same seed always gives the same frame.
import { FIELD, STEP } from './config.js';
import { SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 4;
const PLAY_SECONDS = 5.5;
const END_SECONDS = 16;

/** A tower of boxes with a plank cap, a small tower, and balls on the shelf.
 *  The towers are built dead straight (no angle jitter, no sideways shove),
 *  so they stand until the scene blows them up. They stand on clear ground:
 *  the main tower at 480 sits between the left ramp's end and the seesaw,
 *  and the small tower at 90 stays clear of the ramp. */
function buildShowcase(world, towerX = 480) {
  world.material = 'wood';
  // Main tower, four boxes high with a plank on top.
  for (let level = 0; level < 4; level += 1) {
    world.spawn('box', towerX, FIELD.groundY - 26 - level * 52, { angle: 0, vx: 0 });
  }
  world.spawn('plank', towerX, FIELD.groundY - 26 - 3 * 52 - 34, { angle: 0, vx: 0 });
  // A smaller tower on the far left, topped with a ball resting exactly on it.
  for (let level = 0; level < 3; level += 1) {
    world.spawn('box', 90, FIELD.groundY - 26 - level * 52, { angle: 0, vx: 0 });
  }
  world.spawn('ball', 90, FIELD.groundY - 26 - 2 * 52 - 48, { vx: 0 });
  // Balls waiting on the shelf, and one high ball that drops onto the seesaw.
  world.spawn('ball', 150, 250, { vx: 0 });
  world.spawn('ball', 200, 240, { vx: 0 });
  world.spawn('ball', 700, 200, { vx: 0 });
  world.material = 'rubber';
}

function stepFor(world, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) world.step(STEP);
}

/** Set `world` to the named scene and return the screen to draw over it. */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'end') {
    buildShowcase(world);
    stepFor(world, START_SECONDS);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'play') {
    buildShowcase(world);
    stepFor(world, 3);
    // Blow the main tower's base out, and drop two stars over the bucket:
    // the frame catches the collapse mid-flight and the stars about to score.
    world.detonate(480, FIELD.groundY - 40);
    world.spawn('star', 1100, 160);
    world.spawn('star', 1150, 140);
    world.spawn('ball', 500, 150);
    stepFor(world, 1.3);
    return { screen: SCREEN_PLAY, best: world.score };
  }
  // End: the same collapse, played out until the pile settles and stars score.
  // The tower stands centre-left here, so the blast never blocks the bucket.
  buildShowcase(world, 560);
  stepFor(world, 1.5);
  world.detonate(560, FIELD.groundY - 40);
  world.spawn('star', 1125, 150);
  stepFor(world, 2);
  world.spawn('star', 1100, 140);
  stepFor(world, 2);
  world.spawn('star', 1150, 150);
  stepFor(world, END_SECONDS - 5.5);
  return { screen: SCREEN_PLAY, best: world.score };
}

// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between three screens:
// title, play and paused. On the title screen the sandbox plays itself a
// little, dropping a part now and then, so the backdrop is alive.
//
// ?seed=N fixes the random pattern. ?shot=start|play|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, FIELD, MATERIALS, STEP, TOOLS } from './config.js';
import { createRandom, pick } from './random.js';
import { createWorld } from './world.js';
import { ACTION_CLEAR, ACTION_GRAVITY, ACTION_MATERIAL, ACTION_PAUSE, ACTION_RESET, createInput } from './input.js';
import { createRenderer, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;
/** A part drops onto the title screen this often, as an attract mode. */
const ATTRACT_EVERY = 0.9;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, renderer.toField);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let attractIn = 1.2;

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    screen = SCREEN_PLAY;
    announce('Playing. Drop a star in the golden bucket to score.');
  }

  function clearParts() {
    for (const body of world.bodies) body.dead = true;
    world.bodies = world.bodies.filter((body) => !body.dead);
    world.say('Cleared — a fresh sandbox.');
  }

  function handleActions() {
    const actions = input.takeActions();
    const tool = input.takeTool();
    const toolbar = input.takeToolbar();
    const pointerDown = input.takePointerDown();
    if (tool) world.setTool(tool);
    if (toolbar === 'material') world.cycleMaterial();
    else if (toolbar === 'gravity') world.cycleGravity();
    else if (toolbar === 'pause') {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    } else if (toolbar === 'reset') {
      world.reset();
      screen = SCREEN_PLAY;
    } else if (toolbar && TOOLS.includes(toolbar)) {
      world.setTool(toolbar);
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_TITLE || screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      } else if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      }
    }
    if (actions & ACTION_GRAVITY) world.cycleGravity();
    if (actions & ACTION_MATERIAL) world.cycleMaterial();
    if (actions & ACTION_RESET) {
      world.reset();
      screen = SCREEN_PLAY;
    }
    if (actions & ACTION_CLEAR) clearParts();
    if (pointerDown) {
      if (screen === SCREEN_TITLE) {
        startGame();
        return;
      }
      if (screen === SCREEN_PLAY) world.pointerDown(pointerDown.x, pointerDown.y);
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      // Attract mode: a part drops in now and then, so the title is alive.
      attractIn -= STEP;
      if (attractIn <= 0) {
        attractIn = ATTRACT_EVERY;
        const tool = pick(world.random, ['ball', 'box', 'plank']);
        const material = pick(world.random, Object.keys(MATERIALS));
        const saved = world.material;
        world.material = material;
        world.spawn(tool, 120 + world.random() * (FIELD.width - 240), 80 + world.random() * 60);
        world.material = saved;
      }
      world.step(STEP);
      return;
    }
    world.step(STEP);
    if (world.score > best) {
      best = world.score;
      saveBest(best);
    }
    // Exposed for automated smoke tests (playwright reads it back).
    window.__tumbleworksScore = world.score;
    window.__tumbleworksBodies = world.bodies.length;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (input.pointer.down && screen === SCREEN_PLAY) {
      world.pointerMove(input.pointer.x, input.pointer.y);
    }
    if (!input.pointer.down && world.grab) world.pointerUp();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting parts fall unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Tumbleworks. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();

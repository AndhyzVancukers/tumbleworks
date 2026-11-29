// Mouse and keyboard: pointer position in field coordinates, tool keys,
// gravity and material cycling, pause, reset and clear.
import { TOOL_KEY, TOOLS } from './config.js';
import { toolbarAction } from './render.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESET = 4;
export const ACTION_CLEAR = 8;
export const ACTION_GRAVITY = 16;
export const ACTION_MATERIAL = 32;

export function createInput(canvas, toField) {
  const input = {
    pointer: { x: 0, y: 0, down: false },
    actions: 0,
    tool: null,
    toolbar: null,
    pointerDownAt: null,
  };

  function fieldOf(event) {
    return toField(event.clientX, event.clientY);
  }

  canvas.addEventListener('pointerdown', (event) => {
    const point = fieldOf(event);
    input.pointer.x = point.x;
    input.pointer.y = point.y;
    input.pointer.down = true;
    input.pointerDownAt = point;
    const hit = toolbarAction(point.x, point.y);
    if (hit) {
      input.toolbar = hit;
      return;
    }
    input.toolbar = null;
  });

  canvas.addEventListener('pointermove', (event) => {
    const point = fieldOf(event);
    input.pointer.x = point.x;
    input.pointer.y = point.y;
  });

  function release(event) {
    input.pointer.down = false;
    if (event) {
      const point = fieldOf(event);
      input.pointer.x = point.x;
      input.pointer.y = point.y;
    }
  }
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('pointerleave', release);

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    if (event.code === 'Space') {
      event.preventDefault();
      input.actions |= ACTION_PAUSE;
    } else if (event.key === 'r' || event.key === 'R') {
      input.actions |= ACTION_RESET;
    } else if (event.key === 'c' || event.key === 'C') {
      input.actions |= ACTION_CLEAR;
    } else if (event.key === 'g' || event.key === 'G') {
      input.actions |= ACTION_GRAVITY;
    } else if (event.key === 'm' || event.key === 'M') {
      input.actions |= ACTION_MATERIAL;
    } else {
      for (const tool of TOOLS) {
        if (event.key === TOOL_KEY[tool]) input.tool = tool;
      }
    }
  });

  /** Actions pressed since the last read; clears them. */
  input.takeActions = function takeActions() {
    const actions = input.actions;
    input.actions = 0;
    return actions;
  };

  /** The tool key pressed since the last read, if any. */
  input.takeTool = function takeTool() {
    const tool = input.tool;
    input.tool = null;
    return tool;
  };

  /** The toolbar button clicked since the last read, if any. */
  input.takeToolbar = function takeToolbar() {
    const hit = input.toolbar;
    input.toolbar = null;
    return hit;
  };

  /** The pointer-down point since the last read, if any. */
  input.takePointerDown = function takePointerDown() {
    const point = input.pointerDownAt;
    input.pointerDownAt = null;
    return point;
  };

  return input;
}

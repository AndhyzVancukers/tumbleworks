// Everything the player sees: the sky, the scenery, the tumbling parts, the
// toolbar and the score. The playfield is 1280x720 logical pixels, scaled to
// fit the window, so the game looks the same on any screen.
import { BUCKET, FIELD, FONT, GRAVITY_LABEL, MATERIAL_ORDER, PALETTE, TOOL_KEY, TOOL_LABEL, TOOLS } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';

/** Toolbar geometry: one row of buttons across the top of the field. */
export const TOOLBAR = { y: 10, h: 48 };
const BUTTON_W = 80;
const BUTTON_GAP = 6;
const BUTTON_X0 = 16;

export function toolbarButtons() {
  const buttons = TOOLS.map((tool, i) => ({
    id: tool,
    x: BUTTON_X0 + i * (BUTTON_W + BUTTON_GAP),
    y: TOOLBAR.y,
    w: BUTTON_W,
    h: TOOLBAR.h,
    label: TOOL_LABEL[tool],
    key: TOOL_KEY[tool],
  }));
  let x = BUTTON_X0 + TOOLS.length * (BUTTON_W + BUTTON_GAP) + 8;
  buttons.push({ id: 'material', x, y: TOOLBAR.y, w: 110, h: TOOLBAR.h, label: 'Material', key: 'M' });
  x += 110 + BUTTON_GAP;
  buttons.push({ id: 'gravity', x, y: TOOLBAR.y, w: 110, h: TOOLBAR.h, label: 'Gravity', key: 'G' });
  x += 110 + BUTTON_GAP;
  buttons.push({ id: 'pause', x, y: TOOLBAR.y, w: 70, h: TOOLBAR.h, label: 'Pause', key: 'Space' });
  x += 70 + BUTTON_GAP;
  buttons.push({ id: 'reset', x, y: TOOLBAR.y, w: 70, h: TOOLBAR.h, label: 'Reset', key: 'R' });
  return buttons;
}

/** Which toolbar button (if any) holds logical point (x, y). */
export function toolbarAction(x, y) {
  if (y < TOOLBAR.y || y > TOOLBAR.y + TOOLBAR.h) return null;
  for (const button of toolbarButtons()) {
    if (x >= button.x && x <= button.x + button.w) return button.id;
  }
  return null;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function starPath(ctx, x, y, r, points = 5) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i += 1) {
    const radius = i % 2 === 0 ? r : r * 0.45;
    const angle = (i * Math.PI) / points - Math.PI / 2;
    const px = x + Math.cos(angle) * radius;
    const py = y + Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
    canvas.style.width = `${window.innerWidth}px`;
    canvas.style.height = `${window.innerHeight}px`;
  }
  resize();
  window.addEventListener('resize', resize);

  /** Scale and offset that fit the 1280x720 field into the window. */
  function viewTransform() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
    const ox = (canvas.width - FIELD.width * scale) / 2;
    const oy = (canvas.height - FIELD.height * scale) / 2;
    return { scale: scale / dpr, ox: ox / dpr, oy: oy / dpr, dpr };
  }

  /** Window (CSS) pixels to field coordinates. */
  function toField(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const { scale, ox, oy } = viewTransform();
    return {
      x: (clientX - rect.left - ox) / scale,
      y: (clientY - rect.top - oy) / scale,
    };
  }

  function drawSky() {
    const gradient = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    gradient.addColorStop(0, PALETTE.skyTop);
    gradient.addColorStop(1, PALETTE.skyBottom);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // Faint dots, like far-off lights, for depth.
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    for (let i = 0; i < 40; i += 1) {
      const x = (i * 373) % FIELD.width;
      const y = (i * 197) % 420;
      ctx.fillRect(x, y, 2, 2);
    }
  }

  function drawBody(body, grabbed) {
    ctx.save();
    ctx.translate(body.x, body.y);
    ctx.rotate(body.angle);
    if (body.kind === 'circle') {
      if (body.star) {
        starPath(ctx, 0, 0, body.r + 6);
        ctx.fillStyle = PALETTE.star;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#b8912a';
        ctx.stroke();
        ctx.fillStyle = '#fff3c4';
        starPath(ctx, 0, 0, body.r * 0.45);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, body.r, 0, Math.PI * 2);
        ctx.fillStyle = body.color;
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = body.dark;
        ctx.stroke();
        // A shiny spot and a spoke, so spin is visible.
        ctx.beginPath();
        ctx.arc(-body.r * 0.3, -body.r * 0.3, body.r * 0.25, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(body.r * 0.8, 0);
        ctx.lineWidth = 3;
        ctx.strokeStyle = body.dark;
        ctx.stroke();
      }
    } else {
      ctx.fillStyle = body.color;
      ctx.fillRect(-body.w / 2, -body.h / 2, body.w, body.h);
      ctx.lineWidth = 3;
      ctx.strokeStyle = body.dark;
      ctx.strokeRect(-body.w / 2, -body.h / 2, body.w, body.h);
      ctx.beginPath();
      ctx.moveTo(-body.w / 2 + 4, 0);
      ctx.lineTo(body.w / 2 - 4, 0);
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(0,0,0,0.25)';
      ctx.stroke();
    }
    ctx.restore();
    if (body.pinned) {
      ctx.beginPath();
      ctx.arc(body.x, body.y, 7, 0, Math.PI * 2);
      ctx.fillStyle = PALETTE.pin;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(body.x, body.y, 2.5, 0, Math.PI * 2);
      ctx.fillStyle = '#fff';
      ctx.fill();
    }
    if (grabbed) {
      ctx.beginPath();
      ctx.arc(body.x, body.y, (body.r || Math.max(body.w, body.h) / 2) + 8, 0, Math.PI * 2);
      ctx.lineWidth = 2;
      ctx.strokeStyle = PALETTE.accent;
      ctx.stroke();
    }
  }

  function drawToolbar(world, screen) {
    for (const button of toolbarButtons()) {
      const active = button.id === world.tool;
      const isToggle = button.id === 'material' || button.id === 'gravity';
      ctx.fillStyle = active ? PALETTE.toolbarActive : PALETTE.panel;
      roundRect(ctx, button.x, button.y, button.w, button.h, 10);
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = active ? '#8a6d1f' : PALETTE.panelEdge;
      ctx.stroke();
      ctx.fillStyle = active ? '#1a1a1a' : PALETTE.text;
      ctx.font = `700 15px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      let label = button.label;
      if (button.id === 'material') label = `Mat: ${world.material}`;
      if (button.id === 'gravity') label = GRAVITY_LABEL[world.gravityName];
      ctx.fillText(label, button.x + button.w / 2, button.y + (isToggle ? 17 : 20));
      ctx.font = `600 10px ${FONT}`;
      ctx.fillStyle = active ? '#4a3f10' : PALETTE.muted;
      const hint = isToggle || button.id === 'pause' || button.id === 'reset' ? button.key : `key ${button.key}`;
      ctx.fillText(hint, button.x + button.w / 2, button.y + button.h - 11);
    }
    // Score, top right.
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.accent;
    ctx.font = `800 26px ${FONT}`;
    ctx.fillText(`${world.score}`, FIELD.width - 16, 26);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 11px ${FONT}`;
    ctx.fillText(`SCORE  ·  ★ ${world.starsScored}  ·  ${world.bodies.length} parts`, FIELD.width - 16, 50);
    if (screen === SCREEN_PLAY && world.time < world.messageUntil) {
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(20,24,33,0.72)';
      roundRect(ctx, FIELD.width / 2 - 320, FIELD.height - 44, 640, 30, 15);
      ctx.fill();
      ctx.fillStyle = PALETTE.text;
      ctx.font = `600 15px ${FONT}`;
      ctx.fillText(world.message, FIELD.width / 2, FIELD.height - 28);
    }
  }

  function drawTitle(world, best) {
    ctx.fillStyle = 'rgba(10,12,18,0.45)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.accent;
    ctx.font = `800 84px ${FONT}`;
    ctx.fillText('TUMBLEWORKS', FIELD.width / 2, 250);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `600 24px ${FONT}`;
    ctx.fillText('A physics sandbox — build it, break it, score stars.', FIELD.width / 2, 300);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `500 17px ${FONT}`;
    ctx.fillText('Spawn balls, boxes and planks · pin parts to build · bombs blow it all up', FIELD.width / 2, 340);
    ctx.fillText('Drop a ★ star into the golden bucket to score 100 points', FIELD.width / 2, 368);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `700 22px ${FONT}`;
    ctx.fillText('Click or press Space to play', FIELD.width / 2, 440);
    if (best > 0) {
      ctx.fillStyle = PALETTE.accent;
      ctx.font = `600 18px ${FONT}`;
      ctx.fillText(`Best score: ${best}`, FIELD.width / 2, 480);
    }
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `500 14px ${FONT}`;
    ctx.fillText('1–8 tools · G gravity · M material · R reset · C clear', FIELD.width / 2, 530);
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(10,12,18,0.55)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 54px ${FONT}`;
    ctx.fillText('Paused', FIELD.width / 2, FIELD.height / 2 - 10);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `500 18px ${FONT}`;
    ctx.fillText('Space to resume · R to reset', FIELD.width / 2, FIELD.height / 2 + 34);
  }

  function draw(world, screen, best) {
    const { scale, ox, oy, dpr } = viewTransform();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, canvas.width / dpr, canvas.height / dpr);
    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(scale, scale);
    if (world.shake > 0.5) {
      ctx.translate((Math.random() - 0.5) * world.shake, (Math.random() - 0.5) * world.shake);
    }
    drawSky();
    // Static scenery.
    for (const body of world.statics) {
      if (body.kind === 'circle') {
        ctx.beginPath();
        ctx.arc(body.x, body.y, body.r, 0, Math.PI * 2);
        ctx.fillStyle = body.color;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#2b3245';
        ctx.stroke();
      } else {
        ctx.save();
        ctx.translate(body.x, body.y);
        ctx.rotate(body.angle);
        ctx.fillStyle = body.color;
        ctx.fillRect(-body.w / 2, -body.h / 2, body.w, body.h);
        if (body.y > FIELD.groundY) {
          ctx.fillStyle = PALETTE.groundTop;
          ctx.fillRect(-body.w / 2, -body.h / 2, body.w, 5);
        }
        ctx.restore();
      }
    }
    // Bucket label.
    ctx.textAlign = 'center';
    ctx.fillStyle = '#7a5c00';
    ctx.font = `800 13px ${FONT}`;
    ctx.fillText('★ BUCKET ★', BUCKET.x + BUCKET.w / 2, BUCKET.y + BUCKET.h - 22);
    // Dynamic parts.
    for (const body of world.bodies) {
      drawBody(body, world.grab !== null && world.grab.body === body);
    }
    // Blast rings.
    for (const ring of world.rings) {
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2);
      ctx.lineWidth = 5;
      ctx.strokeStyle = `rgba(255,209,102,${ring.life / ring.maxLife})`;
      ctx.stroke();
    }
    // Confetti.
    for (const p of world.particles) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    drawToolbar(world, screen);
    if (screen === SCREEN_TITLE) drawTitle(world, best);
    else if (screen === SCREEN_PAUSED) drawPaused();
    if (world.flash > 0) {
      ctx.fillStyle = `rgba(255,255,255,${world.flash * 0.6})`;
      ctx.fillRect(-20, -20, FIELD.width + 40, FIELD.height + 40);
    }
    ctx.restore();
  }

  return { draw, toField };
}

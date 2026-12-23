// Drawing only: world state in, pixels out. The whole Sunset Bay
// circuit (grass, bay, kerbs, asphalt, grandstand, trees) is painted
// once onto an off-screen canvas; each frame blits the camera's slice
// of it and draws the moving parts — karts, item boxes, oil, rockets,
// particles — then the HUD. The 1280x720 logical field is scaled to
// fit the window, centred, with the backdrop colour in the margin.
import { FIELD, FONT, FONT_DISPLAY, ITEM_KINDS, PALETTE, RACE, TRACK, WORLD } from './config.js';
import { PHASE_COUNTDOWN, PHASE_FINISHED } from './world.js';
import { createRandom, range } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_RACE = 'race';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_RESULTS = 'results';

export function ordinal(n) {
  const suffix = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (suffix[(v - 20) % 10] || suffix[v] || suffix[0]);
}

export function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(1)}`;
}

function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Paint the static circuit once. Deterministic: same seed, same trees. */
function paintTrack(track) {
  const canvas = document.createElement('canvas');
  canvas.width = WORLD.width;
  canvas.height = WORLD.height;
  const ctx = canvas.getContext('2d');
  const rng = createRandom(20261223);

  // Grass with mowing stripes.
  ctx.fillStyle = PALETTE.grass;
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);
  ctx.save();
  ctx.translate(WORLD.width / 2, WORLD.height / 2);
  ctx.rotate(-0.32);
  for (let i = -24; i < 24; i += 1) {
    if (i % 2 === 0) continue;
    ctx.fillStyle = 'rgba(255,255,255,0.055)';
    ctx.fillRect(i * 130, -WORLD.height, 130, WORLD.height * 2);
  }
  ctx.restore();

  // The bay: water and a sandy shore in the top-right corner.
  const bay = ctx.createRadialGradient(3800, 90, 80, 3800, 90, 1130);
  bay.addColorStop(0, PALETTE.water);
  bay.addColorStop(1, PALETTE.waterDeep);
  ctx.fillStyle = PALETTE.sand;
  ctx.beginPath();
  ctx.ellipse(3860, 40, 930, 680, 0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = bay;
  ctx.beginPath();
  ctx.ellipse(3920, 0, 855, 610, 0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 4;
  for (let i = 0; i < 7; i += 1) {
    ctx.beginPath();
    ctx.ellipse(3920, 0, 780 - i * 90, 548 - i * 64, 0.5, 0.4, 1.7);
    ctx.stroke();
  }

  // A pond and picnic lawn inside the loop.
  ctx.fillStyle = PALETTE.sand;
  ctx.beginPath();
  ctx.ellipse(1855, 1465, 480, 300, -0.25, 0, Math.PI * 2);
  ctx.fill();
  const pond = ctx.createRadialGradient(1800, 1410, 60, 1855, 1465, 465);
  pond.addColorStop(0, '#54b8dc');
  pond.addColorStop(1, PALETTE.waterDeep);
  ctx.fillStyle = pond;
  ctx.beginPath();
  ctx.ellipse(1855, 1465, 435, 260, -0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 4; i += 1) {
    ctx.beginPath();
    ctx.ellipse(1855, 1465, 362 - i * 75, 206 - i * 44, -0.25, 0.6, 2.4);
    ctx.stroke();
  }

  const samples = track.samples;
  const step = 3;
  function tracePath(lateral = 0) {
    ctx.beginPath();
    for (let i = 0; i < samples.length; i += step) {
      const s = samples[i];
      const x = s.x + s.nx * lateral;
      const y = s.y + s.ny * lateral;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  // Run-off apron, then red/white kerbs, then asphalt.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  tracePath();
  ctx.strokeStyle = '#cbb98a';
  ctx.lineWidth = TRACK.width + TRACK.kerb * 2 + 26;
  ctx.stroke();
  tracePath();
  ctx.strokeStyle = PALETTE.kerbRed;
  ctx.lineWidth = TRACK.width + TRACK.kerb * 2;
  ctx.stroke();
  tracePath();
  ctx.strokeStyle = PALETTE.kerbWhite;
  ctx.lineWidth = TRACK.width + TRACK.kerb * 2;
  ctx.setLineDash([46, 46]);
  ctx.stroke();
  ctx.setLineDash([]);
  tracePath();
  ctx.strokeStyle = PALETTE.asphalt;
  ctx.lineWidth = TRACK.width;
  ctx.stroke();
  tracePath();
  ctx.strokeStyle = PALETTE.asphaltLight;
  ctx.lineWidth = TRACK.width - 30;
  ctx.stroke();
  // Polished racing line sheen.
  tracePath();
  ctx.strokeStyle = 'rgba(255,255,255,0.05)';
  ctx.lineWidth = 64;
  ctx.stroke();
  // Edge lines.
  for (const side of [-1, 1]) {
    tracePath(side * (TRACK.width / 2 - 9));
    ctx.strokeStyle = 'rgba(248,250,252,0.92)';
    ctx.lineWidth = 6;
    ctx.stroke();
  }
  // Centre dashes.
  tracePath();
  ctx.strokeStyle = 'rgba(248,250,252,0.34)';
  ctx.lineWidth = 7;
  ctx.setLineDash([34, 44]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Direction arrows painted on the asphalt.
  ctx.fillStyle = 'rgba(255,210,62,0.75)';
  for (const frac of [0.12, 0.3, 0.47, 0.62, 0.78, 0.93]) {
    const p = track.pointAt(frac * track.length, 0);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    ctx.beginPath();
    ctx.moveTo(44, 0);
    ctx.lineTo(-6, -34);
    ctx.lineTo(-6, -13);
    ctx.lineTo(-42, -13);
    ctx.lineTo(-42, 13);
    ctx.lineTo(-6, 13);
    ctx.lineTo(-6, 34);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Start/finish checker band across the road at s = 0.
  const start = track.pointAt(0, 0);
  ctx.save();
  ctx.translate(start.x, start.y);
  ctx.rotate(start.angle);
  const sq = 24.5;
  for (let row = 0; row < 3; row += 1) {
    for (let col = 0; col < 8; col += 1) {
      ctx.fillStyle = (row + col) % 2 === 0 ? '#111827' : '#f8fafc';
      ctx.fillRect(-sq * 1.5 + row * sq, -TRACK.width / 2 + col * sq, sq, sq);
    }
  }
  ctx.restore();

  // Grid slots painted behind the line.
  ctx.strokeStyle = 'rgba(248,250,252,0.85)';
  ctx.lineWidth = 5;
  for (let slot = 0; slot < 8; slot += 1) {
    const row = Math.floor(slot / 2);
    const lateral = slot % 2 === 0 ? -44 : 44;
    const p = track.pointAt(-46 - row * 84, lateral);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    ctx.strokeRect(-34, -24, 68, 48);
    ctx.restore();
  }

  // Start gantry: posts, banner and bunting over the line.
  const left = track.pointAt(0, -TRACK.width / 2 - 42);
  const right = track.pointAt(0, TRACK.width / 2 + 42);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.moveTo(left.x, left.y);
  ctx.lineTo(right.x, right.y);
  ctx.stroke();
  ctx.fillStyle = '#1e3a5f';
  for (const post of [left, right]) {
    ctx.beginPath();
    ctx.arc(post.x, post.y, 17, 0, Math.PI * 2);
    ctx.fill();
  }
  // Circuit name painted on the asphalt just past the line.
  const paint = track.pointAt(215, 0);
  ctx.save();
  ctx.translate(paint.x, paint.y);
  ctx.rotate(paint.angle);
  ctx.font = `900 54px ${FONT_DISPLAY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 9;
  ctx.strokeStyle = 'rgba(18,33,46,0.85)';
  ctx.strokeText('SENJA GP', 0, 0);
  ctx.fillStyle = '#ffd23e';
  ctx.fillText('SENJA GP', 0, 0);
  ctx.restore();
  // Bunting triangles along the gantry beam.
  const flagColors = ['#ff5d6c', '#ffd23e', '#38bdf8', '#34d399', '#f472b6'];
  for (let i = 0; i < 13; i += 1) {
    const t = i / 12;
    const x = left.x + (right.x - left.x) * t;
    const y = left.y + (right.y - left.y) * t;
    ctx.fillStyle = flagColors[i % flagColors.length];
    ctx.beginPath();
    ctx.moveTo(x - 13, y + 8);
    ctx.lineTo(x + 13, y + 8);
    ctx.lineTo(x, y + 36);
    ctx.closePath();
    ctx.fill();
  }

  // Grandstand south of the start straight, full of dotty fans.
  const stand = track.pointAt(-140, TRACK.width / 2 + 168);
  ctx.save();
  ctx.translate(stand.x, stand.y);
  ctx.rotate(stand.angle);
  roundedRect(ctx, -300, -86, 600, 172, 16);
  ctx.fillStyle = '#e2e8f0';
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#64748b';
  ctx.stroke();
  for (let row = 0; row < 5; row += 1) {
    ctx.fillStyle = row % 2 ? '#cbd5e1' : '#f1f5f9';
    ctx.fillRect(-288, -74 + row * 32, 576, 28);
    for (let i = 0; i < 46; i += 1) {
      ctx.fillStyle = flagColors[Math.floor(rng() * flagColors.length)];
      ctx.beginPath();
      ctx.arc(-276 + i * 12 + rng() * 5, -60 + row * 32 + rng() * 6, 4.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  roundedRect(ctx, -316, -112, 632, 40, 12);
  ctx.fillStyle = '#e23b3b';
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 27px ${FONT_DISPLAY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SUNSET BAY GRAND PRIX', 0, -91);
  ctx.restore();

  // Trees, bushes and flowers anywhere that is not road or water.
  function clearOfRoad(x, y, margin) {
    const loc = track.locate(x, y, track.indexAt(0));
    return loc.dist > TRACK.width / 2 + margin;
  }
  let planted = 0;
  for (let tries = 0; tries < 4200 && planted < 350; tries += 1) {
    const x = range(rng, 40, WORLD.width - 40);
    const y = range(rng, 40, WORLD.height - 40);
    if (!clearOfRoad(x, y, 46)) continue;
    if (Math.hypot(x - 1855, y - 1465) < 525) continue;
    if (Math.hypot(x - 3860, y - 40) < 900) continue;
    const r = range(rng, 20, 42);
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath();
    ctx.ellipse(x + 7, y + 9, r, r * 0.82, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.trunk;
    ctx.fillRect(x - 4, y - 2, 8, 16);
    ctx.fillStyle = rng() < 0.5 ? PALETTE.tree : PALETTE.treeDark;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath();
    ctx.arc(x - r * 0.34, y - r * 0.36, r * 0.52, 0, Math.PI * 2);
    ctx.fill();
    if (rng() < 0.3) {
      ctx.fillStyle = '#ffb7c5';
      for (let i = 0; i < 5; i += 1) {
        ctx.beginPath();
        ctx.arc(x + range(rng, -r, r) * 0.7, y + range(rng, -r, r) * 0.7, 3.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    planted += 1;
  }
  for (let i = 0; i < 640; i += 1) {
    const x = range(rng, 20, WORLD.width - 20);
    const y = range(rng, 20, WORLD.height - 20);
    if (!clearOfRoad(x, y, 16)) continue;
    ctx.fillStyle = ['#ffffff', '#ffd23e', '#f9a8d4'][Math.floor(rng() * 3)];
    ctx.beginPath();
    ctx.arc(x, y, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Tyre stacks guarding the outside of the sharpest corners.
  for (const frac of [0.155, 0.315, 0.44, 0.585, 0.72, 0.9]) {
    for (const side of [-1, 1]) {
      for (let k = 0; k < 4; k += 1) {
        const p = track.pointAt((frac + k * 0.004) * track.length,
          side * (TRACK.width / 2 + 44));
        ctx.fillStyle = k % 2 ? '#1f2937' : '#e23b3b';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 17, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 7, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  return canvas;
}

/** One kart, drawn facing +x in its local frame. */
function drawKart(ctx, kart, animT, scale = 1) {
  ctx.save();
  ctx.scale(scale, scale);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath();
  ctx.ellipse(3, 7, 31, 19, 0, 0, Math.PI * 2);
  ctx.fill();
  // Wheels (front pair steers).
  ctx.fillStyle = '#14181f';
  const wheel = (x, y, steer) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(steer);
    roundedRect(ctx, -10, -6, 20, 12, 5);
    ctx.fill();
    ctx.fillStyle = '#9aa7b4';
    ctx.beginPath();
    ctx.arc(0, 0, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#14181f';
    ctx.restore();
  };
  wheel(19, -19, kart.steerVis * 0.5);
  wheel(19, 19, kart.steerVis * 0.5);
  wheel(-19, -20, 0);
  wheel(-19, 20, 0);
  // Rear wing.
  ctx.fillStyle = kart.accent;
  roundedRect(ctx, -31, -21, 9, 42, 4);
  ctx.fill();
  ctx.fillRect(-24, -3, 8, 6);
  // Body: nose, side pods, main shell.
  ctx.fillStyle = kart.color;
  ctx.beginPath();
  ctx.moveTo(34, 0);
  ctx.quadraticCurveTo(30, -13, 14, -15);
  ctx.lineTo(-16, -17);
  ctx.quadraticCurveTo(-27, -16, -27, -7);
  ctx.lineTo(-27, 7);
  ctx.quadraticCurveTo(-27, 16, -16, 17);
  ctx.lineTo(14, 15);
  ctx.quadraticCurveTo(30, 13, 34, 0);
  ctx.closePath();
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = 'rgba(10,20,30,0.45)';
  ctx.stroke();
  // Nose stripe and side pods in the accent colour.
  ctx.fillStyle = kart.accent;
  ctx.beginPath();
  ctx.moveTo(34, 0);
  ctx.quadraticCurveTo(28, -7, 16, -8);
  ctx.lineTo(16, 8);
  ctx.quadraticCurveTo(28, 7, 34, 0);
  ctx.closePath();
  ctx.fill();
  roundedRect(ctx, -8, -20, 24, 8, 4);
  ctx.fill();
  roundedRect(ctx, -8, 12, 24, 8, 4);
  ctx.fill();
  // Number roundel.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(6, 0, 8.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#12212e';
  ctx.font = `900 12px ${FONT_DISPLAY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(kart.i + 1), 6, 0.5);
  // Seat and driver.
  ctx.fillStyle = '#26313d';
  roundedRect(ctx, -20, -11, 17, 22, 6);
  ctx.fill();
  ctx.fillStyle = kart.accent;
  ctx.beginPath();
  ctx.ellipse(-9, 0, 10, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  // Arms to the wheel.
  ctx.strokeStyle = kart.accent;
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-6, -8);
  ctx.lineTo(4, -6);
  ctx.moveTo(-6, 8);
  ctx.lineTo(4, 6);
  ctx.stroke();
  ctx.strokeStyle = '#14181f';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(6, 0, 7, -1.2, 1.2);
  ctx.stroke();
  // Helmet with visor and stripe.
  ctx.fillStyle = kart.helmet;
  ctx.beginPath();
  ctx.arc(-10, 0, 10.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(10,20,30,0.35)';
  ctx.stroke();
  ctx.fillStyle = kart.color;
  ctx.fillRect(-20, -3.5, 20, 7);
  ctx.fillStyle = '#16222e';
  ctx.beginPath();
  ctx.ellipse(-3, 0, 5.5, 7.5, 0, -1.25, 1.25);
  ctx.fill();
  // Exhausts.
  ctx.fillStyle = '#c7d0da';
  ctx.fillRect(-31, -9, 6, 5);
  ctx.fillRect(-31, 4, 6, 5);
  ctx.restore();

  if (kart.shieldT > 0) {
    const pulse = 1 + Math.sin(animT * 6 + kart.i) * 0.05;
    const grad = ctx.createRadialGradient(0, 0, 26, 0, 0, 52 * pulse);
    grad.addColorStop(0, 'rgba(87,200,255,0.04)');
    grad.addColorStop(0.82, 'rgba(87,200,255,0.16)');
    grad.addColorStop(1, 'rgba(160,225,255,0.55)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, 52 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(190,235,255,0.9)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
  if (kart.spinT > 0) {
    ctx.fillStyle = '#ffd23e';
    ctx.font = `900 19px ${FONT_DISPLAY}`;
    ctx.textAlign = 'center';
    for (let i = 0; i < 3; i += 1) {
      const a = animT * 7 + (i * Math.PI * 2) / 3;
      ctx.fillText('★', Math.cos(a) * 26, -26 + Math.sin(a) * 7);
    }
  }
}

export function createRenderer(canvas, track) {
  const ctx = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const trackCanvas = paintTrack(track);
  const camera = { x: 1100, y: 2260, zoom: 0.92 };

  // Minimap bounds from the sample table.
  let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity;
  for (const s of track.samples) {
    minX = Math.min(minX, s.x); maxX = Math.max(maxX, s.x);
    minY = Math.min(minY, s.y); maxY = Math.max(maxY, s.y);
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(window.innerWidth * ratio);
    canvas.height = Math.round(window.innerHeight * ratio);
    view.scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
    view.x = (canvas.width - FIELD.width * view.scale) / 2;
    view.y = (canvas.height - FIELD.height * view.scale) / 2;
  }
  window.addEventListener('resize', resize);
  resize();

  function text(value, x, y, size, color, align = 'left', display = false, weight = 700) {
    ctx.font = `${weight} ${size}px ${display ? FONT_DISPLAY : FONT}`;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(value, x, y);
  }

  function panel(x, y, w, h, fill = PALETTE.panel) {
    roundedRect(ctx, x, y, w, h, 16);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.stroke();
  }

  function drawWorld(state, ui) {
    const player = state.karts[0];
    const speed = Math.hypot(player.vx, player.vy);
    // Camera: lead the player a little, pull back as speed builds.
    let targetZoom = 0.94 - Math.min(0.2, speed / 4200);
    let focusX = player.x + player.vx * 0.34;
    let focusY = player.y + player.vy * 0.34;
    if (ui.screen === SCREEN_TITLE || state.phase === PHASE_COUNTDOWN) {
      const grid = track.pointAt(-120, 0);
      focusX = grid.x;
      focusY = grid.y;
      targetZoom = ui.screen === SCREEN_TITLE ? 0.62 : 0.8;
    }
    if (ui.camera) {
      focusX = ui.camera.x;
      focusY = ui.camera.y;
      targetZoom = ui.camera.zoom;
    }
    if (ui.snap) {
      camera.x = focusX; camera.y = focusY; camera.zoom = targetZoom;
    } else {
      const k = 1 - Math.exp(-5.2 / 60);
      camera.x += (focusX - camera.x) * k;
      camera.y += (focusY - camera.y) * k;
      camera.zoom += (targetZoom - camera.zoom) * k;
    }
    const halfW = FIELD.width / (2 * camera.zoom);
    const halfH = FIELD.height / (2 * camera.zoom);
    camera.x = Math.max(halfW - 240, Math.min(WORLD.width - halfW + 240, camera.x));
    camera.y = Math.max(halfH - 240, Math.min(WORLD.height - halfH + 240, camera.y));

    ctx.save();
    ctx.translate(FIELD.width / 2, FIELD.height / 2);
    ctx.scale(camera.zoom, camera.zoom);
    ctx.translate(-camera.x, -camera.y);
    ctx.drawImage(trackCanvas, 0, 0);

    // Oil slicks: glossy dark pools.
    for (const oil of state.oils) {
      const wob = 1 + Math.sin(ui.animT * 3 + oil.wobble) * 0.07;
      ctx.save();
      ctx.translate(oil.x, oil.y);
      ctx.scale(wob * 1.28, wob * 0.78);
      const grad = ctx.createRadialGradient(-8, -8, 4, 0, 0, 34);
      grad.addColorStop(0, 'rgba(120,90,200,0.95)');
      grad.addColorStop(0.55, 'rgba(38,28,64,0.96)');
      grad.addColorStop(1, 'rgba(18,14,34,0.96)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, 32, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath();
      ctx.ellipse(-11, -12, 11, 5, -0.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Item boxes: bobbing, spinning gift cubes with a glowing "?".
    for (const box of state.boxes) {
      if (!box.active) continue;
      const bob = Math.sin(ui.animT * 3.2 + box.phase) * 6;
      ctx.save();
      ctx.translate(box.x, box.y);
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      ctx.ellipse(0, 20, 24, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.translate(0, bob - 8);
      ctx.rotate(Math.sin(ui.animT * 2.1 + box.phase) * 0.24);
      const grad = ctx.createLinearGradient(-24, -24, 24, 24);
      grad.addColorStop(0, '#7dd3fc');
      grad.addColorStop(0.5, '#38bdf8');
      grad.addColorStop(1, '#2563eb');
      roundedRect(ctx, -25, -25, 50, 50, 11);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(255,255,255,0.95)';
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,210,62,0.95)';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(0, -25);
      ctx.lineTo(0, 25);
      ctx.moveTo(-25, 0);
      ctx.lineTo(25, 0);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = `900 34px ${FONT_DISPLAY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(10,40,80,0.8)';
      ctx.shadowBlur = 6;
      ctx.fillText('?', 0, 2);
      ctx.shadowBlur = 0;
      ctx.restore();
    }

    // Particles under the karts (smoke, dirt, confetti, flames).
    for (const p of state.particles) {
      if (!p.active) continue;
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life / p.maxLife)) * 0.9;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Rockets.
    for (const r of state.rockets) {
      ctx.save();
      ctx.translate(r.x, r.y);
      ctx.rotate(r.angle);
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath();
      ctx.ellipse(2, 9, 24, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      const flame = 16 + Math.sin(ui.animT * 42) * 6;
      ctx.fillStyle = '#ffb02e';
      ctx.beginPath();
      ctx.moveTo(-20, -7);
      ctx.lineTo(-20 - flame, 0);
      ctx.lineTo(-20, 7);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f1f5f9';
      roundedRect(ctx, -22, -9, 40, 18, 9);
      ctx.fill();
      ctx.fillStyle = '#e23b3b';
      ctx.beginPath();
      ctx.moveTo(18, -9);
      ctx.quadraticCurveTo(36, 0, 18, 9);
      ctx.closePath();
      ctx.fill();
      ctx.fillRect(-22, -15, 12, 7);
      ctx.fillRect(-22, 8, 12, 7);
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(6, 0, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Karts, slowest-drawn first so the player sits on top.
    const drawOrder = [...state.karts].sort((a, b) => (a.isPlayer ? 1 : 0) - (b.isPlayer ? 1 : 0));
    for (const kart of drawOrder) {
      ctx.save();
      ctx.translate(kart.x, kart.y);
      ctx.rotate(kart.angle);
      if (kart.boostT > 0) {
        const flame = 30 + Math.sin(ui.animT * 46 + kart.i * 2) * 11;
        for (const side of [-7, 7]) {
          const grad = ctx.createLinearGradient(-30, side, -30 - flame, side);
          grad.addColorStop(0, 'rgba(255,240,180,0.95)');
          grad.addColorStop(0.45, 'rgba(255,150,40,0.9)');
          grad.addColorStop(1, 'rgba(255,80,30,0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.moveTo(-30, side - 6);
          ctx.lineTo(-30 - flame, side);
          ctx.lineTo(-30, side + 6);
          ctx.closePath();
          ctx.fill();
        }
      }
      drawKart(ctx, kart, ui.animT);
      ctx.restore();
      // Name tags help you read the race; yours gets a bouncing arrow.
      if (kart.isPlayer) {
        const bounce = Math.abs(Math.sin(ui.animT * 4)) * 7;
        ctx.fillStyle = PALETTE.gold;
        ctx.beginPath();
        ctx.moveTo(kart.x - 11, kart.y - 52 - bounce);
        ctx.lineTo(kart.x + 11, kart.y - 52 - bounce);
        ctx.lineTo(kart.x, kart.y - 36 - bounce);
        ctx.closePath();
        ctx.fill();
        roundedRect(ctx, kart.x - 27, kart.y - 76 - bounce, 54, 23, 11);
        ctx.fillStyle = 'rgba(13,32,46,0.85)';
        ctx.fill();
        text('YOU', kart.x, kart.y - 59 - bounce, 17, PALETTE.gold, 'center', true, 900);
      } else {
        ctx.font = `800 15px ${FONT}`;
        const w = ctx.measureText(kart.name).width + 14;
        roundedRect(ctx, kart.x - w / 2, kart.y - 52, w, 21, 10);
        ctx.fillStyle = 'rgba(13,32,46,0.72)';
        ctx.fill();
        text(kart.name, kart.x, kart.y - 37, 15, '#ffffff', 'center', false, 800);
      }
    }
    ctx.restore();

    // Warm sunset vignette over the whole scene.
    const vig = ctx.createRadialGradient(FIELD.width / 2, FIELD.height / 2, 380,
      FIELD.width / 2, FIELD.height / 2, 860);
    vig.addColorStop(0, 'rgba(255,170,80,0.05)');
    vig.addColorStop(1, 'rgba(20,30,60,0.34)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  }

  function drawMinimap(state, x, y, w, h) {
    panel(x, y, w, h, 'rgba(13,32,46,0.78)');
    const pad = 16;
    const sx = (w - pad * 2) / (maxX - minX);
    const sy = (h - pad * 2) / (maxY - minY);
    const s = Math.min(sx, sy);
    const ox = x + (w - (maxX - minX) * s) / 2;
    const oy = y + (h - (maxY - minY) * s) / 2;
    ctx.beginPath();
    track.samples.forEach((p, i) => {
      if (i % 4 !== 0) return;
      const px = ox + (p.x - minX) * s;
      const py = oy + (p.y - minY) * s;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(248,250,252,0.9)';
    ctx.lineWidth = 9;
    ctx.stroke();
    ctx.strokeStyle = '#46536a';
    ctx.lineWidth = 5.5;
    ctx.stroke();
    // Start tick.
    const st = track.pointAt(0, 0);
    ctx.fillStyle = PALETTE.gold;
    ctx.beginPath();
    ctx.arc(ox + (st.x - minX) * s, oy + (st.y - minY) * s, 4.5, 0, Math.PI * 2);
    ctx.fill();
    for (const kart of state.karts) {
      if (kart.isPlayer) continue;
      ctx.fillStyle = kart.color;
      ctx.beginPath();
      ctx.arc(ox + (kart.x - minX) * s, oy + (kart.y - minY) * s, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = 'rgba(10,20,30,0.8)';
      ctx.stroke();
    }
    const player = state.karts[0];
    ctx.fillStyle = PALETTE.gold;
    ctx.beginPath();
    ctx.arc(ox + (player.x - minX) * s, oy + (player.y - minY) * s, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = '#12212e';
    ctx.stroke();
  }

  function drawHUD(state, ui) {
    const player = state.karts[0];
    const speed = Math.hypot(player.vx, player.vy);

    // Position + lap, top left.
    panel(22, 20, 218, 118);
    text(ordinal(player.position), 42, 92, 62, PALETTE.gold, 'left', true, 900);
    text(`of ${state.karts.length}`, 150, 92, 24, PALETTE.muted, 'left', false, 800);
    text(`LAP ${Math.min(player.lap, RACE.laps)} / ${RACE.laps}`, 42, 126, 25, PALETTE.text, 'left', true, 900);

    // Race clock + best lap, top centre.
    panel(FIELD.width / 2 - 128, 20, 256, 76);
    text(formatTime(state.time), FIELD.width / 2, 64, 40, PALETTE.text, 'center', true, 900);
    text(player.bestLap > 0 ? `BEST LAP ${formatTime(player.bestLap)}` : 'SUNSET BAY · 3 LAPS',
      FIELD.width / 2, 88, 16, PALETTE.muted, 'center', false, 800);

    // Live standings, top right.
    const order = [...state.karts].sort((a, b) => a.position - b.position);
    panel(FIELD.width - 216, 20, 194, 34 + order.length * 27);
    text('STANDINGS', FIELD.width - 196, 47, 16, PALETTE.gold, 'left', true, 900);
    order.forEach((kart, i) => {
      const y = 76 + i * 27;
      if (kart.isPlayer) {
        roundedRect(ctx, FIELD.width - 208, y - 19, 178, 25, 8);
        ctx.fillStyle = 'rgba(255,210,62,0.24)';
        ctx.fill();
      }
      text(`${kart.position}.`, FIELD.width - 196, y, 19, PALETTE.muted, 'left', false, 800);
      ctx.fillStyle = kart.color;
      ctx.beginPath();
      ctx.arc(FIELD.width - 158, y - 6, 7.5, 0, Math.PI * 2);
      ctx.fill();
      text(kart.name, FIELD.width - 144, y, 19,
        kart.isPlayer ? PALETTE.gold : PALETTE.text, 'left', false, 800);
      if (kart.finished) text('FIN', FIELD.width - 38, y, 15, '#34d399', 'right', false, 900);
    });

    drawMinimap(state, 22, FIELD.height - 196, 268, 174);

    // Item slot + speedometer, bottom right.
    const slotX = FIELD.width - 196;
    const slotY = FIELD.height - 308;
    panel(slotX, slotY, 174, 104);
    text('ITEM', slotX + 87, slotY + 30, 16, PALETTE.muted, 'center', true, 900);
    if (player.item >= 0) {
      const kind = ITEM_KINDS[player.item];
      const pulse = 1 + Math.sin(ui.animT * 6) * 0.06;
      ctx.save();
      ctx.translate(slotX + 87, slotY + 62);
      ctx.scale(pulse, pulse);
      text(kind.icon, 0, 16, 44, kind.color, 'center', true, 900);
      ctx.restore();
      text(kind.label, slotX + 87, slotY + 98, 17, kind.color, 'center', true, 900);
    } else if (player.shieldT > 0) {
      text('◯', slotX + 87, slotY + 76, 42, '#57c8ff', 'center', true, 900);
      text(`SHIELD ${player.shieldT.toFixed(0)}s`, slotX + 87, slotY + 98, 16, '#57c8ff', 'center', true, 900);
    } else {
      text('—', slotX + 87, slotY + 74, 36, PALETTE.muted, 'center', true, 900);
      text('GRAB A ? BOX', slotX + 87, slotY + 98, 15, PALETTE.muted, 'center', false, 800);
    }

    const cx = FIELD.width - 109;
    const cy = FIELD.height - 104;
    panel(cx - 87, cy - 86, 174, 172);
    const kmh = Math.round(speed * 0.27);
    const frac = Math.min(1, speed / 800);
    ctx.lineWidth = 15;
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(248,250,252,0.18)';
    ctx.beginPath();
    ctx.arc(cx, cy + 8, 62, Math.PI * 0.78, Math.PI * 2.22);
    ctx.stroke();
    const grad = ctx.createLinearGradient(cx - 62, cy, cx + 62, cy);
    grad.addColorStop(0, '#34d399');
    grad.addColorStop(0.6, '#ffd23e');
    grad.addColorStop(1, '#ff5d6c');
    ctx.strokeStyle = player.boostT > 0 ? '#ff9f2e' : grad;
    ctx.beginPath();
    ctx.arc(cx, cy + 8, 62, Math.PI * 0.78, Math.PI * (0.78 + 1.44 * frac));
    ctx.stroke();
    text(String(kmh), cx, cy + 26, 52, PALETTE.text, 'center', true, 900);
    text('km/h', cx, cy + 52, 18, PALETTE.muted, 'center', false, 800);
    if (player.boostT > 0) text('BOOST!', cx, cy - 58, 20, '#ff9f2e', 'center', true, 900);
    else if (player.drifting) {
      const charge = Math.min(1, player.driftTime / 0.85);
      text(charge >= 1 ? 'RELEASE FOR TURBO!' : 'DRIFTING…', cx, cy - 58, 17,
        charge >= 1 ? '#57c8ff' : PALETTE.muted, 'center', true, 900);
    }

    // Centre announcements and warnings.
    if (state.messageT > 0 && state.message) {
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.65)';
      ctx.shadowBlur = 12;
      text(state.message, FIELD.width / 2, 196, 46, PALETTE.gold, 'center', true, 900);
      ctx.restore();
    }
    if (player.wrongWay) {
      const blink = Math.sin(ui.animT * 10) > 0;
      if (blink) {
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.7)';
        ctx.shadowBlur = 10;
        text('⚠ WRONG WAY!', FIELD.width / 2, 262, 42, '#ff5d6c', 'center', true, 900);
        ctx.restore();
      }
    }
    if (state.phase === PHASE_COUNTDOWN) {
      const shown = Math.ceil(state.countdownT - 0.6);
      const label = shown > 0 ? String(shown) : 'GO!';
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.7)';
      ctx.shadowBlur = 18;
      text(label, FIELD.width / 2, 208, 112, shown > 0 ? PALETTE.text : '#34d399', 'center', true, 900);
      ctx.restore();
      // Start lights.
      for (let i = 0; i < 3; i += 1) {
        ctx.fillStyle = shown > 0 && i < 4 - shown ? '#e23b3b' : shown <= 0 ? '#34d399' : 'rgba(248,250,252,0.25)';
        ctx.beginPath();
        ctx.arc(FIELD.width / 2 - 50 + i * 50, 242, 17, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(10,20,30,0.7)';
        ctx.stroke();
      }
    }
  }

  function drawTitle(state, ui) {
    const grad = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    grad.addColorStop(0, 'rgba(14,42,58,0.42)');
    grad.addColorStop(0.55, 'rgba(14,42,58,0.12)');
    grad.addColorStop(1, 'rgba(14,42,58,0.66)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);

    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.75)';
    ctx.shadowBlur = 16;
    text('SENJA KART GP', FIELD.width / 2, 128, 96, PALETTE.gold, 'center', true, 900);
    text('SUNSET BAY GRAND PRIX · 3 LAPS · 8 RACERS', FIELD.width / 2, 172, 27, '#ffffff', 'center', true, 900);
    ctx.restore();

    panel(FIELD.width / 2 - 430, 452, 860, 216, 'rgba(13,32,46,0.95)');
    text('HOW TO RACE', FIELD.width / 2, 494, 24, PALETTE.gold, 'center', true, 900);
    const lines = [
      'W / ↑ accelerate      S / ↓ brake & reverse      A D / ← → steer',
      'Hold SHIFT while steering to drift — release for a mini-turbo',
      'Drive through ? boxes, then SPACE / E (or click) to use the item',
      'Nitro boost · Shield · Oil slick · Homing rocket — finish 1st!',
      'Mouse: hold to drive and steer · P pause · R restart · M mute',
    ];
    lines.forEach((line, i) => {
      text(line, FIELD.width / 2, 532 + i * 27, 21, PALETTE.text, 'center', false, 700);
    });
    const blink = Math.sin(ui.animT * 4.4) > -0.25;
    if (blink) {
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.8)';
      ctx.shadowBlur = 10;
      text('▶  PRESS ENTER OR CLICK TO RACE', FIELD.width / 2, 424, 34, '#ffffff', 'center', true, 900);
      ctx.restore();
    }
    if (ui.best > 0) {
      text(`BEST TOTAL TIME  ${formatTime(ui.best / 1000)}`, FIELD.width / 2, 700, 19, PALETTE.gold, 'center', true, 900);
    }
  }

  function drawResults(state, ui) {
    ctx.fillStyle = 'rgba(10,26,38,0.55)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    const results = ui.results || [];
    const player = state.karts[0];
    const won = player.position === 1;

    panel(FIELD.width / 2 - 400, 48, 800, 592);
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 10;
    text(won ? '🏆 YOU WIN!' : `FINISHED ${ordinal(player.position).toUpperCase()}`,
      FIELD.width / 2, 124, 58, won ? PALETTE.gold : '#ffffff', 'center', true, 900);
    ctx.restore();
    text(`SUNSET BAY GRAND PRIX · YOUR TIME ${formatTime(player.finishTime)}`
      + (player.bestLap > 0 ? ` · BEST LAP ${formatTime(player.bestLap)}` : ''),
    FIELD.width / 2, 160, 20, PALETTE.muted, 'center', false, 800);

    // Podium with the top three karts.
    const podium = [[1, 86], [0, 122], [2, 60]];
    podium.forEach(([rank, height], slot) => {
      const entry = results[rank];
      if (!entry) return;
      const x = FIELD.width / 2 + (slot - 1) * 196;
      const baseY = 378;
      ctx.fillStyle = rank === 0 ? '#f5c542' : rank === 1 ? '#cbd5e1' : '#d08a4e';
      roundedRect(ctx, x - 78, baseY - height, 156, height, 8);
      ctx.fill();
      text(String(rank + 1), x, baseY - 14, 40, 'rgba(18,33,46,0.75)', 'center', true, 900);
      ctx.save();
      ctx.translate(x, baseY - height - 30);
      drawKart(ctx, { ...entry.kart, steerVis: 0, shieldT: 0, spinT: 0 }, ui.animT, 1.15);
      ctx.restore();
      text(entry.kart.name, x, baseY - height - 74, 20,
        entry.kart.isPlayer ? PALETTE.gold : '#ffffff', 'center', true, 900);
    });

    // Full classification.
    const winnerTime = results.length ? results[0].time : 0;
    results.forEach((entry, i) => {
      const y = 426 + i * 25;
      const kart = entry.kart;
      if (kart.isPlayer) {
        roundedRect(ctx, FIELD.width / 2 - 352, y - 20, 704, 25, 8);
        ctx.fillStyle = 'rgba(255,210,62,0.24)';
        ctx.fill();
      }
      text(ordinal(entry.position), FIELD.width / 2 - 330, y, 20, PALETTE.muted, 'left', true, 900);
      ctx.fillStyle = kart.color;
      ctx.beginPath();
      ctx.arc(FIELD.width / 2 - 252, y - 7, 8, 0, Math.PI * 2);
      ctx.fill();
      text(kart.name, FIELD.width / 2 - 234, y, 20,
        kart.isPlayer ? PALETTE.gold : PALETTE.text, 'left', false, 800);
      const gap = entry.position === 1 ? formatTime(entry.time) : `+${(entry.time - winnerTime).toFixed(1)}s`;
      text(gap, FIELD.width / 2 + 330, y, 20, PALETTE.text, 'right', false, 800);
    });

    const blink = Math.sin(ui.animT * 4.4) > -0.25;
    if (blink) {
      text('▶  PRESS R OR CLICK TO RACE AGAIN', FIELD.width / 2, 676, 27, '#ffffff', 'center', true, 900);
    }
  }

  function draw(state, ui) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.translate(view.x, view.y);
    ctx.scale(view.scale, view.scale);
    ctx.save();
    roundedRect(ctx, 0, 0, FIELD.width, FIELD.height, 0);
    ctx.clip();
    drawWorld(state, ui);
    if (ui.screen === SCREEN_TITLE) drawTitle(state, ui);
    else if (ui.screen === SCREEN_RESULTS) {
      drawResults(state, ui);
    } else {
      drawHUD(state, ui);
      if (ui.screen === SCREEN_PAUSED) {
        ctx.fillStyle = 'rgba(10,26,38,0.55)';
        ctx.fillRect(0, 0, FIELD.width, FIELD.height);
        panel(FIELD.width / 2 - 250, FIELD.height / 2 - 110, 500, 220);
        text('PAUSED', FIELD.width / 2, FIELD.height / 2 - 34, 54, PALETTE.gold, 'center', true, 900);
        text('P / ESC to resume · R to restart', FIELD.width / 2, FIELD.height / 2 + 18, 22, PALETTE.text, 'center', false, 700);
        text('W A S D drive · SHIFT drift · SPACE item', FIELD.width / 2, FIELD.height / 2 + 54, 20, PALETTE.muted, 'center', false, 700);
      }
      if (state.phase === PHASE_FINISHED) drawResults(state, ui);
    }
    ctx.restore();
  }

  return { draw, resize };
}

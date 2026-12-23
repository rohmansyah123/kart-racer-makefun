// The Sunset Bay loop: a closed Catmull-Rom spline through the control
// points in config.js, sampled once into a table of points with tangent,
// normal and cumulative arc length. Everything else (physics, AI, lap
// timing, the minimap, the painted asphalt) reads this table, so the
// road you see is exactly the road the rules use.
import { TRACK, TRACK_POINTS } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function createTrack() {
  const pts = TRACK_POINTS;
  const n = pts.length;
  const per = TRACK.samplesPerSegment;
  const raw = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let j = 0; j < per; j += 1) raw.push(catmullRom(p0, p1, p2, p3, j / per));
  }
  const count = raw.length;
  const samples = new Array(count);
  let length = 0;
  for (let i = 0; i < count; i += 1) {
    const [x, y] = raw[i];
    const [nx, ny] = raw[(i + 1) % count];
    const seg = Math.hypot(nx - x, ny - y);
    samples[i] = { x, y, s: length, tx: 1, ty: 0, nx: 0, ny: 1, curve: 0 };
    length += seg;
  }
  for (let i = 0; i < count; i += 1) {
    const prev = samples[(i - 1 + count) % count];
    const next = samples[(i + 1) % count];
    const cur = samples[i];
    let tx = next.x - prev.x;
    let ty = next.y - prev.y;
    const m = Math.hypot(tx, ty) || 1;
    tx /= m; ty /= m;
    cur.tx = tx; cur.ty = ty;
    cur.nx = -ty; cur.ny = tx; // left-hand normal
    // Signed curvature: how fast the heading turns here, for AI braking.
    const aPrev = Math.atan2(cur.ty, cur.tx);
    const aNext = Math.atan2(next.ty || ty, next.tx || tx);
    let d = aNext - aPrev;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    cur.curve = d;
  }
  // Smooth curvature over a window so braking zones are stable.
  const rawCurve = samples.map((s) => s.curve);
  for (let i = 0; i < count; i += 1) {
    let sum = 0;
    for (let k = -14; k <= 14; k += 1) sum += rawCurve[(i + k + count) % count];
    samples[i].curve = sum / 29;
  }

  const halfWidth = TRACK.width / 2;

  function wrapS(s) {
    s %= length;
    return s < 0 ? s + length : s;
  }

  /** Sample index nearest arc length s (binary search on the s table). */
  function indexAt(s) {
    s = wrapS(s);
    let lo = 0;
    let hi = count - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (samples[mid].s <= s) lo = mid; else hi = mid - 1;
    }
    return lo;
  }

  /** Point at arc length s, shifted `lateral` units along the normal. */
  function pointAt(s, lateral = 0) {
    const i = indexAt(s);
    const a = samples[i];
    const b = samples[(i + 1) % count];
    const segLen = (b.s > a.s ? b.s - a.s : length - a.s) || 1;
    const t = Math.min(1, Math.max(0, (wrapS(s) - a.s) / segLen));
    const x = a.x + (b.x - a.x) * t;
    const y = a.y + (b.y - a.y) * t;
    let tx = a.tx + (b.tx - a.tx) * t;
    let ty = a.ty + (b.ty - a.ty) * t;
    const m = Math.hypot(tx, ty) || 1;
    tx /= m; ty /= m;
    return {
      x: x - ty * lateral,
      y: y + tx * lateral,
      tx, ty,
      angle: Math.atan2(ty, tx),
      curve: a.curve,
      index: i,
    };
  }

  /**
   * Locate a world position on the loop, searching a window around
   * `hintIndex` (a kart never teleports, so the window is plenty; a
   * full search runs only when the window result looks lost).
   * Returns { index, s, lateral, dist } — lateral is signed distance
   * from the centre line, dist its absolute value.
   */
  function locate(x, y, hintIndex) {
    let best = -1;
    let bestD2 = Infinity;
    const window = 90;
    for (let k = -window; k <= window; k += 1) {
      const i = (hintIndex + k + count) % count;
      const dx = x - samples[i].x;
      const dy = y - samples[i].y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) { bestD2 = d2; best = i; }
    }
    if (bestD2 > 700 * 700) {
      for (let i = 0; i < count; i += 4) {
        const dx = x - samples[i].x;
        const dy = y - samples[i].y;
        const d2 = dx * dx + dy * dy;
        if (d2 < bestD2) { bestD2 = d2; best = i; }
      }
    }
    const c = samples[best];
    const lateral = (x - c.x) * c.nx + (y - c.y) * c.ny;
    const along = (x - c.x) * c.tx + (y - c.y) * c.ty;
    return { index: best, s: wrapS(c.s + along), lateral, dist: Math.abs(lateral) };
  }

  return { samples, count, length, halfWidth, wrapS, indexAt, pointAt, locate };
}

/** Shortest signed difference b-a on a loop of the given length. */
export function loopDelta(a, b, length) {
  let d = (b - a) % length;
  if (d > length / 2) d -= length;
  if (d < -length / 2) d += length;
  return d;
}

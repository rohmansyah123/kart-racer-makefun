// Race rules and state, with no drawing and no browser in it: eight
// karts on the Sunset Bay loop, arcade drift physics, AI drivers,
// item boxes (nitro / shield / oil / rocket), lap timing, positions
// and the finish order. step() advances one fixed step; happenings the
// caller may want to hear or announce are queued in state.events.
import { ITEM, ITEM_KINDS, KART, RACE, RACERS } from './config.js';
import { createTrack, loopDelta } from './track.js';
import { range } from './random.js';

export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_RACING = 'racing';
export const PHASE_FINISHED = 'finished';

const ITEM_BOX_ROWS = [0.055, 0.2, 0.36, 0.52, 0.68, 0.85];
const PARTICLE_POOL = 420;

function angleDiff(a, b) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function createWorld(random) {
  const track = createTrack();

  const karts = RACERS.map((r, i) => ({
    i,
    name: r.name,
    color: r.color,
    accent: r.accent,
    helmet: r.helmet,
    skill: r.skill,
    line: r.line,
    isPlayer: i === 0,
    x: 0, y: 0, angle: 0, vx: 0, vy: 0,
    steerVis: 0,
    s: 0, prevS: 0, lateral: 0, sampleIndex: 0,
    progress: 0, lap: 1, position: i + 1,
    finished: false, finishTime: 0,
    lapStart: 0, lastLap: 0, bestLap: 0, lapSeen: 1,
    item: -1, itemTimer: 0,
    boostT: 0, shieldT: 0, spinT: 0, spinDir: 1,
    drifting: false, driftDir: 0, driftTime: 0,
    offRoad: false, wrongWay: false,
    aiPhase: random() * Math.PI * 2,
    aiWobble: range(random, 0.5, 1.1),
    wheelSpin: 0,
  }));

  const boxes = [];
  for (const frac of ITEM_BOX_ROWS) {
    for (const lateral of [-56, 0, 56]) {
      const p = track.pointAt(frac * track.length, lateral);
      boxes.push({
        x: p.x, y: p.y, s: frac * track.length, lateral,
        active: true, timer: 0, phase: random() * Math.PI * 2,
      });
    }
  }

  const particles = [];
  for (let i = 0; i < PARTICLE_POOL; i += 1) {
    particles.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 4, color: '#ffffff', grow: 0 });
  }
  let particleCursor = 0;

  const state = {
    track, karts, boxes,
    oils: [], rockets: [], particles,
    phase: PHASE_COUNTDOWN,
    time: 0, countdownT: RACE.countdownSeconds, countdownShown: 4,
    events: [],
    message: '', messageT: 0,
    playerFinishPosition: 0,
  };

  function spawnParticle(x, y, vx, vy, life, size, color, grow = 0) {
    const p = particles[particleCursor];
    particleCursor = (particleCursor + 1) % PARTICLE_POOL;
    p.active = true; p.x = x; p.y = y; p.vx = vx; p.vy = vy;
    p.life = life; p.maxLife = life; p.size = size; p.color = color; p.grow = grow;
  }

  function announce(text, seconds = 2.2) {
    state.message = text;
    state.messageT = seconds;
  }

  /** Put every kart on the start grid: two columns behind the line,
   *  the player in 4th so there is a race to win from the lights. */
  function reset() {
    state.phase = PHASE_COUNTDOWN;
    state.time = 0;
    state.countdownT = RACE.countdownSeconds;
    state.countdownShown = 4;
    state.events.length = 0;
    state.message = '';
    state.messageT = 0;
    state.oils.length = 0;
    state.rockets.length = 0;
    state.playerFinishPosition = 0;
    for (const p of particles) p.active = false;
    for (const b of boxes) { b.active = true; b.timer = 0; }

    const gridOrder = [1, 2, 3, 0, 4, 5, 6, 7]; // kart indices by slot
    gridOrder.forEach((kartIndex, slot) => {
      const k = karts[kartIndex];
      const row = Math.floor(slot / 2);
      const col = slot % 2;
      const s = -46 - row * 84;
      const lateral = col === 0 ? -44 : 44;
      const p = track.pointAt(s, lateral);
      k.x = p.x; k.y = p.y; k.angle = p.angle;
      k.vx = 0; k.vy = 0; k.steerVis = 0;
      k.s = track.wrapS(s); k.prevS = k.s; k.lateral = lateral;
      k.sampleIndex = p.index;
      k.progress = s; k.lap = 1; k.lapSeen = 1; k.position = slot + 1;
      k.finished = false; k.finishTime = 0;
      k.lapStart = 0; k.lastLap = 0; k.bestLap = 0;
      k.item = -1; k.itemTimer = 0;
      k.boostT = 0; k.shieldT = 0; k.spinT = 0;
      k.drifting = false; k.driftTime = 0;
      k.offRoad = false; k.wrongWay = false;
    });
  }

  function grantItem(kart) {
    // Catch-up weighting: leaders mostly draw defence, the back of the
    // pack draws speed and rockets, so the race stays alive.
    const pos = kart.position;
    const weights = pos <= 2
      ? [0.18, 0.34, 0.36, 0.12] // boost, shield, oil, rocket
      : pos <= 5
        ? [0.34, 0.22, 0.18, 0.26]
        : [0.4, 0.12, 0.1, 0.38];
    let roll = random();
    let kind = 0;
    while (kind < 3 && roll > weights[kind]) { roll -= weights[kind]; kind += 1; }
    kart.item = kind;
    kart.itemTimer = range(random, 1.2, 4.2);
    if (kart.isPlayer) {
      announce(`${ITEM_KINDS[kind].label}!  Press SPACE`, 1.6);
      state.events.push({ type: 'pickup', kart: kart.i });
    }
  }

  function spinKart(kart, byKart) {
    if (kart.spinT > 0 || kart.finished) return;
    if (kart.shieldT > 0) {
      state.events.push({ type: 'shieldBlock', kart: kart.i });
      if (kart.isPlayer) announce('SHIELD BLOCKED IT!', 1.4);
      return;
    }
    kart.spinT = ITEM.spinSeconds;
    kart.spinDir = random() < 0.5 ? -1 : 1;
    kart.boostT = 0;
    kart.drifting = false;
    state.events.push({ type: 'spin', kart: kart.i, by: byKart });
    if (kart.isPlayer) announce('SPUN OUT!', 1.4);
    else if (byKart === 0) announce(`${kart.name} SPUN OUT!`, 1.4);
    for (let n = 0; n < 14; n += 1) {
      const a = random() * Math.PI * 2;
      spawnParticle(kart.x, kart.y, Math.cos(a) * range(random, 40, 160),
        Math.sin(a) * range(random, 40, 160), range(random, 0.3, 0.7), 5, '#ffe08a');
    }
  }

  function useItem(kart) {
    if (kart.item < 0 || kart.spinT > 0 || kart.finished) return;
    const kind = ITEM_KINDS[kart.item].id;
    kart.item = -1;
    const fx = Math.cos(kart.angle);
    const fy = Math.sin(kart.angle);
    if (kind === 'boost') {
      kart.boostT = Math.max(kart.boostT, ITEM.boostSeconds);
      state.events.push({ type: 'boost', kart: kart.i });
    } else if (kind === 'shield') {
      kart.shieldT = ITEM.shieldSeconds;
      state.events.push({ type: 'shield', kart: kart.i });
    } else if (kind === 'oil') {
      state.oils.push({
        x: kart.x - fx * 44, y: kart.y - fy * 44,
        life: ITEM.oilLifeSeconds, owner: kart.i, armT: 0.8,
        wobble: random() * Math.PI * 2,
      });
      state.events.push({ type: 'oil', kart: kart.i });
    } else if (kind === 'rocket') {
      // Aim at the kart directly ahead in the order, if there is one.
      let target = null;
      for (const other of karts) {
        if (other.i !== kart.i && other.position === kart.position - 1 && !other.finished) target = other;
      }
      state.rockets.push({
        x: kart.x + fx * 40, y: kart.y + fy * 40,
        angle: kart.angle, life: ITEM.rocketLifeSeconds,
        owner: kart.i, target: target ? target.i : -1, armT: 0.25,
      });
      state.events.push({ type: 'rocket', kart: kart.i });
    }
  }

  /** AI driver: chase a point ahead on its own racing line, brake for
   *  the bend it can see coming, dodge oil, and spend items. */
  function aiControl(kart, dt) {
    const speed = Math.hypot(kart.vx, kart.vy);
    const lookAhead = 130 + speed * 0.62;
    let lateral = kart.line + Math.sin(state.time * kart.aiWobble + kart.aiPhase) * 20;
    // Swerve away from oil slicks sitting on the line ahead.
    for (const oil of state.oils) {
      const ahead = loopDelta(kart.s, track.locate(oil.x, oil.y, kart.sampleIndex).s, track.length);
      if (ahead > 0 && ahead < 240) {
        const oilLat = track.locate(oil.x, oil.y, kart.sampleIndex).lateral;
        if (Math.abs(oilLat - lateral) < 52) lateral = oilLat + (lateral >= oilLat ? 74 : -74);
      }
    }
    lateral = clamp(lateral, -track.halfWidth + 30, track.halfWidth - 30);
    const target = track.pointAt(kart.s + lookAhead, lateral);
    const want = Math.atan2(target.y - kart.y, target.x - kart.x);
    const diff = angleDiff(kart.angle, want);
    const steer = clamp(diff * 2.4, -1, 1);

    // Corner speed from how much the road bends over the next stretch.
    const here = track.pointAt(kart.s + 40);
    const far = track.pointAt(kart.s + 430);
    const bend = Math.abs(angleDiff(here.angle, far.angle));
    const player = karts[0];
    const rubber = 1 + clamp((player.progress - kart.progress) / 11000, -0.04, 0.055);
    let targetSpeed = KART.topSpeed * kart.skill * rubber * clamp(1.06 - bend * 0.52, 0.4, 1);
    if (kart.boostT > 0) targetSpeed = KART.boostTopSpeed * kart.skill;
    const throttle = speed < targetSpeed ? 1 : speed > targetSpeed + 60 ? -0.7 : 0.25;
    const drift = Math.abs(diff) > 0.62 && speed > 330;

    if (kart.item >= 0) {
      kart.itemTimer -= dt;
      const kind = ITEM_KINDS[kart.item].id;
      let spend = kart.itemTimer <= 0;
      if (kind === 'rocket') {
        const ahead = karts.some((o) => o.i !== kart.i && o.position === kart.position - 1
          && o.progress - kart.progress < 850);
        spend = spend && ahead;
        if (kart.itemTimer < -6) spend = true;
      }
      if (kind === 'boost' && bend > 0.55) spend = false;
      if (spend) useItem(kart);
    }
    return { throttle, steer, drift };
  }

  function stepKart(kart, control, dt) {
    const fx = Math.cos(kart.angle);
    const fy = Math.sin(kart.angle);
    let fwd = kart.vx * fx + kart.vy * fy;
    let lat = kart.vx * -fy + kart.vy * fx;
    const speed = Math.hypot(kart.vx, kart.vy);

    kart.boostT = Math.max(0, kart.boostT - dt);
    kart.shieldT = Math.max(0, kart.shieldT - dt);

    if (kart.spinT > 0) {
      kart.spinT -= dt;
      kart.angle += kart.spinDir * 9.5 * dt * Math.min(1, kart.spinT);
      fwd *= Math.max(0, 1 - 2.6 * dt);
      lat *= Math.max(0, 1 - 2.6 * dt);
    } else if (state.phase === PHASE_RACING && !kart.finished) {
      // Steering: full lock only bites once rolling; drifting turns harder.
      const speedFactor = clamp(Math.abs(fwd) / 240, 0, 1) * (fwd < 0 ? -1 : 1);
      const wasDrifting = kart.drifting;
      kart.drifting = control.drift && Math.abs(control.steer) > 0.25 && fwd > 270;
      if (kart.drifting) {
        kart.driftDir = Math.sign(control.steer);
        kart.driftTime += dt;
        if (random() < 0.75) {
          spawnParticle(kart.x - fx * 22, kart.y - fy * 22,
            -fx * 40 + range(random, -30, 30), -fy * 40 + range(random, -30, 30),
            range(random, 0.35, 0.8), range(random, 6, 12), 'rgba(240,244,248,0.85)', 14);
        }
      } else {
        if (wasDrifting && kart.driftTime >= KART.driftChargeSeconds && kart.isPlayer) {
          kart.boostT = Math.max(kart.boostT, KART.miniTurboSeconds);
          announce('DRIFT BOOST!', 1.1);
          state.events.push({ type: 'boost', kart: kart.i });
        } else if (wasDrifting && kart.driftTime >= KART.driftChargeSeconds) {
          kart.boostT = Math.max(kart.boostT, KART.miniTurboSeconds * 0.7);
        }
        kart.driftTime = 0;
      }
      const steerRate = KART.steerRate * (kart.drifting ? KART.driftSteerBonus : 1);
      kart.angle += control.steer * steerRate * speedFactor * dt;
      kart.steerVis += (control.steer - kart.steerVis) * Math.min(1, dt * 10);

      const top = kart.boostT > 0 ? KART.boostTopSpeed
        : kart.offRoad ? KART.offRoadTopSpeed : KART.topSpeed;
      if (control.throttle > 0) {
        const urge = kart.boostT > 0 ? 1.7 : 1;
        if (fwd < top) fwd += KART.accel * urge * control.throttle * dt * (1 - Math.max(0, fwd) / (top * 1.25));
      } else if (control.throttle < 0) {
        if (fwd > 12) fwd -= KART.brake * dt;
        else fwd = Math.max(-KART.reverseMax, fwd - KART.accel * 0.55 * dt);
      }
      if (kart.boostT > 0) {
        spawnParticle(kart.x - fx * 30, kart.y - fy * 30,
          -fx * range(random, 160, 260), -fy * range(random, 160, 260),
          range(random, 0.14, 0.3), range(random, 9, 16),
          random() < 0.5 ? '#ffb02e' : '#ff6a2e', -18);
      }
    }

    // Grip: kill sideways velocity (much less while drifting), then drag.
    const grip = kart.drifting ? KART.driftGrip : KART.grip;
    lat *= Math.exp(-grip * dt);
    const dragK = kart.offRoad ? 1.5 : KART.drag;
    fwd *= Math.exp(-dragK * 0.32 * dt);
    if (Math.abs(fwd) < 2 && control.throttle === 0) fwd = 0;

    const nfx = Math.cos(kart.angle);
    const nfy = Math.sin(kart.angle);
    kart.vx = nfx * fwd + -nfy * lat;
    kart.vy = nfy * fwd + nfx * lat;
    kart.x += kart.vx * dt;
    kart.y += kart.vy * dt;
    kart.wheelSpin += (fwd * dt) / 11;
    if (speed > 40 && kart.offRoad && random() < 0.5) {
      spawnParticle(kart.x, kart.y + 8, range(random, -50, 50), range(random, -20, 60),
        range(random, 0.3, 0.7), range(random, 5, 10), 'rgba(122,84,40,0.8)', 8);
    }

    // Where are we on the loop now?
    const loc = track.locate(kart.x, kart.y, kart.sampleIndex);
    kart.sampleIndex = loc.index;
    kart.lateral = loc.lateral;
    kart.offRoad = loc.dist > track.halfWidth - 6;
    const delta = loopDelta(kart.prevS, loc.s, track.length);
    if (state.phase === PHASE_RACING) kart.progress += clamp(delta, -40, 40);
    kart.prevS = loc.s;
    kart.s = loc.s;
    const roadAngle = track.samples[loc.index];
    const headingDot = Math.cos(kart.angle) * roadAngle.tx + Math.sin(kart.angle) * roadAngle.ty;
    kart.wrongWay = state.phase === PHASE_RACING && headingDot < -0.45 && speed > 90;

    const newLap = clamp(Math.floor(kart.progress / track.length) + 1, 1, RACE.laps);
    if (newLap > kart.lapSeen && state.phase === PHASE_RACING && !kart.finished) {
      kart.lapSeen = newLap;
      kart.lastLap = state.time - kart.lapStart;
      kart.lapStart = state.time;
      if (kart.bestLap === 0 || kart.lastLap < kart.bestLap) kart.bestLap = kart.lastLap;
      if (kart.isPlayer) {
        if (newLap === RACE.laps) { announce('FINAL LAP!', 2.4); state.events.push({ type: 'finalLap', kart: 0 }); }
        else { announce(`LAP ${newLap} / ${RACE.laps}`, 1.8); state.events.push({ type: 'lap', kart: 0 }); }
      }
    }
    kart.lap = newLap;

    if (!kart.finished && kart.progress >= RACE.laps * track.length) {
      kart.finished = true;
      kart.finishTime = state.time;
      kart.lastLap = state.time - kart.lapStart;
      if (kart.bestLap === 0 || kart.lastLap < kart.bestLap) kart.bestLap = kart.lastLap;
      state.events.push({ type: 'finish', kart: kart.i });
      if (kart.isPlayer) {
        state.phase = PHASE_FINISHED;
        state.playerFinishPosition = kart.position;
        for (let n = 0; n < 90; n += 1) {
          const a = random() * Math.PI * 2;
          spawnParticle(kart.x, kart.y, Math.cos(a) * range(random, 60, 340),
            Math.sin(a) * range(random, 60, 340) - 120, range(random, 0.7, 1.6),
            range(random, 4, 8), ['#ffd23e', '#ff5d6c', '#38bdf8', '#34d399', '#f472b6'][n % 5]);
        }
      }
    }
  }

  function updatePositions() {
    const order = [...karts].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
    order.forEach((k, idx) => { k.position = idx + 1; });
    return order;
  }

  /** Final classification: finishers by time, the rest by progress with
   *  a projected time so the results board can show a gap for everyone. */
  function classification() {
    const order = updatePositions();
    return order.map((k) => {
      let time = k.finishTime;
      if (!k.finished) {
        const remaining = Math.max(0, RACE.laps * track.length - k.progress);
        const pace = Math.max(240, KART.topSpeed * k.skill * 0.82);
        time = state.time + remaining / pace;
      }
      return { kart: k, position: k.position, time, projected: !k.finished };
    });
  }

  function step(dt, playerControl) {
    state.messageT = Math.max(0, state.messageT - dt);

    if (state.phase === PHASE_COUNTDOWN) {
      state.countdownT -= dt;
      const shown = Math.ceil(state.countdownT - 0.6);
      if (shown !== state.countdownShown && shown >= 0) {
        state.countdownShown = shown;
        state.events.push({ type: shown === 0 ? 'go' : 'countdown', kart: -1 });
      }
      if (state.countdownT <= 0.6) {
        state.phase = PHASE_RACING;
        state.time = 0;
        for (const k of karts) k.lapStart = 0;
        announce('GO!', 1.1);
      }
    } else if (state.phase === PHASE_RACING) {
      state.time += dt;
    } else {
      state.time += dt; // finished: let the world settle behind the board
    }

    for (const kart of karts) {
      const control = state.phase === PHASE_RACING && !kart.finished
        ? (kart.isPlayer ? playerControl : aiControl(kart, dt))
        : { throttle: 0, steer: 0, drift: false };
      if (kart.isPlayer && playerControl.useItem && state.phase === PHASE_RACING) useItem(kart);
      stepKart(kart, control, dt);
    }

    // Kart-to-kart bumps: soft push apart, a little speed traded.
    for (let a = 0; a < karts.length; a += 1) {
      for (let b = a + 1; b < karts.length; b += 1) {
        const ka = karts[a];
        const kb = karts[b];
        const dx = kb.x - ka.x;
        const dy = kb.y - ka.y;
        const d2 = dx * dx + dy * dy;
        const min = 44;
        if (d2 > 0.01 && d2 < min * min) {
          const d = Math.sqrt(d2);
          const push = ((min - d) / 2) * 0.8;
          const ux = dx / d;
          const uy = dy / d;
          ka.x -= ux * push; ka.y -= uy * push;
          kb.x += ux * push; kb.y += uy * push;
          const rel = (kb.vx - ka.vx) * ux + (kb.vy - ka.vy) * uy;
          if (rel < 0) {
            ka.vx += ux * rel * 0.42; ka.vy += uy * rel * 0.42;
            kb.vx -= ux * rel * 0.42; kb.vy -= uy * rel * 0.42;
            if (ka.isPlayer || kb.isPlayer) state.events.push({ type: 'bump', kart: 0 });
          }
        }
      }
    }

    // Item boxes.
    for (const box of boxes) {
      if (!box.active) {
        box.timer -= dt;
        if (box.timer <= 0) box.active = true;
        continue;
      }
      if (state.phase !== PHASE_RACING) continue;
      for (const kart of karts) {
        if (kart.finished || kart.item >= 0) continue;
        const dx = kart.x - box.x;
        const dy = kart.y - box.y;
        if (dx * dx + dy * dy < (ITEM.boxRadius + 20) ** 2) {
          box.active = false;
          box.timer = ITEM.boxRespawnSeconds;
          grantItem(kart);
          for (let n = 0; n < 10; n += 1) {
            const a = random() * Math.PI * 2;
            spawnParticle(box.x, box.y, Math.cos(a) * range(random, 50, 150),
              Math.sin(a) * range(random, 50, 150), range(random, 0.25, 0.55), 5, '#7dd3fc');
          }
          break;
        }
      }
    }

    // Oil slicks.
    for (let i = state.oils.length - 1; i >= 0; i -= 1) {
      const oil = state.oils[i];
      oil.life -= dt;
      oil.armT -= dt;
      if (oil.life <= 0) { state.oils.splice(i, 1); continue; }
      if (oil.armT > 0 || state.phase !== PHASE_RACING) continue;
      for (const kart of karts) {
        if (kart.finished || kart.spinT > 0) continue;
        const dx = kart.x - oil.x;
        const dy = kart.y - oil.y;
        if (dx * dx + dy * dy < ITEM.oilRadius ** 2 && Math.hypot(kart.vx, kart.vy) > 120) {
          spinKart(kart, oil.owner);
          state.oils.splice(i, 1);
          break;
        }
      }
    }

    // Rockets home on their target; a shield pops them harmlessly.
    for (let i = state.rockets.length - 1; i >= 0; i -= 1) {
      const r = state.rockets[i];
      r.life -= dt;
      r.armT -= dt;
      if (r.life <= 0) { state.rockets.splice(i, 1); continue; }
      const target = r.target >= 0 ? karts[r.target] : null;
      if (target && !target.finished) {
        const want = Math.atan2(target.y - r.y, target.x - r.x);
        r.angle += clamp(angleDiff(r.angle, want), -3.4 * dt, 3.4 * dt);
      }
      r.x += Math.cos(r.angle) * ITEM.rocketSpeed * dt;
      r.y += Math.sin(r.angle) * ITEM.rocketSpeed * dt;
      spawnParticle(r.x, r.y, range(random, -24, 24), range(random, -24, 24),
        range(random, 0.25, 0.5), range(random, 5, 9), 'rgba(226,232,240,0.9)', 12);
      if (r.armT > 0) continue;
      let hit = false;
      for (const kart of karts) {
        if (kart.i === r.owner || kart.finished) continue;
        const dx = kart.x - r.x;
        const dy = kart.y - r.y;
        if (dx * dx + dy * dy < 42 ** 2) {
          spinKart(kart, r.owner);
          hit = true;
          break;
        }
      }
      if (hit) state.rockets.splice(i, 1);
    }

    for (const p of particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) { p.active = false; continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.exp(-1.6 * dt);
      p.vy *= Math.exp(-1.6 * dt);
      p.size = Math.max(1, p.size + p.grow * dt);
    }

    updatePositions();
  }

  reset();
  return { state, track, reset, step, classification, updatePositions, announce, spawnParticle, useItem, grantItem };
}

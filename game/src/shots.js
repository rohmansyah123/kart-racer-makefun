// Deterministic screenshot scenes behind ?shot=grid|race|item|finish.
// Each stages the real world state by hand (grid slots, mid-race
// order, a boost + rocket moment, the results board) so the frame is
// exactly what playing looks like, with no input and no randomness
// beyond the fixed seed.
import { PHASE_COUNTDOWN, PHASE_FINISHED, PHASE_RACING } from './world.js';
import { SCREEN_RACE, SCREEN_RESULTS } from './render.js';

function place(world, kart, s, lateral, speed) {
  const p = world.track.pointAt(s, lateral);
  kart.x = p.x;
  kart.y = p.y;
  kart.angle = p.angle;
  kart.vx = Math.cos(p.angle) * speed;
  kart.vy = Math.sin(p.angle) * speed;
  kart.s = world.track.wrapS(s);
  kart.prevS = kart.s;
  kart.lateral = lateral;
  kart.sampleIndex = p.index;
  kart.progress = s;
  kart.lap = Math.min(3, Math.floor(Math.max(0, s) / world.track.length) + 1);
  kart.lapSeen = kart.lap;
  kart.steerVis = 0;
}

export function stageShot(name, world) {
  const { state } = world;
  const L = world.track.length;
  world.reset();

  if (name === 'grid') {
    state.phase = PHASE_COUNTDOWN;
    state.countdownT = 2.6;
    const grid = world.track.pointAt(-110, 0);
    return { screen: SCREEN_RACE, camera: { x: grid.x, y: grid.y, zoom: 0.78 }, animT: 1.25 };
  }

  if (name === 'race' || name === 'item') {
    state.phase = PHASE_RACING;
    // A believable mid-race pack on lap 2 (race) or the final lap (item).
    const base = name === 'race' ? L * 1.42 : L * 2.63;
    const order = [1, 2, 0, 3, 5, 4, 7, 6]; // kart indices, front to back
    const gaps = [0, -118, -238, -402, -560, -742, -940, -1150];
    const laterals = [-30, 38, -8, 46, -48, 18, -22, 52];
    const speeds = [512, 498, 526, 486, 472, 461, 448, 436];
    order.forEach((kartIndex, i) => {
      place(world, state.karts[kartIndex], base + gaps[i], laterals[i], speeds[i]);
    });
    state.time = name === 'race' ? 31.6 : 54.9;
    const player = state.karts[0];
    player.bestLap = 20.4;
    player.lapStart = state.time - 9.8;
    world.updatePositions();

    if (name === 'race') {
      player.item = 3; // rocket in the slot
      state.karts[2].shieldT = 6;
      state.karts[3].boostT = 1.4;
      // An oil slick waiting on the line ahead, item boxes nearby.
      const oilAt = world.track.pointAt(player.s + 330, 26);
      state.oils.push({ x: oilAt.x, y: oilAt.y, life: 20, owner: 2, armT: 0, wobble: 1.2 });
      state.message = '';
      return {
        screen: SCREEN_RACE,
        camera: { x: player.x + player.vx * 0.3, y: player.y + player.vy * 0.3, zoom: 0.9 },
        animT: 4.6,
      };
    }

    // item: the player is boosting on the final lap, rocket away,
    // shield up on the leader, oil dropped behind.
    player.boostT = 1.8;
    player.vx = Math.cos(player.angle) * 735;
    player.vy = Math.sin(player.angle) * 735;
    player.item = -1;
    player.drifting = false;
    state.karts[1].shieldT = 7;
    const rocketAt = world.track.pointAt(player.s + 150, -18);
    state.rockets.push({
      x: rocketAt.x, y: rocketAt.y, angle: rocketAt.angle,
      life: 5, owner: 0, target: 1, armT: 0,
    });
    const oilAt = world.track.pointAt(player.s - 120, 30);
    state.oils.push({ x: oilAt.x, y: oilAt.y, life: 20, owner: 0, armT: 0, wobble: 2.4 });
    for (let i = 0; i < 26; i += 1) {
      world.spawnParticle(
        player.x - Math.cos(player.angle) * (36 + i * 7),
        player.y - Math.sin(player.angle) * (36 + i * 7) + Math.sin(i * 1.7) * 9,
        -player.vx * 0.24, -player.vy * 0.24,
        0.55, 10 - i * 0.24, i % 3 ? '#ffb02e' : 'rgba(255,122,46,0.9)', 6,
      );
    }
    state.message = 'FINAL LAP!';
    state.messageT = 2;
    return {
      screen: SCREEN_RACE,
      camera: { x: player.x + player.vx * 0.3, y: player.y + player.vy * 0.3, zoom: 0.9 },
      animT: 7.9,
    };
  }

  // finish: the player crossed first; everyone has a time on the board.
  state.phase = PHASE_FINISHED;
  const finishOrder = [0, 1, 3, 2, 5, 4, 6, 7];
  const times = [62.8, 64.1, 65.7, 67.2, 69.4, 71.6, 74.3, 77.5];
  finishOrder.forEach((kartIndex, i) => {
    const kart = state.karts[kartIndex];
    place(world, kart, 3 * L + 90 - i * 130, [-24, 30, -42, 44, -10, 16, -34, 38][i], 380 - i * 22);
    kart.finished = true;
    kart.finishTime = times[i];
    kart.bestLap = 20.1 + i * 0.55;
    kart.lap = 3;
  });
  state.time = times[0];
  state.playerFinishPosition = 1;
  world.updatePositions();
  const player = state.karts[0];
  const confetti = ['#ffd23e', '#ff5d6c', '#38bdf8', '#34d399', '#f472b6'];
  for (let i = 0; i < 70; i += 1) {
    const a = (i / 70) * Math.PI * 2;
    world.spawnParticle(player.x + Math.cos(a) * (60 + (i % 7) * 26),
      player.y + Math.sin(a) * (44 + (i % 5) * 22),
      Math.cos(a) * 40, Math.sin(a) * 40 - 30, 1.4, 6, confetti[i % 5]);
  }
  const start = world.track.pointAt(60, 0);
  return {
    screen: SCREEN_RESULTS,
    camera: { x: start.x, y: start.y, zoom: 0.86 },
    results: world.classification(),
    animT: 10.4,
  };
}

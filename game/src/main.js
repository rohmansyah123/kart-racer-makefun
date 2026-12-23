// Boot and the one loop: input is read every frame, the world advances
// in fixed 1/60 s steps (several in a slow frame, none in a fast one),
// and the renderer paints what is there. Screens: title, race, paused,
// results. World events (pickup, boost, spin, lap, finish…) are turned
// into sound here, so the world itself stays silent and testable.
//
// ?seed=N fixes the AI/item randomness. ?shot=grid|race|item|finish
// (with &seed=N) stages that scene instead of running the loop, paints
// it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, PHASE_FINISHED, PHASE_RACING } from './world.js';
import {
  ACTION_CONFIRM, ACTION_ITEM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput,
} from './input.js';
import { createRenderer, SCREEN_PAUSED, SCREEN_RACE, SCREEN_RESULTS, SCREEN_TITLE } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas, world.track);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(ms) {
  try {
    window.localStorage.setItem(BEST_KEY, String(ms));
  } catch {
    // Storage can be off (private windows): the best then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, {
      screen: scene.screen,
      camera: scene.camera,
      results: scene.results,
      best: 0,
      animT: scene.animT,
      snap: true,
    });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let results = null;
  let accumulator = 0;
  let last = performance.now();
  let animT = 0;
  let itemQueued = false;
  let finishAnnounced = false;

  function startRace() {
    world.reset();
    results = null;
    finishAnnounced = false;
    itemQueued = false;
    screen = SCREEN_RACE;
    status.textContent = 'Race starting. Three laps against seven rivals.';
  }

  function handleEvents() {
    for (const event of world.state.events) {
      const mine = event.kart === 0;
      if (event.type === 'countdown') audio.countdown(false);
      else if (event.type === 'go') audio.countdown(true);
      else if (event.type === 'pickup' && mine) audio.pickup();
      else if (event.type === 'boost' && mine) audio.boost();
      else if (event.type === 'shield' && mine) audio.shield();
      else if (event.type === 'oil' && mine) audio.oil();
      else if (event.type === 'rocket') audio.rocket();
      else if (event.type === 'spin' && (mine || event.by === 0)) audio.spin();
      else if (event.type === 'shieldBlock' && mine) audio.shield();
      else if (event.type === 'bump') audio.bump();
      else if (event.type === 'lap') audio.lap(false);
      else if (event.type === 'finalLap') audio.lap(true);
      else if (event.type === 'finish' && mine && !finishAnnounced) {
        finishAnnounced = true;
        const player = world.state.karts[0];
        audio.fanfare(player.position === 1);
        const ms = Math.round(player.finishTime * 1000);
        if (best === 0 || ms < best) {
          best = ms;
          saveBest(ms);
        }
        status.textContent = `Finished in position ${player.position} of 8.`;
      }
    }
    world.state.events.length = 0;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    let dt = (now - last) / 1000;
    last = now;
    if (dt > MAX_FRAME) dt = MAX_FRAME;
    if (screen !== SCREEN_PAUSED) animT += dt;

    const actions = input.takeActions();
    if (actions) audio.unlock();
    if (actions & ACTION_MUTE) audio.toggleMuted();

    if (screen === SCREEN_TITLE) {
      if (actions & ACTION_CONFIRM) startRace();
    } else if (screen === SCREEN_RACE) {
      if (actions & ACTION_PAUSE) screen = SCREEN_PAUSED;
      else if (actions & ACTION_RESTART) startRace();
      if (actions & ACTION_ITEM) itemQueued = true;
    } else if (screen === SCREEN_PAUSED) {
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) screen = SCREEN_RACE;
      else if (actions & ACTION_RESTART) startRace();
    } else if (screen === SCREEN_RESULTS) {
      if (actions & (ACTION_RESTART | ACTION_CONFIRM)) startRace();
    }

    if (screen === SCREEN_RACE || screen === SCREEN_RESULTS) {
      accumulator += dt;
      while (accumulator >= STEP) {
        accumulator -= STEP;
        const control = { ...input.control(), useItem: itemQueued };
        itemQueued = false;
        world.step(STEP, control);
        if (world.state.phase === PHASE_FINISHED && screen === SCREEN_RACE) {
          results = world.classification();
          screen = SCREEN_RESULTS;
        }
      }
      handleEvents();
    } else {
      world.state.events.length = 0;
    }

    const player = world.state.karts[0];
    const speed = Math.hypot(player.vx, player.vy);
    audio.engine(Math.min(1, speed / 790),
      screen === SCREEN_RACE && world.state.phase === PHASE_RACING);

    renderer.draw(world.state, {
      screen,
      best,
      results: screen === SCREEN_RESULTS ? (results || world.classification()) : null,
      animT,
      snap: false,
    });
  }
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();

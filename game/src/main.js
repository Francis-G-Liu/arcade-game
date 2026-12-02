// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), sounds
// answer the world's events, and the renderer paints what is there. Screens:
// title, play, paused, game over. Restarts are instant — one press and the
// ship is flying again. A breath of hitstop freezes the world on big events
// so kills land with weight.
//
// ?seed=N fixes the swarm patterns. ?shot=combat|title|boss|over (with
// &seed=N) stages that scene instead of running the loop, paints it twice
// and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './rng.js';
import {
  createWorld, EVENT_BOSS_BURST, EVENT_BOSS_DOWN, EVENT_BOSS_WARN, EVENT_DASH,
  EVENT_GEM, EVENT_GRAZE, EVENT_KILL, EVENT_NOVA, EVENT_OVER, EVENT_PLAYER_HIT,
  EVENT_POWERUP, EVENT_SHIELD_POP, EVENT_SHOOT, EVENT_WAVE_CLEAR,
} from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;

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
    renderer.draw(world.state, scene.screen, scene.best, null, false, scene.newBest);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, renderer.toField);
  const audio = createAudio();
  let screen = SCREEN_TITLE;
  let best = readBest();
  let newBest = false;
  let accumulator = 0;
  let hitstop = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    hitstop = 0;
    newBest = false;
    screen = SCREEN_PLAY;
    audio.unlock();
    audio.startMusic();
    audio.setIntensity(1);
    announce('Flying. Wave 1. Blast the swarm, chain the gems. ' + world.state.lives + ' lives.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    newBest = world.state.score > best && world.state.score > 0;
    if (newBest) {
      best = world.state.score;
      saveBest(best);
    }
    audio.stopMusic();
    audio.gameOver();
    announce('Game over. ' + world.state.deathCause + ' Final score ' + world.state.score + '. Best ' + best + '.');
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Flying.');
    }
  }

  function react(events) {
    if (events & EVENT_SHOOT) audio.shoot();
    if (events & EVENT_KILL) audio.kill();
    if (events & EVENT_BOSS_DOWN) { audio.bigKill(); hitstop = Math.max(hitstop, 0.09); }
    if (events & EVENT_GEM) audio.gem(world.state.chain);
    if (events & EVENT_GRAZE) audio.graze();
    if (events & EVENT_POWERUP) audio.powerup();
    if (events & EVENT_DASH) audio.dash();
    if (events & EVENT_NOVA) { audio.nova(); hitstop = Math.max(hitstop, 0.05); }
    if (events & EVENT_SHIELD_POP) audio.shieldPop();
    if (events & EVENT_WAVE_CLEAR) {
      audio.waveClear();
      audio.setIntensity(world.state.wave);
      announce('Wave ' + world.state.wave + ' clear. Score ' + world.state.score + '.');
    }
    if (events & EVENT_BOSS_WARN) {
      audio.bossWarn();
      announce('Warning: the Dreadnought approaches.');
    }
    if (events & EVENT_BOSS_BURST) audio.bossBurst();
    if (events & EVENT_PLAYER_HIT) {
      audio.playerHit();
      hitstop = Math.max(hitstop, 0.07);
      if (!(events & EVENT_OVER)) {
        announce('Ship lost! ' + world.state.lives + (world.state.lives === 1 ? ' life left.' : ' lives left.'));
      }
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { moveX: 0, moveY: 0, aimX: 640, aimY: 200, firing: false, dash: false, nova: false }, true);
      return;
    }
    if (screen === SCREEN_OVER) {
      // The battlefield freezes; only the effects settle.
      world.state.time += STEP;
      world.state.fx.step(STEP);
      return;
    }
    const events = world.step(STEP, input.read(), false);
    react(events);
    if (events & EVENT_OVER) endGame();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (hitstop > 0) {
      hitstop -= dt;
      accumulator = 0;
    } else if (screen !== SCREEN_PAUSED) {
      accumulator += dt;
      while (accumulator >= STEP && screen !== SCREEN_PAUSED) {
        step();
        accumulator -= STEP;
        if (hitstop > 0) { accumulator = 0; break; }
      }
    } else {
      accumulator = 0;
    }
    if (screen === SCREEN_PLAY) audio.tick(dt);
    renderer.draw(world.state, screen, best, input.aim, audio.muted, newBest);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  // A small handle for play-testing tools; the game never reads it.
  window.__lumenfall = { world, getScreen: () => screen };

  announce('LUMENFALL. Click or press Enter to launch.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();

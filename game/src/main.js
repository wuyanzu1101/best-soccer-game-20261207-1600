// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps, and the renderer paints what is there. Screens: title, play, paused, full time.
//
// ?seed=N fixes the match. ?shot=cover|goal|duel|fulltime (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_FULLTIME, EVENT_GOAL_AWAY, EVENT_GOAL_HOME, EVENT_KICK, EVENT_TACKLE } from './world.js';
import { ACTION_PAUSE, ACTION_RESTART, ACTION_START, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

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
    // Storage can be off: the best score then lasts this visit only.
  }
}

// A handle for scripted play-tests (and nothing else): the live state and screen.
window.__match = {
  state: world.state,
  screen: () => currentScreen,
};

let currentScreen = SCREEN_TITLE;

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, 0, readBest());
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
  let accumulator = 0;
  let last = performance.now();
  let charge = 0;
  let prevShootHeld = false;

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    currentScreen = screen;
    audio.unlock();
    audio.whistle(false);
    announce('Kickoff. Ember Rovers versus Harbour Blues.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    currentScreen = screen;
    audio.whistle(true);
    const homeGoals = world.state.score.home;
    if (homeGoals > best) {
      best = homeGoals;
      saveBest(best);
    }
    const { home, away } = world.state.score;
    announce(`Full time. Ember Rovers ${home}, Harbour Blues ${away}.`);
  }

  function playStep(dt) {
    const move = input.move();
    const shootRelease = input.takeShootRelease();
    const click = input.takeClick();
    const frameInput = {
      move,
      sprint: input.sprint(),
      shootRelease,
      pass: null,
    };
    if (click) {
      const controlled = world.state.players[world.state.controlled];
      if (world.state.ball.owner === controlled) {
        frameInput.pass = click;
      } else {
        // Switch control to the home player nearest the click.
        let bestIdx = world.state.controlled;
        let bestD = Infinity;
        world.state.players.forEach((p, i) => {
          if (p.team !== 'home' || p.role === 'GK') return;
          const d = Math.hypot(p.x - click.x, p.y - click.y);
          if (d < bestD) {
            bestD = d;
            bestIdx = i;
          }
        });
        world.state.controlled = bestIdx;
      }
    }
    const events = world.step(dt, frameInput);
    if (events & (EVENT_GOAL_HOME | EVENT_GOAL_AWAY)) {
      audio.goal();
      const scorer = events & EVENT_GOAL_HOME ? 'Ember Rovers' : 'Harbour Blues';
      announce(`Goal! ${scorer} score. ${world.state.score.home} - ${world.state.score.away}.`);
    } else if (events & EVENT_FULLTIME) {
      endGame();
    }
    if (events & EVENT_KICK) audio.kick(0.4 + charge * 0.6);
    if (events & EVENT_TACKLE) audio.tackle();
    return events;
  }

  function handleActions() {
    const actions = input.takeActions();
    const shootHeld = input.shootHeld();
    if (shootHeld && !prevShootHeld) audio.unlock();
    prevShootHeld = shootHeld;
    if (actions & ACTION_START && screen === SCREEN_TITLE) startGame();
    else if (actions & ACTION_RESTART && (screen === SCREEN_OVER || screen === SCREEN_PAUSED)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      currentScreen = screen;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_START) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      currentScreen = screen;
      announce('Playing.');
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_PLAY) {
      charge = input.charge(STEP);
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        playStep(STEP);
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
      charge = 0;
    }
    renderer.draw(world.state, screen, charge, best);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      currentScreen = screen;
      announce('Paused.');
    }
  });

  announce('Sunday League Strikers. Press Enter or click to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();

// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between five screens: title, play, paused, result and cup.
//
// ?seed=N fixes the match. ?shot=start|play|goal|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import {
  EVENT_FULLTIME, EVENT_GOAL_AWAY, EVENT_GOAL_HOME, EVENT_KICK, EVENT_POST, EVENT_SAVE,
  EVENT_TACKLE, EVENT_WHISTLE, createWorld,
} from './world.js';
import {
  ACTION_CLICK, ACTION_CONFIRM, ACTION_MUTE, ACTION_PASS, ACTION_PAUSE, ACTION_RESTART,
  ACTION_SHOOT_PRESS, ACTION_SHOOT_RELEASE, createInput,
} from './input.js';
import { createAudio } from './audio.js';
import {
  SCREEN_CUP, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_RESULT, SCREEN_TITLE,
  createRenderer,
} from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;
const NEUTRAL_INPUT = {
  dir: { x: 0, y: 0 }, sprint: false, pass: false,
  shootPress: false, shootRelease: false, shootHeld: false,
  mouse: { x: 640, y: 400 }, mouseMovedRecently: false,
};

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
    // Storage can be off (private windows): the best then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, scene.showHowTo, { x: 640, y: 400 }, 1.2);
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
  let showHowTo = false;
  let accumulator = 0;
  let last = performance.now();
  let lastMouse = { x: 640, y: 400 };
  let mouseMovedAt = -10;
  let nowSec = 0;
  // Edge-triggered actions (pass, shoot) are one-shot, but a frame does not always run
  // a world step: carry them until the first step of a later frame consumes them.
  let pendingEdges = 0;
  const EDGE_MASK = ACTION_PASS | ACTION_SHOOT_PRESS | ACTION_SHOOT_RELEASE;

  world.setDemo(true);
  world.resetMatch(0);

  function announce(message) {
    status.textContent = message;
  }

  function handleEvents(events) {
    if (events & EVENT_KICK) audio.kick(0.6);
    if (events & EVENT_GOAL_HOME) {
      audio.cheer();
      audio.goalJingle();
    }
    if (events & EVENT_GOAL_AWAY) audio.cheer();
    if (events & EVENT_SAVE) audio.bounce();
    if (events & EVENT_TACKLE) audio.tackle();
    if (events & EVENT_POST) audio.bounce();
    if (events & EVENT_WHISTLE) {
      audio.whistle(world.state.phase === 'fulltime' ? 3 : 1);
    }
    if (events & EVENT_FULLTIME) {
      audio.stopCrowd();
      if (world.state.winner === 'home') {
        best = Math.max(best, world.state.roundIndex + 1);
        saveBest(best);
      }
      screen = SCREEN_RESULT;
      const s = world.state.score;
      announce(`Full time. Falcons ${s.home}, Wolves ${s.away}.`);
    }
  }

  function startCup() {
    audio.unlock();
    audio.startCrowd();
    world.setDemo(false);
    world.resetMatch(0);
    screen = SCREEN_PLAY;
    announce('Cup started. Quarter-final against the Wolves.');
  }

  function startMatch(roundIndex) {
    audio.unlock();
    audio.startCrowd();
    world.setDemo(false);
    world.resetMatch(roundIndex);
    screen = SCREEN_PLAY;
  }

  function quitToMenu() {
    audio.stopCrowd();
    world.setDemo(true);
    world.resetMatch(0);
    showHowTo = false;
    screen = SCREEN_TITLE;
    announce('Golden Boot Derby. Press Space or click Start Cup.');
  }

  function buttonAt(buttons, mouse) {
    return buttons.find((b) => mouse.x >= b.x && mouse.x <= b.x + b.w && mouse.y >= b.y && mouse.y <= b.y + b.h);
  }

  function handleButtons(actions, mouse) {
    if (!(actions & ACTION_CONFIRM)) return;
    if (showHowTo) {
      showHowTo = false;
      return;
    }
    const buttons = renderer.layoutButtons(screen, world.state);
    // A click only picks the button under the mouse; Enter/Space picks the button under
    // the mouse or, failing that, the primary one. A click that misses every button
    // must never fall through to the primary button.
    const clicked = buttonAt(buttons, mouse);
    const chosen = (actions & ACTION_CLICK) ? clicked : (clicked || buttons.find((b) => b.primary));
    if (!chosen) return;
    audio.click();
    if (screen === SCREEN_TITLE) {
      if (chosen.id === 'start') startCup();
      else if (chosen.id === 'howto') showHowTo = true;
    } else if (screen === SCREEN_PAUSED) {
      if (chosen.id === 'resume') screen = SCREEN_PLAY;
      else if (chosen.id === 'restart') startMatch(world.state.roundIndex);
      else if (chosen.id === 'menu') quitToMenu();
    } else if (screen === SCREEN_RESULT) {
      if (chosen.id === 'next') startMatch(world.state.roundIndex + 1);
      else if (chosen.id === 'cup') screen = SCREEN_CUP;
      else if (chosen.id === 'rematch') startMatch(world.state.roundIndex);
      else if (chosen.id === 'menu') quitToMenu();
    } else if (screen === SCREEN_CUP) {
      if (chosen.id === 'again') startCup();
      else if (chosen.id === 'menu') quitToMenu();
    }
  }

  function handleActions(actions) {
    const mouse = input.mouse();
    if (mouse.x !== lastMouse.x || mouse.y !== lastMouse.y) {
      mouseMovedAt = nowSec;
      lastMouse = { x: mouse.x, y: mouse.y };
    }
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Muted.' : 'Sound on.');
    }
    if (screen === SCREEN_PLAY) {
      if (actions & ACTION_PAUSE) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
        return;
      }
    } else if (screen === SCREEN_PAUSED) {
      if (actions & ACTION_PAUSE) {
        screen = SCREEN_PLAY;
        announce('Playing.');
        return;
      }
      if (actions & ACTION_RESTART) {
        startMatch(world.state.roundIndex);
        return;
      }
    } else if (screen === SCREEN_RESULT || screen === SCREEN_CUP) {
      if (actions & ACTION_RESTART) {
        startMatch(world.state.roundIndex);
        return;
      }
    }
    if (screen === SCREEN_TITLE && (actions & ACTION_SHOOT_PRESS)) {
      startCup();
      return;
    }
    if ((screen === SCREEN_RESULT || screen === SCREEN_CUP) && (actions & ACTION_SHOOT_PRESS)) {
      handleButtons(actions | ACTION_CONFIRM, mouse);
      return;
    }
    handleButtons(actions, mouse);
  }

  function stepWorld(actions) {
    if (screen === SCREEN_TITLE) {
      handleEvents(world.step(STEP, NEUTRAL_INPUT));
      return;
    }
    if (screen === SCREEN_PLAY) {
      const dir = input.direction();
      const mouse = input.mouse();
      const wi = {
        dir, sprint: input.sprint(),
        pass: Boolean(actions & ACTION_PASS),
        shootPress: Boolean(actions & ACTION_SHOOT_PRESS),
        shootRelease: Boolean(actions & ACTION_SHOOT_RELEASE),
        shootHeld: input.shootHeldNow(),
        mouse, mouseMovedRecently: nowSec - mouseMovedAt < 2,
      };
      window.__soccer.debug.lastActions = actions;
      window.__soccer.debug.lastWorldInput = { ...wi, mouse: { ...mouse } };
      if (actions & EDGE_MASK) window.__soccer.debug.lastEdgeStep = { actions, at: nowSec };
      handleEvents(world.step(STEP, wi));
      return;
    }
    if (screen === SCREEN_RESULT || screen === SCREEN_CUP) {
      handleEvents(world.step(STEP, NEUTRAL_INPUT));
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    nowSec = now / 1000;
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = input.takeActions();
    pendingEdges |= actions & EDGE_MASK;
    if (actions & EDGE_MASK) window.__soccer.debug.lastEdgeFrame = { actions, at: nowSec };
    handleActions(actions);
    if (screen !== SCREEN_PAUSED) {
      let first = true;
      while (accumulator >= STEP) {
        // Edge-triggered actions fire once, on the first step that runs.
        stepWorld(first ? (actions | pendingEdges) : (actions & ~EDGE_MASK));
        if (first) pendingEdges = 0;
        first = false;
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, showHowTo, input.mouse(), nowSec);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  // A small handle for automated play-testing; the game never reads it.
  window.__soccer = {
    get screen() { return screen; },
    get state() { return world.state; },
    get best() { return best; },
    get mouse() { return input.mouse(); },
    world,
    startCup,
    debug: {
      setClock(seconds) { world.state.clock = seconds; },
      setScore(home, away) { world.state.score = { home, away }; },
      lastActions: 0,
      lastWorldInput: null,
      lastEdgeFrame: null,
      lastEdgeStep: null,
    },
  };

  announce('Golden Boot Derby. Press Space or click Start Cup.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();

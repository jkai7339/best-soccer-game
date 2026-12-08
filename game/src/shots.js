// The screenshot scenes behind ?shot=start|play|goal|end. Each one plays the real rules
// forward from a fresh world, steered by a simple autopilot (chase the ball, dribble
// upfield, shoot in range), so the frame is what a short game really looks like and the
// same seed always gives the same frame.
import { GOAL, PITCH, STEP } from './config.js';
import { SCREEN_CUP, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const SAMPLE = STEP;
const goalCentreY = () => PITCH.y + PITCH.height / 2;

/** Drive the controlled Falcon like a keen beginner: chase the ball, dribble at the goal. */
function autopilot(world) {
  const s = world.state;
  const ball = s.ball;
  const me = s.controlled >= 0 ? s.players[s.controlled] : null;
  const input = {
    dir: { x: 0, y: 0 }, sprint: false, pass: false,
    shootPress: false, shootRelease: false, shootHeld: false,
    mouse: { x: PITCH.x + PITCH.width, y: goalCentreY() }, mouseMovedRecently: false,
  };
  if (!me) return input;
  const hasBall = ball.owner === me;
  const goalX = PITCH.x + PITCH.width;
  if (hasBall) {
    const dGoal = Math.hypot(goalX - me.x, goalCentreY() - me.y);
    if (dGoal < 300) {
      // Charge briefly, then shoot at a corner.
      autopilot._charge = (autopilot._charge || 0) + 1;
      input.shootHeld = true;
      if (autopilot._charge === 1) input.shootPress = true;
      input.mouse = { x: goalX, y: goalCentreY() + (me.y > goalCentreY() ? -58 : 58) };
      input.mouseMovedRecently = true;
      if (autopilot._charge > 24) {
        input.shootRelease = true;
        input.shootHeld = false;
        autopilot._charge = 0;
      }
      input.dir = { x: 0, y: 0 };
      return input;
    }
    autopilot._charge = 0;
    const dx = goalX - me.x;
    const dy = goalCentreY() - me.y;
    const len = Math.hypot(dx, dy) || 1;
    input.dir = { x: dx / len, y: dy / len };
    input.sprint = true;
    // Pass if a Wolf is right on top of us.
    let nearest = Infinity;
    for (const p of s.players) {
      if (p.team === 'away') nearest = Math.min(nearest, Math.hypot(p.x - me.x, p.y - me.y));
    }
    if (nearest < 46) {
      input.pass = true;
      input.mouse = { x: me.x + 260, y: me.y + (me.y > goalCentreY() ? -120 : 120) };
    }
    return input;
  }
  autopilot._charge = 0;
  const dx = ball.x - me.x;
  const dy = ball.y - me.y;
  const len = Math.hypot(dx, dy) || 1;
  input.dir = { x: dx / len, y: dy / len };
  input.sprint = len > 120;
  return input;
}

function run(world, seconds, stopWhen) {
  const steps = Math.floor(seconds / SAMPLE);
  for (let i = 0; i < steps; i += 1) {
    world.step(SAMPLE, autopilot(world));
    if (stopWhen && stopWhen(world.state)) return true;
  }
  return false;
}

/** Set `world` to the named scene and return the screen to draw over it. */
export function stageShot(name, world) {
  autopilot._charge = 0;
  if (name === 'start') {
    world.setDemo(true);
    world.resetMatch(0);
    run(world, 6);
    return { screen: SCREEN_TITLE, best: 0, showHowTo: false };
  }
  world.setDemo(false);
  if (name === 'goal') {
    world.resetMatch(1);
    // A Falcons goal, so the banner celebrates the player's team.
    const scored = run(world, 240, (s) => s.phase === 'goal' && s.lastGoalTeam === 'home');
    if (!scored || world.state.phase !== 'goal') {
      // Scripted finish, in a fresh match: a real shot from the edge of the box,
      // through the real physics.
      world.resetMatch(1);
      const s = world.state;
      s.ball.owner = null;
      s.ball.x = PITCH.x + PITCH.width - 150;
      s.ball.y = goalCentreY() + 24;
      s.ball.vx = 760;
      s.ball.vy = -30;
      run(world, 3, (st) => st.phase === 'goal');
    }
    // Let the banner pop in and the confetti spread before the frame is taken.
    run(world, 0.55);
    return { screen: SCREEN_PLAY, best: 0, showHowTo: false };
  }
  if (name === 'end') {
    world.resetMatch(2);
    run(world, 260, (s) => s.phase === 'fulltime');
    const s = world.state;
    if (s.phase !== 'fulltime' || s.winner !== 'home') {
      // Stage a final win through the game's own full-time path.
      s.phase = 'play';
      s.overtime = false;
      s.score = { home: 3, away: 1 };
      s.clock = 0.001;
      world.step(SAMPLE, autopilot(world));
    }
    return { screen: SCREEN_CUP, best: 3, showHowTo: false };
  }
  // play: a mid-match frame, ball in the attacking third, a good way into the half.
  world.resetMatch(0);
  run(world, 75, (s) => s.clock <= 95 && s.ball.x > PITCH.x + PITCH.width * 0.62 && s.phase === 'play');
  return { screen: SCREEN_PLAY, best: 0, showHowTo: false };
}

export { SCREEN_CUP, SCREEN_PLAY, SCREEN_TITLE };

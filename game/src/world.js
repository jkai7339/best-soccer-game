// The match: physics, AI, kickoffs, goals and the clock. The world knows nothing about
// the screen; it returns an event bitmask each step and main.js turns events into sound
// and screen changes. All randomness comes from the seeded generator, so ?seed=N replays.
import {
  BALL, FORMATION, GOAL, MATCH_SECONDS, OVERTIME_SECONDS, PITCH, PLAYER, ROUNDS, STEP, TEAMS,
} from './config.js';

export const EVENT_GOAL_HOME = 1;
export const EVENT_GOAL_AWAY = 2;
export const EVENT_FULLTIME = 4;
export const EVENT_KICK = 8;
export const EVENT_SAVE = 16;
export const EVENT_TACKLE = 32;
export const EVENT_WHISTLE = 64;
export const EVENT_POST = 128;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
const goalY = () => ({ top: PITCH.y + (PITCH.height - GOAL.mouth) / 2, bottom: PITCH.y + (PITCH.height + GOAL.mouth) / 2 });
const goalCentreY = () => PITCH.y + PITCH.height / 2;

function makePlayers(teamKey, random) {
  const attackingRight = teamKey === 'home';
  return FORMATION.map((spot, i) => {
    const fx = attackingRight ? spot.x : 1 - spot.x;
    const x = PITCH.x + fx * PITCH.width;
    const y = PITCH.y + spot.y * PITCH.height;
    return {
      team: teamKey, role: spot.role, num: teamKey === 'home' ? [1, 2, 3, 8, 9][i] : [1, 4, 5, 10, 11][i],
      x, y, vx: 0, vy: 0, homeX: x, homeY: y,
      fx: attackingRight ? 1 : -1, fy: 0,
      tackleCd: 0, stun: 0, decideAt: random.range(0, 0.4), kickCd: 0,
      isGK: spot.role === 'GK',
    };
  });
}

export function createWorld(random) {
  const state = {
    phase: 'kickoff', // kickoff | play | goal | fulltime
    roundIndex: 0,
    score: { home: 0, away: 0 },
    clock: MATCH_SECONDS,
    overtime: false,
    kickoffTeam: 'home',
    phaseTimer: 0,
    countdown: 0,
    players: [],
    ball: { x: 0, y: 0, vx: 0, vy: 0, owner: null, spin: 0, kind: null },
    controlled: -1,
    charge: 0,
    charging: false,
    stats: {
      shots: { home: 0, away: 0 },
      onTarget: { home: 0, away: 0 },
      possession: { home: 0, away: 0 },
    },
    particles: [],
    shake: 0,
    crowdExcite: 0,
    banner: null, // { text, sub, t, dur }
    winner: null, // 'home' | 'away' | 'draw'
    lastGoalTeam: null,
    demo: false,
  };

  function centreSpot() {
    return { x: PITCH.x + PITCH.width / 2, y: goalCentreY() };
  }

  function resetPositions(kickoffTeam) {
    state.players = [...makePlayers('home', random), ...makePlayers('away', random)];
    const c = centreSpot();
    state.ball.x = c.x;
    state.ball.y = c.y;
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.ball.kind = null;
    const taker = state.players.find((p) => p.team === kickoffTeam && p.role === 'FW');
    taker.x = c.x - (kickoffTeam === 'home' ? 26 : -26);
    taker.y = c.y;
    state.ball.owner = taker;
    state.ball.owner.fx = kickoffTeam === 'home' ? 1 : -1;
    state.controlled = -1;
    state.charge = 0;
    state.charging = false;
    pickControlled(true);
  }

  function resetMatch(roundIndex) {
    state.roundIndex = roundIndex;
    state.score = { home: 0, away: 0 };
    state.clock = MATCH_SECONDS;
    state.overtime = false;
    state.kickoffTeam = 'home';
    state.winner = null;
    state.lastGoalTeam = null;
    state.banner = null;
    state.particles.length = 0;
    state.crowdExcite = 0;
    state.shake = 0;
    state.stats = { shots: { home: 0, away: 0 }, onTarget: { home: 0, away: 0 }, possession: { home: 0, away: 0 } };
    state.phase = 'kickoff';
    state.phaseTimer = 1.4;
    state.countdown = 0;
    resetPositions('home');
  }

  function pickControlled(force) {
    if (state.demo) {
      state.controlled = -1;
      return;
    }
    const ball = state.ball;
    if (ball.owner && ball.owner.team === 'home' && !ball.owner.isGK) {
      state.controlled = state.players.indexOf(ball.owner);
      return;
    }
    let best = -1;
    let bestD = Infinity;
    state.players.forEach((p, i) => {
      if (p.team !== 'home' || p.isGK) return;
      const d = dist(p.x, p.y, ball.x, ball.y);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    });
    if (force || state.controlled < 0) {
      state.controlled = best;
      return;
    }
    const cur = state.players[state.controlled];
    const curD = cur ? dist(cur.x, cur.y, ball.x, ball.y) : Infinity;
    if (bestD + 40 < curD) state.controlled = best;
  }

  function addParticles(x, y, colour, count, speed, life, size, grav = 0) {
    for (let i = 0; i < count; i += 1) {
      if (state.particles.length > 320) return;
      const a = random.range(0, Math.PI * 2);
      const s = random.range(speed * 0.3, speed);
      state.particles.push({
        x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - speed * 0.4,
        life: random.range(life * 0.6, life), maxLife: life,
        colour, size: random.range(size * 0.6, size * 1.4), grav,
      });
    }
  }

  function confetti(x, y) {
    const colours = ['#ffd23e', '#ffffff', '#2f7fe0', '#e0393e', '#7CFC9A'];
    for (let i = 0; i < 90; i += 1) {
      if (state.particles.length > 320) return;
      state.particles.push({
        x: x + random.range(-160, 160), y: y + random.range(-40, 40),
        vx: random.range(-70, 70), vy: random.range(-260, -60),
        life: random.range(1.2, 2.4), maxLife: 2.4,
        colour: colours[i % colours.length], size: random.range(3, 6), grav: 420,
      });
    }
  }

  function teamOf(player) {
    return player.team;
  }

  function goalTarget(team) {
    // The goal `team` attacks.
    return team === 'home'
      ? { x: PITCH.x + PITCH.width, y: goalCentreY() }
      : { x: PITCH.x, y: goalCentreY() };
  }

  function ownGoalX(team) {
    return team === 'home' ? PITCH.x : PITCH.x + PITCH.width;
  }

  function shoot(player, aimX, aimY, power) {
    const speed = BALL.shotMin + (BALL.shotMax - BALL.shotMin) * clamp(power, 0, 1);
    const dx = aimX - state.ball.x;
    const dy = aimY - state.ball.y;
    const len = Math.hypot(dx, dy) || 1;
    state.ball.vx = (dx / len) * speed;
    state.ball.vy = (dy / len) * speed;
    state.ball.owner = null;
    state.ball.kind = 'shot';
    state.stats.shots[player.team] += 1;
    const target = goalTarget(player.team);
    const crossingY = state.ball.y + (state.ball.vy / state.ball.vx) * (target.x - state.ball.x);
    const { top, bottom } = goalY();
    if (crossingY > top - 10 && crossingY < bottom + 10) state.stats.onTarget[player.team] += 1;
    addParticles(state.ball.x, state.ball.y, '#ffffff', 6, 120, 0.4, 3);
    return EVENT_KICK;
  }

  function passBall(player, dirX, dirY) {
    // Pick the teammate best aligned with the pass direction.
    let best = null;
    let bestScore = -Infinity;
    for (const mate of state.players) {
      if (mate.team !== player.team || mate === player) continue;
      const dx = mate.x - player.x;
      const dy = mate.y - player.y;
      const d = Math.hypot(dx, dy);
      if (d < 30 || d > 620) continue;
      const align = (dx * dirX + dy * dirY) / (d || 1);
      if (align < 0.25) continue;
      const openness = 1 - clamp(nearestOpponentDist(mate) / 220, 0, 1);
      const score = align * 1.6 + openness + (mate.role === 'FW' ? 0.25 : 0) - d / 900;
      if (score > bestScore) {
        bestScore = score;
        best = mate;
      }
    }
    let target;
    if (best) {
      const lead = 0.28;
      target = { x: best.x + best.vx * lead, y: best.y + best.vy * lead, mate: best };
    } else {
      // No teammate in that direction: knock it upfield, never through the goal.
      target = {
        x: clamp(player.x + dirX * 300, PITCH.x + 40, PITCH.x + PITCH.width - 40),
        y: clamp(player.y + dirY * 300, PITCH.y + 30, PITCH.y + PITCH.height - 30),
        mate: null,
      };
    }
    const dx = target.x - state.ball.x;
    const dy = target.y - state.ball.y;
    const d = Math.hypot(dx, dy) || 1;
    const speed = clamp(d * 2.1, 300, BALL.passSpeed);
    state.ball.vx = (dx / d) * speed;
    state.ball.vy = (dy / d) * speed;
    state.ball.owner = null;
    state.ball.kind = 'pass';
    if (target.mate && target.mate.team === 'home') {
      state.controlled = state.players.indexOf(target.mate);
    }
    addParticles(state.ball.x, state.ball.y, '#e8f5ec', 4, 90, 0.3, 2.5);
    return EVENT_KICK;
  }

  function nearestOpponentDist(player) {
    let best = Infinity;
    for (const p of state.players) {
      if (p.team === player.team) continue;
      best = Math.min(best, dist(p.x, p.y, player.x, player.y));
    }
    return best;
  }

  function tryTackle(player) {
    if (player.tackleCd > 0 || player.stun > 0) return 0;
    player.tackleCd = PLAYER.tackleCooldown;
    const carrier = state.ball.owner;
    if (!carrier || carrier.team === player.team) return 0;
    const d = dist(player.x, player.y, carrier.x, carrier.y);
    if (d > PLAYER.tackleRange + 14) {
      // A lunge anyway: it costs a beat but can close the gap.
      const dx = carrier.x - player.x;
      const dy = carrier.y - player.y;
      const len = Math.hypot(dx, dy) || 1;
      player.vx += (dx / len) * PLAYER.tackleLunge * 0.5;
      player.vy += (dy / len) * PLAYER.tackleLunge * 0.5;
      return EVENT_TACKLE;
    }
    const dx = carrier.x - player.x;
    const dy = carrier.y - player.y;
    const len = Math.hypot(dx, dy) || 1;
    player.vx += (dx / len) * PLAYER.tackleLunge;
    player.vy += (dy / len) * PLAYER.tackleLunge;
    if (random.next() < 0.62) {
      const a = random.range(0, Math.PI * 2);
      state.ball.vx = Math.cos(a) * 240;
      state.ball.vy = Math.sin(a) * 240;
      state.ball.owner = null;
      state.ball.kind = null;
      carrier.stun = 0.45;
      addParticles(carrier.x, carrier.y, '#ffffff', 8, 140, 0.35, 3);
      return EVENT_TACKLE;
    }
    return EVENT_TACKLE;
  }

  function movePlayer(p, dirX, dirY, sprint, dt, speedMul) {
    if (p.stun > 0) {
      p.stun -= dt;
      dirX = 0;
      dirY = 0;
    }
    // The caller's vector length is a speed fraction (1 = full speed): the human input is
    // normalised, while the AI passes a delta that shrinks as it nears its target, so
    // players ease into position instead of oscillating around it.
    const len = Math.hypot(dirX, dirY);
    const mag = len > 0.01 ? Math.min(1, Math.max(0.15, len)) : 0;
    // Dribbling slows a player down, so a defender can catch a carrier from behind.
    const dribbling = state.ball.owner === p ? 0.88 : 1;
    const max = (sprint ? PLAYER.sprint : PLAYER.speed) * speedMul * (len > 0.01 ? mag : 0) * dribbling;
    const nx = len > 0 ? dirX / len : 0;
    const ny = len > 0 ? dirY / len : 0;
    p.vx += nx * PLAYER.accel * dt;
    p.vy += ny * PLAYER.accel * dt;
    // Friction when no input.
    if (len === 0) {
      const damp = Math.exp(-8 * dt);
      p.vx *= damp;
      p.vy *= damp;
    }
    const sp = Math.hypot(p.vx, p.vy);
    if (sp > max) {
      p.vx = (p.vx / sp) * max;
      p.vy = (p.vy / sp) * max;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    // Players stay on the pitch — and a ball carrier is kept far enough from the goal
    // line that the ball at their feet can never cross it while owned: goals come from
    // shots, passes and loose balls, never from walking it in.
    const carrying = state.ball.owner === p;
    const minX = carrying ? PITCH.x + 19 : PITCH.x + 4;
    const maxX = carrying ? PITCH.x + PITCH.width - 19 : PITCH.x + PITCH.width - 4;
    p.x = clamp(p.x, minX, maxX);
    p.y = clamp(p.y, PITCH.y - 14, PITCH.y + PITCH.height + 14);
    if (sp > 60) {
      p.fx = p.vx / sp;
      p.fy = p.vy / sp;
    }
    if (sprint && sp > PLAYER.speed * 0.9 && random.next() < dt * 14) {
      addParticles(p.x, p.y + 10, '#cfe8d4', 1, 40, 0.35, 2.5);
    }
  }

  function aiThink(p, dt) {
    const diff = ROUNDS[state.roundIndex];
    const ball = state.ball;
    const speedMul = p.team === 'away' ? diff.aiSpeed : 1;
    const attackingRight = p.team === 'home';
    const attackDir = attackingRight ? 1 : -1;
    const target = goalTarget(p.team);
    const myGoalX = ownGoalX(p.team);

    if (p.isGK) {
      // Hold the line, track the ball, collect loose balls near the goal, charge a carrier
      // who gets very close, and dive at a shot's crossing point. The keeper never
      // wanders far from the line: a rushed keeper is a beaten keeper.
      const gx = myGoalX + (attackingRight ? 8 : -8);
      const { top, bottom } = goalY();
      const ballDistGoal = Math.abs(ball.x - myGoalX);
      // A keeper who catches a loose ball distributes it upfield.
      if (ball.owner === p) {
        if (p.kickCd <= 0) {
          passBall(p, attackDir, clamp((goalCentreY() - p.y) / 300, -0.5, 0.5));
          p.kickCd = 1.2;
        }
        movePlayer(p, 0, 0, false, dt, 1);
        return;
      }
      // A fast shot on target: dive at where it will cross the line.
      if (!ball.owner && Math.hypot(ball.vx, ball.vy) > 300) {
        const headingAtGoal = p.team === 'home' ? ball.vx < 0 : ball.vx > 0;
        if (headingAtGoal && ballDistGoal < 400) {
          const t = (myGoalX - ball.x) / (ball.vx || 1);
          const crossY = ball.y + ball.vy * t;
          if (t > 0 && t < 0.6 && crossY > top - 24 && crossY < bottom + 24) {
            // The keeper guesses the corner and can be wrong by a step.
            const diveY = crossY + random.range(-24, 24);
            movePlayer(p, (gx - p.x) * 0.4, diveY - p.y, true, dt, speedMul * 1.1);
            return;
          }
        }
      }
      // A loose ball near the goal: get goal-side of it and cut it out, leading its path.
      if (!ball.owner && ballDistGoal < 320) {
        const speed = Math.hypot(ball.vx, ball.vy);
        const headingAtGoal = p.team === 'home' ? ball.vx < -60 : ball.vx > 60;
        if (headingAtGoal && speed > 120) {
          const t = clamp((myGoalX - ball.x) / (ball.vx || 1), 0, 1.2);
          const crossY = ball.y + ball.vy * t;
          movePlayer(p, (gx - p.x) * 0.5, crossY - p.y, true, dt, speedMul * 1.25);
        } else {
          const lead = 0.25;
          movePlayer(p, (ball.x + ball.vx * lead) - p.x, (ball.y + ball.vy * lead) - p.y, true, dt, speedMul * 1.15);
        }
        return;
      }
      // A carrier bearing down on the goal gets charged, not watched.
      if (ball.owner && ball.owner.team !== p.team && ballDistGoal < 150) {
        movePlayer(p, ball.owner.x - p.x, ball.owner.y - p.y, true, dt, speedMul * 1.15);
        if (dist(p.x, p.y, ball.owner.x, ball.owner.y) < PLAYER.tackleRange) tryTackle(p);
        return;
      }
      const wantY = clamp(ball.y * 0.7 + goalCentreY() * 0.3, top + 20, bottom - 20);
      const wantX = gx + clamp((ball.x - myGoalX) * 0.06, -14, 14);
      movePlayer(p, (wantX - p.x) * 0.09, (wantY - p.y) * 0.09, false, dt, speedMul);
      return;
    }

    const isCarrier = ball.owner === p;
    // A loose ball rolling past: the nearest teammate to its path steps in to cut it out,
    // so passes find feet instead of rolling on into the goal.
    if (!ball.owner && !isCarrier) {
      const speed = Math.hypot(ball.vx, ball.vy);
      if (speed > 140) {
        const t = clamp(((p.x - ball.x) * ball.vx + (p.y - ball.y) * ball.vy) / (speed * speed), 0, 1.1);
        const ix = ball.x + ball.vx * t;
        const iy = ball.y + ball.vy * t;
        const dPath = dist(p.x, p.y, ix, iy);
        if (dPath < 70) {
          let closest = true;
          for (const mate of state.players) {
            if (mate.team !== p.team || mate === p || mate.isGK) continue;
            if (dist(mate.x, mate.y, ix, iy) < dPath - 10) {
              closest = false;
              break;
            }
          }
          if (closest) {
            movePlayer(p, ix - p.x, iy - p.y, true, dt, speedMul);
            return;
          }
        }
      }
    }
    if (isCarrier) {
      p.decideAt -= dt;
      const dGoal = dist(p.x, p.y, target.x, target.y);
      const pressure = nearestOpponentDist(p);
      if (p.decideAt <= 0) {
        p.decideAt = diff.aiReact + random.range(0, 0.25);
        if (dGoal < 400 && random.next() < diff.aiShoot * 0.3) {
          const { top, bottom } = goalY();
          const aimY = clamp(target.y + random.range(-1, 1) * (GOAL.mouth / 2 - 14) * (random.next() < 0.5 ? 1 : -1), top + 16, bottom - 16)
            + random.range(-diff.aiError, diff.aiError);
          shoot(p, target.x, aimY, random.range(0.55, 1));
          return;
        }
        if (pressure < 55) {
          const dirX = attackDir;
          const dirY = clamp((target.y - p.y) / 240, -0.6, 0.6);
          passBall(p, dirX, dirY);
          return;
        }
      }
      // Dribble upfield, veering away from the nearest defender.
      let dx = attackDir;
      let dy = clamp((target.y - p.y) / 300, -0.5, 0.5);
      let nearest = null;
      let nearestD = Infinity;
      for (const o of state.players) {
        if (o.team === p.team) continue;
        const d = dist(p.x, p.y, o.x, o.y);
        if (d < nearestD) {
          nearestD = d;
          nearest = o;
        }
      }
      if (nearest && nearestD < 110) {
        dy += (p.y < nearest.y ? -0.7 : 0.7);
      }
      movePlayer(p, dx, dy, nearestD < 90, dt, speedMul);
      return;
    }

    const teamHasBall = ball.owner && ball.owner.team === p.team;
    if (teamHasBall) {
      // Make a run: push upfield, spread wide.
      const shift = clamp((ball.x - PITCH.x) / PITCH.width - 0.5, -0.5, 0.5) * 170;
      const wantX = clamp(p.homeX + shift * attackDir + (p.role === 'FW' ? 130 * attackDir : 0), PITCH.x + 20, PITCH.x + PITCH.width - 20);
      const wantY = clamp(p.homeY + shift * 0.3, PITCH.y + 24, PITCH.y + PITCH.height - 24);
      movePlayer(p, (wantX - p.x) * 0.05, (wantY - p.y) * 0.05, false, dt, speedMul);
      return;
    }

    // Defending: the closest one or two press, the rest hold shape.
    const pressers = state.players
      .filter((q) => q.team === p.team && !q.isGK)
      .sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y));
    const pressRank = pressers.indexOf(p);
    if (pressRank === 0 || (pressRank === 1 && ball.owner)) {
      const tx = ball.owner ? ball.owner.x : ball.x;
      const ty = ball.owner ? ball.owner.y : ball.y;
      // Only the closest presser sprints; the second one holds a covering jog.
      movePlayer(p, tx - p.x, ty - p.y, pressRank === 0, dt, pressRank === 0 ? speedMul : speedMul * 0.9);
      if (ball.owner && dist(p.x, p.y, ball.owner.x, ball.owner.y) < PLAYER.tackleRange) tryTackle(p);
      return;
    }
    const shift = clamp((ball.x - PITCH.x) / PITCH.width - 0.5, -0.5, 0.5) * 150;
    const wantX = clamp(p.homeX - shift * attackDir, PITCH.x + 20, PITCH.x + PITCH.width - 20);
    const wantY = clamp(p.homeY, PITCH.y + 24, PITCH.y + PITCH.height - 24);
    movePlayer(p, (wantX - p.x) * 0.05, (wantY - p.y) * 0.05, false, dt, speedMul);
  }

  function stepBall(dt) {
    const ball = state.ball;
    let events = 0;
    if (ball.owner) {
      const o = ball.owner;
      ball.x = o.x + o.fx * 17;
      ball.y = o.y + o.fy * 17;
      ball.vx = o.vx;
      ball.vy = o.vy;
      ball.spin += Math.hypot(o.vx, o.vy) * dt * 0.02;
      // The ball at a player's feet never leaves the pitch: a keeper smothering a ball
      // on the line holds it on the line, not a foot past it.
      ball.x = clamp(ball.x, PITCH.x, PITCH.x + PITCH.width);
      ball.y = clamp(ball.y, PITCH.y, PITCH.y + PITCH.height);
      return 0;
    }
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    ball.spin += Math.hypot(ball.vx, ball.vy) * dt * 0.02;
    const damp = Math.exp(-BALL.friction * dt);
    ball.vx *= damp;
    ball.vy *= damp;
    if (Math.hypot(ball.vx, ball.vy) < 12) {
      ball.vx = 0;
      ball.vy = 0;
      ball.kind = null;
    }

    const { top, bottom } = goalY();
    const inMouth = ball.y > top && ball.y < bottom;
    const leftLine = PITCH.x;
    const rightLine = PITCH.x + PITCH.width;

    // Goal: the ball crossed a goal line inside the mouth.
    if (ball.x < leftLine - BALL.radius && inMouth) {
      if (Math.abs(ball.y - top) < 12 || Math.abs(ball.y - bottom) < 12) {
        ball.x = leftLine - BALL.radius;
        ball.vx = Math.abs(ball.vx) * 0.55;
        return EVENT_POST;
      }
      return onGoal('away');
    }
    if (ball.x > rightLine + BALL.radius && inMouth) {
      if (Math.abs(ball.y - top) < 12 || Math.abs(ball.y - bottom) < 12) {
        ball.x = rightLine + BALL.radius;
        ball.vx = -Math.abs(ball.vx) * 0.55;
        return EVENT_POST;
      }
      return onGoal('home');
    }
    // Walls: bounce everywhere except the mouths; the net stops the ball behind the line.
    if (ball.x < leftLine + BALL.radius && !inMouth) {
      ball.x = leftLine + BALL.radius;
      ball.vx = Math.abs(ball.vx) * 0.7;
      events |= bounceSound();
    } else if (ball.x < leftLine - GOAL.depth) {
      ball.x = leftLine - GOAL.depth;
      ball.vx = Math.abs(ball.vx) * 0.4;
    }
    if (ball.x > rightLine - BALL.radius && !inMouth) {
      ball.x = rightLine - BALL.radius;
      ball.vx = -Math.abs(ball.vx) * 0.7;
      events |= bounceSound();
    } else if (ball.x > rightLine + GOAL.depth) {
      ball.x = rightLine + GOAL.depth;
      ball.vx = -Math.abs(ball.vx) * 0.4;
    }
    if (ball.y < PITCH.y + BALL.radius) {
      ball.y = PITCH.y + BALL.radius;
      ball.vy = Math.abs(ball.vy) * 0.7;
      events |= bounceSound();
    }
    if (ball.y > PITCH.y + PITCH.height - BALL.radius) {
      ball.y = PITCH.y + PITCH.height - BALL.radius;
      ball.vy = -Math.abs(ball.vy) * 0.7;
      events |= bounceSound();
    }
    return events;
  }

  function bounceSound() {
    return 0; // wall bounces are quiet; the renderer adds a puff instead
  }

  function onGoal(team) {
    state.score[team] += 1;
    state.lastGoalTeam = team;
    state.phase = 'goal';
    state.phaseTimer = 2.6;
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.ball.owner = null;
    state.shake = 10;
    state.crowdExcite = 1;
    const gx = team === 'home' ? PITCH.x + PITCH.width : PITCH.x;
    confetti(gx, goalCentreY());
    state.banner = {
      text: 'GOAL!',
      sub: `${TEAMS[team].name} score — ${state.score.home} : ${state.score.away}`,
      t: 0, dur: 2.4,
    };
    return team === 'home' ? EVENT_GOAL_HOME : EVENT_GOAL_AWAY;
  }

  function tryGainPossession() {
    const ball = state.ball;
    // A pass can be trapped at speed; a shot cannot — only a slow ball is collected.
    const trapSpeed = ball.kind === 'pass' ? 650 : 430;
    if (ball.owner || Math.hypot(ball.vx, ball.vy) > trapSpeed) return;
    let best = null;
    let bestD = Infinity;
    for (const p of state.players) {
      if (p.stun > 0) continue;
      const d = dist(p.x, p.y, ball.x, ball.y);
      if (d < PLAYER.controlRadius && d < bestD) {
        bestD = d;
        best = p;
      }
    }
    if (best) {
      ball.owner = best;
      ball.vx = 0;
      ball.vy = 0;
      ball.kind = null;
      if (best.team === 'home' && !best.isGK) state.controlled = state.players.indexOf(best);
    }
  }

  function gkSaveCheck() {
    // A keeper touching a fast shot parries it back upfield — a parry that keeps the
    // ball travelling at the goal would not be a save at all.
    const ball = state.ball;
    if (ball.owner || Math.hypot(ball.vx, ball.vy) < 300) return 0;
    for (const p of state.players) {
      if (!p.isGK) continue;
      if (dist(p.x, p.y, ball.x, ball.y) < PLAYER.radius + BALL.radius + 2) {
        const sp = Math.hypot(ball.vx, ball.vy);
        // A really powerful shot can beat the parry outright.
        if (sp > 780 && random.next() < 0.4) return 0;
        const upfield = p.team === 'home' ? 1 : -1;
        ball.vx = upfield * Math.abs(ball.vx) * 0.55 + upfield * 60;
        ball.vy = random.range(-230, 230) + (ball.vy * 0.2);
        const sp2 = Math.hypot(ball.vx, ball.vy);
        if (sp2 > sp * 0.7) {
          ball.vx = (ball.vx / sp2) * sp * 0.7;
          ball.vy = (ball.vy / sp2) * sp * 0.7;
        }
        addParticles(ball.x, ball.y, '#ffffff', 10, 160, 0.4, 3);
        return EVENT_SAVE;
      }
    }
    return 0;
  }

  function endMatch() {
    state.phase = 'fulltime';
    state.phaseTimer = 0;
    if (state.score.home > state.score.away) state.winner = 'home';
    else if (state.score.away > state.score.home) state.winner = 'away';
    else if (state.overtime) {
      if (state.stats.onTarget.home > state.stats.onTarget.away) state.winner = 'home';
      else if (state.stats.onTarget.away > state.stats.onTarget.home) state.winner = 'away';
      else state.winner = 'draw';
    } else {
      state.winner = 'draw';
    }
    return EVENT_FULLTIME | EVENT_WHISTLE;
  }

  function step(dt, input) {
    let events = 0;
    // Particles and crowd always animate.
    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const pt = state.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        state.particles.splice(i, 1);
        continue;
      }
      pt.vy += pt.grav * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
    }
    state.shake = Math.max(0, state.shake - dt * 22);
    state.crowdExcite = Math.max(0, state.crowdExcite - dt * 0.35);
    if (state.banner) {
      state.banner.t += dt;
      if (state.banner.t > state.banner.dur) state.banner = null;
    }

    if (state.phase === 'kickoff') {
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) {
        state.phase = 'play';
        events |= EVENT_WHISTLE;
      }
      return events;
    }
    if (state.phase === 'goal') {
      state.phaseTimer -= dt;
      // Players drift back; the ball stays in the net.
      for (const p of state.players) {
        movePlayer(p, (p.homeX - p.x) * 0.04, (p.homeY - p.y) * 0.04, false, dt, 1);
      }
      if (state.phaseTimer <= 0) {
        state.kickoffTeam = state.lastGoalTeam === 'home' ? 'away' : 'home';
        resetPositions(state.kickoffTeam);
        state.phase = 'kickoff';
        state.phaseTimer = 1.2;
      }
      return events;
    }
    if (state.phase === 'fulltime') return events;

    // ---- play ----
    state.clock -= dt;
    if (state.ball.owner) state.stats.possession[state.ball.owner.team] += dt;

    // Human control.
    const controlled = state.controlled >= 0 ? state.players[state.controlled] : null;
    if (controlled && !state.demo) {
      const hasBall = state.ball.owner === controlled;
      if (input.shootPress && !hasBall) {
        events |= tryTackle(controlled);
      }
      if (hasBall) {
        if (input.shootPress) {
          state.charging = true;
          state.charge = 0;
        }
        if (state.charging) {
          state.charge = Math.min(1, state.charge + dt / 0.7);
          if (!input.shootHeld) {
            const mouse = input.mouse || { x: goalTarget('home').x, y: goalTarget('home').y };
            const useMouse = input.mouseMovedRecently;
            const target = goalTarget('home');
            const aimX = useMouse ? mouse.x : target.x;
            const aimY = useMouse ? mouse.y : clamp(target.y + (controlled.y - target.y) * 0.12, goalY().top + 20, goalY().bottom - 20);
            events |= shoot(controlled, aimX, aimY, state.charge);
            state.charging = false;
            state.charge = 0;
          }
        }
        if (input.pass) {
          const mouse = input.mouse || { x: 0, y: 0 };
          let dx = mouse.x - controlled.x;
          let dy = mouse.y - controlled.y;
          if (Math.hypot(dx, dy) < 40) {
            dx = input.dir.x || 1;
            dy = input.dir.y || 0;
          }
          const len = Math.hypot(dx, dy) || 1;
          events |= passBall(controlled, dx / len, dy / len);
          state.charging = false;
          state.charge = 0;
        }
      } else if (input.pass) {
        // A pass while defending is a clearance upfield.
        events |= passBall(controlled, 1, 0);
      }
      movePlayer(controlled, input.dir.x, input.dir.y, input.sprint, dt, 1);
    }

    // Everyone else thinks for themselves.
    for (const p of state.players) {
      if (p === controlled && !state.demo) continue;
      if (p === state.ball.owner && p.team === 'home' && !state.demo) continue;
      p.tackleCd = Math.max(0, p.tackleCd - dt);
      p.kickCd = Math.max(0, p.kickCd - dt);
      aiThink(p, dt);
    }
    if (controlled) controlled.tackleCd = Math.max(0, controlled.tackleCd - dt);

    // Loose-ball contests: players bump the ball along.
    if (!state.ball.owner) {
      for (const p of state.players) {
        const d = dist(p.x, p.y, state.ball.x, state.ball.y);
        if (d < PLAYER.radius + BALL.radius + 2 && Math.hypot(state.ball.vx, state.ball.vy) < 500) {
          const dx = state.ball.x - p.x;
          const dy = state.ball.y - p.y;
          const len = Math.hypot(dx, dy) || 1;
          state.ball.vx += (dx / len) * 260 * dt * 60 * 0.016;
          state.ball.vy += (dy / len) * 260 * dt * 60 * 0.016;
        }
      }
    }

    events |= stepBall(dt);
    events |= gkSaveCheck();
    tryGainPossession();
    if (state.phase === 'play') pickControlled(false);

    // Clock.
    if (state.clock <= 0) {
      if (state.score.home === state.score.away && !state.overtime) {
        state.overtime = true;
        state.clock = OVERTIME_SECONDS;
        state.banner = { text: 'GOLDEN GOAL', sub: 'Next goal wins the tie', t: 0, dur: 2.2 };
        state.kickoffTeam = 'away';
        resetPositions('away');
        state.phase = 'kickoff';
        state.phaseTimer = 1.2;
        events |= EVENT_WHISTLE;
      } else if (state.overtime && state.score.home === state.score.away) {
        events |= endMatch();
      } else if (!state.overtime) {
        events |= endMatch();
      } else {
        events |= endMatch();
      }
    }
    return events;
  }

  // The goal-phase return above hands control back to kickoff; in overtime a goal must
  // end the match instead — patch the goal timer branch by watching the phase here.
  const rawStep = step;
  function stepWrapped(dt, input) {
    const before = state.phase;
    const events = rawStep(dt, input);
    if (state.overtime && before === 'goal' && state.phase === 'kickoff') {
      // Overtime goal: skip the kickoff and end the match.
      state.phase = 'fulltime';
      state.winner = state.lastGoalTeam;
      return events | EVENT_FULLTIME | EVENT_WHISTLE;
    }
    return events;
  }

  resetMatch(0);

  return {
    state,
    resetMatch,
    resetPositions,
    setDemo(demo) {
      state.demo = demo;
      pickControlled(true);
    },
    step: stepWrapped,
    STEP,
  };
}

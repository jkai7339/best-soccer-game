// Everything on screen: the stands and crowd, the striped pitch, the goals and nets,
// the players, the ball, the particles, the scoreboard and every menu. The renderer only
// paints state; it never changes it. All layout is in logical 1280x800 coordinates.
import { BALL, FONT, GOAL, MATCH_SECONDS, PALETTE, PITCH, ROUNDS, TEAMS, VIEW } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_RESULT = 'result';
export const SCREEN_CUP = 'cup';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, colour, weight = 700, align = 'center', font = FONT) {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.fillStyle = colour;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CROWD_COLOURS = ['#e8e4d8', '#d94f4f', '#4f7ed9', '#e0a83c', '#7cc47f', '#c9c9c9', '#8a6fd9', '#e07bb0'];

function formatClock(seconds, overtime) {
  const s = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${overtime ? 'GG ' : ''}${m}:${String(r).padStart(2, '0')}`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const scale = { x: 1, y: 1 };

  // The crowd, fixed once so screenshots are stable: dots in the stands around the pitch.
  const crowd = [];
  const rnd = mulberry(20261207);
  for (let i = 0; i < 1400; i += 1) {
    let x;
    let y;
    if (rnd() < 0.5) {
      x = rnd() * VIEW.width;
      y = rnd() < 0.5 ? rnd() * (PITCH.y - 26) + 8 : PITCH.y + PITCH.height + 26 + rnd() * (VIEW.height - PITCH.y - PITCH.height - 34);
    } else {
      y = rnd() * VIEW.height;
      x = rnd() < 0.5 ? rnd() * (PITCH.x - 30) + 8 : PITCH.x + PITCH.width + 30 + rnd() * (VIEW.width - PITCH.x - PITCH.width - 38);
    }
    crowd.push({ x, y, c: CROWD_COLOURS[Math.floor(rnd() * CROWD_COLOURS.length)], r: 2 + rnd() * 2.4, ph: rnd() * Math.PI * 2 });
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    // Letterbox the canvas: the game is drawn in a fixed 1280x800 logical area, so the
    // canvas keeps that aspect ratio whatever the window is, centred with dark bars.
    const ww = window.innerWidth;
    const wh = window.innerHeight;
    const fit = Math.min(ww / VIEW.width, wh / VIEW.height);
    const cw = Math.max(1, Math.floor(VIEW.width * fit));
    const ch = Math.max(1, Math.floor(VIEW.height * fit));
    canvas.style.width = `${cw}px`;
    canvas.style.height = `${ch}px`;
    canvas.style.left = `${Math.floor((ww - cw) / 2)}px`;
    canvas.style.top = `${Math.floor((wh - ch) / 2)}px`;
    canvas.width = Math.floor(VIEW.width * dpr);
    canvas.height = Math.floor(VIEW.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    scale.x = cw / VIEW.width;
    scale.y = ch / VIEW.height;
  }
  window.addEventListener('resize', resize);
  resize();

  function drawStands(now, excite) {
    ctx.fillStyle = PALETTE.stand;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    // Advertising boards around the pitch.
    ctx.fillStyle = PALETTE.standEdge;
    ctx.fillRect(PITCH.x - 22, PITCH.y - 20, PITCH.width + 44, PITCH.height + 40);
    const boards = ['GOLDEN BOOT', 'MAKE.FUN CUP', 'FALCONS FC', 'TOP BIN COLA', 'DERBY SPORTS'];
    ctx.font = `700 13px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < 5; i += 1) {
      const bx = PITCH.x + 60 + i * ((PITCH.width - 120) / 4);
      ctx.fillStyle = i % 2 ? '#f2c94c' : '#eef1f5';
      ctx.fillRect(bx - 74, PITCH.y - 18, 148, 15);
      ctx.fillStyle = '#10231a';
      ctx.fillText(boards[i], bx, PITCH.y - 10);
      ctx.fillStyle = i % 2 ? '#eef1f5' : '#f2c94c';
      ctx.fillRect(bx - 74, PITCH.y + PITCH.height + 3, 148, 15);
      ctx.fillStyle = '#10231a';
      ctx.fillText(boards[(i + 2) % 5], bx, PITCH.y + PITCH.height + 11);
    }
    for (const dot of crowd) {
      const bounce = excite > 0.02 ? Math.abs(Math.sin(now * 9 + dot.ph)) * excite * 5 : 0;
      ctx.fillStyle = dot.c;
      ctx.globalAlpha = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(dot.ph));
      ctx.beginPath();
      ctx.arc(dot.x, dot.y - bounce, dot.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawPitch() {
    const stripes = 14;
    const sw = PITCH.width / stripes;
    for (let i = 0; i < stripes; i += 1) {
      ctx.fillStyle = i % 2 ? PALETTE.pitchA : PALETTE.pitchB;
      ctx.fillRect(PITCH.x + i * sw, PITCH.y, sw + 1, PITCH.height);
    }
    ctx.strokeStyle = PALETTE.line;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
    // Halfway line and centre circle.
    ctx.beginPath();
    ctx.moveTo(PITCH.x + PITCH.width / 2, PITCH.y);
    ctx.lineTo(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height / 2, 78, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.line;
    ctx.beginPath();
    ctx.arc(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height / 2, 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty and six-yard boxes, both ends.
    for (const side of [0, 1]) {
      const x0 = side === 0 ? PITCH.x : PITCH.x + PITCH.width;
      const dir = side === 0 ? 1 : -1;
      ctx.strokeRect(Math.min(x0, x0 + dir * 150), PITCH.y + (PITCH.height - 330) / 2, 150, 330);
      ctx.strokeRect(Math.min(x0, x0 + dir * 64), PITCH.y + (PITCH.height - 200) / 2, 64, 200);
      ctx.beginPath();
      ctx.arc(x0 + dir * 108, PITCH.y + PITCH.height / 2, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x0 + dir * 108, PITCH.y + PITCH.height / 2, 62, side === 0 ? -Math.PI / 3.2 : Math.PI - Math.PI / 3.2, side === 0 ? Math.PI / 3.2 : Math.PI + Math.PI / 3.2);
      ctx.stroke();
    }
    // Corner arcs.
    ctx.lineWidth = 2;
    for (const [cx, cy, a0] of [
      [PITCH.x, PITCH.y, 0], [PITCH.x + PITCH.width, PITCH.y, Math.PI / 2],
      [PITCH.x + PITCH.width, PITCH.y + PITCH.height, Math.PI], [PITCH.x, PITCH.y + PITCH.height, -Math.PI / 2],
    ]) {
      ctx.beginPath();
      ctx.arc(cx, cy, 14, a0, a0 + Math.PI / 2);
      ctx.stroke();
    }
  }

  function drawGoals() {
    const top = PITCH.y + (PITCH.height - GOAL.mouth) / 2;
    const bottom = top + GOAL.mouth;
    for (const side of [0, 1]) {
      const x0 = side === 0 ? PITCH.x - GOAL.depth : PITCH.x + PITCH.width;
      const x1 = side === 0 ? PITCH.x : PITCH.x + PITCH.width + GOAL.depth;
      ctx.fillStyle = 'rgba(10, 40, 24, 0.55)';
      ctx.fillRect(Math.min(x0, x1), top, GOAL.depth, GOAL.mouth);
      ctx.strokeStyle = PALETTE.net;
      ctx.lineWidth = 1;
      for (let gx = Math.min(x0, x1); gx <= Math.max(x0, x1); gx += 8) {
        ctx.beginPath();
        ctx.moveTo(gx, top);
        ctx.lineTo(gx, bottom);
        ctx.stroke();
      }
      for (let gy = top; gy <= bottom; gy += 9) {
        ctx.beginPath();
        ctx.moveTo(Math.min(x0, x1), gy);
        ctx.lineTo(Math.max(x0, x1), gy);
        ctx.stroke();
      }
      ctx.fillStyle = PALETTE.post;
      ctx.beginPath();
      ctx.arc(side === 0 ? PITCH.x : PITCH.x + PITCH.width, top, 5, 0, Math.PI * 2);
      ctx.arc(side === 0 ? PITCH.x : PITCH.x + PITCH.width, bottom, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPlayers(state, now) {
    const sorted = [...state.players].sort((a, b) => a.y - b.y);
    for (const p of sorted) {
      const team = TEAMS[p.team];
      // Shadow.
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 11, 13, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      const controlled = state.players[state.controlled] === p;
      if (controlled) {
        ctx.strokeStyle = PALETTE.gold;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 19, 0, Math.PI * 2);
        ctx.stroke();
        const bob = Math.sin(now * 5) * 3;
        ctx.fillStyle = PALETTE.gold;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - 30 + bob);
        ctx.lineTo(p.x - 8, p.y - 40 + bob);
        ctx.lineTo(p.x + 8, p.y - 40 + bob);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = team.colour;
      ctx.strokeStyle = team.dark;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Direction nose.
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + p.fx * 15, p.y + p.fy * 15);
      ctx.stroke();
      text(ctx, String(p.num), p.x, p.y + 0.5, 11, '#ffffff', 800);
      if (p.isGK) {
        ctx.fillStyle = PALETTE.gold;
        ctx.font = `800 9px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.fillText('GK', p.x, p.y + 24);
      }
    }
  }

  function drawBall(state) {
    const b = state.ball;
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(b.x + 3, b.y + 7, 8, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.ball;
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(b.x, b.y, BALL.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = PALETTE.ballMark;
    const a = b.spin;
    for (let i = 0; i < 3; i += 1) {
      const ang = a + (i * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.arc(b.x + Math.cos(ang) * 4.5, b.y + Math.sin(ang) * 4.5, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawParticles(state) {
    for (const pt of state.particles) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.colour;
      ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
    }
    ctx.globalAlpha = 1;
  }

  function drawAim(state, mouse) {
    if (!state.charging || state.controlled < 0) return;
    const p = state.players[state.controlled];
    if (!p || state.ball.owner !== p) return;
    const gx = PITCH.x + PITCH.width;
    const gy = PITCH.y + PITCH.height / 2;
    const tx = mouse.x;
    const ty = mouse.y;
    const dx = tx - p.x;
    const dy = ty - p.y;
    const len = Math.hypot(dx, dy) || 1;
    const power = state.charge;
    ctx.strokeStyle = `rgba(255, 210, 62, ${0.5 + power * 0.5})`;
    ctx.lineWidth = 3 + power * 3;
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + (dx / len) * (90 + power * 130), p.y + (dy / len) * (90 + power * 130));
    ctx.stroke();
    ctx.setLineDash([]);
    // Power bar above the player.
    const bw = 46;
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    rr(ctx, p.x - bw / 2, p.y - 52, bw, 7, 3.5);
    ctx.fill();
    ctx.fillStyle = power < 0.6 ? PALETTE.gold : PALETTE.danger;
    rr(ctx, p.x - bw / 2 + 1, p.y - 51, (bw - 2) * power, 5, 2.5);
    ctx.fill();
    void gx;
    void gy;
  }

  function drawHUD(state) {
    const round = ROUNDS[state.roundIndex];
    const w = 460;
    const x = VIEW.width / 2 - w / 2;
    ctx.fillStyle = PALETTE.panel;
    rr(ctx, x, 10, w, 52, 12);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    rr(ctx, x, 10, w, 52, 12);
    ctx.stroke();
    text(ctx, TEAMS.home.short, x + 66, 30, 20, TEAMS.home.colour, 800);
    text(ctx, String(state.score.home), x + 138, 30, 26, PALETTE.text, 800);
    text(ctx, '–', x + w / 2, 30, 22, PALETTE.muted, 700);
    text(ctx, String(state.score.away), x + w - 138, 30, 26, PALETTE.text, 800);
    text(ctx, TEAMS.away.short, x + w - 66, 30, 20, TEAMS.away.colour, 800);
    const clock = formatClock(state.clock, state.overtime);
    text(ctx, clock, x + w / 2, 52, 15, state.clock <= 10 && state.phase === 'play' ? PALETTE.danger : PALETTE.muted, 800);
    text(ctx, round.name, x + w / 2, 14, 11, PALETTE.gold, 800);
    // Round dots: which cup round we are in.
    for (let i = 0; i < 3; i += 1) {
      ctx.fillStyle = i <= state.roundIndex ? PALETTE.gold : 'rgba(255,255,255,0.25)';
      ctx.beginPath();
      ctx.arc(x + 14 + i * 12, 36, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    text(ctx, 'WASD move · SHIFT sprint · X / click pass · hold SPACE shoot · P pause', VIEW.width / 2, VIEW.height - 14, 12, 'rgba(255,255,255,0.55)', 600);
  }

  function drawBanner(state) {
    const b = state.banner;
    if (!b) return;
    const progress = b.t / b.dur;
    const pop = progress < 0.18 ? progress / 0.18 : 1;
    const ease = 1 + 2.7 * Math.pow(pop - 1, 3) + 1.7 * Math.pow(pop - 1, 2);
    const alpha = progress > 0.8 ? Math.max(0, 1 - (progress - 0.8) / 0.2) : 1;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(VIEW.width / 2, 300);
    ctx.scale(ease, ease);
    ctx.fillStyle = 'rgba(8, 24, 16, 0.72)';
    rr(ctx, -230, -58, 460, 116, 18);
    ctx.fill();
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 2;
    rr(ctx, -230, -58, 460, 116, 18);
    ctx.stroke();
    text(ctx, b.text, 0, -14, 52, PALETTE.gold, 900);
    text(ctx, b.sub, 0, 32, 17, PALETTE.text, 600);
    ctx.restore();
  }

  function drawKickoff(state) {
    if (state.phase !== 'kickoff') return;
    const label = state.clock >= MATCH_SECONDS - 0.01 && state.score.home === 0 && state.score.away === 0 && !state.overtime
      ? ROUNDS[state.roundIndex].name : 'KICK OFF';
    ctx.fillStyle = 'rgba(8, 24, 16, 0.45)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    text(ctx, label, VIEW.width / 2, 330, 54, PALETTE.text, 900);
    text(ctx, `${TEAMS.home.name} vs ${TEAMS.away.name}`, VIEW.width / 2, 392, 20, PALETTE.muted, 600);
  }

  function drawButton(b, hover) {
    ctx.fillStyle = b.primary ? PALETTE.gold : 'rgba(255,255,255,0.10)';
    rr(ctx, b.x, b.y, b.w, b.h, 12);
    ctx.fill();
    ctx.strokeStyle = b.primary ? PALETTE.goldDark : 'rgba(255,255,255,0.35)';
    ctx.lineWidth = b.primary ? 2 : 1.5;
    rr(ctx, b.x, b.y, b.w, b.h, 12);
    ctx.stroke();
    if (hover) {
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      rr(ctx, b.x, b.y, b.w, b.h, 12);
      ctx.fill();
    }
    text(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2 + 1, 21, b.primary ? '#1c1405' : PALETTE.text, 800);
  }

  /** Buttons for a screen, in the same geometry draw() uses, for hit-testing. */
  function layoutButtons(screen, state) {
    const cx = VIEW.width / 2;
    if (screen === SCREEN_TITLE) {
      return [
        { id: 'start', label: 'START CUP', x: cx - 150, y: 452, w: 300, h: 58, primary: true },
        { id: 'howto', label: 'HOW TO PLAY', x: cx - 150, y: 522, w: 300, h: 46, primary: false },
      ];
    }
    if (screen === SCREEN_PAUSED) {
      return [
        { id: 'resume', label: 'RESUME', x: cx - 140, y: 400, w: 280, h: 52, primary: true },
        { id: 'restart', label: 'RESTART MATCH', x: cx - 140, y: 464, w: 280, h: 46, primary: false },
        { id: 'menu', label: 'QUIT TO MENU', x: cx - 140, y: 522, w: 280, h: 46, primary: false },
      ];
    }
    if (screen === SCREEN_RESULT) {
      const buttons = [];
      if (state.winner === 'home') {
        if (state.roundIndex < 2) buttons.push({ id: 'next', label: 'NEXT ROUND', x: cx - 150, y: 540, w: 300, h: 56, primary: true });
        else buttons.push({ id: 'cup', label: 'LIFT THE CUP', x: cx - 150, y: 540, w: 300, h: 56, primary: true });
      } else {
        buttons.push({ id: 'rematch', label: 'REMATCH', x: cx - 150, y: 540, w: 300, h: 56, primary: true });
      }
      buttons.push({ id: 'menu', label: 'MAIN MENU', x: cx - 150, y: 608, w: 300, h: 46, primary: false });
      return buttons;
    }
    if (screen === SCREEN_CUP) {
      return [
        { id: 'again', label: 'PLAY AGAIN', x: cx - 150, y: 566, w: 300, h: 56, primary: true },
        { id: 'menu', label: 'MAIN MENU', x: cx - 150, y: 634, w: 300, h: 46, primary: false },
      ];
    }
    return [];
  }

  function drawTitle(state, best, showHowTo, mouse, now) {
    ctx.fillStyle = 'rgba(6, 18, 12, 0.62)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    // Title block.
    text(ctx, 'THE MAKE.FUN CUP', VIEW.width / 2, 168, 20, PALETTE.gold, 800);
    text(ctx, 'GOLDEN BOOT', VIEW.width / 2, 236, 84, '#ffffff', 900);
    text(ctx, 'DERBY', VIEW.width / 2, 312, 84, PALETTE.gold, 900);
    text(ctx, 'Five-a-side football. Three rounds. One cup. Beat the Wolves,', VIEW.width / 2, 372, 19, PALETTE.text, 600);
    text(ctx, 'then do it again — harder — until the cup is yours.', VIEW.width / 2, 398, 19, PALETTE.text, 600);
    const buttons = layoutButtons(SCREEN_TITLE, state);
    for (const b of buttons) drawButton(b, mouse.x >= b.x && mouse.x <= b.x + b.w && mouse.y >= b.y && mouse.y <= b.h);
    if (best > 0) text(ctx, `Best cup run: ${best === 3 ? 'CHAMPIONS' : `reached round ${best + 1}`}`, VIEW.width / 2, 596, 15, PALETTE.muted, 600);
    text(ctx, 'WASD / arrows move · SHIFT sprint · X or click pass · hold SPACE to shoot · P pause · M mute', VIEW.width / 2, 742, 13, 'rgba(255,255,255,0.5)', 600);
    if (showHowTo) {
      ctx.fillStyle = 'rgba(5, 16, 11, 0.92)';
      rr(ctx, VIEW.width / 2 - 330, 180, 660, 400, 16);
      ctx.fill();
      ctx.strokeStyle = PALETTE.panelEdge;
      rr(ctx, VIEW.width / 2 - 330, 180, 660, 400, 16);
      ctx.stroke();
      text(ctx, 'HOW TO PLAY', VIEW.width / 2, 214, 26, PALETTE.gold, 800);
      const lines = [
        ['Move', 'WASD or arrow keys — you control the ringed Falcon'],
        ['Sprint', 'Hold SHIFT to run faster'],
        ['Pass', 'X, or left-click towards a teammate'],
        ['Shoot', 'Hold SPACE to charge, release to shoot at the goal'],
        ['Tackle', 'SPACE while defending, close to the ball carrier'],
        ['Aim', 'Move the mouse while charging to aim your shot'],
        ['Win', 'Win the match to reach the next round — three wins lift the cup'],
        ['Draw?', 'A draw goes to golden goal: next goal wins'],
      ];
      lines.forEach(([k, v], i) => {
        const y = 252 + i * 36;
        text(ctx, k, VIEW.width / 2 - 300, y, 16, PALETTE.gold, 800, 'left');
        text(ctx, v, VIEW.width / 2 - 190, y, 16, PALETTE.text, 600, 'left');
      });
      text(ctx, 'Click anywhere or press ENTER to close', VIEW.width / 2, 552, 14, PALETTE.muted, 600);
    }
    void now;
  }

  function drawPaused(state, mouse) {
    ctx.fillStyle = 'rgba(6, 18, 12, 0.66)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    text(ctx, 'PAUSED', VIEW.width / 2, 300, 56, PALETTE.text, 900);
    text(ctx, `${TEAMS.home.short} ${state.score.home} – ${state.score.away} ${TEAMS.away.short} · ${formatClock(state.clock, state.overtime)}`, VIEW.width / 2, 352, 18, PALETTE.muted, 600);
    const buttons = layoutButtons(SCREEN_PAUSED, state);
    for (const b of buttons) drawButton(b, mouse.x >= b.x && mouse.x <= b.x + b.w && mouse.y >= b.y && mouse.y <= b.h);
  }

  function drawResult(state, mouse) {
    ctx.fillStyle = 'rgba(6, 18, 12, 0.72)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const cx = VIEW.width / 2;
    const win = state.winner === 'home';
    const draw = state.winner === 'draw';
    const title = win ? 'YOU WIN!' : draw ? 'DRAW' : 'FULL TIME — YOU LOSE';
    const titleColour = win ? PALETTE.gold : draw ? PALETTE.text : PALETTE.danger;
    text(ctx, title, cx, 168, 52, titleColour, 900);
    const round = ROUNDS[state.roundIndex];
    text(ctx, draw ? 'Golden goal settled nothing — the cup run ends here.' : win
      ? (state.roundIndex < 2 ? `${round.name} won — one step closer to the cup.` : 'You won the FINAL — the cup is yours!')
      : `${round.name} lost — the cup run ends here.`, cx, 216, 18, PALETTE.muted, 600);
    // Score panel.
    ctx.fillStyle = PALETTE.panel;
    rr(ctx, cx - 280, 248, 560, 92, 16);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    rr(ctx, cx - 280, 248, 560, 92, 16);
    ctx.stroke();
    text(ctx, TEAMS.home.name, cx - 190, 282, 22, TEAMS.home.colour, 800);
    text(ctx, `${state.score.home}  –  ${state.score.away}`, cx, 282, 40, PALETTE.text, 900);
    text(ctx, TEAMS.away.name, cx + 190, 282, 22, TEAMS.away.colour, 800);
    text(ctx, state.overtime ? 'after golden-goal overtime' : 'after 2 minutes', cx, 316, 14, PALETTE.muted, 600);
    // Stats.
    const s = state.stats;
    const possTotal = Math.max(1, s.possession.home + s.possession.away);
    const possHome = Math.round((s.possession.home / possTotal) * 100);
    const rows = [
      ['Shots', s.shots.home, s.shots.away],
      ['Shots on target', s.onTarget.home, s.onTarget.away],
      ['Possession', `${possHome}%`, `${100 - possHome}%`],
    ];
    text(ctx, 'MATCH STATS', cx, 378, 14, PALETTE.gold, 800);
    rows.forEach(([label, h, a], i) => {
      const y = 410 + i * 30;
      text(ctx, String(h), cx - 120, y, 18, PALETTE.text, 800);
      text(ctx, label, cx, y, 16, PALETTE.muted, 600);
      text(ctx, String(a), cx + 120, y, 18, PALETTE.text, 800);
    });
    const buttons = layoutButtons(SCREEN_RESULT, state);
    for (const b of buttons) drawButton(b, mouse.x >= b.x && mouse.x <= b.x + b.w && mouse.y >= b.y && mouse.y <= b.h);
  }

  function drawCup(state, mouse, now) {
    ctx.fillStyle = 'rgba(6, 18, 12, 0.78)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    // Falling confetti over the celebration.
    const confettiColours = ['#ffd23e', '#ffffff', '#2f7fe0', '#e0393e', '#7CFC9A'];
    for (let i = 0; i < 80; i += 1) {
      const x = (i * 211 + Math.sin(now * 1.3 + i) * 22) % VIEW.width;
      const y = ((i * 137 + now * 55) % (VIEW.height + 40)) - 20;
      ctx.fillStyle = confettiColours[i % confettiColours.length];
      ctx.fillRect(x, y, 6, 9);
    }
    const cx = VIEW.width / 2;
    // Trophy.
    const bob = Math.sin(now * 2) * 6;
    ctx.save();
    ctx.translate(cx, 300 + bob);
    ctx.fillStyle = PALETTE.gold;
    ctx.strokeStyle = PALETTE.goldDark;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-58, -70);
    ctx.quadraticCurveTo(-58, 10, 0, 10);
    ctx.quadraticCurveTo(58, 10, 58, -70);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-58, -58);
    ctx.quadraticCurveTo(-96, -58, -88, -18);
    ctx.quadraticCurveTo(-82, 6, -52, 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(58, -58);
    ctx.quadraticCurveTo(96, -58, 88, -18);
    ctx.quadraticCurveTo(82, 6, 52, 2);
    ctx.stroke();
    ctx.fillRect(-14, 10, 28, 34);
    ctx.fillRect(-34, 44, 68, 12);
    ctx.fillRect(-46, 56, 92, 10);
    ctx.fillStyle = '#1c1405';
    ctx.font = `900 26px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('★', 0, -28);
    ctx.restore();
    text(ctx, 'CHAMPIONS!', cx, 430, 58, PALETTE.gold, 900);
    text(ctx, 'The Falcons win the Golden Boot Derby — three rounds, three wins.', cx, 480, 19, PALETTE.text, 600);
    text(ctx, `Final score ${state.score.home} – ${state.score.away} · ${TEAMS.home.name} lift the cup`, cx, 508, 16, PALETTE.muted, 600);
    const buttons = layoutButtons(SCREEN_CUP, state);
    for (const b of buttons) drawButton(b, mouse.x >= b.x && mouse.x <= b.x + b.w && mouse.y >= b.y && mouse.y <= b.h);
  }

  function drawWorld(state, now, mouse) {
    ctx.save();
    if (state.shake > 0.3) {
      ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
    }
    drawStands(now, state.crowdExcite);
    drawPitch();
    drawGoals();
    drawPlayers(state, now);
    drawBall(state);
    drawParticles(state);
    ctx.restore();
    drawAim(state, mouse);
  }

  function draw(state, screen, best, showHowTo, mouse, now) {
    ctx.clearRect(0, 0, VIEW.width, VIEW.height);
    if (screen === SCREEN_TITLE) {
      drawWorld(state, now, mouse);
      drawTitle(state, best, showHowTo, mouse, now);
      return;
    }
    drawWorld(state, now, mouse);
    drawHUD(state);
    drawBanner(state);
    if (screen === SCREEN_PLAY) drawKickoff(state);
    else if (screen === SCREEN_PAUSED) drawPaused(state, mouse);
    else if (screen === SCREEN_RESULT) drawResult(state, mouse);
    else if (screen === SCREEN_CUP) drawCup(state, mouse, now);
  }

  return { draw, layoutButtons };
}

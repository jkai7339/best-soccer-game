// Every tuning number and colour in one place. The playfield is a fixed 1280x800 logical
// area; the renderer scales it to the window, so no rule below depends on screen size.

export const VIEW = { width: 1280, height: 800 };

/** The pitch rectangle and the goal mouths on it. */
export const PITCH = { x: 116, y: 96, width: 1048, height: 608 };
export const GOAL = { depth: 34, mouth: 180 }; // mouth height, centred on the pitch

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** A match lasts two minutes of playing time; golden-goal overtime is 45 seconds. */
export const MATCH_SECONDS = 120;
export const OVERTIME_SECONDS = 45;

export const PLAYER = {
  radius: 13,
  speed: 252,
  sprint: 332,
  accel: 2600,
  /** How close the ball must be to be controlled. */
  controlRadius: 28,
  /** Seconds a tackle needs before it can be tried again. */
  tackleCooldown: 0.9,
  tackleRange: 34,
  tackleLunge: 420,
};

export const BALL = {
  radius: 8,
  /** Exponential velocity decay per second while rolling. */
  friction: 0.55,
  /** Extra decay while the ball is being dribbled. */
  dribbleFriction: 2.2,
  maxSpeed: 980,
  passSpeed: 560,
  shotMin: 520,
  shotMax: 940,
  /** A shot from further than this is unlikely to beat the keeper. */
  shotRange: 430,
};

/** Cup rounds, easiest first: the AI gets quicker and sharper as the cup goes on. */
export const ROUNDS = [
  { name: 'QUARTER-FINAL', aiSpeed: 0.92, aiReact: 0.55, aiError: 26, aiShoot: 0.5 },
  { name: 'SEMI-FINAL', aiSpeed: 1.0, aiReact: 0.38, aiError: 18, aiShoot: 0.7 },
  { name: 'FINAL', aiSpeed: 1.08, aiReact: 0.26, aiError: 12, aiShoot: 0.9 },
];

export const TEAMS = {
  home: { key: 'home', name: 'Falcons', short: 'FAL', colour: '#2f7fe0', dark: '#1c4f92', trim: '#ffffff' },
  away: { key: 'away', name: 'Wolves', short: 'WOL', colour: '#e0393e', dark: '#8f1d20', trim: '#ffd23e' },
};

/** Formation spots as fractions of the pitch, measured from the team's own goal. */
export const FORMATION = [
  { x: 0.055, y: 0.5, role: 'GK' },
  { x: 0.26, y: 0.28, role: 'DF' },
  { x: 0.26, y: 0.72, role: 'DF' },
  { x: 0.48, y: 0.5, role: 'MF' },
  { x: 0.7, y: 0.5, role: 'FW' },
];

export const PALETTE = {
  backdrop: '#0b1f16',
  stand: '#12291d',
  standEdge: '#0a1a12',
  pitchA: '#2fae5f',
  pitchB: '#2aa356',
  line: 'rgba(255,255,255,0.92)',
  lineSoft: 'rgba(255,255,255,0.55)',
  net: 'rgba(255,255,255,0.85)',
  post: '#f4f6f8',
  ball: '#f8fafc',
  ballMark: '#1f2937',
  panel: 'rgba(8, 24, 16, 0.88)',
  panelEdge: 'rgba(255,255,255,0.16)',
  text: '#f2f7f3',
  muted: '#a8c3b2',
  gold: '#ffd23e',
  goldDark: '#c89b12',
  danger: '#ff5a4e',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

/** Where the cup record is kept between visits (this browser only). */
export const BEST_KEY = 'golden-boot-derby.best';

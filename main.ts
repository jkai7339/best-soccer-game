// Golden Boot Derby — the hand-in program for best-soccer-game-20261207-1600.
//
// The game itself lives in game/: plain static files a desktop browser loads
// offline (game/index.html plus its ES modules under game/src/, no libraries,
// no network). Five-a-side cup football, the Falcons against the Wolves,
// three rounds — quarter-final, semi-final, final — two minutes a match,
// golden-goal overtime when a cup tie ends level. screenshots/ holds four
// renders of the game's own code, staged by the ?shot= scenes in
// game/src/shots.js: the title screen, a mid-match moment, a goal
// celebration, and the champions screen.
//
// This program stages the entry for the judge: it copies game/ and
// screenshots/ from beside this file into the hand-in directory (the
// MAKEFUN_OUTPUT_DIR environment variable, or /output when it is unset —
// the grader's container always sets it) and writes dossier.json there, the
// summary the judge reads, built by the kit's vendored library
// (vendor/makefun-game.ts) under the makefun/dossier/v1 schema.
//
// Node 22, standard library only. From the repository root, stage a copy
// into out/ and hand it in with:
//   mkdir -p out; MAKEFUN_OUTPUT_DIR=out node main.ts
// Run it twice into two directories and the bytes come out identical.

import * as fs from 'node:fs';
import * as path from 'node:path';
import * as url from 'node:url';
import * as dossierLib from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

// ---------------------------------------------------------------- the entry

/** The game this program hands in, and the shape of its entry. */
const ENTRY = {
  title: 'Golden Boot Derby',
  competition: 'best-soccer-game-20261207-1600',
  rounds: ['quarter-final', 'semi-final', 'final'] as const,
  finalOpponent: 'Wolves',
  /** The screenshots in screenshots/, in name order — the first is the cover. */
  shots: [
    { file: '1-start.jpg', scene: 'title screen over a live demo match' },
    { file: '2-play.jpg', scene: 'mid-match, Falcons chasing the game' },
    { file: '3-goal.jpg', scene: 'goal celebration, ball in the net' },
    { file: '4-end.jpg', scene: 'champions screen after lifting the cup' },
  ],
} as const;

/** Where this file lives: game/ and screenshots/ sit beside it. */
function repositoryDir(): string {
  return url.fileURLToPath(new url.URL('.', import.meta.url));
}

/** Where the entry goes: the grader's /output, or MAKEFUN_OUTPUT_DIR locally. */
function handInDir(): string {
  return process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
}

/**
 * The scorer's caps, from the competition's gate: only the text budget
 * shapes the dossier's bytes; the rest refuse an entry the scorer would
 * refuse — at most four screenshots of 256 KiB each, at most 993 entries
 * and 48 MiB under game/, every game path at most 1,000 bytes — so that
 * game/, screenshots/ and dossier.json still fit the platform's own
 * 1,000-entry cap on the hand-in directory.
 */
function scorerCaps(): DossierCaps {
  return {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  };
}

/** Copy game/ and screenshots/ into the hand-in directory, creating it first. */
function stageEntry(repo: string, out: string): void {
  fs.mkdirSync(out, { recursive: true });
  fs.cpSync(path.join(repo, 'game'), path.join(out, 'game'), { recursive: true });
  fs.mkdirSync(path.join(out, 'screenshots'), { recursive: true });
  const shots = path.join(repo, 'screenshots');
  if (fs.existsSync(shots)) {
    fs.cpSync(shots, path.join(out, 'screenshots'), { recursive: true });
  }
}

/**
 * Write dossier.json for the staged entry. A refusal from buildDossier is
 * reported on stderr with every problem found (see below) and exits 1;
 * anything else thrown is a bug in this program and propagates.
 */
function emitDossier(out: string, caps: DossierCaps): void {
  try {
    fs.writeFileSync(path.join(out, 'dossier.json'), dossierLib.buildDossier(out, caps));
  } catch (err) {
    if (!(err instanceof dossierLib.DossierError)) throw err;
    console.error(refusalText(out, caps, err));
    process.exitCode = 1;
  }
}

// ---------------------------------------------------------------- refusals
//
// buildDossier stops at the first problem it meets. This section re-walks
// the staged entry and lists every problem, so a local run shows all of
// them at once instead of one per run. It reads only directory listings,
// file sizes and each screenshot's first eight bytes.

/** The eight bytes a PNG file opens with. */
const PNG_HEAD = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** A count with thousands separators, for the report. */
function pretty(n: number): string {
  return n.toLocaleString('en-US');
}

/** Whether `p` is a directory (false when it cannot even be read). */
function isDir(p: string): boolean {
  try {
    return fs.lstatSync(p).isDirectory();
  } catch {
    return false;
  }
}

/** A directory's entries, or an empty list with the problem recorded. */
function readDir(p: string, shown: string, problems: string[]): fs.Dirent[] {
  try {
    return fs.readdirSync(p, { withFileTypes: true });
  } catch {
    problems.push(`refusal: ${shown} cannot be listed`);
    return [];
  }
}

/** One entry under game/: a file with its bytes, or a directory (bytes null). */
interface TreeEntry {
  rel: string;
  bytes: number | null;
}

/**
 * Walk a tree recursively, collecting every entry. A path over `maxPath`
 * bytes, a link or special file, and an entry that cannot be read are
 * recorded as problems as they are met.
 */
function walkTree(root: string, rel: string, maxPath: number, found: TreeEntry[], problems: string[]): void {
  const shown = rel === '' ? 'game/' : `game/${rel}/`;
  for (const entry of readDir(rel === '' ? root : path.join(root, rel), shown, problems)) {
    const child = rel === '' ? entry.name : `${rel}/${entry.name}`;
    if (Buffer.byteLength(child) > maxPath) {
      problems.push(`refusal cap: game/${child} is a path of ${pretty(Buffer.byteLength(child))} bytes (max ${pretty(maxPath)})`);
    }
    const full = path.join(root, child);
    let stat: fs.Stats;
    try {
      stat = fs.lstatSync(full);
    } catch {
      problems.push(`refusal: game/${child} cannot be read`);
      continue;
    }
    if (stat.isDirectory()) {
      found.push({ rel: child, bytes: null });
      walkTree(root, child, maxPath, found, problems);
    } else if (stat.isFile()) {
      found.push({ rel: child, bytes: stat.size });
    } else {
      problems.push(`refusal: game/${child} is a link or special file; game/ holds plain files only`);
    }
  }
}

/** Every problem with the staged game/ tree. */
function gameProblems(out: string, caps: DossierCaps): string[] {
  const problems: string[] = [];
  const gameDir = path.join(out, 'game');
  const maxEntries = caps.game_max_files ?? Infinity;
  const maxBytes = caps.game_max_bytes ?? Infinity;
  const maxPath = caps.game_path_max_bytes ?? dossierLib.GAME_PATH_MAX_BYTES;
  if (!isDir(gameDir)) {
    problems.push('refusal: game/ is missing or not a directory (the game is static files, its index.html at the root)');
    return problems;
  }
  const entries: TreeEntry[] = [];
  walkTree(gameDir, '', maxPath, entries, problems);
  const files = entries.filter((e) => e.bytes !== null);
  const dirs = entries.filter((e) => e.bytes === null);
  if (entries.length > maxEntries) {
    const biggest = [...dirs]
      .map((d) => ({ dir: d.rel, n: entries.filter((e) => e.rel === d.rel || e.rel.startsWith(`${d.rel}/`)).length }))
      .sort((a, b) => b.n - a.n)
      .slice(0, 3)
      .map(({ dir, n }) => `game/${dir}/ (${pretty(n)})`);
    problems.push(
      `refusal cap: game/ holds ${pretty(entries.length)} files and directories (max ${pretty(maxEntries)})` +
        (biggest.length > 0 ? `; the most in ${biggest.join(', ')}` : ''),
    );
  }
  const totalBytes = files.reduce((sum, f) => sum + (f.bytes ?? 0), 0);
  if (totalBytes > maxBytes) {
    const largest = [...files]
      .sort((a, b) => (b.bytes ?? 0) - (a.bytes ?? 0))
      .slice(0, 3)
      .map((f) => `game/${f.rel} (${pretty(f.bytes ?? 0)} bytes)`);
    problems.push(`refusal cap: game/'s files come to ${pretty(totalBytes)} bytes (max ${pretty(maxBytes)}); the largest: ${largest.join(', ')}`);
  }
  const index = files.find((f) => f.rel === 'index.html');
  if (dirs.some((d) => d.rel === 'index.html')) {
    problems.push('refusal: game/index.html is a directory, not the page');
  } else if (index === undefined) {
    problems.push("refusal: game/index.html is missing (the page a browser opens, at game/'s root)");
  } else if ((index.bytes ?? 0) > dossierLib.INDEX_HTML_MAX_BYTES) {
    problems.push(`refusal cap: game/index.html is ${pretty(index.bytes ?? 0)} bytes (max ${pretty(dossierLib.INDEX_HTML_MAX_BYTES)})`);
  }
  return problems;
}

/** Whether a screenshot's first bytes open a PNG or a JPEG. */
function isImageBytes(head: Buffer): boolean {
  const png = Buffer.from(PNG_HEAD);
  return head.equals(png) || (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff);
}

/** Every problem with the staged screenshots/. */
function shotProblems(out: string, caps: DossierCaps): string[] {
  const problems: string[] = [];
  const shotsDir = path.join(out, 'screenshots');
  const maxShots = Math.min(caps.screenshots?.max ?? dossierLib.DOSSIER_MAX_IMAGES, dossierLib.DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? dossierLib.DOSSIER_MAX_BYTES, dossierLib.DOSSIER_MAX_BYTES);
  if (!isDir(shotsDir)) {
    problems.push('refusal: screenshots/ is missing or not a directory (it holds the game renders, the first by name the cover)');
    return problems;
  }
  const names = readDir(shotsDir, 'screenshots/', problems)
    .filter((e) => e.isFile() && !e.name.startsWith('.'))
    .map((e) => e.name)
    .sort();
  if (names.length === 0) {
    problems.push('refusal: screenshots/ holds no image (the first by name is the cover)');
  }
  if (names.length > maxShots) {
    problems.push(`refusal cap: screenshots/ holds ${pretty(names.length)} files (max ${pretty(maxShots)}): ${names.join(', ')}`);
  }
  for (const expected of ENTRY.shots) {
    if (!names.includes(expected.file)) {
      problems.push(`note: screenshots/${expected.file} is missing (the ${expected.scene} of ${ENTRY.title})`);
    }
  }
  for (const name of names) {
    const full = path.join(shotsDir, name);
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
      problems.push(`refusal: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
    }
    const size = fs.lstatSync(full).size;
    if (size > maxShotBytes) {
      problems.push(`refusal cap: screenshots/${name} is ${pretty(size)} bytes (max ${pretty(maxShotBytes)})`);
    }
    const head = Buffer.alloc(8);
    const fd = fs.openSync(full, 'r');
    try {
      fs.readSync(fd, head, 0, 8, 0);
    } finally {
      fs.closeSync(fd);
    }
    if (!isImageBytes(head)) {
      problems.push(`refusal: screenshots/${name} is neither a PNG nor a JPEG (screenshots/ holds only the images)`);
    }
  }
  return problems;
}

/** The stderr text when buildDossier refuses: every problem found, then buildDossier's own words. */
function refusalText(out: string, caps: DossierCaps, err: Error): string {
  let problems: string[] = [];
  try {
    problems = [...gameProblems(out, caps), ...shotProblems(out, caps)];
  } catch {
    // A file that went away mid-walk: buildDossier's own words below still name the refusal.
  }
  const head = `${ENTRY.title}: no dossier.json written — buildDossier refuses this entry`;
  if (problems.length === 0) return `${head}: ${err.message}`;
  return [
    `${head} (${problems.length === 1 ? '1 reason' : `${problems.length} reasons`}):`,
    ...problems.map((line) => `  ${line}`),
    `(buildDossier's own first refusal: ${err.message})`,
  ].join('\n');
}

// ---------------------------------------------------------------- run it

const repo = repositoryDir();
const out = handInDir();
const caps = scorerCaps();
stageEntry(repo, out);
emitDossier(out, caps);

import fs from 'node:fs';
import path from 'node:path';
import {THEMES, TRACK_SHAPES} from '../src/config/constants';
import {
  DIFFICULTY_WEIGHTS,
  DIR_LIST,
  getMinSetupMovesForLevel,
  getTierForLevel,
  OBS_KIND_LIST,
  TIER_BOUNDS,
} from '../src/game/levelSpecs';
import {
  analyzeLevel,
  buildInitialGrid,
  expandQueueBlocks,
  OPEN_BAYS,
  type SolverObstacle,
  type SolverVehicle,
  verifySolution,
} from '../src/game/solver';
import type {CompactLevelFile} from '../src/types/game';

const EXPECTED_COUNT = 1000;

function main(): void {
  const t0 = Date.now();
  const jsonPath = path.resolve(process.cwd(), 'src/data/levels.json');
  const csvPath = path.resolve(process.cwd(), 'levels-report.csv');

  if (!fs.existsSync(jsonPath)) {
    console.error(`FAIL: missing ${jsonPath}`);
    process.exit(1);
  }

  const parsed = JSON.parse(fs.readFileSync(jsonPath, 'utf8')) as CompactLevelFile;
  const errors: string[] = [];

  if (parsed.count !== EXPECTED_COUNT || !Array.isArray(parsed.levels) || parsed.levels.length !== EXPECTED_COUNT) {
    console.error(`FAIL: expected ${EXPECTED_COUNT} levels, got count=${parsed.count}, len=${parsed.levels?.length}`);
    process.exit(1);
  }

  let prevScore = -Infinity;
  let minStep = Infinity;
  let maxNodesWarn = 0;

  for (let i = 0; i < parsed.levels.length; i++) {
    const e = parsed.levels[i];
    const expectedLevel = i + 1;
    const prefix = `L${expectedLevel}`;

    if (e.l !== expectedLevel) errors.push(`${prefix}: l=${e.l}`);
    const expectedTier = getTierForLevel(expectedLevel);
    if (e.t !== expectedTier) errors.push(`${prefix}: tier=${e.t} != ${expectedTier}`);
    const bounds = TIER_BOUNDS[expectedTier];

    if (e.w < bounds.minCols || e.w > bounds.maxCols) errors.push(`${prefix}: w=${e.w} out of [${bounds.minCols},${bounds.maxCols}]`);
    if (e.h < bounds.minRows || e.h > bounds.maxRows) errors.push(`${prefix}: h=${e.h} out of [${bounds.minRows},${bounds.maxRows}]`);
    if (e.tk < 0 || e.tk >= TRACK_SHAPES.length) errors.push(`${prefix}: invalid tk=${e.tk}`);
    if (e.th < 0 || e.th >= THEMES.length) errors.push(`${prefix}: invalid th=${e.th}`);

    const obsList: SolverObstacle[] = (e.o ?? []).map(([col, row, kc, oc]) => ({
      row,
      col,
      kind: OBS_KIND_LIST[kc] ?? 'cone',
      orient: oc === 1 ? 'v' : 'h',
    }));
    if (obsList.length < bounds.minObs || obsList.length > bounds.maxObs) {
      errors.push(`${prefix}: obs=${obsList.length} out of [${bounds.minObs},${bounds.maxObs}]`);
    }

    const vehicles: SolverVehicle[] = e.v.map(([col, row, len, dc, color, cap], id) => {
      if (len === 4 && !bounds.allowLongBus) {
        errors.push(`${prefix}: 4-cell bus forbidden in ${expectedTier}`);
      }
      if (dc < 0 || dc > 3) errors.push(`${prefix}: bad dirCode=${dc}`);
      if (color < 0 || color > 7) errors.push(`${prefix}: bad color=${color}`);
      if (cap <= 0 || cap > 120) errors.push(`${prefix}: bad cap=${cap}`);
      return {id, row, col, dir: DIR_LIST[dc] ?? 'up', length: len, capacity: cap, color};
    });

    if (vehicles.length < bounds.minVeh || vehicles.length > bounds.maxVeh) {
      errors.push(`${prefix}: veh=${vehicles.length} out of [${bounds.minVeh},${bounds.maxVeh}]`);
    }

    const grid = buildInitialGrid(e.h, e.w, vehicles, obsList);
    if (!grid) {
      errors.push(`${prefix}: grid bounds/overlap failure`);
      continue;
    }

    // Ensure queue blocks are strictly merged and positive
    for (let q = 0; q < e.q.length; q++) {
      const [c, cnt] = e.q[q];
      if (c < 0 || c > 7 || cnt <= 0) errors.push(`${prefix}: bad queue block at ${q}`);
      if (q > 0 && e.q[q - 1][0] === c) errors.push(`${prefix}: unmerged queue block at ${q}`);
    }

    const queue = expandQueueBlocks(e.q);
    const solChk = verifySolution(vehicles, obsList, e.h, e.w, queue, e.sol, OPEN_BAYS);
    if (!solChk.valid) {
      errors.push(`${prefix}: stored solution invalid (${solChk.reason})`);
      continue;
    }

    const analysis = analyzeLevel(vehicles, obsList, e.h, e.w, e.q, {
      knownSolution: e.sol,
      hintBays: e.b,
      proveLessBudget: 30000,
      trapBudget: 25000,
      maxBaysBudget: 30000,
    });
    if (!analysis.solvable) {
      errors.push(`${prefix}: not solvable (${analysis.reason})`);
      continue;
    }
    if (!analysis.exact) {
      errors.push(`${prefix}: solver did not finish exact proof (timeout)`);
      continue;
    }

    const m = analysis.metrics;
    if (analysis.numColors < bounds.minColors || analysis.numColors > bounds.maxColors) {
      errors.push(`${prefix}: colors=${analysis.numColors} out of [${bounds.minColors},${bounds.maxColors}]`);
    }
    if (m.baysNeeded !== e.b) errors.push(`${prefix}: baysNeeded ${m.baysNeeded} != stored ${e.b}`);
    if (m.baysNeeded < bounds.minBays || m.baysNeeded > bounds.maxBays) {
      errors.push(`${prefix}: baysNeeded=${m.baysNeeded} out of [${bounds.minBays},${bounds.maxBays}]`);
    }
    if (m.depth !== e.d) errors.push(`${prefix}: depth ${m.depth} != stored ${e.d}`);
    if (m.depth < bounds.minDepth || m.depth > bounds.maxDepth) {
      errors.push(`${prefix}: depth=${m.depth} out of [${bounds.minDepth},${bounds.maxDepth}]`);
    }
    if (Math.abs(m.trapRatio - e.tr) > 1e-6) errors.push(`${prefix}: trapRatio ${m.trapRatio} != stored ${e.tr}`);
    if (m.trapRatio < bounds.minTrap - 1e-6 || m.trapRatio > bounds.maxTrap + 1e-6) {
      errors.push(`${prefix}: trapRatio=${m.trapRatio} out of [${bounds.minTrap},${bounds.maxTrap}]`);
    }
    if (m.setupMoves !== e.sm) errors.push(`${prefix}: setupMoves ${m.setupMoves} != stored ${e.sm}`);
    const minSm = getMinSetupMovesForLevel(expectedLevel);
    if (m.setupMoves < minSm) errors.push(`${prefix}: setupMoves=${m.setupMoves} < min ${minSm}`);
    if (m.mutualClusters !== e.mc) errors.push(`${prefix}: mutualClusters ${m.mutualClusters} != stored ${e.mc}`);
    if (Math.abs(m.score - e.s) > 1e-6) errors.push(`${prefix}: score ${m.score} != stored ${e.s}`);

    if (i > 0) {
      const step = Math.round((e.s - prevScore) * 100) / 100;
      if (step < DIFFICULTY_WEIGHTS.MIN_STEP - 1e-9) {
        errors.push(`${prefix}: non-monotonic S=${e.s} vs prev=${prevScore} (step=${step})`);
      }
      if (step < minStep) minStep = step;
    }
    prevScore = e.s;
    if (solChk.maxBaysUsed > e.b) maxNodesWarn++;

    if (errors.length >= 25) {
      console.error('Stopping early after 25 errors.');
      break;
    }
    if (expectedLevel % 200 === 0) {
      console.log(`Verified ${expectedLevel}/${EXPECTED_COUNT} (${((Date.now() - t0) / 1000).toFixed(1)}s)...`);
    }
  }

  if (!fs.existsSync(csvPath)) {
    errors.push(`missing ${csvPath}`);
  } else {
    const lines = fs.readFileSync(csvPath, 'utf8').trim().split('\n');
    if (lines.length !== EXPECTED_COUNT + 1) {
      errors.push(`levels-report.csv has ${lines.length} lines, expected ${EXPECTED_COUNT + 1}`);
    }
  }

  const elapsed = ((Date.now() - t0) / 1000).toFixed(2);
  if (errors.length > 0) {
    console.error(`\nVERIFY FAILED (${errors.length} errors) in ${elapsed}s:`);
    for (const err of errors) console.error('  -', err);
    process.exit(1);
  }

  console.log(
    `\nVERIFY PASSED: ${EXPECTED_COUNT}/${EXPECTED_COUNT} levels exact, solvable, monotonic (minStep=${minStep.toFixed(2)}, S=${parsed.levels[0].s.toFixed(2)}..${parsed.levels[EXPECTED_COUNT - 1].s.toFixed(2)}, extraSolBays=${maxNodesWarn}) in ${elapsed}s.`,
  );
}

main();

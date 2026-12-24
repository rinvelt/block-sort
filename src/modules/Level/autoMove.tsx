import { produce } from "immer";

import { moveBlocks, replayMoves } from "@/game/actions";
import type { LevelState, Move } from "@/game/types";

export type HintMode = "standard" | "eager" | "off";

type HintSystem = {
  minLoseCount: number;
  initialSteps: number;
  increaseStep: number;
  loseIterationCount: number;
  maxSolvePercentage: number;
};

const hintSystems: Record<HintMode, HintSystem> = {
  standard: {
    minLoseCount: 15,
    initialSteps: 5,
    increaseStep: 5,
    loseIterationCount: 3,
    maxSolvePercentage: 0.5
  },
  eager: {
    minLoseCount: 5,
    initialSteps: 5,
    increaseStep: 3,
    loseIterationCount: 1,
    maxSolvePercentage: 0.95
  },
  off: {
    minLoseCount: 15,
    initialSteps: 0,
    increaseStep: 1,
    loseIterationCount: 0,
    maxSolvePercentage: 0
  }
};

export const getAutoMoveCount = (
  lostCounter: number,
  solverMoves: number,
  hintMode: HintMode = "standard"
) => {
  const system = hintSystems[hintMode];

  if (lostCounter < system.minLoseCount) {
    return 0;
  }
  const autoMoves =
    system.initialSteps +
    Math.floor(
      (lostCounter - system.minLoseCount) / system.loseIterationCount
    ) *
      system.increaseStep;

  return Math.max(
    Math.min(autoMoves, Math.floor(solverMoves * system.maxSolvePercentage)),
    0
  );
};

type SolutionStep = Move & {
  /**
   * How many blocks the solver moved in this step
   */
  amount: number;
};

const hasSameBlocks = (a: LevelState, b: LevelState) =>
  a.columns.length === b.columns.length &&
  a.columns.every(
    (column, i) =>
      column.blocks.length === b.columns[i].blocks.length &&
      column.blocks.every(
        (block, j) => block.blockType === b.columns[i].blocks[j].blockType
      )
  );

/**
 * Gets the next step of the solution, or null if the solution does not
 * apply (anymore) to the current state of the level.
 *
 * The solution is made for the level as it was generated. Which blocks are
 * revealed can differ from that: blocks stay revealed after a retry
 * (`keepRevealed`), or get hidden while playing (`hideEvery`). This changes how
 * many blocks a regular move takes along, so the amount is determined by
 * replaying the solution on the initial level.
 */
export const getSolutionStep = (
  initialLevel: LevelState,
  moveIndex: number,
  currentLevel: LevelState
): SolutionStep | null => {
  const move = initialLevel.moves[moveIndex];
  if (!move) return null;

  const expected = replayMoves(
    initialLevel,
    initialLevel.moves.slice(0, moveIndex)
  );
  if (!hasSameBlocks(expected, currentLevel)) return null;

  const result = moveBlocks(expected, move);
  const { from, to } = move;
  const amount =
    expected.columns[from].blocks.length - result.columns[from].blocks.length;

  return amount > 0 ? { from, to, amount } : null;
};

/**
 * Plays a single step of the solution, moving exactly as many blocks as the
 * solver did. Returns the same state if the step does not apply.
 */
export const playSolutionStep = (
  initialLevel: LevelState,
  moveIndex: number,
  currentLevel: LevelState
): LevelState => {
  const step = getSolutionStep(initialLevel, moveIndex, currentLevel);
  if (!step) return currentLevel;

  const { from, to, amount } = step;
  const revealed = produce(currentLevel, (draft) => {
    draft.columns[from].blocks.slice(0, amount).forEach((block) => {
      if (block.revealed === false) {
        block.revealed = true;
      }
    });
  });
  return moveBlocks(revealed, { from, to }, amount);
};

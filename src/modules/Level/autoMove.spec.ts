import { describe, expect, it } from "vitest";

import { hideBlock, moveBlocks, replayMoves } from "@/game/actions";
import {
  createBlock,
  createLevelState,
  createPlacementColumn
} from "@/game/factories";
import { generatePlayableLevel } from "@/game/level-creation/tactics";
import { getHardSettings } from "@/game/level-types/hard";
import { getScrambledSettings } from "@/game/level-types/scrambled";
import { hasWon, revealBlocks } from "@/game/state";
import type { LevelState } from "@/game/types";
import { mulberry32 } from "@/support/random";

import {
  getAutoMoveCount,
  getSolutionStep,
  playSolutionStep
} from "./autoMove";

describe(getAutoMoveCount, () => {
  it("returns 0 when lostCounter is less than minLoseCount", () => {
    expect(getAutoMoveCount(14, 100)).toBe(0);
  });

  describe("standard hint mode", () => {
    it("returns 5 auto moves after the minLoseCount", () => {
      expect(getAutoMoveCount(15, 100)).toBe(5);
    });

    it("increases by 5 moves after 3 extra fails", () => {
      expect(getAutoMoveCount(18, 100)).toBe(10);
    });

    it("increases till half the solve solve is shown", () => {
      expect(getAutoMoveCount(48, 100)).toBe(50);
    });
  });

  describe("eager hint mode", () => {
    it("returns 5 auto moves after 5 fails", () => {
      expect(getAutoMoveCount(5, 100, "eager")).toBe(5);
    });

    it("increases by 3 moves after each extra fail", () => {
      expect(getAutoMoveCount(6, 100, "eager")).toBe(8);
    });

    it("increases till 95% of the solve solve is shown", () => {
      expect(getAutoMoveCount(48, 100, "eager")).toBe(95);
    });
  });

  describe("hint mode: off", () => {
    it("returns 0 auto moves after 5 fails", () => {
      expect(getAutoMoveCount(5, 100, "off")).toBe(0);
    });

    it("stays 0 even after 100 fails", () => {
      expect(getAutoMoveCount(100, 100, "off")).toBe(0);
    });
  });
});

describe(playSolutionStep, () => {
  /** All blocks are known, as after many retries with `keepRevealed` */
  const revealAll = (level: LevelState) =>
    revealBlocks(
      level,
      level.columns.flatMap((column, col) =>
        column.blocks.map((_, row) => ({ col, row }))
      )
    );

  // Seed of a winter level that was reported by a player
  const createReportedLevel = () =>
    generatePlayableLevel(getHardSettings(11), {
      random: mulberry32(379514965),
      seed: 379514965
    });

  it("does not get stuck when hidden blocks were already revealed", async () => {
    const level = await createReportedLevel();
    const start = revealAll(level);

    // Regular moves take the revealed blocks along, after which the
    // solution has a move that is not possible.
    const regular = replayMoves(start, level.moves.slice(0, 3));
    expect(moveBlocks(regular, level.moves[3])).toBe(regular);

    const result = level.moves.reduce((state, _move, i) => {
      const next = playSolutionStep(level, i, state);
      expect(next).not.toBe(state);
      return next;
    }, start);
    expect(hasWon(result)).toBe(true);
  });

  it("keeps following the solution when blocks get hidden", async () => {
    const level = await generatePlayableLevel(getScrambledSettings(5), {
      random: mulberry32(12345),
      seed: 12345,
      attempts: 50
    });

    const result = level.moves.reduce((state, _move, i) => {
      const next = playSolutionStep(level, i, state);
      expect(next).not.toBe(state);
      return i % 2 === 0 ? hideBlock(next) : next;
    }, level);
    expect(hasWon(result)).toBe(true);
  });

  it("only moves the amount of blocks the solver moved", () => {
    const level: LevelState = {
      ...createLevelState([
        createPlacementColumn(4, [
          createBlock("red"),
          createBlock("red", true),
          createBlock("blue", true)
        ]),
        createPlacementColumn(4)
      ]),
      moves: [{ from: 0, to: 1 }]
    };
    const start = revealAll(level);

    expect(getSolutionStep(level, 0, start)).toEqual({
      from: 0,
      to: 1,
      amount: 1
    });
    const result = playSolutionStep(level, 0, start);
    expect(result.columns.map((c) => c.blocks.length)).toEqual([2, 1]);
  });

  it("has no step when the level differs from the solution", async () => {
    const level = await createReportedLevel();
    const regular = replayMoves(revealAll(level), level.moves.slice(0, 3));

    expect(getSolutionStep(level, 3, regular)).toBeNull();
    expect(playSolutionStep(level, 3, regular)).toBe(regular);
  });

  it("has no step when the current board has fewer columns", async () => {
    const level = await createReportedLevel();
    const smaller = { ...level, columns: level.columns.slice(0, 1) };

    expect(getSolutionStep(level, 0, smaller)).toBeNull();
  });

  it("does not play the same step twice", async () => {
    const level = await createReportedLevel();
    const once = playSolutionStep(level, 0, level);

    expect(playSolutionStep(level, 0, once)).toBe(once);
  });
});

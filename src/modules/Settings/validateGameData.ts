import { BLOCK_COLORS } from "@/game/blocks";
import { keys, locks } from "@/game/level-creation/lock-n-key";
import { DIFFICULTY_LEVELS } from "@/modules/GameModi/constants";

import type { LevelStateDTO } from "./dto";
import type { DataFormat } from "./gameData";

const isBetween = (value: unknown, min: number, max: number) =>
  Number.isInteger(value) &&
  (value as number) >= min &&
  (value as number) <= max;

/**
 * Generous upper limits, real levels have at most 20 columns, 14 blocks in a
 * column and 240 moves. Checking a much larger board after each move would freeze the game.
 */
const MAX_COLUMNS = 40;
const MAX_COLUMN_SIZE = 20;
const MAX_MOVES = 2000;

/**
 * Largest values the layout has styling for, see support/grid.ts
 */
const MAX_PADDING = 7;
const MAX_WIDTH = 12;

const isCount = (value: unknown) => isBetween(value, 0, 1_000_000);

const isBlockType = (id: unknown) =>
  isBetween(id, 0, BLOCK_COLORS.length - 1) ||
  isBetween(id, 50, 50 + locks.length - 1) ||
  isBetween(id, 100, 100 + keys.length - 1);

const isLimitColor = (id: unknown) =>
  id === undefined || id === 200 || isBetween(id, 0, BLOCK_COLORS.length - 1);

/**
 * Values that are left out of an export are undefined
 */
const isOptional = (value: unknown, min: number, max: number) =>
  value === undefined || isBetween(value, min, max);

const isColumns = (columns: LevelStateDTO["c"]) =>
  Array.isArray(columns) &&
  isBetween(columns.length, 1, MAX_COLUMNS) &&
  columns.every(
    (c) =>
      isBetween(c.s, 1, MAX_COLUMN_SIZE) &&
      isBetween(c.t, 0, 2) &&
      isLimitColor(c.l) &&
      isOptional(c.p, 0, MAX_PADDING) &&
      Array.isArray(c.b) &&
      c.b.length <= c.s &&
      c.b.every((b) => isBlockType(b.c) && typeof b.r === "boolean")
  );

const isMoves = (moves: LevelStateDTO["m"], columnCount: number) =>
  Array.isArray(moves) &&
  moves.length <= MAX_MOVES &&
  moves.every(
    (m) =>
      isBetween(m.f, 0, columnCount - 1) && isBetween(m.t, 0, columnCount - 1)
  );

/**
 * The imported image can come from anywhere, so make sure the contents can not
 * leave the game in a state it can not start from.
 */
export const isValidGameData = (data: DataFormat): boolean => {
  const { ld: level, z: zen } = data;
  const columnCount = level?.s?.c?.length ?? Infinity;
  return (
    isCount(data.l) &&
    isCount(data.s) &&
    isBetween(data.h, 0, 2) &&
    isCount(zen?.l) &&
    isBetween(zen.d, 0, DIFFICULTY_LEVELS.length - 1) &&
    isCount(zen.t) &&
    isCount(level?.l) &&
    isBetween(level.a, -1, 1_000_000) &&
    isOptional(level.g, 0, 9) &&
    isMoves(level.m, columnCount) &&
    (!level.s ||
      (isColumns(level.s.c) &&
        isMoves(level.s.m, columnCount) &&
        isOptional(level.s.w, 1, MAX_WIDTH) &&
        isOptional(level.s.s, 0, 100))) &&
    (level.b === undefined ||
      (isColumns(level.b) && level.b.length === columnCount))
  );
};

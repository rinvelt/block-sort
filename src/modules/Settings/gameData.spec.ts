import { afterEach, describe, expect, it, vi } from "vitest";

import { levelSeeds } from "@/data/levelSeeds";
import { moveBlocks, replayMoves } from "@/game/actions";
import { generatePlayableLevel } from "@/game/level-creation/tactics";
import { getHardSettings } from "@/game/level-types/hard";
import { getNormalSettings } from "@/game/level-types/normal";
import { getOversized1Settings } from "@/game/level-types/oversized";
import { hasWon, revealBlocks } from "@/game/state";
import type { LevelSettings, LevelState, Move } from "@/game/types";
import { decryptData, encryptData } from "@/support/dataTransfer";
import { settingsHash } from "@/support/hash";
import {
  deleteGameValue,
  getGameValue,
  setGameValue
} from "@/support/useGameStorage";

import { fromLevelStateDTO, toLevelStateDTO } from "./dto";
import type { DataFormat } from "./gameData";
import { getGameData, setGameData } from "./gameData";
import { isValidGameData } from "./validateGameData";

const createLevel = (settings: LevelSettings): Promise<LevelState> =>
  generatePlayableLevel(settings, {
    seed: levelSeeds[settingsHash(settings)][0][0]
  });

/**
 * Transfer through the same packing as the QR code
 */
const transfer = async (data: DataFormat) =>
  decryptData<DataFormat>(await encryptData(data));

/**
 * What the original version 1.45.3 would have exported
 */
const asOriginalExport = (data: DataFormat): DataFormat => {
  const copy = structuredClone(data);
  delete copy.ld.g;
  delete copy.ld.b;
  copy.ld.s?.c.forEach((c) => {
    delete c.o;
  });
  return copy;
};

const storeProgress = async (
  level: LevelState,
  current: LevelState,
  moves: Move[],
  stage = 0
) => {
  const suffix = stage === 0 ? "" : `-${stage}`;
  await setGameValue("levelNr", 50);
  await setGameValue("levelStage", stage);
  await setGameValue(`initialLevelState50${suffix}`, level);
  await setGameValue(`levelState50${suffix}`, current);
  await setGameValue("moves", moves);
};

const clearStorage = () =>
  Promise.all(
    [
      "levelNr",
      "levelStage",
      "levelType",
      "moves",
      "revealed",
      "previousMoves",
      "initialLevelState50",
      "levelState50",
      "initialLevelState50-1",
      "levelState50-1"
    ].map(deleteGameValue)
  );

describe("game data transfer", () => {
  afterEach(async () => {
    vi.restoreAllMocks();
    await clearStorage();
  });

  describe.each([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11])(
    "oversized columns, difficulty %i",
    (difficulty) => {
      it("can still be solved after a transfer", async () => {
        const level = await createLevel(getOversized1Settings(difficulty));
        const dto = toLevelStateDTO(level);
        const imported = fromLevelStateDTO(dto);

        expect(imported.columns).toEqual(level.columns);
        expect(hasWon(replayMoves(imported, imported.moves))).toBe(true);
      });

      it("repairs exports without oversized information", async () => {
        const level = await createLevel(getOversized1Settings(difficulty));
        const dto = toLevelStateDTO(level);
        dto.c.forEach((c) => {
          delete c.o;
        });
        expect(fromLevelStateDTO(dto).columns).toEqual(level.columns);
      });
    }
  );

  it("does not see regular columns with a color limit as oversized", async () => {
    const level = await createLevel(getNormalSettings(10));
    expect(level.columns.some((c) => c.limitColor)).toBe(true);
    expect(
      fromLevelStateDTO(toLevelStateDTO(level)).columns.some((c) => c.oversized)
    ).toBe(false);
  });

  it("keeps the current stage of a multi stage level", async () => {
    const level = await createLevel(getOversized1Settings(3));
    const moves = level.moves.slice(0, 3);
    const current = replayMoves(level, moves);
    await storeProgress(level, current, moves, 1);

    const data = await transfer(await getGameData());
    expect(isValidGameData(data)).toBe(true);
    await clearStorage();
    // Left over from the device that is imported on
    await setGameValue("revealed", [{ col: 0, row: 0 }]);
    await setGameValue("levelType", "hot");
    await setGameValue("levelState50", level);

    expect(await setGameData(data)).toEqual({ levelRestarted: false });

    const imported = await getGameValue<LevelState>("levelState50-1");
    expect(imported?.columns).toEqual(current.columns);
    expect(await getGameValue("levelStage")).toBe(1);
    expect(await getGameValue("moves")).toEqual(moves);
    expect(await getGameValue("revealed")).toBeNull();
    expect(await getGameValue("levelType")).toBeNull();
    expect(await getGameValue("levelState50")).toBeNull();
  });

  it("keeps blocks revealed that were found in an earlier attempt", async () => {
    const level = await createLevel(getHardSettings(8));
    const revealed = revealBlocks(
      level,
      level.columns.flatMap((c, col) =>
        c.blocks.map((_, row) => ({ col, row }))
      )
    );
    const move = level.moves[0];
    const current = moveBlocks(revealed, move);
    await storeProgress(level, current, [move]);

    await setGameData(await transfer(await getGameData()));
    const imported = await getGameValue<LevelState>("levelState50");
    expect(imported?.columns).toEqual(current.columns);
  });

  describe("exports of the original version", () => {
    it("recovers a single stage level", async () => {
      const level = await createLevel(getOversized1Settings(7));
      const moves = level.moves.slice(0, 5);
      const current = replayMoves(level, moves);
      await storeProgress(level, current, moves);
      const data = await transfer(asOriginalExport(await getGameData()));
      expect(isValidGameData(data)).toBe(true);

      expect(await setGameData(data)).toEqual({ levelRestarted: false });
      const imported = await getGameValue<LevelState>("levelState50");
      expect(imported?.columns).toEqual(current.columns);
    });

    it("starts at the first stage if the board is missing", async () => {
      const level = await createLevel(getNormalSettings(5));
      const moves = level.moves.slice(0, 2);
      await storeProgress(level, replayMoves(level, moves), moves, 1);
      const original = asOriginalExport(await getGameData());
      original.ld.s = null;
      const data = await transfer(original);
      expect(isValidGameData(data)).toBe(true);

      expect(await setGameData(data)).toEqual({ levelRestarted: true });
      expect(await getGameValue("levelNr")).toBe(50);
      expect(await getGameValue("levelStage")).toBe(0);
      expect(await getGameValue("moves")).toEqual([]);
      expect(await getGameValue("levelState50-1")).toBeNull();
    });

    it("restarts the level if the moves can not be replayed", async () => {
      const level = await createLevel(getNormalSettings(5));
      const { from, to } = level.moves[0];
      const moves = [
        { from, to },
        { from: to, to }
      ];
      await storeProgress(level, moveBlocks(level, moves[0]), moves);
      const data = await transfer(asOriginalExport(await getGameData()));

      expect(await setGameData(data)).toEqual({ levelRestarted: true });
      const imported = await getGameValue<LevelState>("levelState50");
      expect(imported?.columns).toEqual(level.columns);
      expect(await getGameValue("moves")).toEqual([]);
    });
  });

  it("rejects data the game can not start from", async () => {
    const level = await createLevel(getNormalSettings(5));
    await storeProgress(level, level, []);
    const data = await getGameData();
    expect(isValidGameData(data)).toBe(true);
    expect(isValidGameData({ ...data, l: -1 })).toBe(false);
    expect(isValidGameData({ ...data, z: { ...data.z, d: 99 } })).toBe(false);
    expect(
      isValidGameData({ ...data, ld: { ...data.ld, m: [{ f: 0, t: 99 }] } })
    ).toBe(false);
    expect(isValidGameData({} as DataFormat)).toBe(false);

    const withLevel = (change: object) =>
      ({
        ...data,
        ld: { ...data.ld, s: { ...data.ld.s, ...change } }
      }) as DataFormat;
    const [firstColumn, ...otherColumns] = data.ld.s!.c;
    expect(isValidGameData(withLevel({ w: 6 }))).toBe(true);
    expect(isValidGameData(withLevel({ w: { a: 1 } }))).toBe(false);
    expect(isValidGameData(withLevel({ s: "constructor" }))).toBe(false);
    expect(
      isValidGameData(withLevel({ m: Array(2001).fill({ f: 0, t: 1 }) }))
    ).toBe(false);
    expect(isValidGameData(withLevel({ c: Array(41).fill(firstColumn) }))).toBe(
      false
    );
    expect(
      isValidGameData(
        withLevel({ c: [{ ...firstColumn, p: "x" }, ...otherColumns] })
      )
    ).toBe(false);
  });
});

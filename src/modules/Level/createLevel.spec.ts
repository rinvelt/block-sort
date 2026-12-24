import { afterEach, describe, expect, it, vi } from "vitest";

import { levelSeeds } from "@/data/levelSeeds";
import { replayMoves } from "@/game/actions";
import * as tactics from "@/game/level-creation/tactics";
import { getNormalSettings } from "@/game/level-types/normal";
import { hasWon } from "@/game/state";
import { settingsHash } from "@/support/hash";
import { deleteGameValue, setGameValue } from "@/support/useGameStorage";

import { createLevel } from "./createLevel";

const settings = getNormalSettings(5);
const seeds = levelSeeds[settingsHash(settings)].map(([seed]) => seed);

describe(createLevel, () => {
  afterEach(async () => {
    vi.restoreAllMocks();
    await deleteGameValue("initialLevelState3");
  });

  it("uses another seed if the created level is broken", async () => {
    const original = tactics.generatePlayableLevel;
    const generate = vi
      .spyOn(tactics, "generatePlayableLevel")
      .mockImplementationOnce(async (...args) => ({
        ...(await original(...args)),
        moves: []
      }));

    const level = await createLevel(1, 3, settings, "", "normal", 0);

    expect(hasWon(replayMoves(level, level.moves))).toBe(true);
    expect(generate.mock.calls.map(([, options]) => options?.seed)).toEqual([
      seeds[3 % seeds.length],
      seeds[4 % seeds.length]
    ]);
  });

  it("replaces a stored level that is broken", async () => {
    const level = await createLevel(1, 3, settings, "", "normal", 0);
    await setGameValue("initialLevelState3", { ...level, moves: [] });

    const replaced = await createLevel(1, 3, settings, "", "normal", 0);
    expect(replaced.moves).toEqual(level.moves);
  });
});

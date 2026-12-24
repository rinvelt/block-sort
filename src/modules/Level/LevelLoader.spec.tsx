import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { dungeon } from "@/game/level-types/dungeon";
import { getGameValue, setGameValue } from "@/support/useGameStorage";

import { LevelLoader } from "./LevelLoader";

vi.mock("@/audio", () => ({ sound: { play: vi.fn() } }));
vi.mock("@/ui/LevelLayout/LevelLayout", () => ({ LevelLayout: () => null }));

describe(LevelLoader, () => {
  afterEach(cleanup);

  it("opens the last stage if the stored stage does not exist", async () => {
    // Level 200 is a dungeon with 2 stages
    await setGameValue("levelStage", 9);

    await act(async () => {
      render(
        <LevelLoader
          seed={1}
          levelNr={199}
          levelType="dungeon"
          levelSettings={dungeon.getSettings(199, Math.random)}
          title="Level 200"
          onComplete={() => {}}
        />
      );
    });

    expect(await screen.findByText("Level 200")).toBeDefined();
    expect(await getGameValue("initialLevelState199-1")).not.toBeNull();
  });
});

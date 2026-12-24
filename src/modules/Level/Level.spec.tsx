import { Suspense } from "react";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { generatePlayableLevel } from "@/game/level-creation/tactics";
import { getHardSettings } from "@/game/level-types/hard";
import { hasWon, revealBlocks } from "@/game/state";
import type { LevelState, Move } from "@/game/types";
import { mulberry32 } from "@/support/random";
import { getGameValue, setGameValue } from "@/support/useGameStorage";

import { Level } from "./Level";

vi.mock("@/audio", () => ({ sound: { play: vi.fn() } }));
vi.mock("@/ui/LevelLayout/LevelLayout", () => ({ LevelLayout: () => null }));

describe(Level, () => {
  afterEach(cleanup);

  it("keeps automoving after a retry with revealed blocks", async () => {
    const settings = getHardSettings(11);
    const level = await generatePlayableLevel(settings, {
      random: mulberry32(379514965),
      seed: 379514965
    });
    const revealed = level.columns.flatMap((column, col) =>
      column.blocks.map((_, row) => ({ col, row }))
    );
    await setGameValue("lostCounter", 15);
    await setGameValue("levelState1", revealBlocks(level, revealed));

    await act(async () => {
      render(
        <Suspense>
          <Level
            level={Promise.resolve(level)}
            levelNr={1}
            title="Level 1"
            storageKey="levelState1"
            currentStageNr={0}
            maxStages={1}
            levelType="winter"
            levelSettings={settings}
            modifiers={[{ keepRevealed: true }]}
            onComplete={() => {}}
          />
        </Suspense>
      );
    });

    for (let used = 0; used < 5; used++) {
      const button = await screen.findByRole("button", {
        name: new RegExp(`Automove\\s*${5 - used}`)
      });
      fireEvent.click(button);
      await waitFor(async () => {
        const moves = await getGameValue<Move[]>("moves");
        expect(moves).toEqual(level.moves.slice(0, used + 1));
      });
    }

    await waitFor(() => screen.getByText("Level 1"));
    const state = await getGameValue<LevelState>("levelState1");
    expect(state && hasWon(state)).toBe(false);
  });
});

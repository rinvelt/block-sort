import { replayMoves } from "@/game/actions";
import { colorHustle } from "@/game/level-creation/colorHustle";
import { optimizeMoves } from "@/game/level-creation/optimizeMoves";
import { solvers } from "@/game/level-creation/solvers";
import { generatePlayableLevel } from "@/game/level-creation/tactics";
import type { LevelTypeString } from "@/game/level-types";
import { hasWon } from "@/game/state";
import type { LevelSettings, LevelState } from "@/game/types";
import { settingsHash } from "@/support/hash";
import { generateNewSeed, mulberry32 } from "@/support/random";
import {
  getGameValue,
  getLevelStateValue,
  setGameValue
} from "@/support/useGameStorage";

const MAX_ATTEMPTS = 4;

const isSolvable = (level: LevelState) =>
  hasWon(replayMoves(level, level.moves));

const generateLevelContent = async (
  seed: number,
  levelSettings: LevelSettings,
  seedIndex: number,
  attempt: number
): Promise<LevelState> => {
  const levelSeeds = (await import("@/data/levelSeeds")).levelSeeds;
  const seeds = levelSeeds[settingsHash(levelSettings)] ?? [];

  // Each attempt uses another pre-computed seed, as long as there are any left
  const preSeed =
    attempt < seeds.length
      ? seeds[(seedIndex + attempt) % seeds.length]?.[0]
      : undefined;
  const random = mulberry32(
    preSeed ?? (attempt === 0 ? seed : generateNewSeed(seed, attempt + 1))
  );

  const level = await generatePlayableLevel(
    levelSettings,
    { random, seed: preSeed },
    solvers[levelSettings.solver ?? "default"]
  ).then(optimizeMoves);

  return preSeed !== undefined && level.generationInformation?.seed === preSeed
    ? colorHustle(level, random)
    : level;
};

const generateSolvableLevel = async (
  seed: number,
  levelSettings: LevelSettings,
  seedIndex: number
): Promise<LevelState> => {
  let level: LevelState | null = null;
  let error: unknown = null;

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    try {
      level = await generateLevelContent(
        seed,
        levelSettings,
        seedIndex,
        attempt
      );
      if (isSolvable(level)) return level;
    } catch (e) {
      error = e;
    }
  }
  // The stored solution is not correct, but the level itself can be played
  if (level) return level;
  throw error;
};

export const createLevel = async (
  seed: number,
  levelNr: number,
  levelSettings: LevelSettings,
  storagePrefix: string,
  levelType: LevelTypeString,
  stage: number
): Promise<LevelState> => {
  const storeKey = `${storagePrefix}initialLevelState${levelNr}${stage !== 0 ? `-${stage}` : ""}`;

  let level = await getLevelStateValue(storeKey);
  if (level === null || !isSolvable(level)) {
    level = await generateSolvableLevel(seed, levelSettings, levelNr + stage);
    await setGameValue(storeKey, level);
  }

  if (!(await getGameValue(`${storagePrefix}levelType`))) {
    await setGameValue(`${storagePrefix}levelType`, levelType);
  }

  return level;
};

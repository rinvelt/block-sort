import { version } from "@/../package.json";
import { moveBlocks } from "@/game/actions";
import type { LevelState, Move } from "@/game/types";
import {
  deleteGameValue,
  getGameValue,
  getLevelStateValue,
  setGameValue
} from "@/support/useGameStorage";

import type { LevelStateDTO, MoveDTO } from "./dto";
import {
  fromColumnsDTO,
  fromHintModeDTO,
  fromLevelStateDTO,
  fromMoveDTO,
  toColumnsDTO,
  toHintModeDTO,
  toLevelStateDTO,
  toMoveDTO
} from "./dto";

type LevelDataDTO = {
  /**
   * Lost counter
   */
  l: number;
  /**
   * Used auto moves
   */
  a: number;
  /**
   * Level state
   */
  s: LevelStateDTO | null;
  /**
   * Moves
   */
  m: MoveDTO[];
  /**
   * Stage number, not available in exports of the original 1.45.3
   */
  g?: number;
  /**
   * Current columns, not available in exports of the original 1.45.3
   */
  b?: LevelStateDTO["c"];
};

export type DataFormat = {
  /**
   * Level number
   */
  l: number;
  /**
   * Level data
   */
  ld: LevelDataDTO;
  /**
   * Streak
   */
  s: number;
  /**
   * Hint mode
   */
  h: number;
  /**
   * Zen mode data
   */
  z: {
    /**
     * Zen level number
     */
    l: number;
    /**
     * Zen difficulty
     */
    d: number;
    /**
     * Zen level type
     */
    t: number;
  };
  version: string;
};

type ImportResult = {
  /**
   * The progress in the current level could not be recovered
   */
  levelRestarted: boolean;
};

/**
 * Upper limit of stages in a level, to clean up what is left of other levels
 */
const MAX_STAGES = 10;

const stageKey = (key: string, levelNr: number, stage: number) =>
  `${key}${levelNr}${stage !== 0 ? `-${stage}` : ""}`;

/**
 * Exports without columns only contain the moves. These do not tell how many
 * blocks were moved, so they can not always be replayed: blocks that were
 * revealed in an earlier attempt are hidden again. Since only moves with an
 * effect are stored, a move without effect means the replay went wrong.
 */
const replayExportedMoves = (
  level: LevelState,
  moves: Move[]
): LevelState | null => {
  let state = level;
  for (const move of moves) {
    const nextState = moveBlocks(state, move);
    if (nextState === state) return null;
    state = nextState;
  }
  return state;
};

const setLevelData = async (
  storagePrefix: string,
  levelNr: number,
  data: LevelDataDTO
): Promise<ImportResult> => {
  const initialState = data.s ? fromLevelStateDTO(data.s) : null;
  const exportedMoves = fromMoveDTO(data.m);

  const levelState =
    initialState && data.b
      ? { ...initialState, columns: fromColumnsDTO(data.b) }
      : initialState && replayExportedMoves(initialState, exportedMoves);

  // Moves only make sense together with the board they were played on
  const moves = levelState ? exportedMoves : [];
  const stage = initialState ? (data.g ?? 0) : 0;

  // Remove what is left of the level that was being played on this device
  await Promise.all([
    ...Array.from({ length: MAX_STAGES }).flatMap((_, i) => [
      deleteGameValue(
        stageKey(`${storagePrefix}initialLevelState`, levelNr, i)
      ),
      deleteGameValue(stageKey(`${storagePrefix}levelState`, levelNr, i))
    ]),
    deleteGameValue(`${storagePrefix}revealed`),
    deleteGameValue(`${storagePrefix}previousMoves`)
  ]);

  await Promise.all([
    setGameValue<number>(`${storagePrefix}lostCounter`, data.l),
    setGameValue<number>(
      `${storagePrefix}usedAutoMoves`,
      moves.length > 0 ? data.a : 0
    ),
    setGameValue<number>(`${storagePrefix}levelStage`, stage),
    setGameValue<string | null>(`${storagePrefix}levelType`, null),
    setGameValue<Move[]>(`${storagePrefix}moves`, moves)
  ]);
  if (initialState) {
    await Promise.all([
      setGameValue<LevelState>(
        stageKey(`${storagePrefix}initialLevelState`, levelNr, stage),
        initialState
      ),
      setGameValue<LevelState>(
        stageKey(`${storagePrefix}levelState`, levelNr, stage),
        levelState ?? initialState
      )
    ]);
  }

  return { levelRestarted: exportedMoves.length > 0 && levelState === null };
};

export const setGameData = async (data: DataFormat): Promise<ImportResult> => {
  await Promise.all([
    setGameValue("levelNr", data.l),
    setGameValue("zenLevelNr", data.z.l),
    setGameValue("zenDifficulty", data.z.d),
    setGameValue("zenLevelType", data.z.t),
    setGameValue("hintMode", fromHintModeDTO(data.h)),
    setGameValue("streak", data.s)
  ]);

  return setLevelData("", data.l, data.ld);
};

const getLevelData = async (
  storagePrefix: string,
  levelNr: number
): Promise<LevelDataDTO> => {
  const lostCounter =
    (await getGameValue<number>(`${storagePrefix}lostCounter`)) ?? 0;
  const usedAutoMoves =
    (await getGameValue<number>(`${storagePrefix}usedAutoMoves`)) ?? 0;
  const stage = (await getGameValue<number>(`${storagePrefix}levelStage`)) ?? 0;
  const initial = await getLevelStateValue(
    stageKey(`${storagePrefix}initialLevelState`, levelNr, stage)
  );
  const current = await getLevelStateValue(
    stageKey(`${storagePrefix}levelState`, levelNr, stage)
  );
  const moves = (await getGameValue<Move[]>(`${storagePrefix}moves`)) ?? [];
  return {
    l: lostCounter,
    a: usedAutoMoves,
    s: initial ? toLevelStateDTO(initial) : null,
    m: toMoveDTO(moves),
    g: stage,
    b: initial && current ? toColumnsDTO(current.columns) : undefined
  };
};

export const getGameData = async (): Promise<DataFormat> => {
  const levelNr = (await getGameValue<number>("levelNr")) ?? 0;
  const zenLevelNr = (await getGameValue<number>("zenLevelNr")) ?? 0;
  const zenDifficulty = (await getGameValue<number>("zenDifficulty")) ?? 0;
  const zenLevelType = (await getGameValue<number>("zenLevelType")) ?? 0;
  const hintMode =
    (await getGameValue<"standard" | "eager" | "off">("hintMode")) ??
    "standard";
  const streak = (await getGameValue<number>("streak")) ?? 0;

  return {
    l: levelNr,
    ld: await getLevelData("", levelNr),
    h: toHintModeDTO(hintMode),
    s: streak,
    z: {
      l: zenLevelNr,
      d: zenDifficulty,
      t: zenLevelType
    },
    version: version
  };
};

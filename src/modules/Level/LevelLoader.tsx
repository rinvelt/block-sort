import { Suspense, use, useEffect, useMemo, useState } from "react";

import { Loading } from "@/ui/Loading/Loading";

import { getLevelTypeByType, type LevelTypeString } from "@/game/level-types";
import { getActiveModifiers } from "@/game/themes";
import type { LevelSettings, MultiStageLevelSettings } from "@/game/types";
import { getToday } from "@/support/schedule";
import { deleteGameValue, useGameStorage } from "@/support/useGameStorage";

import { BackgroundContext } from "../Layout/BackgroundContext";
import { ErrorBoundary } from "../Layout/ErrorBoundary";
import { ThemeContext } from "../Layout/ThemeContext";

import { createLevel } from "./createLevel";
import { ErrorScreen } from "./ErrorScreen";
import { Level } from "./Level";

type Props = {
  seed: number;
  onComplete: (won: boolean) => void;
  levelSettings: LevelSettings | MultiStageLevelSettings;
  levelNr: number;
  useStreak?: boolean;
  title: string;
  levelType: LevelTypeString;
  showTutorial?: boolean;
  storagePrefix?: string;
};

export const isMultiStageLevel = (
  settings: LevelSettings | MultiStageLevelSettings
): settings is MultiStageLevelSettings =>
  (settings as MultiStageLevelSettings).stages !== undefined;

export const LevelLoader: React.FC<Props> = ({
  seed,
  onComplete,
  levelSettings,
  levelNr,
  title,
  useStreak = false,
  levelType,
  showTutorial = false,
  storagePrefix = ""
}) => {
  const [locked] = useState({ levelNr, levelSettings, seed, title });
  const [stage, setStage, deleteStage] = useGameStorage(
    `${storagePrefix}levelStage`,
    0
  );
  const [storedLockedStage, setLockedStage] = useState(stage);
  const maxStages = isMultiStageLevel(locked.levelSettings)
    ? locked.levelSettings.stages.length
    : 1;
  // An imported game can contain a stage that this level does not have
  const lockedStage = Math.min(
    Math.max(storedLockedStage, stage),
    maxStages - 1
  );

  const [storedLevelType, , deleteLevelType] = useGameStorage(
    `${storagePrefix}levelType`,
    null
  );
  const stageData = isMultiStageLevel(locked.levelSettings)
    ? locked.levelSettings.stages[lockedStage]
    : undefined;
  const stageSettings = isMultiStageLevel(locked.levelSettings)
    ? locked.levelSettings.stages[lockedStage].settings
    : locked.levelSettings;

  const stageSettingsString = JSON.stringify(stageSettings);

  const level = useMemo(() => {
    return createLevel(
      locked.seed,
      locked.levelNr,
      stageSettings,
      storagePrefix,
      levelType,
      lockedStage
    );
  }, [locked.seed, stageSettingsString, lockedStage]);

  const levelTypePlugin = getLevelTypeByType(levelType);
  const { setThemeOverride, clearThemeOverride, clearParticleOverride } =
    use(ThemeContext);
  const { setBackgroundClassName } = use(BackgroundContext);
  useEffect(() => {
    setBackgroundClassName(
      stageData?.backgroundClassname ?? levelTypePlugin.backgroundClassName
    );
    const themeOverride =
      stageData?.levelModifiers?.theme ?? levelTypePlugin.levelModifiers?.theme;
    if (themeOverride) {
      setThemeOverride(themeOverride);
    }
  }, [stageData, levelTypePlugin]);
  const levelModifiers = getActiveModifiers(getToday()).map((m) => m.modifiers);
  if (levelTypePlugin?.levelModifiers) {
    levelModifiers.unshift(levelTypePlugin.levelModifiers);
  }
  if (stageData?.levelModifiers) {
    levelModifiers.unshift(stageData.levelModifiers);
  }

  return (
    <ErrorBoundary
      fallback={
        <ErrorScreen
          levelNr={locked.levelNr}
          stageNr={lockedStage}
          onBack={() => {
            clearThemeOverride();
            clearParticleOverride();
            onComplete(false);
          }}
        />
      }
    >
      <Suspense
        fallback={
          <div className="flex h-full animate-fadeIn flex-col items-center justify-center text-2xl font-bold text-light-wood opacity-0 [animation-delay:1s]">
            <Loading />
            <p>Loading...</p>
          </div>
        }
      >
        <Level
          key={`${locked.levelNr}-${lockedStage}`}
          level={level}
          title={locked.title}
          storageKey={`${storagePrefix}levelState${locked.levelNr}${lockedStage !== 0 ? `-${lockedStage}` : ""}`}
          storagePrefix={storagePrefix}
          levelNr={levelNr}
          currentStageNr={lockedStage}
          maxStages={maxStages}
          useStreak={useStreak}
          showTutorial={showTutorial}
          levelSettings={stageSettings}
          modifiers={levelModifiers}
          levelType={
            storagePrefix === "" ? (storedLevelType ?? levelType) : levelType
          }
          onComplete={async (won) => {
            clearThemeOverride();
            clearParticleOverride();
            if (lockedStage >= maxStages - 1 && won) {
              deleteLevelType();
              deleteGameValue(
                `${storagePrefix}initialLevelState${levelNr}${lockedStage !== 0 ? `-${lockedStage}` : ""}`
              );
              deleteStage(false);
              onComplete(true);
            }
            if (lockedStage < maxStages - 1 && won) {
              await deleteGameValue(
                `${storagePrefix}initialLevelState${levelNr}${lockedStage !== 0 ? `-${lockedStage}` : ""}`
              );
              setLockedStage((stage) => stage + 1);
              setStage((stage) => stage + 1);
            }
            if (!won) {
              onComplete(false);
            }
          }}
        />
      </Suspense>
    </ErrorBoundary>
  );
};

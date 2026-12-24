import QRCode from "qrcode";
import { afterEach, expect, it, vi } from "vitest";

import { levelSeeds } from "@/data/levelSeeds";
import { moveBlocks } from "@/game/actions";
import { generatePlayableLevel } from "@/game/level-creation/tactics";
import { getNormal5Settings } from "@/game/level-types/normal";
import { decryptData } from "@/support/dataTransfer";
import { settingsHash } from "@/support/hash";
import { setGameValue } from "@/support/useGameStorage";

import { exportImageData } from "./exportImageData";
import type { DataFormat } from "./gameData";

afterEach(() => {
  vi.restoreAllMocks();
});

it("leaves out the moves if there are too many for a QR code", async () => {
  const settings = getNormal5Settings(11);
  const level = await generatePlayableLevel(settings, {
    seed: levelSeeds[settingsHash(settings)][0][0]
  });
  await setGameValue("levelNr", 400);
  await setGameValue("initialLevelState400", level);
  await setGameValue("levelState400", moveBlocks(level, level.moves[0]));
  await setGameValue(
    "moves",
    Array.from({ length: 5000 }, (_, i) => ({ from: (i * i) % 17, to: i % 13 }))
  );

  // Creates the actual QR code, only drawing it is skipped
  const exported: Uint8Array[] = [];
  vi.spyOn(QRCode, "toDataURL").mockImplementation((async (
    segments: QRCode.QRCodeSegment[]
  ) => {
    QRCode.create(segments);
    exported.push(segments[0].data as Uint8Array);
    return "data:image/png";
  }) as unknown as typeof QRCode.toDataURL);

  expect(await exportImageData()).toBe("data:image/png");
  expect(exported).toHaveLength(1);
  const data = await decryptData<DataFormat>(exported[0]);
  expect(data.ld.m).toEqual([]);
  expect(data.ld.b).toHaveLength(level.columns.length);
});

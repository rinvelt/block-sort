import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { version } from "@/../package.json";

import { getGameData } from "./gameData";
import { importImageData } from "./importImageData";

const { decryptData, jsQR } = vi.hoisted(() => ({
  decryptData: vi.fn(),
  jsQR: vi.fn(() => ({ binaryData: [] }))
}));
vi.mock("@/support/dataTransfer", () => ({ decryptData }));
vi.mock("jsqr-es6", () => ({ default: jsQR }));

const file = new File([""], "export.png");

const stubImage = (event: "onload" | "onerror", width = 200, height = 200) =>
  vi.stubGlobal(
    "Image",
    class {
      width = width;
      height = height;
      onload?: VoidFunction;
      onerror?: VoidFunction;
      set src(_url: string) {
        setTimeout(() => this[event]?.());
      }
    }
  );

const stubCanvas = () => {
  const context = {
    drawImage: vi.fn(),
    getImageData: vi.fn(() => ({ data: new Uint8ClampedArray() }))
  };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
    context as unknown as RenderingContext
  );
  return context;
};

beforeEach(() => {
  URL.createObjectURL = vi.fn(() => "blob:test");
  URL.revokeObjectURL = vi.fn();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("reports a file that is not an image", async () => {
  stubImage("onerror");

  expect(await importImageData(file)).toEqual({
    success: false,
    message: "Could not read image"
  });
});

it.each([
  { now: "abc", valid: false },
  { now: undefined, valid: false },
  { now: Date.now(), valid: true }
])("only accepts a number as timestamp: $now", async ({ now, valid }) => {
  stubImage("onload");
  stubCanvas();
  const confirm = vi.fn(() => false);
  vi.stubGlobal("confirm", confirm);
  decryptData.mockResolvedValue({
    ...(await getGameData()),
    version,
    timestamp: now,
    time: now
  });

  expect(await importImageData(file)).toEqual({
    success: false,
    message: valid ? "Import canceled" : "Data is invalid"
  });
  expect(confirm).toHaveBeenCalledTimes(valid ? 1 : 0);
});

it("scales down a very large image", async () => {
  stubImage("onload", 20_000, 10_000);
  const context = stubCanvas();
  decryptData.mockRejectedValue(new Error("no data"));

  await importImageData(file);
  expect(context.getImageData).toHaveBeenCalledWith(0, 0, 4096, 2048);
});

it("reports an image that can not be drawn", async () => {
  stubImage("onload");
  stubCanvas().getImageData.mockImplementation(() => {
    throw new RangeError("Out of memory");
  });

  expect(await importImageData(file)).toEqual({
    success: false,
    message: "Could not load image data"
  });
});

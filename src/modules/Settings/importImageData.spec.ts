import { afterEach, expect, it, vi } from "vitest";

import { importImageData } from "./importImageData";

afterEach(() => {
  vi.unstubAllGlobals();
});

it("reports a file that is not an image", async () => {
  class BrokenImage {
    onerror?: VoidFunction;
    set src(_url: string) {
      setTimeout(() => this.onerror?.());
    }
  }
  vi.stubGlobal("Image", BrokenImage);
  URL.createObjectURL = vi.fn(() => "blob:test");
  URL.revokeObjectURL = vi.fn();

  expect(await importImageData(new File(["text"], "notes.txt"))).toEqual({
    success: false,
    message: "Could not read image"
  });
});

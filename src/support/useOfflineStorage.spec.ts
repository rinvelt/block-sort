import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import {
  deleteOfflineValue,
  getOfflineValue,
  setOfflineValue,
  useOfflineStorage
} from "./useOfflineStorage";

const increment = (n: number) => n + 1;

describe(useOfflineStorage, () => {
  it("applies all updates that directly follow each other", async () => {
    await setOfflineValue("counter", 5);
    const { result } = renderHook(() => useOfflineStorage("counter", 0));
    await waitFor(() => expect(result.current[0]).toBe(5));

    await act(async () => {
      result.current[1](increment);
      result.current[1](increment);
      result.current[1](increment);
    });
    await waitFor(() => expect(result.current[0]).toBe(8));
    expect(await getOfflineValue("counter")).toBe(8);
  });

  it("keeps accepting updates after one failed", async () => {
    const { result } = renderHook(() => useOfflineStorage("failing", 0));
    await act(async () => {
      const failed = result.current[1](() => {
        throw new Error("failed");
      }) as unknown as Promise<void>;
      await expect(failed).rejects.toThrow("failed");
      result.current[1](increment);
    });
    await waitFor(() => expect(result.current[0]).toBe(1));
  });

  it("handles changes in the order they are made", async () => {
    await Promise.all([
      setOfflineValue("order", 1),
      deleteOfflineValue("order"),
      setOfflineValue("order", 2)
    ]);
    expect(await getOfflineValue("order")).toBe(2);
  });
});

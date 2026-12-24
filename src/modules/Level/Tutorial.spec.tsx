import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { Tutorial } from "./Tutorial";

describe(Tutorial, () => {
  afterEach(cleanup);

  it("can be shown for a board without a third column", () => {
    render(
      <Tutorial
        levelState={{ blockTypes: [], columns: [], moves: [] }}
        activeTheme="default"
        levelMoves={[{ from: 0, to: 1 }]}
      />
    );
    expect(screen.queryByText(/Well done/)).toBeNull();
  });
});

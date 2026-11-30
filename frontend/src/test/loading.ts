import { expect } from "vitest";
import { screen } from "@testing-library/react";

/**
 * The live region announcing a screen's loading, found by what it reads out.
 * A screen may keep the region mounted and empty once loaded, so the message
 * being gone, not the region, is what means loading is over.
 */
export function queryLoadingStatus(message: string): HTMLElement | null {
  return (
    screen
      .queryAllByRole("status")
      .find((status) => status.textContent === message) ?? null
  );
}

/**
 * The screen announces `message` and draws a skeleton in its place: hidden
 * from screen readers, inside a region marked busy.
 */
export function expectLoadingSkeleton(message: string) {
  expect(queryLoadingStatus(message)).not.toBeNull();

  // aria-hidden and aria-busy are attributes of the skeleton's ancestors, with
  // no role or query to reach them: walking up from the block is the only way.
  /* eslint-disable testing-library/no-node-access */
  const blocks = screen.getAllByTestId("skeleton");
  for (const block of blocks) {
    expect(block.closest('[aria-hidden="true"]')).not.toBeNull();
  }
  expect(blocks[0].closest('[aria-busy="true"]')).not.toBeNull();
  /* eslint-enable testing-library/no-node-access */
}

import { afterEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import * as municipalities from "../municipalities";
import { useMunicipalities } from "../useMunicipalities";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("useMunicipalities", () => {
  it("stays idle without a valid state", () => {
    const { result, rerender } = renderHook(
      ({ state }) => useMunicipalities(state),
      { initialProps: { state: "" } },
    );
    expect(result.current.status).toBe("idle");

    rerender({ state: "XX" });
    expect(result.current.status).toBe("idle");
    expect(result.current.municipalities).toEqual([]);
  });

  it("loads the municipalities of the state and follows a state change", async () => {
    const { result, rerender } = renderHook(
      ({ state }) => useMunicipalities(state),
      { initialProps: { state: "AL" } },
    );

    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.municipalities).toContain("Maceió");

    rerender({ state: "PE" });
    expect(result.current.status).toBe("loading");
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.municipalities).toContain("Recife");
    expect(result.current.municipalities).not.toContain("Maceió");
  });

  it("reports a failed load and loads again on retry", async () => {
    const load = vi
      .spyOn(municipalities, "loadMunicipalities")
      .mockRejectedValueOnce(new Error("chunk failed"));

    const { result } = renderHook(() => useMunicipalities("AL"));

    await waitFor(() => expect(result.current.status).toBe("error"));
    expect(result.current.municipalities).toEqual([]);

    act(() => result.current.retry());

    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.municipalities).toContain("Maceió");
    expect(load).toHaveBeenCalledTimes(2);
  });
});

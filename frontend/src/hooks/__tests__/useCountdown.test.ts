import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { useCountdown } from "../useCountdown";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("useCountdown", () => {
  it("starts from the initial seconds and stops at zero", () => {
    const { result } = renderHook(() => useCountdown(3));
    expect(result.current.secondsLeft).toBe(3);

    act(() => vi.advanceTimersByTime(1000));
    expect(result.current.secondsLeft).toBe(2);

    act(() => vi.advanceTimersByTime(5000));
    expect(result.current.secondsLeft).toBe(0);
  });

  it("does not tick when started at zero", () => {
    const { result } = renderHook(() => useCountdown());

    act(() => vi.advanceTimersByTime(5000));

    expect(result.current.secondsLeft).toBe(0);
  });

  it("restarts from a new value, rounding fractions up", () => {
    const { result } = renderHook(() => useCountdown(2));

    act(() => result.current.start(90.2));
    expect(result.current.secondsLeft).toBe(91);

    act(() => vi.advanceTimersByTime(91_000));
    expect(result.current.secondsLeft).toBe(0);
  });
});

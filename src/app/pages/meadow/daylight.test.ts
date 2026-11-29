import { describe, expect, test } from "bun:test";

import { hourAt, type SunDay } from "./daylight";

const h = 3600;
/** Sunrise at 08:00 and sunset at 17:00, on two days running */
const days: SunDay[] = [
  [8 * h, 17 * h],
  [32 * h, 41 * h],
];

describe("hourAt", () => {
  test("is night before dawn and day through the middle of the day", () => {
    expect(hourAt(3 * h, days)).toBe(1);
    expect(hourAt(6.5 * h, days)).toBe(1);
    expect(hourAt(8.5 * h, days)).toBe(0);
    expect(hourAt(12 * h, days)).toBe(0);
    expect(hourAt(16 * h, days)).toBe(0);
  });

  test("lightens through dawn", () => {
    expect(hourAt(7.5 * h, days)).toBeCloseTo(0.5);
    expect(hourAt(8 * h, days)).toBeCloseTo(0.25);
  });

  test("goes gold, then dusk, then night around sunset", () => {
    expect(hourAt(16.5 * h, days)).toBeCloseTo(0.165);
    expect(hourAt(17 * h, days)).toBeCloseTo(0.33);
    expect(hourAt(17.75 * h, days)).toBeCloseTo(0.665);
    expect(hourAt(18.5 * h, days)).toBeCloseTo(1);
  });

  test("carries the night over midnight into the next day", () => {
    expect(hourAt(23 * h, days)).toBe(1);
    expect(hourAt(27 * h, days)).toBe(1);
    expect(hourAt(36 * h, days)).toBe(0);
    expect(hourAt(60 * h, days)).toBe(1);
  });

  test("keeps the painting's own daylight when there is no forecast", () => {
    expect(hourAt(3 * h, [])).toBe(0);
  });
});

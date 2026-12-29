import { describe, expect, test } from "bun:test";

import { lightOf, seasonOf, sunUp, yearOf } from "./daylight";
import { liveStill } from "./live";

describe("sunUp", () => {
  // MeteoSwiss's sunrise and sunset over Chavannes: the sun's upper edge is on the horizon
  test("stands just under the horizon at a real sunrise and sunset", () => {
    for (const seconds of [1798528641, 1798559646]) {
      expect(sunUp(new Date(seconds * 1000))).toBeCloseTo(-0.83, 0);
    }
  });

  test("is as high at noon as the season has it", () => {
    expect(sunUp(new Date("2026-06-21T11:35:00Z"))).toBeCloseTo(66.9, 0);
    expect(sunUp(new Date("2026-12-21T11:32:00Z"))).toBeCloseTo(20, 0);
  });
});

describe("lightOf", () => {
  test("follows one winter's day through its three lights", () => {
    const at = (time: string): string => lightOf(new Date(`2026-12-29T${time}:00Z`));
    expect(["05:00", "07:15", "11:30", "16:00", "17:30"].map(at)).toEqual([
      "night",
      "dusk",
      "day",
      "dusk",
      "night",
    ]);
  });

  test("keeps a June evening light until late", () => {
    expect(lightOf(new Date("2026-06-21T18:30:00Z"))).toBe("day");
    expect(lightOf(new Date("2026-06-21T19:45:00Z"))).toBe("dusk");
  });
});

describe("yearOf", () => {
  test("begins each season with the sun, and goes round without a leap", () => {
    // The scene's own numbers for these days
    const days = ["2027-03-20", "2027-06-21", "2027-09-22", "2026-12-21", "2027-02-03"];
    [0, 1, 2, 3, 3.5].forEach((year, i) => {
      const off = yearOf(new Date(`${days[i] ?? ""}T12:00:00Z`)) - year;
      expect(Math.abs(((off + 6) % 4) - 2)).toBeLessThan(0.03);
    });
    for (let day = 0; day < 800; day++) {
      const at = (n: number): number => yearOf(new Date(Date.UTC(2026, 0, 1 + n)));
      expect((at(day + 1) - at(day) + 4) % 4).toBeLessThan(0.03);
    }
  });
});

describe("seasonOf", () => {
  test("changes the picture on the day the next one is nearer to the scene", () => {
    const seasons = (...days: string[]): string[] => days.map((day) => seasonOf(new Date(day)));
    expect(seasons("2027-03-03", "2027-03-13", "2027-03-15")).toEqual([
      "winter",
      "winter",
      "spring",
    ]);
    expect(seasons("2027-06-02", "2027-06-14", "2027-06-16")).toEqual([
      "spring",
      "spring",
      "summer",
    ]);
    expect(seasons("2027-09-02", "2027-09-11", "2027-09-14")).toEqual([
      "summer",
      "summer",
      "autumn",
    ]);
    expect(seasons("2027-12-02", "2027-12-11", "2027-12-13", "2027-01-01")).toEqual([
      "autumn",
      "autumn",
      "winter",
      "winter",
    ]);
  });
});

describe("liveStill", () => {
  const plain = "/meadow/still.webp?v=abc";
  const night = new Date("2026-12-29T22:00:00Z");

  test("is named by the season and the light, and keeps its stamp", () => {
    expect(liveStill(plain, night)).toBe("/meadow/still-winter-night.webp?v=abc");
    expect(liveStill(plain, night, "day")).toBe("/meadow/still-winter-day.webp?v=abc");
  });
});

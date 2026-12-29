import { describe, expect, test } from "bun:test";

import { askAgainIn, dryWeeks, skyIn, weeksIn } from "./weather";

describe("skyIn", () => {
  test("reads the Worker's answer", () => {
    const sky = { scene: "rain", intensity: 0.85, wind: 1, wind_from: 225, label: "rain", temp: 7 };
    expect(skyIn(JSON.stringify(sky))).toEqual(sky);
  });

  test("takes nothing else for a sky", () => {
    expect(() => skyIn("<html>sign in</html>")).toThrow();
    expect(skyIn("null")).toBeUndefined();
    expect(skyIn("{}")).toBeUndefined();
    expect(skyIn('{"scene":"rain"}')).toBeUndefined();
    expect(skyIn('{"scene":"frogs","label":"frogs","temp":7}')).toBeUndefined();
  });
});

test("weeksIn reads the Worker's answer and takes nothing else for one", () => {
  for (const text of ["499592 -1.84,0,0.1,74,28.8,100 -", "499592 - 0.4,0.2,0,80,3,60,30"]) {
    expect(weeksIn(text)).toBe(text);
  }
  for (const text of ["", "<html>sign in</html>", "{}", "499592"]) {
    expect(weeksIn(text)).toBeUndefined();
  }
});

test("dryWeeks are a day up to now in which nothing fell", () => {
  const [from, ...hours] = dryWeeks(new Date("2026-12-29T08:30:00Z")).split(" ");
  expect(Number(from) + hours.length - 1).toBe(499592);
  expect(hours).toHaveLength(25);
  for (const hour of hours) {
    const [warmth = 0, rain, snow] = hour.split(",").map(Number);
    expect([rain, snow]).toEqual([0, 0]);
    expect(warmth).toBeGreaterThan(3);
  }
});

test("askAgainIn waits twenty minutes after a reading, and from one up to that after a failure", () => {
  const minutes = [0, 1, 2, 3, 4, 5, 6, 60].map((failures) => askAgainIn(failures) / 60_000);
  expect(minutes).toEqual([20, 1, 2, 4, 8, 16, 20, 20]);
});

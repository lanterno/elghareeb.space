import { describe, expect, test } from "bun:test";

import { shapeWeeks, weeksResponse } from "./weeks";

/** Two hours of it, the first at 08:00 on 29 December 2026 */
const hourly = {
  time: [1798531200, 1798534800],
  temperature_2m: [-1.84, 0.4],
  rain: [0, 0.2],
  snowfall: [0.07, 0],
  relative_humidity_2m: [74, 80],
  wind_speed_10m: [28.8, 3],
  cloud_cover: [100, 60],
  cloud_cover_low: [100, 0],
  cloud_cover_mid: [0, 50],
  cloud_cover_high: [80, 60],
};

describe("shapeWeeks", () => {
  test("writes each hour as the scene reads it, its snow as water", () => {
    expect(shapeWeeks({ hourly })).toBe("499592 -1.84,0,0.1,74,28.8,100 0.4,0.2,0,80,3,60,30");
  });

  test("puts a dash for an hour that was not read, or that no weather has ever been", () => {
    expect(shapeWeeks({ hourly: { ...hourly, rain: [null, 0.2] } })).toBe(
      "499592 - 0.4,0.2,0,80,3,60,30"
    );
    expect(shapeWeeks({ hourly: { ...hourly, temperature_2m: [-1.84, 70] } })).toBe(
      "499592 -1.84,0,0.1,74,28.8,100 -"
    );
  });

  test("rejects what is not a reading", () => {
    expect(shapeWeeks(null)).toBeUndefined();
    expect(shapeWeeks({})).toBeUndefined();
    expect(shapeWeeks({ hourly: { time: [] } })).toBeUndefined();
    expect(shapeWeeks({ hourly: { time: hourly.time } })).toBeUndefined();
  });
});

test("weeksResponse hands them out as text, for an hour", async () => {
  const response = await weeksResponse({
    cache: { match: () => Promise.resolve(undefined), put: () => Promise.resolve() },
    fetch: () => Promise.resolve(Response.json({ hourly })),
  });
  expect(response.headers.get("cache-control")).toBe("public, max-age=3600");
  expect(response.headers.get("content-type")).toBe("text/plain; charset=utf-8");
  expect(await response.text()).toStartWith("499592 ");
});

import { describe, expect, spyOn, test } from "bun:test";

import { shapeSky, skyResponse } from "./sky";

import type { ReadingRuntime } from "./reading";

const reading = (code: number, more: Record<string, unknown> = {}): unknown => ({
  current: { temperature_2m: 6.6, weather_code: code, wind_speed_10m: 5, ...more },
});

describe("shapeSky", () => {
  test("turns a reading into what the scene draws", () => {
    expect(shapeSky(reading(63, { wind_direction_10m: 225 }))).toEqual({
      scene: "rain",
      intensity: 0.85,
      label: "rain",
      place: "Chavannes-près-Renens",
      temp: 7,
      wind: 1,
      wind_from: 225,
    });
    expect(shapeSky(reading(0))?.scene).toBe("clear");
    expect(shapeSky(reading(3))?.scene).toBe("cloudy");
    expect(shapeSky(reading(45))?.scene).toBe("fog");
    expect(shapeSky(reading(73))?.scene).toBe("snow");
    expect(shapeSky(reading(95))?.scene).toBe("storm");
  });

  test("covers a cloudy sky as far as it is covered", () => {
    const covered = (all: unknown, low = 0, middle = 0, high = 0): number | undefined =>
      shapeSky(
        reading(2, {
          cloud_cover: all,
          cloud_cover_low: low,
          cloud_cover_mid: middle,
          cloud_cover_high: high,
        })
      )?.intensity;
    expect(covered(40, 40)).toBe(0.4);
    // What is thin and high counts for half, but only where nothing is under it
    expect(covered(100, 0, 0, 100)).toBe(0.5);
    expect(covered(100, 60, 20, 100)).toBe(0.8);
    // 0 would say that nobody knows
    expect(covered(0)).toBe(0.05);
    expect(covered(undefined)).toBe(0);
    // Only a cloudy sky is told by its cover
    expect(shapeSky(reading(63, { cloud_cover: 40 }))?.intensity).toBe(0.85);
  });

  test("says where the wind blows from, or that it was not read", () => {
    expect(shapeSky(reading(0, { wind_direction_10m: 360 }))?.wind_from).toBe(0);
    expect(shapeSky(reading(0, { wind_direction_10m: null }))?.wind_from).toBeNull();
    expect(shapeSky(reading(0))?.wind_from).toBeNull();
  });

  test("reads an unknown code as the nearest known one below it", () => {
    expect(shapeSky(reading(64))?.label).toBe("rain");
    expect(shapeSky(reading(4))?.scene).toBe("cloudy");
  });

  test("scales the wind between still and a gale", () => {
    expect(shapeSky(reading(0, { wind_speed_10m: 0 }))?.wind).toBe(1);
    expect(shapeSky(reading(0, { wind_speed_10m: 25 }))?.wind).toBe(2.25);
    expect(shapeSky(reading(0, { wind_speed_10m: 90 }))?.wind).toBe(3.5);
  });

  test("rejects what is not a reading", () => {
    expect(shapeSky(null)).toBeUndefined();
    expect(shapeSky({})).toBeUndefined();
    expect(shapeSky({ current: null })).toBeUndefined();
    expect(shapeSky({ current: { temperature_2m: 5 } })).toBeUndefined();
    expect(shapeSky({ current: { temperature_2m: "5", weather_code: 0 } })).toBeUndefined();
  });
});

describe("skyResponse", () => {
  type Upstream = (signal: AbortSignal) => Promise<Response>;
  const runtime = (
    upstream: Upstream
  ): ReadingRuntime & { asked: number; kept: Map<string, Response> } => {
    const kept = new Map<string, Response>();
    const self = {
      asked: 0,
      kept,
      cache: {
        match: (key: string) => Promise.resolve(kept.get(key)?.clone()),
        put: (key: string, value: Response) => {
          kept.set(key, value);
          return Promise.resolve();
        },
      },
      fetch: (_url: string, { signal }: { signal: AbortSignal }) => {
        self.asked++;
        return upstream(signal);
      },
    };
    return self;
  };

  test("asks upstream once and answers the next request from what it kept", async () => {
    const rt = runtime(() => Promise.resolve(Response.json(reading(71))));
    const first = await skyResponse(rt);
    expect(first.headers.get("cache-control")).toBe("public, max-age=1200");
    expect(((await first.json()) as { scene: string }).scene).toBe("snow");
    const second = await skyResponse(rt);
    // The edge writes its own lifetime on what it kept, so each answer is given the reading's own
    expect(second.headers.get("cache-control")).toBe("public, max-age=1200");
    expect(second.headers.get("content-type")).toBe("application/json; charset=utf-8");
    expect(((await second.json()) as { scene: string }).scene).toBe("snow");
    expect(rt.asked).toBe(1);
  });

  test("answers 204 when upstream fails, and lets it rest for a minute", async () => {
    const failures: Upstream[] = [
      () => Promise.resolve(new Response("no", { status: 502 })),
      () => Promise.reject(new Error("offline")),
      () => Promise.resolve(Response.json({ hello: 1 })),
      () => Promise.resolve(new Response("<html>")),
    ];
    for (const failure of failures) {
      const down = runtime(failure);
      expect((await skyResponse(down)).status).toBe(204);
      expect((await skyResponse(down)).status).toBe(204);
      expect(down.asked).toBe(1);
      const [kept] = down.kept.values();
      expect(kept?.headers.get("cache-control")).toBe("public, max-age=60");
      // The minute is over
      down.kept.clear();
      expect((await skyResponse(down)).status).toBe(204);
      expect(down.asked).toBe(2);
    }
  });

  test("gives up on an upstream that does not answer, before the page gives up on it", async () => {
    const timeout = spyOn(AbortSignal, "timeout").mockImplementation(() => AbortSignal.abort());
    const silent = runtime(
      (signal) =>
        new Promise((_, reject) => {
          if (signal.aborted) reject(new Error("too late"));
        })
    );
    expect((await skyResponse(silent)).status).toBe(204);
    expect(timeout.mock.calls).toEqual([[4000]]);
    timeout.mockRestore();
  });
});

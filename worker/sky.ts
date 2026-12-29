/**
 * `GET /api/sky`: the weather right now over Chavannes-près-Renens, for the meadow page to draw in
 * its scene. One reading of MeteoSwiss's model, twenty minutes old at most (`reading.ts`). When it
 * cannot be read the answer is `204` and the page keeps a fair sky.
 */
import { forecast, isNumber, place, readingResponse, type ReadingRuntime, veil } from "./reading";

export type SkyScene = "clear" | "cloudy" | "fog" | "rain" | "snow" | "storm";

/** As the scene is told it (`weather` in public/meadow/piece.js), and the words for the page */
export interface Sky {
  scene: SkyScene;
  /**
   * How hard it rains or snows, 0 to 1, or how much of a cloudy sky the clouds cover. 0 for a
   * cloudy one says that nobody knows how much, and the scene covers half.
   */
  intensity: number;
  /** In plain words, for the line under the painting */
  label: string;
  place: string;
  /** Degrees Celsius, rounded */
  temp: number;
  /** A multiplier for slant and drift: 1 when still, 3.5 at 40 km/h and above */
  wind: number;
  /** Where the wind blows from, in degrees: 0 the north, 90 the east; null when not read */
  wind_from: number | null;
}

/** WMO weather codes, as Open-Meteo reports them: [scene, words, intensity] */
const wmo: Record<number, readonly [SkyScene, string, number]> = {
  0: ["clear", "clear", 0],
  1: ["clear", "mostly clear", 0],
  2: ["cloudy", "partly cloudy", 0],
  3: ["cloudy", "overcast", 0],
  45: ["fog", "fog", 0],
  48: ["fog", "freezing fog", 0],
  51: ["rain", "light drizzle", 0.45],
  53: ["rain", "drizzle", 0.55],
  55: ["rain", "heavy drizzle", 0.7],
  56: ["rain", "freezing drizzle", 0.55],
  57: ["rain", "freezing drizzle", 0.7],
  61: ["rain", "light rain", 0.65],
  63: ["rain", "rain", 0.85],
  65: ["rain", "heavy rain", 1],
  66: ["rain", "freezing rain", 0.7],
  67: ["rain", "heavy freezing rain", 1],
  71: ["snow", "light snow", 0.5],
  73: ["snow", "snow", 0.8],
  75: ["snow", "heavy snow", 1],
  77: ["snow", "snow grains", 0.5],
  80: ["rain", "light showers", 0.6],
  81: ["rain", "showers", 0.85],
  82: ["rain", "violent showers", 1],
  85: ["snow", "snow showers", 0.6],
  86: ["snow", "heavy snow showers", 1],
  95: ["storm", "a thunderstorm", 1],
  96: ["storm", "a thunderstorm with hail", 1],
  99: ["storm", "a thunderstorm with hail", 1],
};

/**
 * How cloudy it looks, 0 to 1: what is thin and high counts for half. Never quite 0, for that is
 * the scene's word for not knowing, and so the answer when it was not read.
 */
function cover(current: Record<string, unknown>): number {
  const all = current["cloud_cover"];
  if (!isNumber(all)) return 0;
  const thin = veil(
    current["cloud_cover_low"],
    current["cloud_cover_mid"],
    current["cloud_cover_high"]
  );
  return Math.max(Math.round(Math.min(all - thin / 2, 100)) / 100, 0.05);
}

/** Open-Meteo's answer as the scene wants it, or `undefined` when it is not a reading */
export function shapeSky(raw: unknown): Sky | undefined {
  if (typeof raw !== "object" || raw === null || !("current" in raw)) return undefined;
  if (typeof raw.current !== "object" || raw.current === null) return undefined;
  const current = raw.current as Record<string, unknown>;
  const { temperature_2m, weather_code, wind_speed_10m, wind_direction_10m } = current;
  if (!isNumber(weather_code) || !isNumber(temperature_2m)) return undefined;
  // An unknown code reads as the nearest known one below it, so a new code degrades gently
  const known = Object.keys(wmo)
    .map(Number)
    .filter((code) => code <= weather_code);
  const entry = wmo[Math.max(0, ...known)];
  if (entry === undefined) return undefined;
  const [scene, label, intensity] = entry;
  const kmh = isNumber(wind_speed_10m) ? wind_speed_10m : 0;
  return {
    scene,
    intensity: scene === "cloudy" ? cover(current) : intensity,
    label,
    place: place.name,
    temp: Math.round(temperature_2m),
    wind: Math.round((1 + 2.5 * Math.min(Math.max(kmh - 10, 0) / 30, 1)) * 100) / 100,
    wind_from: isNumber(wind_direction_10m) ? wind_direction_10m % 360 : null,
  };
}

export const skyResponse = (runtime: ReadingRuntime): Promise<Response> =>
  readingResponse(runtime, {
    path: "/api/sky",
    source: forecast(
      "models=meteoswiss_icon_ch1&current=temperature_2m,weather_code,wind_speed_10m," +
        "wind_direction_10m,cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high"
    ),
    keptSeconds: 1200,
    type: "application/json",
    shape: (raw) => {
      const sky = shapeSky(raw);
      return sky && JSON.stringify(sky);
    },
  });

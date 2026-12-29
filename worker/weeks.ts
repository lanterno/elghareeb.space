/**
 * `GET /api/sky/weeks`: the weather of the last twelve weeks over Chavannes-près-Renens, hour by
 * hour, for the meadow to work out what it has left lying: snow, wet, puddles, frost. When it
 * cannot be read (`204`) the page tells the scene of a dry day instead.
 *
 * The text is marsam's own (`History` in its slow.rs): the first hour, counted from the start of
 * 1970, then a word for each hour from there on. That is its degrees, rain and snow in mm of
 * water, humidity, wind in km/h, cloud, and how much of that is thin and high when any is; or a
 * dash for an hour that was not read.
 */
import { forecast, isNumber, readingResponse, type ReadingRuntime, veil } from "./reading";

/** Back to before the first snow that may still lie, and to an hour or so past now */
const hoursBack = 85 * 24;
const hoursAhead = 5;

const fields = [
  "temperature_2m",
  "rain",
  "snowfall",
  "relative_humidity_2m",
  "wind_speed_10m",
  "cloud_cover",
  "cloud_cover_low",
  "cloud_cover_mid",
  "cloud_cover_high",
] as const;

/** What the scene takes for weather at all: one number outside these and it refuses every hour */
const real = [
  [-90, 59.9],
  [0, 499],
  [0, 499],
  [0, 100],
  [0, 499],
  [0, 100],
  [0, 100],
];

function hourWord(read: readonly unknown[]): string {
  const [warmth, rain, snow, humidity, wind, cloud, ...layers] = read;
  // Their snowfall is a depth, 7 cm of it for every 10 mm of water
  const water = isNumber(snow) ? snow / 0.7 : snow;
  const thin = Math.round(veil(...layers));
  const hour = [warmth, rain, water, humidity, wind, cloud, ...(thin > 0 ? [thin] : [])];
  const numbers = hour.filter((value, i): value is number => {
    const [least = 0, most = 0] = real[i] ?? [];
    return isNumber(value) && least <= value && value <= most;
  });
  if (numbers.length < hour.length) return "-";
  return numbers.map((value) => String(Math.round(value * 100) / 100)).join(",");
}

/** Open-Meteo's hours as the scene's text, or `undefined` when none of them was read */
export function shapeWeeks(raw: unknown): string | undefined {
  if (typeof raw !== "object" || raw === null || !("hourly" in raw)) return undefined;
  if (typeof raw.hourly !== "object" || raw.hourly === null) return undefined;
  const hourly = raw.hourly as Record<string, unknown>;
  const time = hourly["time"];
  if (!Array.isArray(time) || !isNumber(time[0])) return undefined;
  const columns = fields.map((field): unknown[] => {
    const column = hourly[field];
    return Array.isArray(column) ? column : [];
  });
  const words = time.map((_, i) => hourWord(columns.map((column) => column[i])));
  if (words.every((word) => word === "-")) return undefined;
  return `${String(Math.floor(time[0] / 3600))} ${words.join(" ")}`;
}

export const weeksResponse = (runtime: ReadingRuntime): Promise<Response> =>
  readingResponse(runtime, {
    path: "/api/sky/weeks",
    source: forecast(
      `hourly=${fields.join(",")}&past_hours=${String(hoursBack)}` +
        `&forecast_hours=${String(hoursAhead)}&timeformat=unixtime`
    ),
    keptSeconds: 3600,
    type: "text/plain",
    shape: shapeWeeks,
  });

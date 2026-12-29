/**
 * What the meadow page makes of the Worker's two readings, and what it does without them. The text
 * of either comes over a network that may answer for the Worker, with a page to sign in on for
 * one, so neither is taken for a reading before it looks like one.
 */

export const skyScenes = ["clear", "cloudy", "rain", "storm", "snow", "fog"];

/** What `GET /api/sky` answers (worker/sky.ts): the weather over Chavannes */
export interface Sky {
  scene: string;
  intensity: number;
  wind: number;
  wind_from: number | null;
  label: string;
  temp: number;
}

/** The sky in an answer; nothing when it is something else, and it throws when it is not JSON */
export function skyIn(text: string): Sky | undefined {
  const sky = JSON.parse(text) as Partial<Sky> | null;
  const read =
    skyScenes.includes(sky?.scene ?? "") &&
    typeof sky?.label === "string" &&
    typeof sky.temp === "number";
  return read ? (sky as Sky) : undefined;
}

/** The weeks in an answer: the hour they begin at, and then a word for each (worker/weeks.ts) */
export const weeksIn = (text: string): string | undefined =>
  /^\d+ [-\d]/.test(text) ? text : undefined;

/**
 * Weeks to tell the scene when the real ones cannot be read, for untold it lies under snow all
 * winter. They are one dull, dry and mild day up to `now`: nothing has fallen in it, and it is too
 * mild for frost and too windy for mist.
 */
export function dryWeeks(now: Date): string {
  const hour = Math.floor(now.getTime() / 3_600_000);
  // Degrees, rain, snow, humidity, wind and cloud
  return `${String(hour - 24)}${" 6,0,0,70,10,100".repeat(25)}`;
}

/** How often the sky is read again */
const skyEvery = 20 * 60 * 1000;

/**
 * How long until the sky is asked for again, after it could not be read so many times in a row: a
 * minute, which is how long the Worker lets a failure rest, then twice as long each time.
 */
export const askAgainIn = (failures: number): number =>
  failures === 0 ? skyEvery : Math.min(60 * 1000 * 2 ** (failures - 1), skyEvery);

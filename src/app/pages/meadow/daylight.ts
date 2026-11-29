/**
 * The meadow's hour from the real day over Chavannes: 0 is full daylight, 0.33 golden hour,
 * 0.66 dusk, 1 night (the scale `Meadow.hour()` in public/meadow/meadow.js takes). Dawn runs
 * from ninety minutes before sunrise to half an hour after it, golden hour is the last hour
 * of sun, and dusk the ninety minutes after sunset.
 */

/** One day's sunrise and sunset, in seconds since the epoch */
export type SunDay = readonly [rise: number, set: number];

const minutes = 60;
const twilight = 90 * minutes;

/** A value that goes from `from` to `to` as `at` crosses `start`..`end` */
function ramp(at: number, start: number, end: number, from: number, to: number): number {
  return from + ((to - from) * (at - start)) / (end - start);
}

/** The hour at `now` (seconds since the epoch), given the days the forecast covers */
export function hourAt(now: number, days: readonly SunDay[]): number {
  // The first day that has not yet reached full night; past them all, it is night
  const day = days.find(([, set]) => now <= set + twilight);
  if (day === undefined) return days.length === 0 ? 0 : 1;
  const [rise, set] = day;
  if (now < rise - twilight) return 1;
  if (now < rise + 30 * minutes) return ramp(now, rise - twilight, rise + 30 * minutes, 1, 0);
  if (now < set - 60 * minutes) return 0;
  if (now < set) return ramp(now, set - 60 * minutes, set, 0, 0.33);
  return ramp(now, set, set + twilight, 0.33, 1);
}

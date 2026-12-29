/**
 * The season and the light over Chavannes at a moment, by where the sun stands. The meadow page
 * has a picture of its scene for each, to show until the scene itself is up: `still.webp` is a
 * summer's day, and beside it lie `still-winter-dusk.webp` and the rest.
 */

export type Season = "autumn" | "spring" | "summer" | "winter";
export type Light = "day" | "dusk" | "night";

const degrees = Math.PI / 180;
const chavannes = { north: 46.53 * degrees, east: 6.57 };

/** How high the sun stands, in degrees; good to a tenth of one, which is all a picture needs */
export function sunUp(now: Date): number {
  /** Days since noon on 1 January 2000 at Greenwich, which the sun's place is counted from */
  const days = now.getTime() / 86_400_000 - 10_957.5;
  const round = (357.529 + 0.98560028 * days) * degrees;
  const along =
    (280.459 + 0.98564736 * days + 1.915 * Math.sin(round) + 0.02 * Math.sin(2 * round)) * degrees;
  const tilt = 23.439 * degrees;
  const north = Math.asin(Math.sin(tilt) * Math.sin(along));
  const east = Math.atan2(Math.cos(tilt) * Math.sin(along), Math.cos(along));
  /** How far the place has turned past the sun since its noon */
  const turned = (280.4606 + 360.9856474 * days + chavannes.east) * degrees - east;
  const up =
    Math.sin(chavannes.north) * Math.sin(north) +
    Math.cos(chavannes.north) * Math.cos(north) * Math.cos(turned);
  return Math.asin(up) / degrees;
}

const daysInYear = 365.2425;
/** The first day of spring, summer, autumn and winter, counted from 1 January, and of the spring after */
const firstDays = [78.5, 171, 264.5, 354.5, 78.5 + daysInYear];

/**
 * The moment of the year as the scene counts it, by the sun and not by the month: spring begins at
 * 0, on 20 March, summer at 1, autumn at 2 and winter at 3. It is `Moment::season` in marsam.
 */
export function yearOf(now: Date): number {
  const since = (now.getTime() / 86_400_000) % daysInYear;
  const day = since < 78.5 ? since + daysInYear : since;
  const season = firstDays.filter((first) => first <= day).length - 1;
  const [first = 0, next = 0] = firstDays.slice(season);
  return season + (day - first) / (next - first);
}

/** Where in its year the scene stood for the pictures of each season */
const drawnAt: readonly [Season, number][] = [
  ["spring", 0.47],
  ["summer", 1.4],
  ["autumn", 2.4],
  ["winter", 3.4],
];

/** The season whose picture is nearest to the scene of now, so that one passes into the other */
export function seasonOf(now: Date): Season {
  const year = yearOf(now);
  /** Counted the short way round the year */
  const away = (at: number): number => 2 - Math.abs(Math.abs(year - at) - 2);
  return drawnAt.reduce((near, next) => (away(next[1]) < away(near[1]) ? next : near))[0];
}

/** The nearest of the three pictures; its limits come from laying them beside a winter evening */
export function lightOf(now: Date): Light {
  const up = sunUp(now);
  return up > 5 ? "day" : up < -7 ? "night" : "dusk";
}

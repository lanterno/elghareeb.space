/**
 * A reading of the weather over Chavannes-près-Renens from Open-Meteo (no key, no visitor data
 * sent), shaped down to what the meadow needs and kept at the edge for a while, so the upstream
 * is asked a few times an hour however many people are watching.
 */

/** Town level, as the site already says where I live */
export const place = { latitude: 46.53, longitude: 6.57, name: "Chavannes-près-Renens" };

/** The address of a forecast there, asked for `fields` */
export const forecast = (fields: string): string =>
  "https://api.open-meteo.com/v1/forecast?" +
  `latitude=${String(place.latitude)}&longitude=${String(place.longitude)}&${fields}`;

/** What the Worker needs from its runtime to keep a reading between requests */
export interface ReadingRuntime {
  cache: {
    match(key: string): Promise<Response | undefined>;
    put(key: string, value: Response): Promise<void>;
  };
  fetch(url: string, init: { signal: AbortSignal }): Promise<Response>;
}

interface Reading {
  /** The path it answers, which is also what it is kept under */
  path: string;
  source: string;
  keptSeconds: number;
  type: string;
  /** Open-Meteo's answer as the page wants it, or `undefined` when it is not a reading */
  shape: (raw: unknown) => string | undefined;
}

/** How long Open-Meteo has to answer, in ms: less than the page waits for the Worker */
const patience = 4000;
/** A failure is kept as well, or every visitor would ask again while Open-Meteo is down or busy */
const failureKeptSeconds = 60;

/** Asks Open-Meteo; an empty text when it has no reading */
async function read(
  runtime: ReadingRuntime,
  { source, shape }: Pick<Reading, "shape" | "source">
): Promise<string> {
  try {
    const upstream = await runtime.fetch(source, { signal: AbortSignal.timeout(patience) });
    return (upstream.ok ? shape(await upstream.json()) : undefined) ?? "";
  } catch {
    return "";
  }
}

/** The reading as an answer; `204` when it cannot be read */
export async function readingResponse(
  runtime: ReadingRuntime,
  { path, source, keptSeconds, type, shape }: Reading
): Promise<Response> {
  const lasting = (seconds: number): string => `public, max-age=${String(seconds)}`;
  const key = `https://elghareeb.space${path}`;
  const kept = await runtime.cache.match(key);
  const body = await (kept?.text() ?? read(runtime, { source, shape }));
  if (kept === undefined) {
    // Kept as text whether it was read or not: the edge need not keep an answer that has no body
    const seconds = body === "" ? failureKeptSeconds : keptSeconds;
    const keep = new Response(body, { headers: { "cache-control": lasting(seconds) } });
    await runtime.cache.put(key, keep);
  }
  if (body === "") return new Response(null, { status: 204 });
  // Written anew and not handed on as it was kept: the edge puts its own hours on what it hands out
  return new Response(body, {
    headers: {
      "cache-control": lasting(keptSeconds),
      "content-type": `${type}; charset=utf-8`,
    },
  });
}

export const isNumber = (value: unknown): value is number => typeof value === "number";

/**
 * How much of the sky has cloud that is thin and high with none under it, in %. It is hardly seen
 * as cover: a sky full of it still has its sun. A layer that was not read has none.
 */
export function veil(...layers: readonly unknown[]): number {
  const [low = 0, middle = 0, high = 0] = layers.map((layer) => (isNumber(layer) ? layer : 0));
  return high * (1 - Math.max(low, middle) / 100);
}

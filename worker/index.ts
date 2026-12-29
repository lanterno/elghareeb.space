/**
 * The Worker in front of the static site. Every request is served from the built assets, with
 * the dates a page marked as live recounted for today (`live.ts`), except four: `POST /api/event`
 * stores one interaction in Analytics Engine (`event.ts` says what), `GET /stats` shows them
 * to the owner (`stats.ts`), and `GET /api/sky` and `GET /api/sky/weeks` are the weather the
 * meadow page draws: the sky of now (`sky.ts`) and what the last weeks have left (`weeks.ts`).
 */
import { parseEvent } from "./event";
import { recounted } from "./live";
import { skyResponse } from "./sky";
import { type StatsEnv, statsResponse } from "./stats";
import { weeksResponse } from "./weeks";

interface Env extends StatsEnv {
  ASSETS: { fetch(request: Request): Promise<Response> };
  EVENTS: {
    writeDataPoint(point: { indexes: string[]; blobs: string[]; doubles: number[] }): void;
  };
}

/** Cloudflare adds request metadata the standard `Request` type doesn't know about */
interface EdgeRequest extends Request {
  cf?: { country?: string };
}

export default {
  async fetch(request: EdgeRequest, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname === "/stats") return statsResponse(request, env);
    if (pathname === "/api/sky" || pathname === "/api/sky/weeks") {
      const cache = (caches as unknown as { default: Cache }).default;
      const answer = pathname === "/api/sky" ? skyResponse : weeksResponse;
      return answer({
        cache: { match: (key) => cache.match(key), put: (key, value) => cache.put(key, value) },
        fetch: (url, init) => fetch(url, init),
      });
    }
    if (pathname !== "/api/event") return recounted(await env.ASSETS.fetch(request));
    if (request.method !== "POST") {
      return new Response(null, { status: 405, headers: { allow: "POST" } });
    }
    const event = parseEvent(await request.text());
    if (event === undefined) return new Response(null, { status: 400 });
    env.EVENTS.writeDataPoint({
      indexes: [event.name],
      blobs: [event.name, event.path, event.target, request.cf?.country ?? ""],
      doubles: [event.value],
    });
    return new Response(null, { status: 204 });
  },
};

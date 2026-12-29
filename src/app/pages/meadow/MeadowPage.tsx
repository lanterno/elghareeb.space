import { component$, useSignal, useStyles$, useVisibleTask$ } from "@builder.io/qwik";
import { isBrowser } from "@builder.io/qwik/build";

import { type Light, live, liveStill } from "~/platform/kernel";
import { pageHead } from "~/platform/seo";
import { ClosingScene, SectionHeading } from "~/platform/ui";

import styles from "./meadow.css?inline";
import ImgAirship from "./residents/airship.webp?jsx";
import ImgDragon from "./residents/dragon.webp?jsx";
import ImgFlock from "./residents/flock.webp?jsx";
import ImgFox from "./residents/fox.webp?jsx";
import ImgGiant from "./residents/giant.webp?jsx";
import ImgRider from "./residents/rider.webp?jsx";
import ImgShip from "./residents/ship.webp?jsx";
import ImgTrain from "./residents/train.webp?jsx";
import { askAgainIn, dryWeeks, type Sky, skyIn, skyScenes, weeksIn } from "./weather";

import type { DocumentHead } from "@builder.io/qwik-city";

/**
 * The scene, as public/meadow/strokes-meadow.js hands it back. It is drawn by marsam, a small
 * engine of mine in Rust on wgpu, compiled to WebAssembly; `just export-site` in that project
 * fills public/meadow/ and restamps the two addresses below.
 */
interface MeadowScene {
  /** A browser that cannot run the engine is handed a plain picture instead */
  still: boolean;
  play(): void;
  pause(): void;
  camera(view: { zoom: number; fx: number; fy: number }): void;
  /** The real moment: the engine finds the sun and the moon for it. It is told again as time goes */
  when(now: Date): void;
  /** Or a light with no date: 0 is the afternoon, 1 the night */
  hour(h: number): void;
  /** The season of a day; all of it is painted again for another */
  season(day: Date): void;
  weather(sky: Omit<Sky, "label" | "temp">): void;
  /** The weather of the last weeks, for the snow and the wet that lie; throws at any other text */
  history(weeks: string): void;
  /**
   * Called when the browser has taken the graphics card away, as a phone does with a page that is
   * long out of sight. The scene has taken itself off the page by then.
   */
  onlost: (() => void) | null;
  /**
   * Takes it off the page and gives the graphics card's memory back, a quarter of a gigabyte, for
   * the site's own links never reload the page. Nothing may be asked of it afterwards.
   */
  end(): void;
}

interface MeadowModule {
  /**
   * `told` is handed the scene before its first frame. What it is told there it opens on; told
   * later, all of it is worked out once more, and the page stands still for that.
   */
  mount(
    host: HTMLElement,
    show: undefined,
    told: (scene: MeadowScene) => void
  ): Promise<MeadowScene>;
}

/** Stamped with the build they point at, so a new build is never served from an old cache */
const sceneModule = "/meadow/strokes-meadow.js?v=773158317c";
/** What shows until the scene is up; the Worker picks the one of the season and the light */
const plainStill = "/meadow/still.webp?v=773158317c";

/** `?light=dusk` and `?wx=snow` show another light or sky, for looking at one without waiting */
const lights: Record<string, { hour: number; still: Light }> = {
  day: { hour: 0, still: "day" },
  golden: { hour: 0.33, still: "dusk" },
  dusk: { hour: 0.66, still: "dusk" },
  night: { hour: 1, still: "night" },
};

/** The scene is framed whole, a little right of centre where the house stands */
const view = { zoom: 1, fx: 0.62, fy: 0.5 };

/** How often the moment is told */
const momentEvery = 60 * 1000;

/**
 * What is in one of the Worker's readings; nothing when there is none, or something else came in
 * its place. It is asked for past the browser's own cache: the edge keeps a reading as long as it
 * holds, and a browser that then kept it for hours of its own would call an old sky "right now".
 */
async function reading<T>(
  path: string,
  contents: (text: string) => T | undefined
): Promise<T | undefined> {
  try {
    const response = await fetch(path, { cache: "no-store", signal: AbortSignal.timeout(5000) });
    return response.status === 200 ? contents(await response.text()) : undefined;
  } catch {
    return undefined;
  }
}

const chapters = [
  {
    hour: "Afternoon",
    title: "Everyone has somewhere to be.",
    body: "A rocket ship touches down on the castle’s pad and opens its door. The steam train halts at the station, the sheep wander off to graze, and a kid keeps a kite up over the lake.",
  },
  {
    hour: "Golden hour",
    title: "Something long in the sky.",
    body: "A silver dragon passes behind the towers and loops the loop over the lake. On the far shore, a giant walks by with its visor lit. When the rocket ship leaves, a rider on a hoverboard races it up.",
  },
  {
    hour: "Dusk",
    title: "The lamps come on.",
    body: "The light goes warm, then violet. The windows fill with lamplight, and the fox spirit under the tree on the right keeps its three fires burning.",
  },
  {
    hour: "Night",
    title: "The moon is the real one.",
    body: "It rises, sets and wanes as it does outside, and the stars come out when the sky is clear. In summer there are fireflies over the grass. The clock on the tower keeps your time: it reads the hour from your own device.",
  },
];

const residents = [
  {
    Portrait: ImgShip,
    name: "The rocket ship",
    line: "Lands on the castle’s pad once a minute, opens its door, and leaves the way it came.",
  },
  {
    Portrait: ImgDragon,
    name: "The river dragon",
    line: "Silver, with a coral mane. Passes behind the towers and loops the loop over the lake.",
  },
  {
    Portrait: ImgGiant,
    name: "The giant on the shore",
    line: "Walks the far shore from one edge to the other. Its thrusters fire every twelve seconds.",
  },
  {
    Portrait: ImgFox,
    name: "The fox spirit",
    line: "Sits under the tree on the right with three fox-fires circling it, brightest after dark.",
  },
  {
    Portrait: ImgRider,
    name: "The hoverboard rider",
    line: "Waits for the rocket ship to lift off, then races it up past the windmill.",
  },
  {
    Portrait: ImgTrain,
    name: "The steam train",
    line: "Two passes a minute, one each way, with a stop at its own small station.",
  },
  {
    Portrait: ImgAirship,
    name: "The airship",
    line: "Patched in two colours, it drifts the length of the sky and slips behind the towers.",
  },
  {
    Portrait: ImgFlock,
    name: "The flock",
    line: "Nine sheep, two of them lambs, each with four favourite spots to graze.",
  },
];

const notes = [
  {
    title: "Laid stroke by stroke",
    body: "It starts from painted studies, which I made with an image model. A program of mine lays each one again in brush strokes, about 300,000 in all.",
  },
  {
    title: "Lit, not coloured in",
    body: "Each stroke knows which way it faces, how far off it is and what it is made of. The sun or the moon of the moment lights it, and after dark the lamps do too.",
  },
  {
    title: "Four seasons",
    body: "The trees and the grass change with the real year. Snow lies on the roofs only when it has fallen where I live.",
  },
  {
    title: "A minute, inside a real day",
    body: "The residents come back to where they started every sixty seconds, without a seam. The light, the clouds and the snow take the time they really take.",
  },
];

const wallpapers = [
  { label: "MacBook", size: "3456 × 2234", file: "meadow-macbook-3456x2234.jpg", mb: "1.1" },
  { label: "4K display", size: "3840 × 2160", file: "meadow-4k-3840x2160.jpg", mb: "1.2" },
  { label: "5K display", size: "5120 × 2880", file: "meadow-5k-5120x2880.jpg", mb: "1.9" },
  { label: "Phone", size: "1290 × 2796", file: "meadow-phone-1290x2796.jpg", mb: "0.5" },
];

/** /meadow/ — a living painting, under the real sky and at the real hour of where I live */
export default component$(() => {
  useStyles$(styles);
  const frame = useSignal<HTMLElement>();
  const still = useSignal<HTMLImageElement>();
  const host = useSignal<HTMLElement>();
  const skyLine = useSignal<HTMLElement>();

  // The scene draws itself in the browser, so it starts once the page is on screen
  // eslint-disable-next-line qwik/no-use-visible-task
  useVisibleTask$((task) => {
    const section = frame.value;
    const picture = still.value;
    const stage = host.value;
    if (section === undefined || picture === undefined || stage === undefined) return;
    const asked = new URLSearchParams(location.search);
    const askedLight = lights[asked.get("light") ?? ""];
    const askedSky = skyScenes.find((sky) => sky === asked.get("wx"));

    // The engine is several megabytes, so it is left out where nothing may move, where data is
    // to be saved and where it could not run. The still says as much of the hour as it can.
    const { connection, gpu } = navigator as {
      connection?: { saveData?: boolean };
      gpu?: { requestAdapter(): Promise<unknown> };
    };
    const stands =
      matchMedia("(prefers-reduced-motion: reduce)").matches || connection?.saveData === true;

    /** From when it may be told things; it is `up` once it shows and may play */
    let scene: MeadowScene | undefined;
    let up = false;
    let visible = false;
    let started = false;
    let gone = false;
    /** Asked anew each time, for whoever visits may leave while something is waited for */
    const left = (): boolean => gone;
    let day = 0;

    // The light and the season follow the real day over Chavannes: night there is night here
    const tellMoment = (): void => {
      const now = new Date();
      if (scene === undefined) {
        const address = liveStill(plainStill, now, askedLight?.still);
        if (picture.getAttribute("src") !== address) picture.src = address;
        return;
      }
      if (askedLight === undefined) scene.when(now);
      else scene.hour(askedLight.hour);
      const noon = new Date(now).setHours(12, 0, 0, 0);
      if (noon !== day) scene.season(new Date(noon));
      day = noon;
    };

    let sky: Sky | undefined;
    const dry = dryWeeks(new Date());
    /** Dry until they are read, for the scene must not lie under snow that never fell */
    let weeks = dry;
    let toldWeeks: string | undefined;
    /** Whether the readings have come, or the news that there are none */
    let answered = false;
    let failures = 0;
    let skyTimer: ReturnType<typeof setTimeout> | undefined;
    const tellSky = (): void => {
      if (scene === undefined || !answered) return;
      if (askedSky !== undefined) {
        scene.weather({ scene: askedSky, intensity: 0.85, wind: 1, wind_from: null });
        return;
      }
      if (weeks !== toldWeeks) {
        toldWeeks = weeks;
        try {
          scene.history(weeks);
        } catch {
          scene.history(dry);
        }
      }
      if (sky !== undefined) scene.weather(sky);
    };

    // The real sky over the painting; a failed reading leaves the last one, and is soon tried again
    const readSky = async (): Promise<void> => {
      if (askedSky === undefined) {
        const [now, past] = await Promise.all([
          reading("/api/sky", skyIn),
          stands ? weeks : reading("/api/sky/weeks", weeksIn),
        ]);
        if (gone) return;
        weeks = past ?? weeks;
        if (now !== undefined) {
          sky = now;
          // Set by hand, like the still: a re-render would take the scene out of its host
          if (skyLine.value !== undefined) {
            skyLine.value.textContent = `: ${sky.label} right now, ${String(sky.temp)} °C.`;
          }
        }
        failures = now === undefined || past === undefined ? failures + 1 : 0;
        skyTimer = setTimeout(() => void readSky(), askAgainIn(failures));
      }
      answered = true;
      tellSky();
    };

    const play = (): void => {
      if (!up) return;
      if (visible && !document.hidden) scene?.play();
      else scene?.pause();
    };

    /** The page goes on with its still */
    const without = (): void => {
      up = false;
      scene = undefined;
      day = 0;
      toldWeeks = undefined;
      delete stage.dataset["up"];
      tellMoment();
    };

    let read = Promise.resolve();
    /** Whether the scene is to come up once more, as soon as somebody looks */
    let owed = false;
    const bring = async (): Promise<void> => {
      const began = performance.now();
      const run = { lost: false };
      let mounted: MeadowScene;
      try {
        // A browser may know of WebGPU and have no card for it
        if (((await gpu?.requestAdapter()) ?? null) === null) return;
        const engine = (await import(/* @vite-ignore */ sceneModule)) as MeadowModule;
        if (left()) return;
        // The readings are most often here before the engine is, and then it opens on them
        mounted = await engine.mount(stage, undefined, (told) => {
          // Whoever has left meanwhile is spared the first frame, which is most of the work
          if (left()) {
            told.end();
            return;
          }
          scene = told;
          scene.onlost = () => {
            run.lost = true;
            without();
            // Once more, but not again and again where the card is lost each time
            owed = performance.now() - began > 60_000;
            again();
          };
          scene.camera(view);
          tellMoment();
          tellSky();
        });
      } catch {
        // It may have broken after it was told
        without();
        return;
      }
      // Where they are not, it is not shown before it has them, or it would open under another sky
      await read;
      if (run.lost) return;
      // Handed a plain picture, the page keeps its own: that one is of now
      if (left() || mounted.still) {
        mounted.end();
        without();
        return;
      }
      up = true;
      stage.dataset["up"] = "";
      play();
    };

    const again = (): void => {
      if (!owed || gone || document.hidden) return;
      owed = false;
      void bring();
    };

    const start = async (): Promise<void> => {
      started = true;
      tellMoment();
      read = readSky();
      if (!stands) await bring();
    };

    const watch = new IntersectionObserver((entries) => {
      visible = entries.at(-1)?.isIntersecting === true;
      if (visible && !started) void start();
      play();
    });
    watch.observe(section);
    const back = (): void => {
      if (!document.hidden && started) tellMoment();
      again();
      play();
    };
    document.addEventListener("visibilitychange", back);
    const momentTimer = setInterval(tellMoment, momentEvery);

    task.cleanup(() => {
      gone = true;
      clearTimeout(skyTimer);
      clearInterval(momentTimer);
      document.removeEventListener("visibilitychange", back);
      watch.disconnect();
      // One that is not up yet is ended by `start`, as soon as it is handed over
      if (up) scene?.end();
    });
  });

  return (
    <>
      {/* The scene fills the first screen, with nothing laid over it but the way down */}
      <section
        ref={frame}
        aria-label="The meadow, at the hour and in the weather it is in Chavannes-près-Renens"
        class="relative -mt-[76px] md:-mt-[84px]"
      >
        <div class="mw-host relative h-svh w-full overflow-hidden bg-[#7fa857]">
          <img
            ref={still}
            {...live.still(plainStill)}
            src={isBrowser ? liveStill(plainStill, new Date()) : plainStill}
            alt=""
            width={1956}
            height={1100}
            fetchPriority="high"
            class="mw-still"
          />
          <div ref={host} class="mw-scene" />
          <span aria-hidden="true" class="mw-cue absolute z-[2]">
            <svg viewBox="0 0 24 24" width="30" height="30">
              <path
                d="M6 9l6 6 6-6"
                fill="none"
                stroke="currentColor"
                stroke-width="2.6"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
          </span>
        </div>
      </section>

      {/* What the painting is, and what each part of its day brings */}
      <section aria-labelledby="meadow-title" class="wrap flex flex-col gap-12 pt-24 md:pt-[110px]">
        <div class="flex flex-col gap-5">
          <p class="text-[15px] font-bold text-leaf-ink">A living painting</p>
          <h1
            id="meadow-title"
            class="text-[clamp(48px,7vw,96px)] leading-[0.98] tracking-[-0.025em]"
          >
            The Meadow
          </h1>
          <p class="max-w-[34em] text-lg leading-relaxed text-ink-sky md:text-xl">
            A house on four iron legs stands in an alpine meadow above the lake. Those who live
            there go about their day, and come back around every sixty seconds.
          </p>
          <p class="max-w-[34em] text-[16px] leading-relaxed text-ink-sky">
            The weather over it is the real one over Chavannes-près-Renens, where I live
            <span ref={skyLine}>.</span> When it rains there, the kite comes down and the villagers
            stay in. The hour and the season are real too: the lamps come on here when the sun sets
            there, and snow lies here when it has fallen there.
          </p>
        </div>
        <ol class="grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
          {chapters.map((c) => (
            <li key={c.hour} class="flex flex-col gap-3">
              <p class="inline-flex items-center gap-2 text-[15px] font-bold text-leaf-ink">
                <span aria-hidden="true" class="h-2.5 w-2.5 rounded-full bg-sun" />
                {c.hour}
              </p>
              <h2 class="text-[26px] leading-[1.1] tracking-[-0.01em] text-balance">{c.title}</h2>
              <p class="text-[16px] leading-relaxed text-ink-sky">{c.body}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* The residents */}
      <section
        aria-labelledby="residents-title"
        class="wrap flex flex-col gap-8 pt-24 md:pt-[110px]"
      >
        <SectionHeading
          id="residents-title"
          title="Who lives here."
          lede="Eight regulars, each on their own schedule inside the same minute."
        />
        <ul class="grid gap-[18px] sm:grid-cols-2 lg:grid-cols-4">
          {residents.map((r) => (
            <li
              key={r.name}
              class="flex flex-col overflow-hidden rounded-card bg-panel shadow-raised"
            >
              <r.Portrait
                alt=""
                sizes="(min-width: 1024px) 270px, (min-width: 640px) 46vw, calc(100vw - 32px)"
                class="aspect-[3/2] w-full object-cover"
              />
              <div class="flex flex-col gap-2 p-6">
                <h3 class="text-xl">{r.name}</h3>
                <p class="text-[15px] leading-relaxed text-ink-sky">{r.line}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {/* How it moves */}
      <section aria-labelledby="how-title" class="wrap flex flex-col gap-8 pt-24 md:pt-[110px]">
        <SectionHeading
          id="how-title"
          title="How it moves."
          lede="No video: a small engine of my own, written in Rust, redraws the whole scene on your graphics card for every frame. If your browser cannot do that, or you asked it for less motion or less data, you see a still of the same hour."
        />
        <ul class="grid gap-[18px] sm:grid-cols-2">
          {notes.map((n, i) => (
            <li
              key={n.title}
              data-tone={(["teal", "orange", "lavender", "blue"] as const)[i]}
              class="flex flex-col gap-3 rounded-card bg-tone-tint p-[26px]"
            >
              <h3 class="text-xl text-tone-ink">{n.title}</h3>
              <p class="text-[16px] leading-relaxed text-ink-sky">{n.body}</p>
            </li>
          ))}
        </ul>
      </section>

      {/* Take it home */}
      <section aria-labelledby="take-title" class="wrap flex flex-col gap-8 pt-24 md:pt-[110px]">
        <SectionHeading
          id="take-title"
          title="Take it home."
          lede="A summer afternoon as a still, cut to the shape of your screen."
        />
        <ul class="grid gap-[18px] sm:grid-cols-2 lg:grid-cols-4">
          {wallpapers.map((w) => (
            <li key={w.file} class="flex flex-col gap-4 rounded-card bg-panel p-6 shadow-raised">
              <div class="flex flex-col gap-1">
                <h3 class="text-xl">{w.label}</h3>
                <p class="text-sm text-ink-muted tabular-nums">
                  {w.size} · {w.mb} MB
                </p>
              </div>
              <a
                href={`/meadow/wallpapers/${w.file}`}
                download
                data-track="wallpaper"
                class="inline-flex min-h-11 items-center gap-2 self-start rounded-full bg-wash/16 px-5 text-sm font-bold text-ink transition-colors hover:bg-wash/28"
              >
                Download
              </a>
            </li>
          ))}
        </ul>
      </section>

      <ClosingScene
        eyebrow="Thanks for stopping by"
        title="Like the meadow?"
        body="Tell me what you would add to it, or what you are building."
      />
    </>
  );
});

export const head: DocumentHead = pageHead({
  title: "The Meadow",
  description:
    "A living painting: a house on iron legs, a rocket ship, a dragon and a steam train in an alpine meadow, under the real sky, season and hour of where I live.",
  path: "/meadow/",
});

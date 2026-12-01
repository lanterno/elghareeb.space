import { component$, useSignal, useStyles$, useVisibleTask$ } from "@builder.io/qwik";

import { pageHead } from "~/platform/seo";
import { ClosingScene, SectionHeading } from "~/platform/ui";

import { hourAt, type SunDay } from "./daylight";
import styles from "./meadow.css?inline";

import type { JSXOutput } from "@builder.io/qwik";
import type { DocumentHead } from "@builder.io/qwik-city";

/**
 * The scene, as public/meadow/meadow.js hands it back. It is drawn by marsam, a small engine of
 * mine in Rust on wgpu, compiled to WebAssembly; `just export-site` in that project fills
 * public/meadow/ and restamps the address below.
 */
interface MeadowScene {
  play(): void;
  pause(): void;
  camera(view: { zoom: number; fx: number; fy: number }): void;
  hour(h: number): void;
  weather(sky: Sky | null): void;
}

/** What `GET /api/sky` answers (worker/sky.ts): the weather and the sun over Chavannes */
interface Sky {
  scene: string;
  intensity: number;
  label: string;
  place: string;
  sun: SunDay[];
  temp: number;
  wind: number;
}

const skyScenes = ["clear", "cloudy", "rain", "storm", "snow", "fog"];

interface MeadowModule {
  mount(host: HTMLElement): Promise<MeadowScene>;
}

/** Stamped with the build it points at, so a new build is never served from an old cache */
const sceneModule = "/meadow/meadow.js?v=5fa0c475e9";

/** `?light=dusk` shows another hour, for looking at one without waiting for it */
const lights: Record<string, number> = { day: 0, golden: 0.33, dusk: 0.66, night: 1 };

/** The scene is framed whole, a little right of centre where the house stands */
const view = { zoom: 1, fx: 0.62, fy: 0.5 };

/** How often the sky is read again, and the hour recounted from the last reading */
const skyEvery = 20 * 60 * 1000;
const hourEvery = 60 * 1000;

const chapters = [
  {
    hour: "Afternoon",
    title: "Everyone has somewhere to be.",
    body: "A rocket ship touches down on the castle’s pad and opens its door. The steam train halts at the station, the sheep wander off to graze, and a kid keeps a kite up over the lake.",
  },
  {
    hour: "Golden hour",
    title: "Something long in the sky.",
    body: "A jade dragon threads between the towers. Far off on the shore, a giant walks the hills with its visor lit. When the rocket ship leaves, a rider on a hoverboard races it up.",
  },
  {
    hour: "Dusk",
    title: "The lamps come on.",
    body: "The light goes warm, then violet. The windows fill with lamplight, and the fox spirit under the tree on the right keeps its three fires burning.",
  },
  {
    hour: "Night",
    title: "Fireflies over the meadow.",
    body: "Stars come out above the clouds and the moon rises. The clock on the tower keeps your time: it reads the hour from your own device.",
  },
];

const residents = [
  {
    id: "ship",
    name: "The rocket ship",
    line: "Lands on the castle’s pad once a minute, opens its door, and leaves the way it came.",
  },
  {
    id: "dragon",
    name: "The jade dragon",
    line: "Threads the towers in the afternoon, and is gone before the train comes back.",
  },
  {
    id: "mecha",
    name: "The giant on the shore",
    line: "Walks the far hills from one edge to the other. Its thrusters fire every twelve seconds.",
  },
  {
    id: "fox",
    name: "The fox spirit",
    line: "Sits under the tree on the right with three fox-fires circling it, brightest after dark.",
  },
  {
    id: "rider",
    name: "The hoverboard rider",
    line: "Waits for the rocket ship to lift off, then races it up past the windmill.",
  },
  {
    id: "train",
    name: "The steam train",
    line: "Two passes a minute, one each way, with a stop at the station by the library.",
  },
  {
    id: "airship",
    name: "The airship",
    line: "Patched in two colours, it drifts the length of the sky and slips behind the towers.",
  },
  {
    id: "flock",
    name: "The flock",
    line: "Nine sheep, two of them lambs, each with four favourite spots to graze.",
  },
] as const;

const notes = [
  {
    title: "Drawn in code",
    body: "Every roof tile, cloud and character is SVG written by a script, then painted by a headless browser. There is no hand-drawn file to open.",
  },
  {
    title: "Cut from one painting",
    body: "The castle and the foreground are lifted out of the painting with masks, so a dragon can pass behind a tower and the train behind the clock tower.",
  },
  {
    title: "Sixty seconds, exactly",
    body: "Each thing that moves is a function of the time, on a period that divides a minute. The scene comes back to where it started without a seam.",
  },
  {
    title: "Night from the same pixels",
    body: "The lit windows were picked out of the afternoon painting by their colour, so they can glow when night falls.",
  },
];

const wallpapers = [
  { label: "MacBook", size: "3456 × 2234", file: "meadow-macbook-3456x2234.jpg", mb: "1.2" },
  { label: "4K display", size: "3840 × 2160", file: "meadow-4k-3840x2160.jpg", mb: "1.2" },
  { label: "5K display", size: "5120 × 2880", file: "meadow-5k-5120x2880.jpg", mb: "1.9" },
  { label: "Phone", size: "1290 × 2796", file: "meadow-phone-1290x2796.jpg", mb: "0.7" },
];

/** /meadow/ — a living painting, under the real sky and at the real hour of where I live */
export default component$(() => {
  useStyles$(styles);
  const frame = useSignal<HTMLElement>();
  const host = useSignal<HTMLElement>();
  const skyLine = useSignal<HTMLElement>();

  // The scene draws itself in the browser, so it starts once the page is on screen
  // eslint-disable-next-line qwik/no-use-visible-task
  useVisibleTask$((task) => {
    const section = frame.value;
    const stage = host.value;
    if (section === undefined || stage === undefined) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let scene: MeadowScene | undefined;
    let visible = true;

    let sun: SunDay[] = [];

    // The hour follows the real day over Chavannes: night there is night here
    const tellHour = (): void => {
      const asked = lights[new URLSearchParams(location.search).get("light") ?? ""];
      scene?.hour(asked ?? hourAt(Date.now() / 1000, sun));
    };

    // The real sky over the painting. `?wx=snow` draws another one, for looking at a scene
    // without waiting for the weather; a failed reading leaves the painting's own fair day.
    const readSky = async (): Promise<void> => {
      const asked = new URLSearchParams(location.search).get("wx");
      if (asked !== null && skyScenes.includes(asked)) {
        scene?.weather({
          scene: asked,
          intensity: 0.85,
          label: asked,
          place: "",
          sun: [],
          temp: 0,
          wind: 1,
        });
        return;
      }
      try {
        const response = await fetch("/api/sky");
        if (response.status !== 200) return;
        const read = (await response.json()) as Sky;
        scene?.weather(read);
        // A reading kept from before the sun was part of it has none
        sun = Array.isArray(read.sun) ? read.sun : [];
        tellHour();
        // Set by hand, like the chapters: a re-render would take the scene out of its host
        if (skyLine.value !== undefined) {
          skyLine.value.textContent = `: ${read.label} right now, ${String(read.temp)} °C.`;
        }
      } catch {
        // No reading: the painting stays as it was drawn
      }
    };

    // Without WebGL or WebAssembly the engine cannot start; the painting behind it stays as a still
    let gone = false;
    const start = async (): Promise<void> => {
      try {
        const engine = (await import(/* @vite-ignore */ sceneModule)) as MeadowModule;
        const mounted = await engine.mount(stage);
        if (gone) return;
        scene = mounted;
      } catch {
        return;
      }
      scene.camera(view);
      tellHour();
      void readSky();
      if (!still && visible) scene.play();
    };

    const watch = new IntersectionObserver((entries) => {
      visible = entries.some((entry) => entry.isIntersecting);
      if (scene === undefined || still) return;
      if (visible) scene.play();
      else scene.pause();
    });
    watch.observe(section);
    const skyTimer = setInterval(() => void readSky(), skyEvery);
    const hourTimer = setInterval(tellHour, hourEvery);

    void start();

    task.cleanup(() => {
      gone = true;
      clearInterval(skyTimer);
      clearInterval(hourTimer);
      watch.disconnect();
      scene?.pause();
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
        <div
          ref={host}
          class="mw-host relative h-svh w-full overflow-hidden bg-[#7fa857] bg-cover bg-[position:62%_50%]"
          style={{ backgroundImage: "url(/meadow/base.webp)" }}
        >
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
            A house on four iron legs stands in an alpine meadow above the lake. Everything in it
            moves, and all of it comes back around every sixty seconds.
          </p>
          <p class="max-w-[34em] text-[16px] leading-relaxed text-ink-sky">
            The weather over it is the real one over Chavannes-près-Renens, where I live
            <span ref={skyLine}>.</span> When it rains there, the kite comes down and the villagers
            stay in. The hour is real too: the lamps come on here when the sun sets there.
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
              key={r.id}
              class="flex flex-col overflow-hidden rounded-card bg-panel shadow-raised"
            >
              <div aria-hidden="true" class={["mw-window", `mw-w-${r.id}`]}>
                <Portrait id={r.id} />
              </div>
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
          lede="No video: a small engine of my own, written in Rust, redraws the whole scene on your graphics card for every frame."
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
          lede="The afternoon as a still, cut to the shape of your screen."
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

/** The little scene on each resident's card: the same sprites the painting uses */
const Portrait = ({ id }: { id: string }): JSXOutput => {
  const src = (name: string): string => `/meadow/${name}.webp`;
  switch (id) {
    case "ship":
      return (
        <div class="mw-float">
          <img src={src("flame2")} alt="" width={40} height={70} class="mw-flame" />
          <img src={src("ship")} alt="" width={100} height={158} class="mw-ship-body" />
        </div>
      );
    case "dragon":
      return (
        <div class="mw-float mw-dragon-fly">
          <svg viewBox="0 0 220 90" class="mw-dragon-body">
            <path
              d="M10 60 C 40 20, 70 80, 100 45 S 150 20, 175 40"
              fill="none"
              stroke="#2b1d16"
              stroke-width="17"
              stroke-linecap="round"
            />
            <path
              d="M10 60 C 40 20, 70 80, 100 45 S 150 20, 175 40"
              fill="none"
              stroke="#4fb39a"
              stroke-width="14"
              stroke-linecap="round"
            />
            <path
              d="M12 62 C 42 24, 70 84, 101 49 S 150 25, 175 44"
              fill="none"
              stroke="#f3e7cf"
              stroke-width="4"
              stroke-linecap="round"
            />
          </svg>
          <img src={src("dhead")} alt="" width={60} height={38} class="mw-dragon-head" />
        </div>
      );
    case "mecha":
      return <div class="mw-mecha-walk" />;
    case "fox":
      return (
        <div class="mw-fox">
          <img src={src("foxtail")} alt="" width={18} height={42} class="mw-tail mw-tail-1" />
          <img src={src("foxtail")} alt="" width={18} height={42} class="mw-tail mw-tail-2" />
          <img src={src("foxtail")} alt="" width={18} height={42} class="mw-tail mw-tail-3" />
          <img src={src("fox")} alt="" width={28} height={46} class="mw-fox-body" />
          <span class="mw-orbit">
            <img src={src("foxfire")} alt="" width={16} height={22} />
            <img src={src("foxfire")} alt="" width={16} height={22} />
            <img src={src("foxfire")} alt="" width={16} height={22} />
          </span>
        </div>
      );
    case "rider":
      return <img src={src("surfer")} alt="" width={38} height={46} class="mw-rider" />;
    case "train":
      return (
        <div class="mw-train">
          <img src={src("car_gold")} alt="" width={84} height={48} />
          <img src={src("car_teal")} alt="" width={84} height={48} />
          <img src={src("tender")} alt="" width={40} height={42} />
          <img src={src("loco")} alt="" width={92} height={58} />
        </div>
      );
    case "airship":
      return (
        <img src={src("airship")} alt="" width={166} height={82} class="mw-float mw-airship" />
      );
    default:
      return (
        <div class="mw-flock">
          <span class="mw-sheep" />
          <span class="mw-sheep mw-lamb" />
        </div>
      );
  }
};

export const head: DocumentHead = pageHead({
  title: "The Meadow",
  description:
    "A living painting drawn in code: a walking house, a rocket ship, a dragon and a steam train in an alpine meadow, looping every sixty seconds under the real sky and hour of where I live.",
  path: "/meadow/",
});

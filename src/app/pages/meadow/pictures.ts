/**
 * Draws the page's pictures again out of the scene itself: a portrait of each resident, and the
 * wallpapers. Run it when the scene has changed enough for them to look old, look at what it
 * made, and put the wallpapers' sizes right in MeadowPage.tsx. It needs marsam, the engine's own
 * project, right after `just export-site` there, which leaves this site's meadow in
 * `target/unnamed`: the same painting with nothing written on its boards.
 *
 *   bun src/app/pages/meadow/pictures.ts <the marsam folder>
 */
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { $ } from "bun";
import sharp from "sharp";

/** The scene is measured in units of its own, so many across; the portraits are cut by them */
const across = 1956;
/** As wide as a graphics card's largest picture allows, with four pixels to a unit */
const large = "7824x4400";

interface Portrait {
  /** The second of the minute at which they are well seen */
  at: number;
  /** The middle of the cut, and how wide it is; it is two thirds as high */
  cut: readonly [x: number, y: number, width: number];
  /** What else to tell the scene; a summer's day when nothing is said */
  told?: readonly string[];
}

const portraits: Record<string, Portrait> = {
  ship: { at: 42.8, cut: [1704, 215, 270] },
  dragon: { at: 28, cut: [500, 215, 560] },
  giant: { at: 12.5, cut: [345, 535, 240] },
  fox: { at: 50, cut: [1835, 870, 215], told: ["--hour", "0.85"] },
  rider: { at: 43.4, cut: [700, 400, 210] },
  train: { at: 41.5, cut: [790, 962, 250], told: ["--clock", "11:00"] },
  airship: { at: 36.5, cut: [690, 150, 260] },
  flock: { at: 2, cut: [1080, 1012, 130], told: ["--clock", "11:20"] },
};

/** A June afternoon, half past four by the tower's clock */
const afternoon = ["--when", "2027-06-18T14:30Z", "--clock", "16:30"];
const wallpapers = [
  { name: "macbook", size: "3456x2234", at: 28 },
  { name: "4k", size: "3840x2160", at: 28 },
  { name: "5k", size: "5120x2880", at: 28 },
  // A phone sees only the castle, so it gets the dragon as it passes the roofs
  { name: "phone", size: "1290x2796", at: 22 },
];

const [marsam] = process.argv.slice(2);
if (marsam === undefined) throw new Error("which folder is marsam in?");
/** The frames themselves stay in here, for the system to clear */
const drawn = await mkdtemp(join(tmpdir(), "meadow-"));

async function draw(name: string, size: string, told: readonly string[]): Promise<string> {
  const out = join(drawn, `${name}.png`);
  await $`target/release/marsam-render strokes-meadow ${out} --season 1.4 --size ${size} ${told}`
    .cwd(marsam ?? "")
    .env({ ...process.env, MARSAM_PIECES: "target/unnamed" })
    .quiet();
  return out;
}

const here = import.meta.dir;
for (const [name, { at, cut, told = [] }] of Object.entries(portraits)) {
  const frame = sharp(await draw(name, large, ["--at", String(at), ...told]));
  const unit = (await frame.metadata()).width / across;
  const [x, y, width] = cut;
  const height = (width * 2) / 3;
  await frame
    .extract({
      left: Math.round((x - width / 2) * unit),
      top: Math.round((y - height / 2) * unit),
      width: Math.round(width * unit),
      height: Math.round(height * unit),
    })
    .webp({ quality: 90 })
    .toFile(join(here, "residents", `${name}.webp`));
}
for (const { name, size, at } of wallpapers) {
  await sharp(await draw(name, size, ["--at", String(at), ...afternoon]))
    .jpeg({ quality: 84, mozjpeg: true })
    .toFile(join(here, "../../../../public/meadow/wallpapers", `meadow-${name}-${size}.jpg`));
}

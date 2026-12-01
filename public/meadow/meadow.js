// The Meadow: a house on four iron legs in an alpine meadow above the lake.
//   const scene = await (await import('.../meadow.js')).mount(element)
const stamp = new URL(import.meta.url).search;
const { beside, mountPiece } = await import(new URL('./piece.js', import.meta.url).href + stamp);

const here = name => beside(name, import.meta.url);
// each picture, and how many half-size copies it gets for clean shrinking
const PICTURES = {
  atlas: [here('./atlas.webp'), 3],
  base: [here('./base.webp'), 1],
  castle: [here('./castle.webp'), 2],
  front: [here('./front.webp'), 2],
  windows: [here('./windows.webp'), 2],
  'windows-glow': [here('./windows-glow.webp'), 0],
  'sky-mask': [here('./sky-mask.webp'), 0],
};

// it opens a few seconds before the rocket ship comes in
export const mount = host => mountPiece(host, 'meadow', PICTURES, 22);

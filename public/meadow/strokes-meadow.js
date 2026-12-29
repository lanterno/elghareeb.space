const stamp = new URL(import.meta.url).search;
const { beside, mountPiece } = await import(new URL('./piece.js', import.meta.url).href + stamp);

const here = name => beside(name, import.meta.url);
const STROKES = Object.fromEntries(['sky-day', 'sky-dusk', 'sky-night',
  'cloud-tower-day', 'cloud-wisps-day', 'cloud-long-day', 'cloud-small-day',
  'cloud-tower-dusk', 'cloud-wisps-dusk', 'cloud-long-dusk', 'cloud-small-dusk',
  'cloud-tower-night', 'cloud-wisps-night', 'cloud-long-night', 'cloud-small-night',
  'alps', 'lake', 'woods', 'ground',
  'library', 'schoolhouse', 'stall', 'studio', 'studio-sign',
  'leg-bl-thigh', 'leg-bl-shin', 'leg-bl-drum', 'leg-bl-gear', 'leg-br-thigh', 'leg-br-shin', 'leg-br-drum', 'leg-br-gear',
  'leg-fl-thigh', 'leg-fl-shin', 'leg-fl-drum', 'leg-fl-gear', 'leg-fr-thigh', 'leg-fr-shin', 'leg-fr-drum', 'leg-fr-gear',
  'castle-feet', 'castle', 'castle-gear-large', 'castle-gear-small', 'castle-sign', 'castle-lantern-left', 'castle-lantern-right',
  'cart', 'newsroom', 'newsroom-sign', 'station', 'rails', 'glasshouse', 'clock-tower', 'clock-tower-sign', 'post-hut', 'hangar', 'corners',
  'closed-tree', 'open-tree'].map(name => [name, [here(`./${name}.strokes`)]]));

export const mount = (host, show = mountPiece, told) => show(host, 'strokes-meadow', STROKES, 0, { address: here('./still.webp') }, here('./sound.js'), told);

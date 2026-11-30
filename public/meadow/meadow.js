// The Meadow, drawn by the marsam engine (Rust on wgpu, compiled to WebAssembly). This file is
// the whole of the JavaScript: it decodes the pictures, hands them to the engine, and calls it
// once per animation frame. Everything it needs sits beside it, so the folder can be served
// from anywhere:  const scene = await (await import('.../meadow.js')).mount(element)

// A `?v=` on this file's own address is passed on to everything it loads, so one stamp
// refreshes the lot however long the files are cached
const stamp = new URL(import.meta.url).search;
const here = name => new URL(name, import.meta.url).href + stamp;
// Where each picture is, and how many half-size copies it gets for clean shrinking
const PICTURES = {
  atlas: [here('./atlas.webp'), 3],
  base: [here('./base.webp'), 1],
  castle: [here('./castle.webp'), 2],
  front: [here('./front.webp'), 2],
  windows: [here('./windows.webp'), 2],
  'windows-glow': [here('./windows-glow.webp'), 0],
  'sky-mask': [here('./sky-mask.webp'), 0],
};

async function pixels(url) {
  const blob = await (await fetch(url)).blob();
  const bitmap = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

export async function mount(host) {
  const { default: init, MeadowView } = await import(here('./marsam.js'));
  await init({ module_or_path: here('./marsam_bg.wasm') });
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
  const fit = () => {
    const scale = Math.min(devicePixelRatio || 1, 2);
    return [Math.max(1, Math.round(host.clientWidth * scale)), Math.max(1, Math.round(host.clientHeight * scale))];
  };
  [canvas.width, canvas.height] = fit();
  const view = await MeadowView.create(canvas);
  const loaded = await Promise.all(MeadowView.textures().map(name => pixels(PICTURES[name][0]).then(image => [name, image])));
  for (const [name, image] of loaded) view.add_texture(image.width, image.height, new Uint8Array(image.data.buffer), PICTURES[name][1]);
  host.append(canvas);

  // The loop opens a few seconds before the rocket ship comes in
  let running = false, raf = 0, t0 = 0, last = 22, frameMs = 0, frames = 0, since = performance.now(), fps = 0;
  const draw = t => {
    const now = new Date(), minutes = now.getMinutes() + now.getSeconds() / 60;
    const began = performance.now();
    view.frame(t, (now.getHours() % 12) + minutes / 60, minutes);
    frameMs += (performance.now() - began - frameMs) * 0.05;   // a slow average of the time spent describing a frame
  };
  const loop = now => {
    last = (now - t0) / 1000 + 4;
    draw(last);
    if (++frames && now - since >= 1000) { fps = Math.round(frames * 1000 / (now - since)); frames = 0; since = now; }
    raf = requestAnimationFrame(loop);
  };
  new ResizeObserver(() => {
    const [w, h] = fit();
    if (w === canvas.width && h === canvas.height) return;
    canvas.width = w; canvas.height = h;
    view.resize(w, h);
    if (!running) draw(last);
  }).observe(host);
  draw(last);

  return {
    play() { if (running) return; running = true; t0 = performance.now() - (last - 4) * 1000; raf = requestAnimationFrame(loop); },
    pause() { running = false; cancelAnimationFrame(raf); },
    hour(h) { view.set_hour(h); if (!running) draw(last); },
    /** The real sky: { scene: clear|cloudy|rain|storm|snow|fog, intensity: 0..1, wind: 1..3.5 }, or null */
    weather(w) { if (w) view.set_weather(w.scene, w.intensity || 0, w.wind || 1); else view.set_weather('none', 0, 1); if (!running) draw(last); },
    /** For a host that draws its own weather and night over the scene: { wet, dark, dull } */
    mood(m) { view.set_mood(!!m.wet, !!m.dark, !!m.dull); if (!running) draw(last); },
    camera(c) { view.set_camera(c.zoom, c.fx, c.fy); if (!running) draw(last); },
    seek(t) { last = t; draw(t); },
    /** What it is running on, and how it is doing: for the readout in the corner */
    report() { const [triangles, calls] = view.stats(); return { backend: view.backend(), fps, frameMs, triangles, calls }; },
  };
}

// How a page shows a piece drawn by the marsam engine (Rust on wgpu, compiled to WebAssembly).
// This is the whole of the JavaScript: it decodes the piece's pictures, hands them to the
// engine, and calls it once per animation frame. Each piece has a small file of its own beside
// this one (meadow.js, river.js) that names its pictures and calls `mountPiece`.

// A `?v=` on the address is passed on to everything loaded from here, so one stamp refreshes
// the lot however long the files are cached
const stamp = new URL(import.meta.url).search;
export const beside = (name, from = import.meta.url) => new URL(name, from).href + (new URL(from).search || stamp);

async function pixels(url) {
  if (url === 'blank') return new ImageData(new Uint8ClampedArray([255, 255, 255, 255]), 1, 1);
  const blob = await (await fetch(url)).blob();
  const bitmap = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

/**
 * Mounts the piece called `name` in `host`.
 * `pictures` maps each texture the piece asks for to [address, half-size copies to make];
 * `opens` is the second of its loop it starts on.
 */
export async function mountPiece(host, name, pictures = {}, opens = 0) {
  const { default: init, View } = await import(beside('./marsam.js'));
  await init({ module_or_path: beside('./marsam_bg.wasm') });
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
  const fit = () => {
    const scale = Math.min(devicePixelRatio || 1, 2);
    return [Math.max(1, Math.round(host.clientWidth * scale)), Math.max(1, Math.round(host.clientHeight * scale))];
  };
  [canvas.width, canvas.height] = fit();
  const view = await View.create(canvas, name);
  const wanted = view.textures();
  const loaded = await Promise.all(wanted.map(t => pixels(t === 'blank' ? 'blank' : pictures[t][0])));
  loaded.forEach((image, i) => view.add_texture(image.width, image.height, new Uint8Array(image.data.buffer), t_mips(pictures, wanted[i])));
  host.append(canvas);

  let running = false, raf = 0, t0 = 0, last = opens, frameMs = 0, frames = 0, since = performance.now(), fps = 0;
  // A new weather reading never snaps the wind: the vane swings round the short way and the
  // anemometer speeds up or slows down over EASE ms. `wind` is what is drawn now, easing from
  // `was` toward `goal` (each [strength, degrees from]); the engine keeps the cups' turn smooth.
  // An engine without steering (built before the observatory) just takes each reading as it is.
  const EASE = 4000;
  const wind = view.steer ? { now: null, was: null, goal: null, at: 0, ms: 0, read: false } : null;
  const steer = t => {
    if (!wind || !wind.goal) return;
    const p = wind.ms ? Math.min(1, (performance.now() - wind.at) / wind.ms) : 1, e = p * p * (3 - 2 * p);
    const [s0, f0] = wind.was, [s1, f1] = wind.goal;
    const turn = ((((f1 - f0) % 360) + 540) % 360) - 180;   // the short way round
    wind.now[0] = s0 + (s1 - s0) * e;
    wind.now[1] = (((f0 + turn * e) % 360) + 360) % 360;
    view.steer(wind.now[0], wind.now[1], t);
  };
  const draw = t => {
    const now = new Date(), minutes = now.getMinutes() + now.getSeconds() / 60;
    const began = performance.now();
    steer(t);
    view.frame(t, (now.getHours() % 12) + minutes / 60, minutes);
    frameMs += (performance.now() - began - frameMs) * 0.05;   // a slow average of the time spent describing a frame
  };
  const loop = now => {
    last = (now - t0) / 1000;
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
    canvas,
    /** Seconds until the piece comes round again */
    length: view.length(),
    /** Where it is in its loop, in seconds */
    get time() { return last % view.length(); },
    get playing() { return running; },
    play() { if (running) return; running = true; t0 = performance.now() - last * 1000; raf = requestAnimationFrame(loop); },
    pause() { running = false; cancelAnimationFrame(raf); },
    seek(t) { last = t; t0 = performance.now() - last * 1000; draw(t); },
    hour(h) { view.set_hour(h); if (!running) draw(last); },
    /** The real sky: { scene: clear|cloudy|rain|storm|snow|fog, intensity: 0..1, wind: 1..3.5,
     *  wind_from: degrees the wind blows from (0 north, 90 east), or null }, or null */
    weather(w) {
      // hold the wind as it is drawn now, so the new reading cannot snap it
      if (wind) {
        if (!wind.now) wind.now = Array.from(view.wind());
        view.steer(wind.now[0], wind.now[1], last);
      }
      if (w) view.set_weather(w.scene, w.intensity || 0, w.wind || 1); else view.set_weather('none', 0, 1);
      // an engine built before the vane had no such method; NaN says there is no reading
      if (view.set_wind_from) view.set_wind_from(w && typeof w.wind_from === 'number' ? w.wind_from : NaN);
      if (wind) {
        // then ease from there to what the reading makes; a paused piece just takes it
        const goal = Array.from(view.wind());
        if (goal.every(Number.isFinite) && wind.now.every(Number.isFinite)) Object.assign(wind, { was: wind.now.slice(), goal, at: performance.now(), ms: running && wind.read ? EASE : 0 });
        else { wind.now = goal; wind.goal = null; view.steer(NaN, NaN, last); }
      }
      // the first real reading is where the vane already stood: only later ones swing it round
      if (wind && w && typeof w.wind_from === 'number') wind.read = true;
      if (!running) draw(last);
    },
    /** For a host that draws its own weather and night over the piece: { wet, dark, dull } */
    mood(m) { view.set_mood(!!m.wet, !!m.dark, !!m.dull); if (!running) draw(last); },
    camera(c) { view.set_camera(c.zoom, c.fx, c.fy); if (!running) draw(last); },
    /** What it is running on, and how it is doing */
    report() { const [triangles, calls] = view.stats(); return { backend: view.backend(), fps, frameMs, triangles, calls }; },
  };
}
const t_mips = (pictures, name) => (pictures[name] ? pictures[name][1] : 0);

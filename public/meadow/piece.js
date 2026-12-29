
const stamp = new URL(import.meta.url).search;
export const beside = (name, from = import.meta.url) => new URL(name, from).href + (new URL(from).search || stamp);

export async function pixels(url) {
  if (url === 'blank') return new ImageData(new Uint8ClampedArray([255, 255, 255, 255]), 1, 1);
  const blob = await (await fetch(url)).blob();
  const bitmap = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

export const clock = () => { const now = new Date(); return now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds(); };

export const size = host => {
  const scale = Math.min(devicePixelRatio || 1, 2);
  return [Math.max(1, Math.round(host.clientWidth * scale)), Math.max(1, Math.round(host.clientHeight * scale))];
};

export async function start(build, width, height, create) {
  if (!navigator.gpu) return null;
  const wasm = await import(beside(`./${build}.js`));
  await wasm.default({ module_or_path: beside(`./${build}_bg.wasm`) });
  for (let tries = 1; ; tries++) {
    const canvas = document.createElement('canvas');
    canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
    canvas.width = width; canvas.height = height;
    try { return { canvas, view: await create(wasm, canvas) }; }
    catch (e) {
      if (tries === 5) { console.warn('the engine did not start:', e); return null; }
      await new Promise(done => setTimeout(done, 200 * tries));
    }
  }
}

export async function strokes(url) {
  const got = await fetch(url);
  if (!got.ok) throw new Error(`${url}: ${got.status}`);
  const bytes = new Uint8Array(await got.arrayBuffer());
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return bytes;
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}

export async function load(view, pictures) {
  const wanted = view.textures(), painted = Promise.all(view.strokes().map(name => strokes(pictures[name][0])));
  const loaded = await Promise.all(wanted.map(t => pixels(t === 'blank' ? 'blank' : pictures[t][0])));
  loaded.forEach((image, i) => view.add_texture(image.width, image.height, new Uint8Array(image.data.buffer), pictures[wanted[i]]?.[1] ?? 0));
  let since = performance.now();
  for (const file of await painted) {
    view.add_strokes(file);
    if (performance.now() - since > 30) { await new Promise(done => setTimeout(done)); since = performance.now(); }
  }
  await Promise.all(view.matter().map(async name => view.add_matter(name, await strokes(pictures[name][0]))));
}

export function soundOfPiece(view, address) {
  const scene = address && view.sounds();
  if (!scene) return null;
  let ears = null;
  return {
    get on() { return !!ears?.on; },
    get node() { return ears?.node; },
    report: async () => ears?.report() ?? null,
    async toggle() {
      ears ??= (await import(address)).soundOf(scene);
      return ears.toggle();
    },
    frame(t, shown) { if (ears) ears.frame(t, view.heard(ears.on), shown); },
    pause() { if (ears) { ears.pause(); view.heard(false); } },
  };
}

function mountStill(host, { address, fit = 'cover', at = '50% 50%', ground = 'transparent' }) {
  const img = document.createElement('img');
  let gone = false;
  img.onload = () => { if (!gone) host.append(img); };
  img.src = address; img.alt = '';
  img.style.cssText = `position:absolute;inset:0;width:100%;height:100%;display:block;object-fit:${fit};object-position:${at};background:${ground}`;
  const nothing = () => {};
  return {
    canvas: img, still: true, length: 1, at: 0, time: 0, playing: false,
    play: nothing, pause: nothing, seek: nothing, hour: nothing, season: nothing, when: nothing, grade: nothing, household: nothing, prayers: nothing, weather: nothing, history: nothing, rare: nothing, style: nothing, ramadan: nothing, mood: nothing, camera: nothing, touchable: nothing, onlost: null, end() { gone = true; img.remove(); },
    record: nothing, stop: nothing, take: () => '', replay: nothing, state: () => '', restore: nothing, sound: null, level: () => [],
    report: () => ({ backend: 'a still', fps: 0, frameMs: 0, triangles: 0, calls: 0 }),
  };
}

export async function mountPiece(host, name, pictures, opens, still, sounds, told) {
  const engine = await start('marsam', ...size(host), (wasm, canvas) => wasm.View.create(canvas, name));
  if (!engine) return mountStill(host, still);
  const { canvas, view } = engine, length = view.length();
  try { await load(view, pictures); } catch (e) { view.end(); throw e; }
  host.append(canvas);

  let owes = false, seen = true, first = true, up = false, over = false;
  const inSight = () => seen && !document.hidden;
  const tell = () => { if (running) return; if (inSight()) draw(last); else owes = true; };
  const look = () => setTimeout(() => { if (owes && !running && inSight()) draw(last); });
  const sights = new IntersectionObserver(entries => { seen = entries.at(-1).isIntersecting; look(); });
  sights.observe(host);
  document.addEventListener('visibilitychange', look);
  const sound = soundOfPiece(view, sounds);
  let running = false, raf = 0, t0 = 0, last = opens, frameMs = 0, frames = 0, since = performance.now(), fps = 0;
  const draw = t => {
    owes = false;
    if (!up) return;
    const began = performance.now();
    view.frame(t, clock());
    frameMs += (performance.now() - began - frameMs) * 0.05;
  };
  const goOn = () => { t0 = performance.now() - last * 1000; };
  const gone = () => {
    if (up && view.lost()) { piece.end(); piece.onlost?.(); }
    return over;
  };
  const watch = setInterval(gone, 1000);
  const loop = now => {
    if (gone()) return;
    const t = (now - t0) / 1000;
    if (t > last) { draw(last = t); sound?.frame(t, now); }
    if (performance.now() - now > 500) goOn();
    if (++frames && now - since >= 1000) { fps = Math.round(frames * 1000 / (now - since)); frames = 0; since = now; }
    raf = requestAnimationFrame(loop);
  };
  const jump = t => { draw(last = t); goOn(); };
  let feels = false, water = false, finger = null;
  const reach = (e, pressed) => {
    const lies = canvas.getBoundingClientRect();
    view.hand((e.clientX - lies.left) * canvas.width / lies.width, (e.clientY - lies.top) * canvas.height / lies.height, pressed);
  };
  const lift = () => { if (finger !== null) { finger = null; view.let_go(); } };
  canvas.addEventListener('pointerdown', e => {
    if (!feels || !running || finger !== null || e.button) return;
    finger = e.pointerId;
    canvas.setPointerCapture(finger);
    reach(e, true);
  });
  canvas.addEventListener('pointermove', e => {
    if (finger === null ? feels && !water && running && e.pointerType !== 'touch' : e.pointerId === finger) reach(e, false);
  });
  for (const over of ['pointerup', 'pointercancel']) canvas.addEventListener(over, e => { if (e.pointerId === finger) lift(); });
  const sizes = new ResizeObserver(() => {
    const [w, h] = size(host);
    if (w === canvas.width && h === canvas.height) return;
    canvas.width = w; canvas.height = h;
    view.resize(w, h);
    if (!running) draw(last);
  });
  sizes.observe(host);

  const piece = {
    canvas, still: false,
    length,
    get at() { return last; },
    get time() { return last % length; },
    get playing() { return running; },
    play() { if (running) return; running = true; goOn(); raf = requestAnimationFrame(loop); },
    pause() { lift(); running = false; sound?.pause(); cancelAnimationFrame(raf); },
    seek: jump,
    hour(h) { view.set_hour(h); tell(); },
    season(year) { view.set_season(year instanceof Date ? view.season_of(+year / 1000) : year); tell(); },
    when(date) { view.set_when(+date / 1000); tell(); },
    grade(name) { view.set_grade(name); tell(); },
    household(lives) { view.set_household(!!lives); tell(); },
    prayers(day, times) { view.set_prayers(day, times.join(' ')); tell(); },
    weather(w) {
      if (w) view.set_weather(w.scene, w.intensity || 0, w.wind || 1, typeof w.wind_from === 'number' ? w.wind_from : NaN);
      else view.set_weather('none', 0, 1, NaN);
      if (first && !running) draw(last); else tell();
      first = false;
    },
    history(text) { view.set_history(text ?? 'none', Date.now() / 36e5); tell(); },
    rare(text) { view.set_rare(text); tell(); },
    style(rig, name) { view.set_style(rig, name); tell(); },
    ramadan(first, nights) { view.set_ramadan(first, nights); tell(); },
    mood(m) { view.set_mood(!!m.wet, !!m.dark, !!m.dull); tell(); },
    camera(c) { view.set_camera(c.zoom, c.fx, c.fy); if (!running) draw(last); },
    touchable(can) {
      lift();
      [feels, canvas.style.touchAction] = [!!can, can && can !== 'water' ? 'none' : ''];
      if (feels && water !== (can === 'water')) view.set_reach(water = can === 'water');
    },
    record() { view.record(clock()); goOn(); if (!running) draw(last); },
    stop() { view.stop(); },
    take: () => view.take() || '',
    replay(text) { jump(view.replay(text)); },
    state() { if (owes) draw(last); return `at ${last}\n${running ? 'playing\n' : ''}so far\n${view.so_far(clock())}`; },
    restore(text) {
      view.replay(text.split('\nso far\n')[1].split('\nkept\n')[0]);
      jump(+text.match(/^at (\S+)$/m)[1]);
    },
    sound,
    level: source => (over ? [] : view.level(source)),
    report() { const [triangles, calls] = view.stats(); return { backend: view.backend(), fps, frameMs, triangles, calls }; },
    onlost: null,
    end() {
      if (over) return;
      over = true;
      piece.pause();
      up = false;
      document.removeEventListener('visibilitychange', look);
      sights.disconnect(); sizes.disconnect(); clearInterval(watch);
      canvas.remove();
      try { view.end(); } catch {}
    },
  };
  try {
    told?.(piece);
    if (over) return piece;
    up = true;
    draw(last);
  } catch (e) { piece.end(); throw e; }
  for (const began = performance.now(); up && !view.ready() && performance.now() - began < 5000;) await new Promise(done => setTimeout(done, 16));
  return piece;
}

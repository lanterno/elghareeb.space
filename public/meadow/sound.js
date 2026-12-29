
const beside = name => new URL(name, import.meta.url).href + new URL(import.meta.url).search;

const LAG = 0.03;

async function start(scene) {
  const context = new AudioContext({ sampleRate: 48000, latencyHint: 'interactive' });
  try {
    const going = context.resume();
    const [wasm] = await Promise.all([fetch(beside('./marsam_sound.wasm')).then(r => r.arrayBuffer()), context.audioWorklet.addModule(beside('./sound-worklet.js')), going]);
    const head = new TextEncoder().encode(`marsam sound 1\n${scene}`);
    const node = new AudioWorkletNode(context, 'marsam-ear', { numberOfInputs: 0, outputChannelCount: [2], processorOptions: { wasm, scene: head } });
    await new Promise((stands, fails) => {
      node.onprocessorerror = () => fails(new Error('the sound cannot start: its WebAssembly or its scene cannot be read'));
      node.port.onmessage = stands;
      node.port.postMessage({ ask: true });
    });
    node.onprocessorerror = e => console.error('the sound has stopped:', e);
    node.connect(context.destination);
    return { context, node };
  } catch (e) {
    context.close();
    throw e;
  }
}

export function soundOf(scene) {
  let engine = null, starting = null, on = false;
  const stands = new Map();
  let told = false;
  const tell = what => engine?.node.port.postMessage(what);
  const hush = () => { told = false; tell({ hush: true }); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) hush(); });
  return {
    get on() { return on; },
    get node() { return engine?.node; },
    async toggle() {
      on = !on;
      if (on) {
        try {
          engine ??= await (starting ??= start(scene));
          await (on ? engine.context.resume() : engine.context.suspend());
        } catch (e) {
          [on, starting] = [false, null];
          throw e;
        }
      } else if (engine) {
        hush();
        setTimeout(() => { if (!on) engine.context.suspend(); }, 200);
      }
      return on;
    },
    frame(t, words = [], shown = performance.now()) {
      for (let i = 0; i < words.length; i += 8) if (words[i + 1] >= 3) stands.set(words[i + 1] + 8 * words[i + 2], Array.from(words.slice(i + 1, i + 8)));
      if (!on || !engine || document.hidden) return;
      if (!told) words = [...[...stands.values()].flatMap(some => [Math.floor(t * 120), ...some]), ...words];
      told = true;
      const { context } = engine;
      const { contextTime, performanceTime } = context.getOutputTimestamp();
      const out = performanceTime > 0 ? contextTime + (shown - performanceTime) / 1000 : context.currentTime - (context.baseLatency || 0) - (context.outputLatency || 0);
      tell({ ahead: t - out - LAG - (context.outputLatency || 0) - (context.baseLatency || 0), words: Float64Array.from(words) });
    },
    pause: hush,
    async report() {
      if (!engine) return null;
      const answer = new Promise(done => engine.node.port.addEventListener('message', ({ data }) => done(data), { once: true }));
      engine.node.port.start();
      tell({ ask: true });
      return { ...await answer, latency: (engine.context.baseLatency || 0) + (engine.context.outputLatency || 0) + LAG };
    },
  };
}

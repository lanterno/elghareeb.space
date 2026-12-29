class Ear extends AudioWorkletProcessor {
  constructor({ processorOptions: { wasm, scene } }) {
    super();
    this.ear = new WebAssembly.Instance(new WebAssembly.Module(wasm)).exports;
    const { memory, room, begin, words, most_words, left, right } = this.ear;
    const at = room(scene.length);
    new Uint8Array(memory.buffer, at, scene.length).set(scene);
    if (!begin()) throw new Error('the scene cannot be read');
    this.most = most_words();
    this.words = new Float64Array(memory.buffer, words(), this.most * 8);
    this.look = samples => [left(), right()].map(at => new Float32Array(memory.buffer, at, samples));
    this.sides = this.look(128);
    this.port.onmessage = ({ data }) => this.hear(data);
  }
  hear({ ahead, words, hush, ask }) {
    if (hush) this.ear.hush();
    if (ahead !== undefined) this.ear.follow(currentTime + ahead);
    for (let i = 0; words && i < words.length; i += this.words.length) {
      const some = words.subarray(i, i + this.words.length);
      this.words.set(some);
      this.ear.tell(some.length / 8);
    }
    if (ask) this.port.postMessage({ at: this.ear.at(), when: currentTime, voices: this.ear.tally(0), heard: this.ear.tally(1), late: this.ear.tally(2), missed: this.ear.tally(3) });
  }
  process(_, [[left, right]]) {
    if (left.length !== this.sides[0].length) this.sides = this.look(left.length);
    this.ear.play(left.length);
    left.set(this.sides[0]);
    right.set(this.sides[1]);
    return true;
  }
}
registerProcessor('marsam-ear', Ear);

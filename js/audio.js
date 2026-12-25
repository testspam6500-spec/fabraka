// Decode the small effects once. Starting a new source never seeks or waits for a previous tap.
export function createEffects() {
  const buffers = new Map(),
    fallback = new Map(),
    active = new Set();
  let context, output;
  try {
    context = new AudioContext({ latencyHint: 'interactive' });
    output = context.createGain();
    output.gain.value = 0.42;
    output.connect(context.destination);
  } catch {
    context = null;
  }
  function prepareFallback(key, url) {
    const clip = new Audio(url);
    clip.volume = 0.42;
    clip.preload = 'auto';
    fallback.set(key, clip);
  }
  for (const key of ['click', 'select', 'question', 'open', 'tick', 'bong', 'confirmation', 'error']) {
    const url = 'assets/' + key + '_001.wav';
    if (!context) prepareFallback(key, url);
    else
      fetch(url)
        .then((res) => res.arrayBuffer())
        .then((bytes) => context.decodeAudioData(bytes))
        .then((buffer) => buffers.set(key, buffer))
        .catch(() => prepareFallback(key, url));
  }
  function unlock() {
    if (context && context.state !== 'running') context.resume().catch(() => {});
  }
  function play(key) {
    const clip = fallback.get(key);
    if (clip) {
      clip.currentTime = 0;
      clip.play().catch(() => {});
      return;
    }
    if (!context) return;
    const buffer = buffers.get(key);
    if (!buffer) return;
    const src = context.createBufferSource();
    src.buffer = buffer;
    src.connect(output);
    active.add(src);
    src.onended = () => active.delete(src);
    src.start();
  }
  function stop() {
    for (const src of active) src.stop();
    active.clear();
    for (const clip of fallback.values()) clip.pause();
  }
  return { unlock, play, stop };
}

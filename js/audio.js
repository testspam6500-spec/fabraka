// Decode the small effects once. Starting a new source never seeks or waits for a previous tap.
export function createEffects() {
  const buffers = new Map(),
    fallback = new Map(),
    active = new Set();
  let context, output, primed = false;
  const url = (key) => 'assets/' + key + '_001.wav';
  try {
    const AudioEngine = window.AudioContext || window.webkitAudioContext;
    context = new AudioEngine({ latencyHint: 'interactive' });
    output = context.createGain();
    output.gain.value = 0.65;
    output.connect(context.destination);
  } catch {
    context = null;
  }
  function prepareFallback(key) {
    if (fallback.has(key)) return fallback.get(key);
    const clip = new Audio(url(key));
    clip.volume = 0.65;
    clip.preload = 'auto';
    fallback.set(key, clip);
    return clip;
  }
  for (const key of ['click', 'select', 'question', 'open', 'tick', 'bong', 'confirmation', 'error']) {
    if (!context) prepareFallback(key);
    else
      fetch(url(key))
        .then((res) => {
          if (!res.ok) throw Error('Audio unavailable');
          return res.arrayBuffer();
        })
        .then((bytes) => context.decodeAudioData(bytes))
        .then((buffer) => buffers.set(key, buffer))
        .catch(() => prepareFallback(key));
  }
  function unlock() {
    if (!context || context.state === 'closed') return;
    if (context.state !== 'running') context.resume().catch(() => {});
    if (primed) return;
    // Start a silent sample inside the user gesture for mobile browsers.
    const primer = context.createBufferSource();
    primer.buffer = context.createBuffer(1, 1, context.sampleRate);
    primer.connect(output);
    primer.start();
    primed = true;
  }
  function play(key) {
    const buffer = buffers.get(key);
    // A first tap can arrive before decoding, or after a phone suspended Web Audio.
    if (!buffer || context?.state !== 'running') {
      unlock();
      const clip = prepareFallback(key);
      clip.currentTime = 0;
      clip.play().catch(() => {});
      return;
    }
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

import { env, pipeline } from './transformers.min.js';
const root = new URL('./', import.meta.url).href;
const decoder = root + 'models/Xenova/whisper-tiny/onnx/decoder_model_merged_quantized.onnx';
const nativeFetch = self.fetch.bind(self);
self.fetch = async (input, init) => {
  const url = new URL(typeof input === 'string' ? input : input.url || input.href, root).href;
  if (url !== decoder) return nativeFetch(input, init);
  const pieces = await Promise.all(
    [0, 1].map(async (i) => {
      const r = await nativeFetch(decoder + '.' + i);
      if (!r.ok) throw Error('Speech weights missing');
      return r.arrayBuffer();
    }),
  );
  const model = new Blob(pieces, { type: 'application/octet-stream' });
  return new Response(model, {
    headers: { 'Content-Length': String(model.size), 'Content-Type': model.type },
  });
};
env.allowLocalModels = true;
env.allowRemoteModels = false;
env.localModelPath = root + 'models/';
env.useBrowserCache = false;
env.backends.onnx.wasm.numThreads = 1;
env.backends.onnx.wasm.wasmPaths = root;
self.onmessage = async ({ data: { samples, lang } }) => {
  try {
    const seen = new Set();
    const model = await pipeline('automatic-speech-recognition', 'Xenova/whisper-tiny', {
      dtype: 'q8',
      device: 'wasm',
      progress_callback: (x) => {
        if (x.status === 'done') {
          seen.add(x.file);
          postMessage({ progress: Math.min(85, seen.size * 11) + '%' });
        }
      },
    });
    postMessage({ progress: '90%' });
    const r = await model(samples, {
      task: 'transcribe',
      ...(lang === 'auto' ? {} : { language: lang }),
      chunk_length_s: 25,
      stride_length_s: 4,
      max_new_tokens: 160,
    });
    postMessage({ text: r.text.trim() });
  } catch (e) {
    postMessage({ error: String(e.message).slice(0, 250) });
  }
};

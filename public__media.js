let lib;
const local = (p) => new URL(p, import.meta.url).href;
function loadOCR() {
  if (!lib)
    lib = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = local('./ocr/tesseract.min.js');
      s.onload = () => resolve(window.Tesseract);
      s.onerror = () => {
        lib = null;
        reject(Error('load'));
      };
      document.head.append(s);
    });
  return lib;
}
async function imageData(file) {
  const bitmap = await createImageBitmap(file);
  if (bitmap.width * bitmap.height > 32000000) {
    bitmap.close();
    throw Error('fileError');
  }
  const c = document.createElement('canvas');
  const scale = Math.min(2.2, Math.max(1, 1350 / bitmap.width), 2600 / Math.max(bitmap.width, bitmap.height));
  c.width = Math.round(bitmap.width * scale);
  c.height = Math.round(bitmap.height * scale);
  const g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(bitmap, 0, 0, c.width, c.height);
  bitmap.close();
  return c;
}
async function readScreenshot(file, lang, signal, progress) {
  const [ts, canvas] = await Promise.all([loadOCR(), imageData(file)]);
  if (signal.aborted) throw Error('cancel');
  const logger = (e) => {
    if (e.status === 'recognizing text') progress(Math.round(e.progress * 100) + '%');
  };
  let worker, fail;
  const failure = new Promise((_, rej) => {
    fail = rej;
  });
  const stop = () => {
    if (worker) worker.terminate();
    fail(Error('cancel'));
  };
  signal.addEventListener('abort', stop, { once: true });
  const timer = setTimeout(stop, 90000);
  try {
    const start = ts.createWorker(lang === 'auto' ? 'eng+urd' : lang, 1, {
      workerPath: local('./ocr/worker.min.js'),
      corePath: local('./ocr/tesseract-core-lstm.wasm.js'),
      workerBlobURL: false,
      langPath: local('./ocr'),
      gzip: true,
      cacheMethod: 'none',
      logger,
      errorHandler: (err) => fail(Error(String(err))),
    });
    start.then(
      (w) => {
        if (signal.aborted) w.terminate();
      },
      () => {},
    );
    worker = await Promise.race([start, failure]);
    if (signal.aborted) throw Error('cancel');
    await worker.setParameters({ tessedit_pageseg_mode: ts.PSM.SPARSE_TEXT });
    const { data } = await Promise.race([
      worker.recognize(canvas, {}, { blocks: true, text: true }),
      failure,
    ]);
    let text = '',
      lines = [];
    for (const block of data.blocks || [])
      for (const p of block.paragraphs || [])
        for (const line of p.lines || []) {
          const str = line.text.trim();
          if (!str) continue;
          const start = text.length;
          text += str;
          lines.push({ start, end: text.length, bbox: line.bbox });
          text += '\n';
        }
    text = text.trim() || data.text.trim();
    return { text, original: text, lines };
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', stop);
    if (worker) await worker.terminate();
  }
}
export async function markImage(canvas, m, flags) {
  const img = await imageData(m.file);
  canvas.width = img.width;
  canvas.height = img.height;
  const g = canvas.getContext('2d');
  g.drawImage(img, 0, 0);
  for (const line of m.lines) {
    const overlaps = flags.filter((f) => f.start < line.end && f.end > line.start);
    if (!overlaps.length) continue;
    const { x0, y0, x1, y1 } = line.bbox,
      red = overlaps.some((f) => f.weight >= 30),
      p = 5;
    g.strokeStyle = red ? '#dd2453' : '#dc7e03';
    g.lineWidth = Math.max(3, canvas.width / 420);
    g.fillStyle = red ? '#ff325626' : '#f1b82639';
    g.beginPath();
    g.roundRect(x0 - p, y0 - p, x1 - x0 + 2 * p, y1 - y0 + p * 2, 6);
    g.fill();
    g.stroke();
  }
}
export async function sampleImage() {
  const c = document.createElement('canvas');
  c.width = 970;
  c.height = 474;
  const g = c.getContext('2d');
  g.fillStyle = '#edf2fc';
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = 'white';
  g.beginPath();
  g.roundRect(30, 30, 910, 414, 29);
  g.fill();
  g.fillStyle = '#273978';
  g.font = 'bold 31px Arial';
  g.fillText('New message', 75, 95);
  g.fillStyle = '#e3e9f5';
  g.fillRect(68, 128, 837, 2);
  g.fillStyle = '#151b31';
  g.font = '36px Arial';
  [
    'Your bank account is blocked.',
    'Send your OTP immediately to verify',
    'your account. Do not call the branch.',
  ].forEach((s, i) => g.fillText(s, 72, 210 + i * 70));
  return new Promise((res) => c.toBlob((b) => res(new File([b], ['example.png'], { type: 'image/png' }))));
}
async function voice(file, lang, signal, onProgress) {
  const ctx = new AudioContext({ sampleRate: 16000 });
  let buffer;
  try {
    buffer = await ctx.decodeAudioData(await file.arrayBuffer());
  } finally {
    await ctx.close();
  }
  if (buffer.duration > 90.2 || buffer.duration < 0.25) throw Error('fileError');
  if (signal.aborted) throw Error('cancel');
  const samples = buffer.getChannelData(0).slice();
  let energy = 0;
  for (const sample of samples) energy += sample * sample;
  if (energy / samples.length < 1e-7) throw Error('silence');
  return new Promise((res, rej) => {
    const w = new Worker(local('./speech/transcribe.js'), { type: 'module' });
    let timer;
    const cleanup = () => {
      w.terminate();
      clearTimeout(timer);
      signal.removeEventListener('abort', stop);
    };
    const stop = () => {
      cleanup();
      rej(Error('failed'));
    };
    signal.addEventListener('abort', stop, { once: true });
    timer = setTimeout(stop, 210000);
    w.onerror = stop;
    w.onmessage = ({ data }) => {
      if (data.error) {
        stop();
      } else if (data.progress !== undefined) onProgress(data.progress);
      else {
        cleanup();
        res({ text: data.text, original: data.text });
      }
    };
    w.postMessage({ samples, lang }, [samples.buffer]);
  });
}
export function extract(mode, file, lang, signal, progress) {
  return (mode === 'image' ? readScreenshot : voice)(file, lang, signal, progress);
}

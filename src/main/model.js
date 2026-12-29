const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

const MODEL = {
  file: 'ggml-large-v3-turbo-q5_0.bin',
  url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-large-v3-turbo-q5_0.bin',
  size: 574041195,
  sha256: '394221709cd5ad1f40c46e6031ca61bce88931e6e088c188294c6d5a55ffa7e2',
};

// Pontosabb, de nagyobb: csak videokártyával elég gyors.
const BIG_MODEL = {
  file: 'ggml-large-v3-q5_0.bin',
  url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-large-v3-q5_0.bin',
  size: 1081140203,
  sha256: 'd75795ecff3f83b5faa89d1900604ad8c780abd5739fae406de19f23ecd98ad1',
};

const sizeOf = (file) => (fs.existsSync(file) ? fs.statSync(file).size : 0);

async function sha256(file) {
  const hash = createHash('sha256');
  for await (const chunk of fs.createReadStream(file, { highWaterMark: 1 << 20 })) hash.update(chunk);
  return hash.digest('hex');
}

// A kész nevet csak ellenőrzött fájl kapja meg, ezért induláskor elég a méretet nézni.
const isReady = (dir, model = MODEL) => sizeOf(path.join(dir, model.file)) === model.size;

async function download(dir, onProgress, fetchFn = fetch, model = MODEL) {
  fs.mkdirSync(dir, { recursive: true });
  const target = path.join(dir, model.file);
  const part = `${target}.part`;
  let have = sizeOf(part);
  if (have > model.size) { fs.rmSync(part); have = 0; }
  if (have < model.size) {
    const res = await fetchFn(model.url, have ? { headers: { Range: `bytes=${have}-` } } : {});
    if (!res.ok) throw new Error(`A letöltés nem sikerült (${res.status})`);
    if (res.status !== 206) have = 0;
    const out = await fs.promises.open(part, have ? 'a' : 'w');
    try {
      for await (const chunk of res.body) {
        await out.writeFile(chunk);
        have += chunk.length;
        onProgress(Math.min(1, have / model.size));
      }
    } finally {
      await out.close();
    }
  }
  if (sizeOf(part) < model.size) throw new Error('A letöltés megszakadt');
  if ((await sha256(part)) !== model.sha256) {
    fs.rmSync(part);
    throw new Error('A letöltött fájl hibás, próbáld újra');
  }
  fs.renameSync(part, target);
}

module.exports = { MODEL, BIG_MODEL, isReady, download };

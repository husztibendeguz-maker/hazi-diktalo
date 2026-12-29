const fs = require('node:fs');
const path = require('node:path');
const net = require('node:net');
const os = require('node:os');
const { spawn } = require('node:child_process');
const { audioCtx, wavSeconds, cleanText } = require('../shared/core.mjs');

const VAD = 'ggml-silero-v6.2.0.bin';
// Stílusminta: e nélkül néha elmarad a nagybetű és az írásjel.
const STYLE = {
  hu: 'Ez egy teljes mondat, helyes írásjelekkel.',
  en: 'This is a complete sentence, with correct punctuation.',
};

const freePort = () => new Promise((resolve, reject) => {
  const s = net.createServer().once('error', reject);
  s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); });
});

class Whisper {
  // gpuModel(): a videokártyán használt modell útvonala; a processzoron mindig a modelPath fut.
  // gpuExe: a videokártyás változat; ha nem használható, magától az exe-re vált.
  constructor(exe, modelPath, gpuExe = null, onEngine = () => {}, gpuModel = () => modelPath) {
    this.gpuModel = gpuModel;
    this.exe = exe;
    this.gpuExe = gpuExe;
    this.onEngine = onEngine;
    this.engine = null;
    this.modelPath = modelPath;
    this.queue = Promise.resolve();
    this.starting = null;
    this.child = null;
  }

  start() {
    this.starting ??= this.launch().catch((e) => { this.stop(); throw e; });
    return this.starting;
  }

  async launch() {
    if (this.gpuExe) {
      try { return await this.launchEngine(this.gpuExe, 'gpu', this.gpuModel()); } catch { this.dropGpu(); }
    }
    return this.launchEngine(this.exe, 'cpu', this.modelPath);
  }

  dropGpu() {
    this.gpuExe = null;
    this.child?.kill();
    this.child = null;
  }

  async launchEngine(exe, engine, modelPath) {
    const port = await freePort();
    const threads = Math.max(2, Math.min(8, Math.floor(os.cpus().length / 2)));
    const dir = path.dirname(modelPath);
    fs.copyFileSync(path.join(path.dirname(this.exe), VAD), path.join(dir, VAD));
    // A modellt a saját mappájából, relatív névvel nyitjuk: így az ékezetes útvonal sem gond.
    const child = spawn(exe, ['-m', path.basename(modelPath), '--host', '127.0.0.1', '--port', String(port), '-t', String(threads),
      // -nt: egyetlen körben dolgozik; időbélyegekkel a mondat utáni zajt külön körben
      // dolgozná fel, és megismételné a mondatot. --vad: a nem beszéd részek kivágása.
      '-nt', '--vad', '-vm', VAD, '-vp', '200', '-bs', '5'],
      { cwd: dir, windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
    let log = '';
    child.stderr.on('data', (d) => { if (log.length < 100000) log += d; });
    this.child = child;
    this.engine = null;
    let failure = null;
    const gone = (e) => {
      failure = e instanceof Error ? e : new Error('A beszédfelismerő leállt');
      if (this.child === child) { this.child = null; if (this.engine) this.starting = null; }
    };
    child.once('error', gone).once('exit', gone);
    const url = `http://127.0.0.1:${port}`;
    const deadline = Date.now() + 60000;
    while (Date.now() < deadline) {
      if (failure) throw failure;
      try {
        await fetch(url, { signal: AbortSignal.timeout(1000) });
      } catch { await new Promise((r) => setTimeout(r, 150)); continue; }
      // Csak külön videokártyán gyorsabb biztosan; a processzorba épített (uma: 1) maradjon ki.
      if (engine === 'gpu' && !(/using Vulkan0 backend/.test(log) && /ggml_vulkan: 0 = .*\| uma: 0 \|/.test(log))) throw new Error('Nincs megfelelő videokártya');
      this.engine = engine;
      this.onEngine(engine);
      return url;
    }
    throw new Error('A beszédfelismerő nem indult el');
  }

  transcribe(wav, language) {
    const job = this.queue.then(() => this.run(wav, language));
    this.queue = job.catch(() => {});
    return job;
  }

  async run(wav, language) {
    if (language !== 'hu' && language !== 'en') throw new Error('Ismeretlen nyelv');
    try {
      return await this.request(wav, language);
    } catch (e) {
      if (this.engine !== 'gpu' && !this.gpuExe) throw e;
      // Videokártya-hiba (pl. illesztőprogram): ugyanaz a mondat a processzoron.
      this.dropGpu();
      this.starting = null;
      return this.request(wav, language);
    }
  }

  async request(wav, language) {
    const url = await this.start();
    const form = new FormData();
    form.set('file', new Blob([wav], { type: 'audio/wav' }), 'mondat.wav');
    form.set('language', language);
    form.set('response_format', 'json');
    form.set('prompt', STYLE[language]);
    form.set('temperature', '0');
    form.set('audio_ctx', String(audioCtx(wavSeconds(wav))));
    const res = await fetch(`${url}/inference`, { method: 'POST', body: form, signal: AbortSignal.timeout(this.engine === 'gpu' ? 30000 : 120000) });
    const body = await res.json();
    if (!res.ok || typeof body.text !== 'string') throw new Error(body.error || 'A felismerés nem sikerült');
    return cleanText(body.text, language);
  }

  // Új modellnél: a sorban álló mondatok után indul újra.
  restart() {
    this.queue = this.queue.then(() => { this.stop(); return this.start(); }).catch(() => {});
    return this.queue;
  }

  stop() {
    this.child?.kill();
    this.child = null;
    this.starting = null;
  }
}

module.exports = { Whisper };

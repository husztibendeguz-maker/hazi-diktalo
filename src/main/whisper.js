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
  constructor(exe, modelPath) {
    this.exe = exe;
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
    const port = await freePort();
    const threads = Math.max(2, Math.min(8, Math.floor(os.cpus().length / 2)));
    const dir = path.dirname(this.modelPath);
    fs.copyFileSync(path.join(path.dirname(this.exe), VAD), path.join(dir, VAD));
    // A modellt a saját mappájából, relatív névvel nyitjuk: így az ékezetes útvonal sem gond.
    const child = spawn(this.exe, ['-m', path.basename(this.modelPath), '--host', '127.0.0.1', '--port', String(port), '-t', String(threads),
      // -nt: egyetlen körben dolgozik; időbélyegekkel a mondat utáni zajt külön körben
      // dolgozná fel, és megismételné a mondatot. --vad: a nem beszéd részek kivágása.
      '-nt', '--vad', '-vm', VAD, '-vp', '200', '-bs', '5'],
      { cwd: dir, windowsHide: true, stdio: 'ignore' });
    this.child = child;
    let failure = null;
    const gone = (e) => {
      failure = e instanceof Error ? e : new Error('A beszédfelismerő leállt');
      if (this.child === child) { this.child = null; this.starting = null; }
    };
    child.once('error', gone).once('exit', gone);
    const url = `http://127.0.0.1:${port}`;
    const deadline = Date.now() + 60000;
    while (Date.now() < deadline) {
      if (failure) throw failure;
      try {
        await fetch(url, { signal: AbortSignal.timeout(1000) });
        return url;
      } catch { await new Promise((r) => setTimeout(r, 150)); }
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
    const url = await this.start();
    const form = new FormData();
    form.set('file', new Blob([wav], { type: 'audio/wav' }), 'mondat.wav');
    form.set('language', language);
    form.set('response_format', 'json');
    form.set('prompt', STYLE[language]);
    form.set('temperature', '0');
    form.set('audio_ctx', String(audioCtx(wavSeconds(wav))));
    const res = await fetch(`${url}/inference`, { method: 'POST', body: form, signal: AbortSignal.timeout(120000) });
    const body = await res.json();
    if (!res.ok || typeof body.text !== 'string') throw new Error(body.error || 'A felismerés nem sikerült');
    return cleanText(body.text, language);
  }

  stop() {
    this.child?.kill();
    this.child = null;
    this.starting = null;
  }
}

module.exports = { Whisper };

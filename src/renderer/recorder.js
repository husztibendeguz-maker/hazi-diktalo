import { SAMPLE_RATE, encodeWav } from '../shared/core.mjs';

const SILENCE = 0.006;

// Egyetlen mikrofonfolyamból mondatonként külön felvételt készít.
export class Recorder {
  constructor(onLevel) { this.onLevel = onLevel; }

  async open() {
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, noiseSuppression: true, autoGainControl: true } });
    this.ctx = new AudioContext();
    const analyser = this.ctx.createAnalyser();
    analyser.fftSize = 2048;
    this.ctx.createMediaStreamSource(this.stream).connect(analyser);
    const buf = new Float32Array(analyser.fftSize);
    this.loud = 0;
    this.timer = setInterval(() => {
      analyser.getFloatTimeDomainData(buf);
      const rms = Math.sqrt(buf.reduce((a, v) => a + v * v, 0) / buf.length);
      if (rms > SILENCE) this.loud += 1;
      this.onLevel(Math.min(1, rms * 8));
    }, 40);
  }

  begin() {
    this.loud = 0;
    const chunks = [];
    const rec = new MediaRecorder(this.stream, { audioBitsPerSecond: 128000 });
    rec.ondataavailable = (e) => chunks.push(e.data);
    this.done = new Promise((resolve, reject) => {
      rec.onstop = () => resolve(new Blob(chunks));
      rec.onerror = () => reject(new Error('A felvétel nem sikerült'));
    });
    this.done.catch(() => {});
    rec.start();
    this.rec = rec;
  }

  // Legalább kb. 0,2 mp hallható hang kell, különben a felismerő kitalálna valamit.
  get silent() { return this.loud < 5; }

  end() {
    const { done } = this;
    if (this.rec?.state === 'recording') this.rec.stop();
    this.rec = null;
    return done.then(toWav);
  }

  close() {
    clearInterval(this.timer);
    if (this.rec?.state === 'recording') this.rec.stop();
    this.rec = null;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.ctx?.close();
    this.onLevel(0);
  }
}

async function toWav(blob) {
  const ctx = new OfflineAudioContext(1, 1, SAMPLE_RATE);
  const audio = await ctx.decodeAudioData(await blob.arrayBuffer());
  return encodeWav(audio.getChannelData(0));
}

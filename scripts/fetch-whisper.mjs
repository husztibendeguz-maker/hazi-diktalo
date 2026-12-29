// Letölti és ellenőrzi a whisper.cpp hivatalos Windows-kiadását a vendor/whisper mappába.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const TAG = 'b5907';
const URL_ = `https://github.com/ggml-org/whisper.cpp/releases/download/${TAG}/whisper-blas-bin-x64.zip`;
const SHA = '98a4691eb23a3a2afe91b0773bea5b2b4bcd5e7432a49e588724e84268711f11';
const KEEP = /^(whisper-server\.exe|whisper\.dll|ggml.*\.dll|libopenblas\.dll)$/;
const VAD = 'ggml-silero-v6.2.0.bin';
const VAD_URL = `https://huggingface.co/ggml-org/whisper-vad/resolve/main/${VAD}`;
const VAD_SHA = '2aa269b785eeb53a82983a20501ddf7c1d9c48e33ab63a41391ac6c9f7fb6987';
const out = path.resolve('vendor/whisper');
const stamp = path.join(out, 'VERSION');

if (fs.existsSync(stamp) && fs.readFileSync(stamp, 'utf8') === SHA + VAD_SHA) process.exit(0);
async function get(url, sha) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Letöltési hiba: ${res.status}`);
  const data = Buffer.from(await res.arrayBuffer());
  if (createHash('sha256').update(data).digest('hex') !== sha) throw new Error(`Hibás ellenőrző összeg: ${url}`);
  return data;
}
const [zip, vad] = await Promise.all([get(URL_, SHA), get(VAD_URL, VAD_SHA)]);
const tmp = path.resolve('vendor/tmp');
fs.rmSync(tmp, { recursive: true, force: true });
fs.mkdirSync(tmp, { recursive: true });
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(tmp, 'w.zip'), zip);
execFileSync(path.join(process.env.SystemRoot, 'System32', 'tar.exe'), ['-xf', 'w.zip'], { cwd: tmp });
for (const f of fs.readdirSync(path.join(tmp, 'Release')).filter((n) => KEEP.test(n))) fs.copyFileSync(path.join(tmp, 'Release', f), path.join(out, f));
fs.rmSync(tmp, { recursive: true, force: true });
fs.writeFileSync(path.join(out, VAD), vad);
fs.writeFileSync(stamp, SHA + VAD_SHA);
console.log(`whisper.cpp ${TAG} kész`);

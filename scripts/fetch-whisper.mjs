// Letölti és ellenőrzi a whisper.cpp hivatalos Windows-kiadását a vendor/whisper mappába.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const TAG = 'b5907';
const URL_ = `https://github.com/ggml-org/whisper.cpp/releases/download/${TAG}/whisper-blas-bin-x64.zip`;
const SHA = '98a4691eb23a3a2afe91b0773bea5b2b4bcd5e7432a49e588724e84268711f11';
const KEEP = /^(whisper-server\.exe|whisper\.dll|ggml.*\.dll|libopenblas\.dll)$/;
const out = path.resolve('vendor/whisper');
const stamp = path.join(out, 'VERSION');

if (fs.existsSync(stamp) && fs.readFileSync(stamp, 'utf8') === SHA) process.exit(0);
const res = await fetch(URL_);
if (!res.ok) throw new Error(`Letöltési hiba: ${res.status}`);
const zip = Buffer.from(await res.arrayBuffer());
if (createHash('sha256').update(zip).digest('hex') !== SHA) throw new Error('Hibás ellenőrző összeg');
const tmp = path.resolve('vendor/tmp');
fs.rmSync(tmp, { recursive: true, force: true });
fs.mkdirSync(tmp, { recursive: true });
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(tmp, 'w.zip'), zip);
execFileSync(path.join(process.env.SystemRoot, 'System32', 'tar.exe'), ['-xf', 'w.zip'], { cwd: tmp });
for (const f of fs.readdirSync(path.join(tmp, 'Release')).filter((n) => KEEP.test(n))) fs.copyFileSync(path.join(tmp, 'Release', f), path.join(out, f));
fs.rmSync(tmp, { recursive: true, force: true });
fs.writeFileSync(stamp, SHA);
console.log(`whisper.cpp ${TAG} kész`);

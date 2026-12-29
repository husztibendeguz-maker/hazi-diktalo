// Letölti és ellenőrzi a whisper.cpp hivatalos Windows-kiadását és a LibreOffice magyar szótárát.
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
const GPU_URL = 'https://github.com/husztibendeguz-maker/hazi-diktalo/releases/download/whisper-vulkan-b5907/whisper-vulkan-b5907-x64.zip';
const GPU_SHA = 'fd08fa6c5078ffb40ab5a0748219715b68844b0361f444a6c4fb0a3a0265e78a';
const gpuOut = path.resolve('vendor/whisper-gpu');
const DICT_URL = 'https://raw.githubusercontent.com/LibreOffice/dictionaries/74b6ae2a2df22fd9d6e253f0391ac3a67cb7b3f8/hu_HU/';
const DICT = {
  'hu_HU.aff': 'f3a2748dd535cfde2142ab17d0f7f8e4787b03fb25a60829c69ac8d493db4802',
  'hu_HU.dic': '97293d670ad4a3b8e7eebef7e25c6e8e939b914c64b6b4672b2bf416b768f990',
  'README_hu_HU.txt': '52b17fc3d53b6935eab747a71894507d702f7f0fde379c819c16cc803005fc84',
};
const ALL = [SHA, VAD_SHA, GPU_SHA, ...Object.values(DICT)].join('\n');
const dictOut = path.resolve('vendor/szotar');
const out = path.resolve('vendor/whisper');
const stamp = path.join(out, 'VERSION');

if (fs.existsSync(stamp) && fs.readFileSync(stamp, 'utf8') === ALL) process.exit(0);
async function get(url, sha) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Letöltési hiba: ${res.status}`);
  const data = Buffer.from(await res.arrayBuffer());
  if (createHash('sha256').update(data).digest('hex') !== sha) throw new Error(`Hibás ellenőrző összeg: ${url}`);
  return data;
}
const [zip, vad, gpu] = await Promise.all([get(URL_, SHA), get(VAD_URL, VAD_SHA), get(GPU_URL, GPU_SHA)]);
const tmp = path.resolve('vendor/tmp');
fs.rmSync(tmp, { recursive: true, force: true });
fs.mkdirSync(tmp, { recursive: true });
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(tmp, 'w.zip'), zip);
execFileSync(path.join(process.env.SystemRoot, 'System32', 'tar.exe'), ['-xf', 'w.zip'], { cwd: tmp });
for (const f of fs.readdirSync(path.join(tmp, 'Release')).filter((n) => KEEP.test(n))) fs.copyFileSync(path.join(tmp, 'Release', f), path.join(out, f));
fs.rmSync(tmp, { recursive: true, force: true });
fs.writeFileSync(path.join(out, VAD), vad);
fs.mkdirSync(gpuOut, { recursive: true });
fs.writeFileSync(path.join(gpuOut, 'gpu.zip'), gpu);
execFileSync(path.join(process.env.SystemRoot, 'System32', 'tar.exe'), ['-xf', 'gpu.zip'], { cwd: gpuOut });
fs.rmSync(path.join(gpuOut, 'gpu.zip'));
fs.mkdirSync(dictOut, { recursive: true });
await Promise.all(Object.entries(DICT).map(async ([f, sha]) => fs.writeFileSync(path.join(dictOut, f), await get(DICT_URL + f, sha))));
fs.writeFileSync(stamp, ALL);
console.log(`whisper.cpp ${TAG} kész`);

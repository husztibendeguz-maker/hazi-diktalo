// Zajos szünet a mondat végén: a felismerő korábban megismételte a mondatot vagy a végét.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const { Whisper } = createRequire(import.meta.url)('../../src/main/whisper.js');
const MODEL = process.env.HAZI_MODEL;

test('zajos szünettel sem ismétli a mondatot', async () => {
  test.skip(!MODEL, 'Nincs megadva a HAZI_MODEL');
  const w = new Whisper(path.resolve('vendor/whisper/whisper-server.exe'), MODEL);
  try {
    const hu = await w.transcribe(fs.readFileSync('test/fixtures/zajos-hu.wav'), 'hu');
    const en = await w.transcribe(fs.readFileSync('test/fixtures/zajos-en.wav'), 'en');
    expect.soft(hu.match(/feleségem/g)).toHaveLength(1);
    expect.soft(en).toBe('Jack said that because he had been to New York the previous summer, the next year he would like to go to Los Angeles.');
  } finally { w.stop(); }
});

const CPU = path.resolve('vendor/whisper/whisper-server.exe');
const GPU = path.resolve('vendor/whisper-gpu/whisper-server.exe');
const wav = () => fs.readFileSync('test/fixtures/zajos-en.wav');

test('videokártyán is pontos; futás közbeni hiba után a processzoron folytatja', async () => {
  test.skip(!MODEL || !process.env.HAZI_GPU, 'Nincs megadva a HAZI_MODEL vagy a HAZI_GPU');
  const w = new Whisper(CPU, MODEL, GPU);
  try {
    expect(await w.transcribe(wav(), 'en')).toMatch(/^Jack said .* go to Los Angeles\.$/);
    expect(w.engine).toBe('gpu');
    w.child.kill();
    expect(await w.transcribe(wav(), 'en')).toMatch(/^Jack said .* go to Los Angeles\.$/);
  } finally { w.stop(); }
});
test('videokártyás változat nélkül a processzort használja', async () => {
  test.skip(!MODEL, 'Nincs megadva a HAZI_MODEL');
  // A processzoros változat a videokártyás helyén: elindul, de nincs videokártyája.
  for (const gpu of [path.resolve('vendor/nincs.exe'), CPU]) {
    const w = new Whisper(CPU, MODEL, gpu);
    try { await w.start(); expect(w.engine).toBe('cpu'); } finally { w.stop(); }
  }
});
test('videokártyán a pontosabb, hiba után a processzoron az alap modell fut', async () => {
  const BIG = process.env.HAZI_BIG;
  test.skip(!MODEL || !process.env.HAZI_GPU || !BIG, 'Nincs megadva a HAZI_MODEL, HAZI_GPU vagy HAZI_BIG');
  let big = false;
  const w = new Whisper(CPU, MODEL, GPU, () => {}, () => (big ? BIG : MODEL));
  try {
    await w.start();
    expect(w.child.spawnargs).toContain(path.basename(MODEL));
    big = true;
    await w.restart();
    expect(w.child.spawnargs).toContain(path.basename(BIG));
    expect(await w.transcribe(fs.readFileSync('test/fixtures/zajos-hu.wav'), 'hu')).toMatch(/^Azt mondta a feleségem.*mert már késő volt\.$/);
    w.dropGpu();
    w.starting = null;
    await w.start();
    expect(w.engine).toBe('cpu');
    expect(w.child.spawnargs).toContain(path.basename(MODEL));
  } finally { w.stop(); }
});

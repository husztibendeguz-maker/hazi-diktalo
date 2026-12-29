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

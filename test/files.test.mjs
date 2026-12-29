import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import storeModule from '../src/main/store.js';
import modelModule from '../src/main/model.js';

const { Store } = storeModule;
const { download, isReady } = modelModule;
const temp = (t) => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'hazi-'));
  t.after(() => fs.rmSync(d, { recursive: true, force: true }));
  return d;
};
const hw = { id: 'h1', title: 'Őszi házi', created: '2026-12-29T10:00:00.000Z', rows: [{ id: 'r', hu: 'Űr', en: 'Space' }] };

test('mentés és visszatöltés ékezetekkel', (t) => {
  const d = temp(t);
  new Store(d).save(hw);
  assert.deepEqual(new Store(d).list(), [hw]);
  assert.deepEqual(fs.readdirSync(d), ['h1.json']);
});
test('a sérült fájl megmarad, a többi betöltődik', (t) => {
  const d = temp(t);
  const s = new Store(d);
  s.save(hw);
  fs.writeFileSync(path.join(d, 'rossz.json'), '{"id":');
  assert.equal(s.list().length, 1);
  assert.equal(fs.readdirSync(d).filter((f) => f.endsWith('.serult')).length, 1);
});
test('az azonosítóval nem lehet kilépni a mappából', (t) => {
  assert.throws(() => new Store(temp(t)).save({ ...hw, id: '../kint' }));
});

const data = Buffer.from('nyelvi modell tartalma');
const model = { file: 'm.bin', url: 'http://x', size: data.length, sha256: createHash('sha256').update(data).digest('hex') };

test('a megszakadt letöltés folytatódik', async (t) => {
  const d = temp(t);
  fs.writeFileSync(path.join(d, 'm.bin.part'), data.subarray(0, 5));
  let range;
  await download(d, () => {}, async (_u, o) => { range = o.headers.Range; return new Response(data.subarray(5), { status: 206 }); }, model);
  assert.equal(range, 'bytes=5-');
  assert.ok(isReady(d, model));
});
test('félbemaradt vagy hibás fájl nem számít késznek', async (t) => {
  const d = temp(t);
  await assert.rejects(download(d, () => {}, async () => new Response(data.subarray(0, 4)), model), /megszakadt/);
  assert.equal(isReady(d, model), false);
  fs.rmSync(path.join(d, 'm.bin.part'));
  await assert.rejects(download(d, () => {}, async () => new Response(Buffer.alloc(data.length)), model), /hibás/);
  assert.equal(isReady(d, model), false);
  assert.deepEqual(fs.readdirSync(d), []);
});

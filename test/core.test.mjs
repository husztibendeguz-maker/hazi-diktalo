import test from 'node:test';
import assert from 'node:assert/strict';
import { audioCtx, encodeWav, wavSeconds, nextEmpty, cleanText, mergeResult, toPlainText, toReviewPrompt } from '../src/shared/core.mjs';

test('a felismerési ablak 768 és 1500 között marad', () => {
  assert.equal(audioCtx(3), 768);
  assert.equal(audioCtx(15), 1006);
  assert.equal(audioCtx(60), 1500);
});
test('a WAV fejléce és hossza helyes, a túlvezérlés le van vágva', () => {
  const wav = encodeWav(Float32Array.from([0, 2, -2]));
  assert.equal(wav.length, 50);
  assert.equal(Buffer.from(wav).toString('latin1', 0, 4), 'RIFF');
  assert.equal(Buffer.from(wav).readInt16LE(46), 32767);
  assert.equal(wavSeconds(encodeWav(new Float32Array(16000))), 1);
});
test('a következő üres mező sorrendje', () => {
  const rows = [{ id: 'a', hu: 'x', en: '' }, { id: 'b', hu: '', en: '' }];
  assert.deepEqual(nextEmpty(rows), { rowId: 'a', field: 'en' });
  assert.deepEqual(nextEmpty(rows, new Set(['a:en'])), { rowId: 'b', field: 'hu' });
  assert.deepEqual(nextEmpty(rows, new Set(), { rowId: 'b', field: 'hu' }), { rowId: 'b', field: 'en' });
  assert.equal(nextEmpty(rows, new Set(), { rowId: 'b', field: 'en' }), null);
});
test('a kézzel beírt szöveg nem vész el', () => {
  assert.equal(mergeResult('', '', 'Szia.'), 'Szia.');
  assert.equal(mergeResult('régi', 'régi', 'új'), 'új');
  assert.equal(mergeResult('', 'kézi', 'diktált'), 'kézi diktált');
  assert.equal(mergeResult('régi', 'régi', ''), 'régi');
});
test('szövegtisztítás és másolás', () => {
  assert.equal(cleanText(' Szia\n  világ. \n'), 'Szia világ.');
  assert.equal(cleanText(' ő itt van'), 'Ő itt van');
  assert.equal(cleanText(' '), '');
  assert.equal(cleanText("if i had time, i'd go", 'en'), "If I had time, I'd go");
  assert.equal(cleanText('see fig. i.e. this, wi-fi', 'en'), 'See fig. i.e. this, wi-fi');
  assert.equal(cleanText('Pista i betűje', 'hu'), 'Pista i betűje');
  const hw = { title: 'Házi', rows: [{ hu: 'Alma', en: 'Apple' }, { hu: '', en: ' ' }, { hu: 'Körte', en: '' }] };
  assert.equal(toPlainText(hw), 'Házi\n\n1. Alma\n   Apple\n2. Körte\n   …\n');
  assert.match(toReviewPrompt(hw), /2\. Magyar: Körte\n   Angol: \(hiányzik\)/);
});

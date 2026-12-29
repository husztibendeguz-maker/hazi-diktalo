// A valódi szótárral fut: előtte npm run setup.
import test from 'node:test';
import assert from 'node:assert/strict';
import speller from '../src/main/speller.js';
import { soundDistance } from '../src/shared/spell.mjs';

const correct = speller.createSpeller('vendor/szotar');

test('a félrehallott szavak kijavítása', async () => {
  const r = await correct('Elticseked te, hogy rosszabb osztázatot nem kapott.');
  assert.equal(r.text, 'Eldicsekedte, hogy rosszabb osztályzatot nem kapott.');
  assert.deepEqual(r.fixes, [{ from: 'Elticseked te', to: 'Eldicsekedte' }, { from: 'osztázatot', to: 'osztályzatot' }]);
  assert.equal((await correct('Elticsekedte.')).text, 'Eldicsekedte.');
});
test('neveket és helyes szavakat nem bánt', async () => {
  for (const t of [
    'Jack azt mondta, hogy mivel New Yorkban már járt tavaly nyáron, jövőre Los Angelesbe szeretne menni.',
    'Jax jövőre jön, Kundalini nem.',
    'Megjósolták, hogy a katasztrófa be fog következni.',
    'Azt mondta a feleségem, hogy tegnapelőtt nem akart elmenni sehová, mert már késő volt.',
    'Nekik az országok, a rovarok és a segítséget kérő hatóságok fontosak.',
    '',
  ]) assert.deepEqual(await correct(t), { text: t, fixes: [] });
});
test('szótár nélkül a szöveg változatlan', async () => {
  assert.deepEqual(await speller.createSpeller('nincs-ilyen')('aszt'), { text: 'aszt', fixes: [] });
});
test('hangzás szerinti távolság', () => {
  assert.equal(soundDistance('osztázatot', 'osztályzatot'), 1);
  assert.equal(soundDistance('elticsekedte', 'eldicsekedte'), 0.4);
});

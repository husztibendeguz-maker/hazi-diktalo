const path = require('node:path');

// Magyar helyesírás-javító. Ha a szótár nem tölthető be, a szöveg változatlan marad.
function createSpeller(dir) {
  const ready = (async () => {
    const [{ createHunspellFromFiles }, { correct }] = await Promise.all([import('hunspell-wasm'), import('../shared/spell.mjs')]);
    const h = await createHunspellFromFiles(path.join(dir, 'hu_HU.aff'), path.join(dir, 'hu_HU.dic'));
    const dict = { ok: (w) => h.testSpelling(w), suggest: (w) => h.getSpellingSuggestions(w) };
    return (text) => correct(text, dict);
  })();
  ready.catch((e) => console.error('A szótár nem tölthető be:', e));
  return async (text) => {
    try { return (await ready)(text); } catch { return { text, fixes: [] }; }
  };
}

module.exports = { createSpeller };

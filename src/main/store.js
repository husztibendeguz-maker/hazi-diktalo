const fs = require('node:fs');
const path = require('node:path');

const ID = /^[a-z0-9-]{1,64}$/i;

class Store {
  constructor(dir) {
    this.dir = dir;
    fs.mkdirSync(dir, { recursive: true });
  }

  file(id) {
    if (typeof id !== 'string' || !ID.test(id)) throw new Error('Érvénytelen azonosító');
    return path.join(this.dir, `${id}.json`);
  }

  list() {
    const out = [];
    for (const name of fs.readdirSync(this.dir)) {
      if (!name.endsWith('.json')) continue;
      const full = path.join(this.dir, name);
      try {
        const hw = JSON.parse(fs.readFileSync(full, 'utf8'));
        if (!hw || `${hw.id}.json` !== name || !Array.isArray(hw.rows)) throw new SyntaxError('Hibás tartalom');
        out.push(clean(hw));
      } catch (e) {
        // Sérült fájlt nem törlünk, csak félreteszünk. Olvasási hibánál a fájl marad.
        if (e instanceof SyntaxError) fs.renameSync(full, `${full}.${Date.now()}.serult`);
        else throw e;
      }
    }
    return out.sort((a, b) => b.created.localeCompare(a.created));
  }

  save(hw) {
    const file = this.file(hw.id);
    fs.writeFileSync(`${file}.tmp`, JSON.stringify(clean(hw), null, 2), { flush: true });
    fs.renameSync(`${file}.tmp`, file);
  }
}

function clean(hw) {
  const str = (v) => (typeof v === 'string' ? v : '');
  return {
    id: hw.id,
    title: str(hw.title),
    created: str(hw.created),
    rows: hw.rows.map((r) => ({ id: str(r.id), hu: str(r.hu), en: str(r.en) })),
  };
}

module.exports = { Store };

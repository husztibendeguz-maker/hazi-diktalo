// Félrehallott magyar szavak javítása. Csak olyan szóhoz nyúl, amit a szótár nem ismer,
// és csak akkor, ha egyetlen, hangzásra nagyon közeli jelölt van.

const LETTERS = /dzs|cs|dz|gy|ly|ny|sz|ty|zs|./gu;
const letters = (w) => w.toLocaleLowerCase('hu').match(LETTERS) ?? [];

// Beszédben könnyen összetéveszthető hangok.
const NEAR = new Set(['td', 'pb', 'kg', 'fv', 'szz', 'szzs', 'ssz', 'szs', 'gyty', 'csdzs', 'mn', 'nny', 'lr', 'jly', 'aá', 'eé', 'ií', 'oó', 'öő', 'uú', 'üű']
  .flatMap((p) => { const [a, b] = p.match(LETTERS); return [`${a}|${b}`, `${b}|${a}`]; }));
const swap = (a, b) => (a === b ? 0 : NEAR.has(`${a}|${b}`) ? 0.4 : 1);

export function soundDistance(a, b) {
  const x = letters(a);
  const y = letters(b);
  let prev = [0, ...y.map((_, i) => i + 1)];
  x.forEach((c, i) => {
    const row = [i + 1];
    y.forEach((d, j) => row.push(Math.min(row[j] + 1, prev[j + 1] + 1, prev[j] + swap(c, d))));
    prev = row;
  });
  return prev.at(-1);
}

function best(word, dict) {
  const ranked = [...new Set(dict.suggest(word))]
    .filter((s) => /^\p{L}+$/u.test(s))
    .map((s) => ({ s, d: soundDistance(word, s) }))
    .sort((a, b) => a.d - b.d);
  const [first, second] = ranked;
  const size = letters(word).length;
  const limit = size >= 7 ? 1 : size >= 3 ? 0.4 : 0;
  if (!first || first.d > limit) return null;
  if (second && second.d - first.d < 0.3) return null;
  return first;
}

const isUpper = (w) => w[0] !== w[0].toLocaleLowerCase('hu');
const likeCase = (from, to) => (isUpper(from) ? to[0].toLocaleUpperCase('hu') + to.slice(1) : to);

// dict: { ok(szó), suggest(szó) } -> { text, fixes: [{ from, to }] }
export function correct(text, dict) {
  const parts = text.split(/(\p{L}+(?:-\p{L}+)*)/u); // páratlan index: szó
  const fixes = [];
  for (let i = 1; i < parts.length; i += 2) {
    const word = parts[i];
    if (word.includes('-') || dict.ok(word)) continue;
    const start = i === 1 || /[.!?]\s/.test(parts[i - 1]);
    // Mondat közben a nagybetűs ismeretlen szó név. Mondat elején csak hosszú szónál javítunk.
    if (isUpper(word) && (!start || word.length < 8)) continue;
    let hit = best(word, dict);
    let from = word;
    // „Elticseked te” -> „Eldicsekedte”: a felismerő néha kettévágja a szót.
    const next = parts[i + 2];
    if (parts[i + 1] === ' ' && next && next.length <= 2 && word.length >= 5 && !isUpper(next)) {
      const joined = best(word + next, dict);
      if (joined && (!hit || joined.d < hit.d)) {
        hit = joined;
        from = `${word} ${next}`;
        parts[i + 1] = '';
        parts[i + 2] = '';
      }
    }
    if (!hit) continue;
    parts[i] = likeCase(word, hit.s);
    fixes.push({ from, to: parts[i] });
  }
  return { text: parts.join(''), fixes };
}

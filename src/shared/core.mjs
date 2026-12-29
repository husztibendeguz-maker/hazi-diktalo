// Tiszta logika: a felület és a főfolyamat is ezt használja.

export const SAMPLE_RATE = 16000;
export const FIELDS = ['hu', 'en'];

// A Whisper alapból 30 mp-es ablakot dolgoz fel. Rövidebb ablakkal kb. kétszer gyorsabb,
// 320-nál viszont a mérések szerint ismétel és téveszt, ezért 768 az alsó határ.
export function audioCtx(seconds) {
  return Math.min(1500, Math.max(768, Math.ceil(seconds * 50) + 256));
}

export function encodeWav(samples, rate = SAMPLE_RATE) {
  const view = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const text = (at, s) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  text(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, 'data');
  view.setUint32(40, samples.length * 2, true);
  samples.forEach((s, i) => {
    const v = Math.max(-1, Math.min(1, s));
    view.setInt16(44 + i * 2, Math.round(v * 32767), true);
  });
  return new Uint8Array(view.buffer);
}

export const wavSeconds = (wav) => Math.max(0, wav.byteLength - 44) / 2 / SAMPLE_RATE;

export const cellKey = (rowId, field) => `${rowId}:${field}`;

// A következő üres mező sorrendben (magyar, angol, következő sor…). Az "after" utáni mezőtől
// keres; a felismerésre váró mező foglaltnak számít. null: új sor kell.
export function nextEmpty(rows, busy = new Set(), after = null) {
  const cells = rows.flatMap((r) => FIELDS.map((field) => ({ rowId: r.id, field, text: r[field] })));
  const from = after ? cells.findIndex((c) => c.rowId === after.rowId && c.field === after.field) + 1 : 0;
  const hit = cells.slice(from).find((c) => !c.text.trim() && !busy.has(cellKey(c.rowId, c.field)));
  return hit ? { rowId: hit.rowId, field: hit.field } : null;
}

export const cleanText = (text, language) => {
  let t = text.replace(/\s+/g, ' ').trim();
  if (language === 'en') t = t.replace(/(?<![\w'’.-])i(?=['’](?:m|ll|ve|d)\b|[\s,;!?]|$)/g, 'I');
  return t.charAt(0).toLocaleUpperCase('hu') + t.slice(1);
};

// Ha a mezőt felismerés közben kézzel átírták, a kézi szöveg megmarad, a diktált mögé kerül.
export function mergeResult(before, current, dictated) {
  if (!dictated) return current;
  if (current === before || !current.trim()) return dictated;
  return `${current.trim()} ${dictated}`;
}

const filled = (rows) => rows.filter((r) => r.hu.trim() || r.en.trim());

export function toPlainText(hw) {
  const lines = filled(hw.rows).map((r, i) => `${i + 1}. ${r.hu.trim() || '…'}\n   ${r.en.trim() || '…'}`);
  return `${hw.title}\n\n${lines.join('\n')}\n`;
}

export function toReviewPrompt(hw) {
  return 'Kérlek, ellenőrizd az angol fordításaimat. Minden sorhoz írd meg, hogy helyes-e. '
    + 'Ha hibás, add meg a javított mondatot, és magyarul, röviden magyarázd el a hibát. '
    + 'A mondatokat diktáltam, ezért a nyilvánvaló félrehallást jelezd külön.\n\n'
    + filled(hw.rows).map((r, i) => `${i + 1}. Magyar: ${r.hu.trim() || '(hiányzik)'}\n   Angol: ${r.en.trim() || '(hiányzik)'}`).join('\n')
    + '\n';
}

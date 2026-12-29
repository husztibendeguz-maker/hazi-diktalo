# Házi Diktáló – megvalósítási terv

**Cél:** telepíthető Windows-program fordítós házik diktálásához.
**Felépítés:** Electron; a főfolyamat kezeli a fájlokat, a modellt, a helyi whisper-servert és a frissítést,
a felület a felvételt és a táblázatot. A tiszta logika a `src/shared/core.mjs`-ben van.
**Terv:** `docs/superpowers/specs/2026-12-29-hazi-diktalo-design.md`

## Mérési eredmények (Ryzen 7 5700G, large-v3-turbo-q5_0, BLAS)
- teljes ablak: 7,4 mp; `audio_ctx` 768: 3,5 mp, helyes szöveg; 512: 2,7 mp, helyes; 320: ismétlések és tévesztések. A 768 biztonsági tartalék.
- Ezért: `audio_ctx = min(1500, max(768, ceil(mp*50)+256))`.
- Csendből kitalált szöveget ad, ezért a csendes felvételt nem küldjük el.

## Feladatok
- [x] `core.mjs`: audioCtx, encodeWav, nextEmpty, cleanText, toPlainText, toReviewPrompt + egységtesztek
- [x] `store.js`: atomikus mentés, sérült fájl félretétele + tesztek
- [x] `model.js`: folytatható letöltés, SHA-256 + tesztek; `whisper.js`: szerver és sorba állított felismerés
- [x] felület + végponttól végpontig teszt valódi beszédfájllal
- [x] telepítő, `updater.js`, GitHub-kiadás, frissítés próbája két verzióval

## Kiemelt hibalehetőségek
- csend vagy véletlen szóköz: a mezőben marad, nem nyit új sort
- kézzel átírt mező, miközben a felismerés fut: a kézi szöveg nem vész el
- házi váltása felismerés közben: a szöveg a saját házijába kerül
- megszakadt modell-letöltés: folytatható; hibás fájl nem használható
- nincs internet: a program a frissítés ellenőrzése nélkül is működik

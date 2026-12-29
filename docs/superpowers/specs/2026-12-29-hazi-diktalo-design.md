# Házi Diktáló – terv

Állapot: jóváhagyva (2026-12-29)

## Cél
Angol fordítós házi feladatok gyors rögzítése diktálással: soronként sorszám,
magyar mondat, angol fordítás. Kevesebb gépelés és írás.

## Működés
- Telepíthető Windows-program, saját ablakkal és asztali ikonnal; nem böngészőben fut.
- Mikrofon gomb indítja a diktálást az első üres mezőnél. Szóköz: a felvétel lezárása és
  továbblépés (magyar -> angol -> új sor magyar mezője). A felismerés nyelvét a mező adja.
- A felismerés a háttérben fut, közben már mondható a következő mondat.
- Szövegmezőben gépeléskor a szóköz rendes szóköz.
- Minden mező kézzel javítható és újradiktálható; sor törölhető, a sorszám automatikus.
- Házinként külön lap címmel és dátummal, automatikus mentés a gépen.
- Másolás, nyomtatás, és "ellenőrzésre másolás" (kész kérés + lista a vágólapra).
- Indításkor frissítést keres a GitHubon, letölti, gombnyomásra telepíti. Internet nélkül is indul.

## Nem cél most
Beépített hibaellenőrzés, telefonos változat, felhős szinkron.

## Korlátok
- A hang és a házik nem hagyják el a gépet.
- Nyilvános tároló: husztibendeguz-maker/hazi-diktalo; nem kerülhet bele házi, kulcs vagy személyes adat.
- A modell (kb. 550 MB) első indításkor töltődik le, ellenőrző összeggel; nincs a telepítőben.
- A telepítő nincs aláírva, a Windows figyelmeztethet.

## Megközelítések
1. **Helyi Whisper (választott):** ingyenes, offline, privát; nagy modell, a szöveg a mondat végén jön.
2. Felhős felismerő: könnyebb program, de kulcs és használati díj kell.
3. A Chrome beszédfelismerője beágyazva: beágyazott alkalmazásban nem megbízható, kiesett.

## Az építőre bízva
Electron + electron-builder/electron-updater, whisper.cpp hivatalos Windows-kiadása.
A modell méretét a géppel végzett mérés dönti el.

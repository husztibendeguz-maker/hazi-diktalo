# Házi Diktáló

Windows-program fordítós angol házi feladatokhoz: bediktálod a magyar mondatot, szóközt nyomsz,
bediktálod az angol fordítást, és a program sorszámozott táblázatba írja.

**Letöltés:** a [legújabb kiadásból](https://github.com/husztibendeguz-maker/hazi-diktalo/releases/latest)
a `Hazi-Diktalo-Setup-….exe` fájl. A program nincs aláírva, ezért a Windows első telepítéskor figyelmeztethet.

- Első indításkor egyszer letölti a nyelvi modellt (kb. 550 MB).
- Külön videokártyával sokkal gyorsabb, és egy pontosabb modellt is felajánl (1,1 GB).
- A beszédfelismerés a gépeden fut, a hangod és a házijaid nem kerülnek fel az internetre.
- Minden indításkor megnézi, van-e új verzió.

## Használat

| Billentyű | Mit csinál diktálás közben |
|---|---|
| Szóköz | mondat kész, ugrás a következő mezőre |
| Esc | leállítás, az utolsó mondat még bekerül |

## Fejlesztés

```
npm install
node node_modules/electron/install.js
npm run setup
npm start
npm test
npm run test:e2e      # a diktálás tesztjéhez: HAZI_MODEL=<a modellfájl útvonala>
```

Új kiadás: `npm version patch`, `npm run dist`, majd `git push --follow-tags` és
`gh release create v<verzió> dist/Hazi-Diktalo-Setup-<verzió>.exe dist/Hazi-Diktalo-Setup-<verzió>.exe.blockmap dist/latest.yml`.

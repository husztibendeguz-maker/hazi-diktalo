// A felismerési teszthez kell a modell: HAZI_MODEL=<a .bin fájl útvonala>
import { test, expect, _electron } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const MODEL = process.env.HAZI_MODEL;
let app;
let page;
let data;

async function launch(wav) {
  app = await _electron.launch({
    args: ['.', '--use-fake-device-for-media-stream', ...(wav ? [`--use-file-for-fake-audio-capture=${path.resolve('test/fixtures', wav)}`] : [])],
    env: { ...process.env, HAZI_DATA: data },
  });
  page = await app.firstWindow();
  await expect(page.locator('#version')).toContainText('Verzió');
}
const cell = (row, field) => page.locator('#rows tr').nth(row).locator('textarea').nth(field === 'hu' ? 0 : 1);

test.beforeEach(() => {
  data = fs.mkdtempSync(path.join(os.tmpdir(), 'házi-é-'));
});
test.afterEach(async () => {
  await app?.close();
  fs.rmSync(data, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
});
const useModel = () => {
  test.skip(!MODEL, 'Nincs megadva a HAZI_MODEL');
  fs.mkdirSync(path.join(data, 'modell'));
  fs.linkSync(MODEL, path.join(data, 'modell', 'ggml-large-v3-turbo-q5_0.bin'));
};

test('gépelés, mentés bezáráskor, sor törlése és visszavonása', async () => {
  await launch();
  await expect(page.locator('#mic')).toBeDisabled();
  await cell(0, 'hu').fill('Két szó');
  await cell(0, 'hu').press('End');
  await cell(0, 'hu').press('Space');
  await expect(cell(0, 'hu')).toHaveValue('Két szó ');
  await cell(0, 'en').fill('Two words <b>');
  await page.locator('#review').click();
  await expect(page.locator('#toast')).toContainText('Kimásolva');
  await page.locator('.del').first().click();
  await expect(cell(0, 'hu')).toHaveValue('');
  await page.getByRole('button', { name: 'Visszavonás' }).click();
  await expect(cell(0, 'en')).toHaveValue('Two words <b>');
  await app.close();
  await launch();
  await expect(cell(0, 'en')).toHaveValue('Two words <b>');
});

test('diktálás: magyar, szóköz, angol, szóköz, új sor', async () => {
  useModel();
  await launch('par.wav');
  await page.locator('#mic').click();
  await expect(page.locator('#status')).toContainText('MAGYAR');
  await page.waitForTimeout(3900);
  await page.keyboard.press('Space');
  await expect(page.locator('#status')).toContainText('ANGOL');
  await page.waitForTimeout(4700);
  await page.keyboard.press('Space');
  await expect(page.locator('#rows tr')).toHaveCount(2);
  await expect(page.locator('#status')).toContainText('2. mondatot: MAGYAR');
  await expect(cell(0, 'hu')).toHaveValue(/Tegnap este moziba mentem a barátaimmal/, { timeout: 25000 });
  await expect(cell(0, 'en')).toHaveValue(/I went to the cinema with my friends/, { timeout: 25000 });
  if (process.env.HAZI_SHOT) await page.screenshot({ path: process.env.HAZI_SHOT });
  await page.keyboard.press('Escape');
  await expect(page.locator('#mic')).toHaveText('Diktálás indítása');
});

test('csendnél a szóköz nem lép tovább és nem ír be semmit', async () => {
  useModel();
  await launch('csend.wav');
  await page.locator('#mic').click();
  await expect(page.locator('#status')).toContainText('MAGYAR');
  await page.waitForTimeout(600);
  await page.keyboard.press('Space');
  await expect(page.locator('#status')).toContainText('Nem hallottam semmit');
  await expect(page.locator('#rows tr')).toHaveCount(1);
  await expect(cell(0, 'hu')).toHaveValue('');
});

test('a helyesírás-javítás látszik és visszavonható', async () => {
  await launch('par.wav');
  // A felismerőt helyettesítjük, a javító és a felület valódi.
  await app.evaluate(({ ipcMain }) => {
    ipcMain.removeHandler('model-ready');
    ipcMain.handle('model-ready', () => true);
    ipcMain.removeHandler('transcribe');
    ipcMain.handle('transcribe', () => ({ raw: 'Rossz osztázatot kapott.', text: 'Rossz osztályzatot kapott.', fixes: [{ from: 'osztázatot', to: 'osztályzatot' }] }));
  });
  await page.reload();
  await page.locator('#mic').click();
  await page.waitForTimeout(1500);
  await page.keyboard.press('Escape');
  await expect(cell(0, 'hu')).toHaveValue('Rossz osztályzatot kapott.');
  await expect(page.locator('.note')).toContainText('Javítva: osztázatot → osztályzatot');
  await page.getByRole('button', { name: 'Vissza', exact: true }).click();
  await expect(cell(0, 'hu')).toHaveValue('Rossz osztázatot kapott.');
  await expect(page.locator('.note')).toHaveCount(0);
});

test('a pontosabb modell felajánlása, megszakadt letöltés és siker', async () => {
  await launch();
  await app.evaluate(({ ipcMain }) => {
    let ready = false; let tries = 0;
    for (const c of ['engine', 'big-ready', 'big-download']) ipcMain.removeHandler(c);
    ipcMain.handle('engine', () => 'gpu');
    ipcMain.handle('big-ready', () => ready);
    ipcMain.handle('big-download', (e) => { e.sender.send('big-progress', 0.5); if (!tries++) throw new Error('nincs net'); ready = true; e.sender.send('engine', 'gpu'); });
  });
  await page.reload();
  await expect(page.locator('#big')).toBeVisible();
  await page.locator('#big-go').click();
  await expect(page.locator('#big-text')).toContainText('megszakadt');
  await page.getByRole('button', { name: 'Folytatás' }).click();
  await expect(page.locator('#big')).toBeHidden();
  await expect(page.locator('#engine')).toHaveText('Felismerés: videokártyán, pontosabb modell');
});

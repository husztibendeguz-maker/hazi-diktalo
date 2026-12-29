const { autoUpdater } = require('electron-updater');

// Hálózati hiba esetén csak jelez: a program frissítés nélkül is használható.
function setupUpdates(send) {
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = false;
  autoUpdater.on('update-available', (i) => send({ state: 'downloading', version: i.version }));
  autoUpdater.on('update-not-available', () => send({ state: 'current' }));
  autoUpdater.on('update-downloaded', (i) => send({ state: 'ready', version: i.version }));
  autoUpdater.on('error', () => send({ state: 'error' }));
  send({ state: 'checking' });
  autoUpdater.checkForUpdates().catch(() => {});
}

module.exports = { setupUpdates, installUpdate: () => autoUpdater.quitAndInstall(true, true) };

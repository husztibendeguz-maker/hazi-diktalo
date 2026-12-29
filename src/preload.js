const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('hazi', {
  list: () => ipcRenderer.invoke('list'),
  save: (hw) => ipcRenderer.sendSync('save', hw),
  trash: (id) => ipcRenderer.invoke('trash', id),
  copy: (text) => ipcRenderer.invoke('copy', text),
  version: () => ipcRenderer.invoke('version'),
  modelReady: () => ipcRenderer.invoke('model-ready'),
  modelDownload: () => ipcRenderer.invoke('model-download'),
  onModelProgress: (cb) => ipcRenderer.on('model-progress', (_e, p) => cb(p)),
  transcribe: (wav, language) => ipcRenderer.invoke('transcribe', wav, language),
  bigReady: () => ipcRenderer.invoke('big-ready'),
  bigDownload: () => ipcRenderer.invoke('big-download'),
  onBigProgress: (cb) => ipcRenderer.on('big-progress', (_e, p) => cb(p)),
  engine: () => ipcRenderer.invoke('engine'),
  onEngine: (cb) => ipcRenderer.on('engine', (_e, v) => cb(v)),
  installUpdate: () => ipcRenderer.invoke('update-install'),
  onUpdate: (cb) => ipcRenderer.on('update', (_e, s) => cb(s)),
  ready: () => ipcRenderer.send('ui-ready'),
});

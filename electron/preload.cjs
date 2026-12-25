const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('postpyro', {
  onUpdate: cb => ipcRenderer.on('update-ready', (_e, version) => cb(version)),
  install: () => ipcRenderer.send('install-update'),
});

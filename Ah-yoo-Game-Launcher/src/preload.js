const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('ahyooNative', {
  isElectron: true,
  version: () => ipcRenderer.invoke('app:version'),
  openExternal: (url) => ipcRenderer.invoke('shell:open', url),
  download: (url, filename) => ipcRenderer.invoke('download:start', { url, filename }),
  onDownloadProgress: (cb) => ipcRenderer.on('download:progress', (_e, p) => cb(p)),
  googleBind: (clientId) => ipcRenderer.invoke('google:bind', clientId),
});

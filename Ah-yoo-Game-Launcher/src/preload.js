const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('ahyooNative', {
  isElectron: true,
  version: () => ipcRenderer.invoke('app:version'),
  openExternal: (url) => ipcRenderer.invoke('shell:open', url),
  download: (url, filename, options = {}) => ipcRenderer.invoke('download:start', { url, filename, ...options }),
  gameState: (gameId) => ipcRenderer.invoke('game:state', { gameId }),
  launchGame: (gameId, account) => ipcRenderer.invoke('game:launch', { gameId, account }),
  setLauncherAccount: (account) => ipcRenderer.invoke('account:set', account),
  clearLauncherAccount: () => ipcRenderer.invoke('account:clear'),
  onDownloadProgress: (cb) => ipcRenderer.on('download:progress', (_e, p) => cb(p)),
  googleBind: (options) => ipcRenderer.invoke('google:bind', options),
  googleSaveCredentials: (options) => ipcRenderer.invoke('google:save-credentials', options),
  googleHasSecret: () => ipcRenderer.invoke('google:has-secret'),
  googleProfileLoad: (options) => ipcRenderer.invoke('google:profile-load', options),
  googleProfileSave: (options) => ipcRenderer.invoke('google:profile-save', options),
  googleClear: (options) => ipcRenderer.invoke('google:clear', options),
});

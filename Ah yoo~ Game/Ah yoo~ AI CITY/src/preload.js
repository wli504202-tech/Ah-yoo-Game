'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('aicityNative', {
  launcherAccount: () => ipcRenderer.invoke('account:launcher'),
  localAccount: (mode, username, password) => ipcRenderer.invoke('account:local', { mode, username, password }),
  googleAccount: () => ipcRenderer.invoke('account:google'),
  version: () => ipcRenderer.invoke('app:version'),
});

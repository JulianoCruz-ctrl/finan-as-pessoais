const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  load: () => ipcRenderer.invoke('data:load'),
  save: (json) => ipcRenderer.invoke('data:save', json),
  saveSync: (json) => ipcRenderer.sendSync('data:saveSync', json),
  backupNow: (json) => ipcRenderer.invoke('data:backupNow', json),
  listBackups: () => ipcRenderer.invoke('data:listBackups'),
  readBackup: (name) => ipcRenderer.invoke('data:readBackup', name),
  exportText: (content, defaultName, filters) =>
    ipcRenderer.invoke('file:exportText', { content, defaultName, filters }),
  importText: (filters) => ipcRenderer.invoke('file:importText', { filters }),
  printPDF: (defaultName) => ipcRenderer.invoke('file:printPDF', { defaultName }),
  info: () => ipcRenderer.invoke('app:info'),
  openDataFolder: () => ipcRenderer.invoke('app:openDataFolder'),
  showItem: (p) => ipcRenderer.invoke('app:showItem', p),
});

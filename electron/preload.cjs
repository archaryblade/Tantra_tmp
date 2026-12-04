const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronFs', {
  pickDirectory: () => ipcRenderer.invoke('tantra:pickDirectory'),
  listFilesRecursive: (dirPath) => ipcRenderer.invoke('tantra:listFilesRecursive', dirPath),
  readFileBuffer: (dirPath, relPath) => ipcRenderer.invoke('tantra:readFileBuffer', dirPath, relPath),
});

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronFs', {
  isElectron: true,
  pickDirectory: () => ipcRenderer.invoke('tantra:pickDirectory'),
  restoreAuthorizedDir: (dirPath) => ipcRenderer.invoke('tantra:restoreAuthorizedDir', dirPath),
  listFilesRecursive: (dirPath) => ipcRenderer.invoke('tantra:listFilesRecursive', dirPath),
  readFileBuffer: (dirPath, relPath) => ipcRenderer.invoke('tantra:readFileBuffer', dirPath, relPath),
  writePaperFile: (dirPath, relPath, textContent) =>
    ipcRenderer.invoke('tantra:writePaperFile', dirPath, relPath, textContent),
  saveExportFile: (options) => ipcRenderer.invoke('tantra:saveExportFile', options),
  pickVideoFiles: () => ipcRenderer.invoke('tantra:pickVideoFiles'),
  pickVideoDirectory: () => ipcRenderer.invoke('tantra:pickVideoDirectory'),
});

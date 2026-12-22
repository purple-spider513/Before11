// The only bridge between the web app and the computer. Desktop-only features add their calls here;
// the web build sees no window.before11Desktop.
const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('before11Desktop', {
  platform: process.platform,
  // Handled by tracker/ipc.mjs. Activity data is only read from local files.
  readActivity: (date) => ipcRenderer.invoke('tracker:read', date),
  getTracking: () => ipcRenderer.invoke('tracker:get'),
  setTracking: (on) => ipcRenderer.invoke('tracker:set', on),
})

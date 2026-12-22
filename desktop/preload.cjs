// The only bridge between the web app and the computer. Desktop-only features add their calls here;
// the web build sees no window.before11Desktop.
const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('before11Desktop', {
  platform: process.platform,
  // The window has no system title bar; the header draws these buttons.
  window: {
    minimize: () => ipcRenderer.send('window:minimize'),
    toggleMaximize: () => ipcRenderer.send('window:toggle-maximize'),
    close: () => ipcRenderer.send('window:close'),
    onMaximized: (cb) => {
      const listen = (_event, maximized) => cb(maximized)
      ipcRenderer.on('window:maximized', listen)
      void ipcRenderer.invoke('window:is-maximized').then(cb)
      return () => ipcRenderer.removeListener('window:maximized', listen)
    },
  },
  // Handled by tracker/ipc.mjs. Activity data is only read from local files.
  readActivity: (date) => ipcRenderer.invoke('tracker:read', date),
  getTracking: () => ipcRenderer.invoke('tracker:get'),
  setTracking: (on) => ipcRenderer.invoke('tracker:set', on),
})

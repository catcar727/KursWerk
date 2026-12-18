const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("kursWerk", {
  platform: "windows",
  checkUpdate: manual => ipcRenderer.invoke("check-update", !!manual),
  sysinfo: () => ipcRenderer.invoke("sysinfo"),
  snap: () => ipcRenderer.invoke("snap"),
  copyShot: () => ipcRenderer.invoke("copy-shot")
});

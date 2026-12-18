const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("kursWerk", { platform: "windows", checkUpdate: manual => ipcRenderer.invoke("check-update", !!manual) });

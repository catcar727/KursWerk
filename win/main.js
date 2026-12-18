// KursWerk – Windows-App (Electron-Hülle um die fertige HTML-Oberfläche)
const { app, BrowserWindow, shell, session, dialog, ipcMain, net, screen, clipboard } = require("electron");
const os = require("os");
const path = require("path");

const VERSION = app.getVersion();
const REPO = "catcar727/kurswerk"; // GitHub-Repo für den Update-Abruf
const LATEST = `https://raw.githubusercontent.com/${REPO}/main/latest.json`; // { version, url, notes }
const API_HOSTS = ["finnhub.io", "api.twelvedata.com", "www.alphavantage.co", "api.coingecko.com"];
let win;

app.setAppUserModelId("de.hitzler.kurswerk");
if (!app.requestSingleInstanceLock()) app.quit();
app.on("second-instance", () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

function createWindow() {
  // Fenstergröße an den Bildschirm anpassen; auf Laptops (14–15 Zoll) maximiert starten
  const wa = screen.getPrimaryDisplay().workAreaSize;
  const small = wa.width < 1600 || wa.height < 950;
  win = new BrowserWindow({
    width: Math.min(1440, wa.width), height: Math.min(920, wa.height), minWidth: 900, minHeight: 600, center: true,
    title: `KursWerk ${VERSION}`, backgroundColor: "#141415", icon: path.join(__dirname, "build", "icon.png"),
    autoHideMenuBar: true, show: false,
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, sandbox: true }
  });
  win.removeMenu();
  win.loadFile(path.join(__dirname, "app", "index.html"));
  win.once("ready-to-show", () => { if (small) win.maximize(); win.show(); });
  // Links (Claude, ChatGPT, News, Anbieter) im Standardbrowser öffnen
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^(https?|mailto):/.test(url)) shell.openExternal(url); return { action: "deny" }; });
  win.webContents.on("will-navigate", (e, url) => { if (!url.startsWith("file:")) { e.preventDefault(); shell.openExternal(url); } });
}

// Die Datendienste dürfen ohne Browser-Sperre (CORS) abgefragt werden
function allowApis() {
  const urls = API_HOSTS.map(h => `https://${h}/*`);
  session.defaultSession.webRequest.onHeadersReceived({ urls }, (d, cb) => {
    const h = { ...d.responseHeaders };
    Object.keys(h).forEach(k => { if (k.toLowerCase().startsWith("access-control-allow-")) delete h[k]; });
    h["Access-Control-Allow-Origin"] = ["*"];
    cb({ responseHeaders: h });
  });
}

// Update-Abruf bei jedem Start: neueste Version auf GitHub prüfen und fragen
const newer = (a, b) => { const x = a.split(".").map(Number), y = b.split(".").map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) > (y[i] || 0)) return true; if ((x[i] || 0) < (y[i] || 0)) return false; } return false; };
async function checkUpdate(manual) {
  try {
    // 1. latest.json im Repo (Setup-Datei liegt im Ordner releases/), 2. sonst GitHub-Releases
    let latest = "", dl = null, page = `https://github.com/${REPO}`;
    try {
      const r = await net.fetch(`${LATEST}?t=${Date.now()}`, { headers: { "User-Agent": "KursWerk", "Cache-Control": "no-cache" } });
      if (r.ok) { const j = await r.json(); latest = String(j.version || ""); dl = j.url ? { browser_download_url: j.url, name: j.url.split("/").pop() } : null; }
    } catch {}
    if (!latest) {
      const res = await net.fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { "User-Agent": "KursWerk" } });
      if (!res.ok) throw new Error(String(res.status));
      const rel = await res.json();
      latest = String(rel.tag_name || "").replace(/^v/i, "");
      dl = (rel.assets || []).find(a => /\.exe$/i.test(a.name)) || null;
      page = rel.html_url || page;
    }
    lastUpdate = `${new Date().toLocaleTimeString("de-DE")}: neueste Version ${latest || "?"}${latest && newer(latest, VERSION) ? " verfügbar" : ", aktuell"}`;
    if (latest && newer(latest, VERSION)) {
      const asset = dl;
      const { response } = await dialog.showMessageBox(win, {
        type: "info", buttons: ["Jetzt aktualisieren", "Später"], defaultId: 0, cancelId: 1,
        title: "Update verfügbar", message: `KursWerk ${latest} ist verfügbar`,
        detail: `Installiert ist Version ${VERSION}. Das Update wird heruntergeladen und der Installer gestartet. Nach der Installation öffnet sich KursWerk automatisch mit einer Übersicht der Neuerungen.`
      });
      if (response === 0) {
        if (asset) await downloadAndRun(asset.browser_download_url, asset.name);
        else shell.openExternal(page);
      }
    } else if (manual) {
      dialog.showMessageBox(win, { type: "info", title: "Keine Updates", message: "KursWerk ist aktuell", detail: `Version ${VERSION} ist die neueste Version.` });
    }
  } catch (e) {
    lastUpdate = `${new Date().toLocaleTimeString("de-DE")}: Fehler ${e && e.message ? e.message : ""}`.trim();
    if (manual) dialog.showMessageBox(win, { type: "warning", title: "Update-Prüfung", message: "Konnte nicht nach Updates suchen", detail: "Bitte prüfe die Internetverbindung und versuche es später erneut." });
  }
}
async function downloadAndRun(url, name) {
  const fs = require("fs");
  const file = path.join(app.getPath("temp"), name);
  const res = await net.fetch(url);
  fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  await shell.openPath(file); // Installer starten (installiert und öffnet die App danach neu)
  setTimeout(() => app.quit(), 800);
}

ipcMain.handle("check-update", (_e, manual) => checkUpdate(manual));

// Systeminfos und Bildschirmfoto für das Feedback
let lastShot = null, lastUpdate = "noch nicht geprüft";
const winName = () => { if (process.platform !== "win32") return `${os.type()} ${os.release()}`; const b = +(os.release().split(".")[2] || 0); return `Windows ${b >= 22000 ? "11" : "10"} (Build ${b})`; };
ipcMain.handle("sysinfo", () => {
  const d = screen.getPrimaryDisplay();
  return { os: winName(), arch: os.arch(), electron: process.versions.electron, chrome: process.versions.chrome, locale: app.getLocale(),
    screen: `${Math.round(d.size.width * d.scaleFactor)}×${Math.round(d.size.height * d.scaleFactor)} @ ${Math.round(d.scaleFactor * 100)} %`,
    window: win ? `${win.getSize().join("×")}${win.isMaximized() ? " maximiert" : ""}` : "–", ram: `${Math.round(os.totalmem() / 1073741824)} GB`, update: lastUpdate };
});
ipcMain.handle("snap", async () => { try { lastShot = await win.webContents.capturePage(); return true; } catch { return false; } });
ipcMain.handle("copy-shot", () => { if (!lastShot || lastShot.isEmpty()) return false; clipboard.write({ image: lastShot }); return true; });
app.whenReady().then(() => {
  allowApis();
  createWindow();
  setTimeout(() => checkUpdate(false), 2500);
});
app.on("window-all-closed", () => app.quit());

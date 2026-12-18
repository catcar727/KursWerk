import React from "react";
import { createRoot } from "react-dom/client";
import App from "./app.jsx";
import { diag } from "./data.js";
// Unerwartete Fehler für das Feedback-Protokoll festhalten
window.addEventListener("error", e => diag.push({ provider: "app", kind: "js", msg: String(e.message || "Fehler").slice(0, 120), url: `${(e.filename || "").split("/").pop()}:${e.lineno || ""}` }));
window.addEventListener("unhandledrejection", e => { const m = String(e.reason?.message || e.reason || ""); if (!/Abruflimit|Schlüssel|nicht verfügbar|keine /.test(m)) diag.push({ provider: "app", kind: "js", msg: m.slice(0, 120) }); });
createRoot(document.getElementById("root")).render(<App />);

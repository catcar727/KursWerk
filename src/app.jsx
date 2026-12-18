/* =====================================================================
   KursWerk 1.2 – Analyse für Aktien, ETFs und Krypto
   React 18 + Tailwind CSS 4 + Lucide · echte Daten aus vier Gratis-Quellen
   Datenschicht: data.js · Demo-Daten: demo.js
   ===================================================================== */
import React, { useState, useEffect, useMemo, useRef, useLayoutEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import {
  Search, TrendingUp, TrendingDown, Info, Settings, MessageSquare, ChartLine, Check, X, Minus,
  ArrowUpRight, ArrowDownRight, Building2, Target, Users, Gauge, Star, KeyRound, ExternalLink,
  Copy, Sparkles, Eye, EyeOff, RefreshCw, AlertTriangle, Trash2,
  BookOpen, Lightbulb, Share2, Mail, Bug, ThumbsUp, SearchX, MessageCircle, Send, PiggyBank,
  Heart, Coffee, Pizza, Rocket
} from "lucide-react";
import * as live from "./data.js";

export const APP_NAME = "KursWerk";
export const APP_VERSION = "2.0";
const ICON = { size: 16, strokeWidth: 1.5 };
const { store, PROVIDERS } = live;

/* ---------------------------------------------------------------------
   FORMATIERUNG
--------------------------------------------------------------------- */
const nf = (v, d = 2) => Number(v).toLocaleString("de-DE", { minimumFractionDigits: d, maximumFractionDigits: d });
const sym = c => ({ USD: "$", EUR: "€", GBP: "£", CHF: "CHF", GBp: "p" }[c] || c || "");
const dec = v => (Math.abs(v) >= 1000 ? 0 : Math.abs(v) >= 1 ? 2 : 4);
const fmtPrice = (v, c) => (v == null ? "–" : `${nf(v, dec(v))} ${sym(c)}`.trim());
const fmtBig = (v, c) => {
  if (v == null) return "–";
  const s = c ? ` ${sym(c)}` : "";
  if (Math.abs(v) >= 1e12) return `${nf(v / 1e12, 2)} Bio.${s}`;
  if (Math.abs(v) >= 1e9) return `${nf(v / 1e9, 1)} Mrd.${s}`;
  if (Math.abs(v) >= 1e6) return `${nf(v / 1e6, 1)} Mio.${s}`;
  return `${nf(v, 0)}${s}`;
};
const pct = (a, b) => ((a - b) / Math.abs(b)) * 100;
const fmtPct = (v, d = 1) => (v == null || !isFinite(v) ? "–" : `${v > 0 ? "+" : v < 0 ? "−" : "±"}${nf(Math.abs(v), d)} %`);
const ago = t => {
  const s = (Date.now() - t) / 1000;
  if (s < 90) return "gerade eben";
  if (s < 3600) return `vor ${Math.round(s / 60)} Min.`;
  if (s < 86400) return `vor ${Math.round(s / 3600)} Std.`;
  return `vor ${Math.round(s / 86400)} T.`;
};
const qLabel = d => { const x = new Date(d); return `Q${Math.floor(x.getMonth() / 3) + 1} ${String(x.getFullYear()).slice(2)}`; };
const TYPE_LABEL = { stock: "Aktie", etf: "ETF", crypto: "Kryptowährung" };

/* ---------------------------------------------------------------------
   STANDARD-BEOBACHTUNGSLISTE
--------------------------------------------------------------------- */
const DEFAULT_WATCH = [
  { kind: "stock", symbol: "AAPL", mic: "", exchange: "Nasdaq", name: "Apple Inc.", currency: "USD" },
  { kind: "stock", symbol: "NVDA", mic: "", exchange: "Nasdaq", name: "NVIDIA Corp.", currency: "USD" },
  { kind: "etf", symbol: "EUNL", mic: "XETR", exchange: "Xetra", name: "iShares Core MSCI World UCITS ETF", currency: "EUR" },
  { kind: "crypto", symbol: "BTC", cgId: "bitcoin", exchange: "Krypto", name: "Bitcoin", currency: "USD" }
];
const refId = r => `${r.kind}:${r.cgId || r.symbol}${r.mic ? "@" + r.mic : ""}`;

/* Quelle wählen: Demo, solange kein Schlüssel eingetragen ist */
/* Alle Daten kommen live von den Diensten (keine Demo-Daten mehr) */
const src = () => live;

/* ---------------------------------------------------------------------
   ANALYSE-LOGIK
--------------------------------------------------------------------- */
const smaAt = (arr, i, n) => { if (i < n - 1) return null; let s = 0; for (let k = i - n + 1; k <= i; k++) s += arr[k].p; return s / n; };

function marketPhase(series, weekly) {
  if (!series || series.length < 30) return null;
  const nL = weekly ? 40 : 200, nS = weekly ? 10 : 50, last = series.length - 1;
  const price = series[last].p;
  const s200 = smaAt(series, last, Math.min(nL, series.length));
  const s50 = smaAt(series, last, Math.min(nS, series.length));
  const yr = series.slice(-(weekly ? 52 : 252));
  const high = Math.max(...yr.map(x => x.p)), low = Math.min(...yr.map(x => x.p));
  const fromHigh = pct(price, high);
  const bull = price > s200 && s50 > s200, bear = price < s200 && (s50 < s200 || fromHigh <= -20);
  return { phase: bull ? "bull" : bear ? "bear" : "neutral", s200, s50, high, low, fromHigh, distance: pct(price, s200), partial: series.length < nL };
}

/* Regelbasierte Bewertung – transparent und ohne KI */
function evaluate({ ref, quote, profile, target, phase }) {
  const price = quote?.price;
  if (!price) return null;
  const parts = [], reasons = [], metrics = [];
  const add = (score, w) => parts.push([score, w]);
  if (ref.kind === "stock") {
    const pe = profile?.pe, peg = profile?.peg;
    if (pe != null && pe > 0) {
      const [s, t] = pe < 12 ? [20, "niedrig"] : pe < 18 ? [38, "eher niedrig"] : pe < 26 ? [52, "im üblichen Bereich"] : pe < 40 ? [68, "erhöht"] : [82, "hoch"];
      add(s, 0.35);
      reasons.push(`Das KGV liegt bei ${nf(pe, 1)} und ist damit ${t}. Du zahlst ${nf(pe, 0)} ${sym(quote.currency)} für 1 ${sym(quote.currency)} Jahresgewinn.`);
      metrics.push({ label: "KGV", value: nf(pe, 1), tip: "kgv" });
    } else if (pe != null && pe <= 0) {
      reasons.push("Das Unternehmen macht aktuell keinen Gewinn, ein KGV lässt sich deshalb nicht sinnvoll berechnen.");
      metrics.push({ label: "KGV", value: "negativ", tip: "kgv" });
    }
    if (peg != null && peg > 0) {
      add(peg < 1 ? 30 : peg <= 2 ? 50 : 74, 0.2);
      reasons.push(peg < 1 ? `Ein PEG von ${nf(peg, 1)} zeigt: Das Gewinnwachstum ist höher, als die Bewertung vermuten lässt.` : peg <= 2 ? `Ein PEG von ${nf(peg, 1)} heißt, Preis und Gewinnwachstum stehen in einem vernünftigen Verhältnis.` : `Ein PEG von ${nf(peg, 1)} heißt, der Preis ist im Verhältnis zum Wachstum hoch.`);
      metrics.push({ label: "PEG", value: nf(peg, 1), tip: "peg" });
    }
    if (target?.avg) {
      const pot = pct(target.avg, price);
      add(pot > 25 ? 25 : pot > 10 ? 40 : pot > -5 ? 60 : 80, 0.3);
      reasons.push(pot >= 0 ? `Analysten sehen im Schnitt ${fmtPct(pot, 0)} Potenzial bis zum Kursziel von ${fmtPrice(target.avg, quote.currency)}.` : `Der Kurs liegt bereits ${nf(-pot, 0)} % über dem durchschnittlichen Kursziel der Analysten.`);
      metrics.push({ label: "Potenzial", value: fmtPct(pot, 0), tip: "target" });
    }
  }
  if (phase) {
    const d = phase.distance;
    add(Math.max(15, Math.min(85, 50 + d * (ref.kind === "stock" ? 0.8 : 1.3))), ref.kind === "stock" ? 0.15 : 0.7);
    if (ref.kind !== "stock" || !reasons.length) reasons.push(d > 15 ? `Der Kurs liegt ${nf(d, 0)} % über seiner 200-Tage-Linie. Nach starken Anstiegen ist das Risiko von Rücksetzern höher.` : d < -10 ? `Der Kurs liegt ${nf(-d, 0)} % unter seiner 200-Tage-Linie und ist damit im Vergleich zum eigenen Trend günstig, aber der Trend zeigt nach unten.` : `Der Kurs liegt nahe an seiner 200-Tage-Linie (${fmtPct(d, 0)}), also ohne große Übertreibung.`);
    if (ref.kind !== "stock") metrics.push({ label: "Abstand 200 T", value: fmtPct(d, 0), tip: "sma200" });
    if (ref.kind !== "stock") metrics.push({ label: "Abstand Hoch", value: fmtPct(phase.fromHigh, 0) });
  }
  if (ref.kind === "crypto" && quote.crypto?.athChange != null) {
    const a = quote.crypto.athChange;
    add(a < -60 ? 25 : a < -30 ? 40 : a < -10 ? 55 : 72, 0.3);
    reasons.push(`Bitcoin & Co. haben kein KGV. Zum Allzeithoch fehlen ${nf(-a, 0)} %. ${a < -30 ? "Nach so einem Rückgang ist eine Übertreibung nach oben eher unwahrscheinlich." : a > -10 ? "Der Kurs ist nahe am Rekord, entsprechend ist viel Optimismus eingepreist." : ""}`.trim());
    metrics.splice(1, 1, { label: "Abstand ATH", value: fmtPct(a, 0), tip: "ath" });
  }
  if (ref.kind === "etf") reasons.push("Bei ETFs zählt die Bewertung weniger als bei Einzelaktien, weil die breite Streuung das Risiko senkt. Für einen Sparplan ist der Zeitpunkt zweitrangig.");
  if (!parts.length) return null;
  const w = parts.reduce((s, [, x]) => s + x, 0);
  const score = Math.round(parts.reduce((s, [v, x]) => s + v * x, 0) / w);
  return { score, reasons: reasons.slice(0, 3), metrics: metrics.slice(0, 3), basis: ref.kind === "stock" ? "Kennzahlen und Kursziel" : "Trend und Abstand zum Hoch" };
}
const valuationOf = s => (s < 38 ? { text: "Günstig", sub: "eher unterbewertet", tone: "pos" } : s <= 60 ? { text: "Fair", sub: "fair bewertet", tone: "warn" } : { text: "Teuer", sub: "eher überbewertet", tone: "neg" });
const TONE_TEXT = { pos: "text-pos", neg: "text-neg", warn: "text-warn" };
const TONE_HEX = { pos: "#4cc38a", neg: "#e5484d", warn: "#d9b25f" };

/* ---------------------------------------------------------------------
   KI-AUFTRAG für Claude oder ChatGPT
--------------------------------------------------------------------- */
/* prefill: Text wird über die Adresse übergeben; sonst kopiert die App den Auftrag und öffnet die Seite */
const AI = {
  claude: { name: "Claude", prefill: true, url: q => `https://claude.ai/new?q=${encodeURIComponent(q)}` },
  chatgpt: { name: "ChatGPT", prefill: true, url: q => `https://chatgpt.com/?q=${encodeURIComponent(q)}` },
  gemini: { name: "Gemini", prefill: false, url: () => "https://gemini.google.com/app" },
  copilot: { name: "Copilot", prefill: false, url: q => `https://copilot.microsoft.com/?q=${encodeURIComponent(q)}` },
  perplexity: { name: "Perplexity", prefill: true, url: q => `https://www.perplexity.ai/search?q=${encodeURIComponent(q)}` }
};
function buildPrompt(a, focus) {
  const { ref, quote, profile, analysts, target, fund, etf, news, phase, valuation } = a;
  const c = quote?.currency;
  const L = [];
  L.push(`Analysiere ${profile?.name || quote?.name || ref.name} (${ref.symbol}${ref.mic ? ", " + ref.exchange : ""}, ${TYPE_LABEL[ref.kind]}) für einen Privatanleger ohne Vorwissen. Antworte auf Deutsch, kurz, mit Zwischenüberschriften. Keine Anlageberatung, sondern eine verständliche Einordnung.`);
  L.push("", "Daten aus meiner App (Stand " + new Date().toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" }) + "):");
  if (quote) L.push(`- Kurs ${fmtPrice(quote.price, c)}, heute ${fmtPct(quote.changePct)}`);
  if (phase) L.push(`- Trend: ${phase.phase === "bull" ? "Bullenmarkt" : phase.phase === "bear" ? "Bärenmarkt" : "seitwärts"}, Kurs ${fmtPct(phase.distance)} zur 200-Tage-Linie, ${fmtPct(phase.fromHigh)} zum 52-Wochen-Hoch`);
  if (profile?.marketCap) L.push(`- Marktwert ${fmtBig(profile.marketCap, c)}`);
  if (profile?.pe) L.push(`- KGV ${nf(profile.pe, 1)}${profile.peg ? `, PEG ${nf(profile.peg, 1)}` : ""}`);
  if (quote?.crypto) L.push(`- Marktwert ${fmtBig(quote.crypto.marketCap, "USD")}, ${fmtPct(quote.crypto.athChange)} zum Allzeithoch`);
  if (etf?.ter != null) L.push(`- TER ${nf(etf.ter)} %, Fondsvolumen ${fmtBig(etf.aum, c)}`);
  if (fund?.quarters?.length) {
    const q = fund.quarters;
    const f = (k, isEps) => q[0][k] == null ? null : `${isEps ? nf(q[0][k]) : fmtBig(q[0][k])} (zum Vorquartal ${q[1]?.[k] ? fmtPct(pct(q[0][k], q[1][k])) : "–"}, zum Vorjahr ${q[4]?.[k] ? fmtPct(pct(q[0][k], q[4][k])) : "–"})`;
    L.push(`- Letztes Quartal ${qLabel(q[0].date)}: ${[f("revenue") && "Umsatz " + f("revenue"), f("netIncome") && "Nettogewinn " + f("netIncome"), f("eps", true) && "EPS " + f("eps", true)].filter(Boolean).join("; ")}`);
  }
  if (analysts) L.push(`- Analysten: ${analysts.buy} Kaufen, ${analysts.hold} Halten, ${analysts.sell} Verkaufen`);
  if (target?.avg) L.push(`- Ø Kursziel ${fmtPrice(target.avg, c)}${target.low ? `, Spanne ${fmtPrice(target.low, c)} bis ${fmtPrice(target.high, c)}` : ""}`);
  if (news?.score != null) L.push(`- News-Stimmung ${news.score}/100`);
  if (news?.items?.length) L.push(`- Schlagzeilen: ${news.items.slice(0, 3).map(n => n.title).join(" | ")}`);
  if (valuation) L.push(`- Regelbasierte Einschätzung der App: ${valuationOf(valuation.score).text} (${valuation.score}/100)`);
  L.push("");
  if (focus === "short") L.push("Antworte in höchstens 170 Wörtern mit diesen Überschriften: Kurzfazit, Trend, Bewertung, Chancen, Risiken. Nutze aktuelle Informationen, wenn du sie hast, und nenne am Ende eine klare Einschätzung: eher kaufen, halten oder abwarten.");
  else if (focus === "guidance") L.push("Recherchiere aktuell: Was sagt das Management für das nächste Quartal und das Gesamtjahr voraus (Guidance)? Wurde die Prognose angehoben, bestätigt oder gesenkt? Nenne die Zahlen und Quellen.");
  else L.push("Gliedere so: 1. Trend (Bulle oder Bär) 2. Günstig oder teuer, mit Begründung in 2–3 Sätzen 3. Quartalszahlen und Prognose des Managements (bitte aktuell recherchieren) 4. Stimmung und Analysten 5. Chancen und Risiken in je 2 Punkten. Prüfe die Zahlen mit aktuellen Quellen und nenne sie.");
  return L.join("\n");
}

/* ---------------------------------------------------------------------
   GLOSSAR
--------------------------------------------------------------------- */
const GLOSSARY = {
  kgv: ["KGV", "Kurs-Gewinn-Verhältnis (engl. P/E): Kurs geteilt durch Gewinn je Aktie. Ein KGV von 25 heißt, du zahlst 25 € für 1 € Jahresgewinn."],
  peg: ["PEG", "KGV geteilt durch das erwartete Gewinnwachstum. Um 1 gilt als fair, deutlich über 2 als teuer."],
  qoq: ["Vorquartal (QoQ)", "Veränderung zum direkt vorherigen Quartal. Kann saisonal schwanken."],
  yoy: ["Vorjahr (YoY)", "Veränderung zum gleichen Quartal im Vorjahr. Zeigt das Wachstum ohne Saisoneffekte."],
  eps: ["EPS", "Earnings per Share: Nettogewinn geteilt durch die Anzahl der Aktien."],
  guidance: ["Guidance", "Die eigene Prognose des Managements für kommende Quartale. Änderungen bewegen den Kurs oft stärker als die Ist-Zahlen."],
  sma200: ["200-Tage-Linie", "Durchschnittskurs der letzten 200 Handelstage. Liegt der Kurs darüber und steigt die Linie, gilt der Trend als aufwärts gerichtet."],
  phase: ["Bullen- und Bärenmarkt", "Bullenmarkt: Kurs über der 200-Tage-Linie und Aufwärtstrend. Bärenmarkt: Kurs darunter, Abwärtstrend oder mindestens 20 % unter dem Hoch."],
  ter: ["TER", "Laufende jährliche Kosten des ETFs in Prozent deiner Anlage."],
  aum: ["Fondsvolumen", "Wie viel Geld insgesamt im ETF steckt. Große ETFs gelten als stabiler."],
  mcap: ["Marktwert", "Kurs mal Anzahl aller Aktien oder Coins, also der Gesamtwert am Markt."],
  ath: ["ATH", "All-Time-High: der höchste jemals erreichte Kurs."],
  target: ["Kursziel", "Der Preis, den Analysten in 12 Monaten für angemessen halten. Eine Einschätzung, keine Garantie."],
  sentiment: ["Stimmung", "Wie optimistisch (bullish) oder pessimistisch (bearish) Nachrichten über den Wert berichten. Berechnet von Alpha Vantage aus aktuellen Artikeln."],
  rule: ["Regelbasierte Einschätzung", "Die App vergleicht Kennzahlen wie KGV, PEG, Kursziel und Trend mit festen Grenzwerten. Das ist nachvollziehbar, ersetzt aber keine ausführliche Analyse."]
};

/* ---------------------------------------------------------------------
   UI-BAUSTEINE
--------------------------------------------------------------------- */
const TipsContext = React.createContext(true);
function Tip({ k }) {
  const show = React.useContext(TipsContext);
  const [open, setOpen] = useState(false);
  const [side, setSide] = useState("center");
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const r = ref.current.getBoundingClientRect();
    setSide(r.left < 150 ? "left" : window.innerWidth - r.right < 150 ? "right" : "center");
    const close = e => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const esc = e => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", close); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", esc); };
  }, [open]);
  if (!show || !GLOSSARY[k]) return null;
  const pos = side === "left" ? "left-0" : side === "right" ? "right-0" : "left-1/2 -translate-x-1/2";
  return (
    <span ref={ref} className="relative inline-flex">
      <button aria-label={`Erklärung: ${GLOSSARY[k][0]}`} aria-expanded={open} onClick={() => setOpen(o => !o)} className="ml-1 grid size-5 place-items-center rounded text-fg3 transition-colors hover:text-fg"><Info size={13} strokeWidth={1.5} /></button>
      {open && (
        <span role="tooltip" className={`pop absolute top-7 z-50 w-64 rounded-xl border border-line-strong bg-raised p-3 text-left text-xs leading-5 font-normal text-fg2 shadow-[0_12px_32px_rgba(0,0,0,.45)] ${pos}`}>
          <span className="mb-1 block text-[13px] font-medium text-fg">{GLOSSARY[k][0]}</span>{GLOSSARY[k][1]}
        </span>
      )}
    </span>
  );
}
function Panel({ title, tip, aside, children, className = "", foot }) {
  return (
    <section className={`flex flex-col rounded-2xl border border-line bg-card p-5 md:p-6 short:md:p-5 ${className}`}>
      {title && (
        <header className="mb-5 flex items-center justify-between gap-3 short:mb-3">
          <h2 className="flex items-center text-sm font-medium text-fg">{title}{tip && <Tip k={tip} />}</h2>{aside}
        </header>
      )}
      <div className="flex-1">{children}</div>
      {foot && <div className="mt-5 border-t border-line pt-3">{foot}</div>}
    </section>
  );
}
function Change({ value, className = "" }) {
  if (value == null || !isFinite(value)) return <span className={`text-fg3 ${className}`}>–</span>;
  const Ico = Math.abs(value) < 0.05 ? Minus : value > 0 ? ArrowUpRight : ArrowDownRight;
  const tone = Math.abs(value) < 0.05 ? "text-fg2" : value > 0 ? "text-pos" : "text-neg";
  return <span className={`num inline-flex items-center gap-0.5 font-medium ${tone} ${className}`}><Ico size={14} strokeWidth={1.75} />{fmtPct(value)}</span>;
}
const Label = ({ children, tip }) => <div className="flex items-center text-xs text-fg2">{children}{tip && <Tip k={tip} />}</div>;

/* Quelle + Alter einer Zahl, oder Hinweis bei Fehler */
function SourceTag({ s }) {
  if (!s) return null;
  if (s.status === "loading") return <span className="font-mono text-[11px] text-fg3">lädt …</span>;
  if (s.status === "error") return <span className="text-[11px] text-fg3">{s.error.kind === "key" ? "Schlüssel fehlt" : s.error.kind === "limit" ? "Tageslimit erreicht" : "nicht verfügbar"}</span>;
  return <span className="font-mono text-[11px] text-fg3">{s.provider === "demo" ? "Demo-Daten" : PROVIDERS[s.provider]?.name} · {ago(s.at)}</span>;
}
const shortUrl = u => u.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
function KeyLinks({ ids, className = "" }) {
  return (
    <ul className={`space-y-1 ${className}`}>
      {ids.map(id => (
        <li key={id} className="flex flex-wrap items-baseline gap-x-2 text-xs">
          <span className="text-fg2">{PROVIDERS[id].name}:</span>
          <a href={PROVIDERS[id].url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-mono text-[11px] text-accent hover:underline">{shortUrl(PROVIDERS[id].url)}<ExternalLink size={11} strokeWidth={1.5} /></a>
        </li>
      ))}
    </ul>
  );
}
function Missing({ s, what, onSettings }) {
  const k = s?.error?.kind;
  return (
    <div className="rounded-xl border border-dashed border-line-strong px-4 py-5 text-sm leading-6 text-fg2">
      {s?.status === "loading" ? <span className="text-fg3">Lade {what} …</span> : (
        <>
          <div className="flex items-center gap-2 text-fg"><AlertTriangle size={15} strokeWidth={1.5} className="text-fg3" />{what} nicht verfügbar</div>
          <p className="mt-1 text-xs leading-5 text-fg2">
            {k === "key" ? "Dafür fehlt ein Schlüssel oder die Daten sind nicht im Gratis-Tarif enthalten." : k === "limit" ? "Das Tageslimit der Quelle ist erreicht. Morgen geht es wieder, bereits geladene Werte bleiben gespeichert." : "Die Quellen haben für diesen Wert keine Daten geliefert."}
          </p>
          {s?.error?.message && <p className="mt-2 font-mono text-[11px] leading-4 text-fg3">{s.error.message}</p>}
          {k === "key" && (() => {
            const ids = [...new Set((s.error.errors || [s.error]).filter(e => e.kind === "key" && e.provider).map(e => e.provider))].filter(id => id !== "coingecko");
            return ids.length ? <div className="mt-3"><div className="mb-1.5 text-xs text-fg">Kostenlosen Schlüssel holen bei</div><KeyLinks ids={ids} /></div> : null;
          })()}
          {k === "key" && onSettings && <button onClick={onSettings} className="mt-3 inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-raised px-3 text-xs text-fg transition-colors hover:bg-[#2a2a2d]"><KeyRound size={14} strokeWidth={1.5} />Schlüssel eintragen</button>}
        </>
      )}
    </div>
  );
}
function useWidth() {
  const [el, setEl] = useState(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    if (!el) return;
    setW(Math.floor(el.getBoundingClientRect().width));
    const ro = new ResizeObserver(([e]) => setW(Math.floor(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [el]);
  return [setEl, w];
}
function AiLink({ prompt, ai, children, primary, small }) {
  const [copied, setCopied] = useState(false);
  const cfg = AI[ai] || AI.claude;
  const copy = async () => { try { await navigator.clipboard.writeText(prompt); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch {} };
  return (
    <span className="relative inline-flex items-stretch gap-1.5">
      {copied && !cfg.prefill && <span className="pop absolute -top-9 left-0 z-20 rounded-lg border border-line-strong bg-raised px-2.5 py-1.5 text-xs whitespace-nowrap text-fg shadow-lg">Auftrag kopiert – in {cfg.name} mit Strg+V einfügen</span>}
      <a href={cfg.url(prompt)} target="_blank" rel="noopener noreferrer" onClick={() => { if (!cfg.prefill) copy(); }}
        className={`inline-flex items-center gap-2 rounded-[10px] px-4 text-sm font-medium transition-colors ${small ? "h-9" : "h-10"} ${primary ? "bg-fg text-page shadow-[inset_0_1px_0_rgba(255,255,255,.4)] hover:bg-white" : "border border-line bg-raised text-fg hover:bg-[#2a2a2d]"}`}>
        <Sparkles size={15} strokeWidth={1.5} />{children || `Mit ${cfg.name} auswerten`}
      </a>
      <button onClick={copy} title="Auftrag kopieren" aria-label="Auftrag für die KI kopieren"
        className={`grid place-items-center rounded-[10px] border border-line bg-raised text-fg2 transition-colors hover:text-fg ${small ? "w-9" : "w-10"}`}>
        {copied ? <Check size={15} strokeWidth={1.75} className="text-pos" /> : <Copy size={15} strokeWidth={1.5} />}
      </button>
    </span>
  );
}

/* ---------------------------------------------------------------------
   DATEN LADEN
--------------------------------------------------------------------- */
const LOADING = { status: "loading" };
function useSection(fn, deps) {
  const [s, setS] = useState(LOADING);
  useEffect(() => {
    let alive = true;
    setS(LOADING);
    if (!fn) { setS({ status: "skip" }); return; }
    fn().then(r => alive && setS({ status: "ok", ...r }), e => alive && setS({ status: "error", error: e }));
    return () => { alive = false; };
  }, deps); // eslint-disable-line
  return s;
}
function useAnalysis(ref, nonce) {
  const S = src(ref), id = refId(ref) + nonce;
  const isStock = ref.kind === "stock", isEtf = ref.kind === "etf", isCrypto = ref.kind === "crypto";
  const quote = useSection(() => S.loadQuote(ref), [id]);
  const profile = useSection(!isCrypto ? () => S.loadProfile(ref) : null, [id]);
  const analysts = useSection(isStock ? () => S.loadAnalysts(ref) : null, [id]);
  const target = useSection(isStock ? () => S.loadTarget(ref) : null, [id]);
  const fund = useSection(isStock ? () => S.loadFundamentals(ref) : null, [id]);
  const etf = useSection(isEtf ? () => S.loadEtf(ref) : null, [id]);
  const news = useSection(() => S.loadNews(ref), [id]);
  const year = useSection(() => S.loadSeries(ref, "1J"), [id]);
  return { quote, profile, analysts, target, fund, etf, news, year };
}
const D = s => (s?.status === "ok" ? s.data : null);

/* ---------------------------------------------------------------------
   KURS-CHART
--------------------------------------------------------------------- */
const RANGES = ["1T", "1W", "1M", "1J", "5J"];
function niceTicks(min, max, count = 4) {
  const span = max - min || 1, raw = span / count, mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= raw);
  const out = []; for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step) out.push(v);
  return out;
}
const fmtAxisDate = (t, range, narrow) => {
  const d = new Date(t);
  if (range === "1T") return d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
  if (range === "1W") return d.toLocaleDateString("de-DE", { weekday: "short", day: "numeric" });
  if (range === "5J" || (narrow && range === "1J")) return d.toLocaleDateString("de-DE", { month: "short", year: "numeric" });
  return d.toLocaleDateString("de-DE", { day: "numeric", month: "short" });
};
const fmtHoverDate = (t, range) => new Date(t).toLocaleString("de-DE", range === "1T" || range === "1W" ? { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" } : { day: "numeric", month: "short", year: "numeric" });

function PriceChart({ ref_, quote, yearSec, target, showSma, showTargets }) {
  const [range, setRange] = useState("1J");
  const [hover, setHover] = useState(null);
  const [wrap, W] = useWidth();
  const S = src(ref_);
  const other = useSection(range !== "1J" ? () => S.loadSeries(ref_, range) : null, [refId(ref_), range]);
  const sec = range === "1J" ? yearSec : other;
  const raw = D(sec);
  const weekly = sec?.weekly;

  const data = useMemo(() => {
    if (!raw || raw.length < 2) return null;
    const n = weekly ? 40 : 200;
    const rows = raw.map((x, i) => ({ ...x, s: range === "1J" || range === "5J" ? smaAt(raw, i, n) : null }));
    if (range === "1J") return rows.slice(-(weekly ? 53 : 252));
    return rows;
  }, [raw, range, weekly]);

  const H = W < 640 ? 240 : 320, AX = 56, BOT = 28, TOP = 14, narrow = W < 640;
  const fan = showTargets && range === "1J" && target?.avg && data;
  const plotW = Math.max(W - AX, 10), histW = fan ? plotW * 0.8 : plotW;

  if (!data) {
    return (
      <div>
        <RangeTabs range={range} setRange={setRange} />
        <div className="mt-4" style={{ minHeight: 200 }}>{sec?.status === "loading" ? <div className="h-[240px] animate-pulse rounded-xl bg-base" /> : <Missing s={sec} what="Kursverlauf" />}</div>
      </div>
    );
  }
  const vals = data.flatMap(d => (showSma && d.s ? [d.p, d.s] : [d.p]));
  if (fan) vals.push(target.avg, target.low ?? target.avg, target.high ?? target.avg);
  if (range === "1T" && quote?.prevClose) vals.push(quote.prevClose);
  const lo = Math.min(...vals), hi = Math.max(...vals), pad = (hi - lo) * 0.08 || hi * 0.01;
  const min = lo - pad, max = hi + pad;
  const x = i => (i / (data.length - 1)) * histW;
  const y = v => TOP + (1 - (v - min) / (max - min)) * (H - TOP - BOT);
  const path = pts => pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join("");
  const line = path(data.map((d, i) => [x(i), y(d.p)]));
  const area = `${line}L${histW} ${H - BOT}L0 ${H - BOT}Z`;
  const smaLine = showSma ? path(data.map((d, i) => d.s && [x(i), y(d.s)]).filter(Boolean)) : "";
  const ticks = niceTicks(min, max, narrow ? 3 : 4);
  const xTicks = narrow ? [0, 0.5, 1] : [0, 0.33, 0.66, 1];
  const lastX = x(data.length - 1), lastY = y(data[data.length - 1].p);
  const h = hover != null ? data[hover] : null;
  const change = pct(data[data.length - 1].p, data[0].p);
  const onMove = e => {
    const r = e.currentTarget.getBoundingClientRect(), rel = (e.clientX - r.left) / histW;
    setHover(rel > 1.02 ? null : Math.round(Math.min(Math.max(rel, 0), 1) * (data.length - 1)));
  };
  const tickDec = (max - min) < 5 ? 2 : (max - min) < 50 ? 1 : 0;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
        <div className="min-h-[44px]">
          <div className="text-xs text-fg2">{h ? fmtHoverDate(h.t, range) : `Veränderung im Zeitraum ${range}`}</div>
          <div className="num mt-1 text-lg font-medium">{h ? fmtPrice(h.p, quote?.currency) : <Change value={change} className="text-lg" />}</div>
        </div>
        <RangeTabs range={range} setRange={setRange} />
      </div>
      <div ref={wrap} className="relative w-full select-none" style={{ height: H }}>
        {W > 0 && (
          <svg width={W} height={H} className="absolute inset-0 touch-none" onPointerMove={onMove} onPointerDown={onMove} onPointerLeave={() => setHover(null)}>
            <defs><linearGradient id="kw-area" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#7aa7ff" stopOpacity=".16" /><stop offset="100%" stopColor="#7aa7ff" stopOpacity="0" /></linearGradient></defs>
            {ticks.map(t => (
              <g key={t}>
                <line x1="0" x2={plotW} y1={y(t)} y2={y(t)} stroke="rgba(237,237,237,.06)" />
                <text x={W - 4} y={y(t) + 4} textAnchor="end" className="num fill-fg3 font-mono text-[11px]">{nf(t, tickDec)}</text>
              </g>
            ))}
            {xTicks.map(f => { const i = Math.round(f * (data.length - 1));
              return <text key={f} x={x(i)} y={H - 8} textAnchor={f === 0 ? "start" : f === 1 ? "end" : "middle"} className="fill-fg3 font-mono text-[11px]">{fmtAxisDate(data[i].t, range, narrow)}</text>; })}
            {range === "1T" && quote?.prevClose && <line x1="0" x2={histW} y1={y(quote.prevClose)} y2={y(quote.prevClose)} stroke="rgba(237,237,237,.22)" strokeDasharray="2 4" />}
            <path d={area} fill="url(#kw-area)" />
            {smaLine && <path d={smaLine} fill="none" stroke="#85858b" strokeWidth="1.25" strokeDasharray="4 4" />}
            <path d={line} fill="none" stroke="#7aa7ff" strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round" />
            {fan && (() => {
              const x2 = plotW - 6, ya = y(target.avg), has = target.low && target.high, yl = has && y(target.low), yh = has && y(target.high);
              return (
                <g>
                  <line x1={lastX} x2={lastX} y1={TOP} y2={H - BOT} stroke="rgba(237,237,237,.12)" />
                  <text x={lastX + 8} y={TOP + 10} className="fill-fg3 font-mono text-[11px]">12 Monate</text>
                  {has && <path d={`M${lastX} ${lastY}L${x2} ${yh}L${x2} ${yl}Z`} fill="rgba(237,237,237,.05)" />}
                  {has && <line x1={lastX} y1={lastY} x2={x2} y2={yh} stroke="rgba(237,237,237,.22)" strokeDasharray="3 4" />}
                  {has && <line x1={lastX} y1={lastY} x2={x2} y2={yl} stroke="rgba(237,237,237,.22)" strokeDasharray="3 4" />}
                  <line x1={lastX} y1={lastY} x2={x2} y2={ya} stroke="#7aa7ff" strokeWidth="1.5" strokeDasharray="5 4" />
                  <circle cx={x2} cy={ya} r="3.5" fill="#7aa7ff" />
                  {has && <circle cx={x2} cy={yh} r="2.5" fill="#85858b" />}
                  {has && <circle cx={x2} cy={yl} r="2.5" fill="#85858b" />}
                </g>
              );
            })()}
            <circle cx={lastX} cy={lastY} r="3.5" fill="#7aa7ff" stroke="#19191b" strokeWidth="2" />
            {h && (
              <g pointerEvents="none">
                <line x1={x(hover)} x2={x(hover)} y1={TOP} y2={H - BOT} stroke="rgba(237,237,237,.3)" />
                <circle cx={x(hover)} cy={y(h.p)} r="4" fill="#ededed" stroke="#19191b" strokeWidth="2" />
              </g>
            )}
          </svg>
        )}
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-x-5 gap-y-2">
        <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-fg2">
          <span className="flex items-center gap-2"><span className="h-0.5 w-4 rounded bg-accent" />Kurs</span>
          {smaLine && <span className="flex items-center gap-2"><span className="w-4 border-t border-dashed border-fg3" />{weekly ? "40-Wochen-Linie (≈ 200 Tage)" : "200-Tage-Linie"}</span>}
          {range === "1T" && quote?.prevClose && <span className="flex items-center gap-2"><span className="w-4 border-t border-dotted border-fg2" />Vortagesschluss</span>}
          {fan && <span className="flex items-center gap-2"><span className="w-4 border-t border-dashed border-accent" />Ø Kursziel{target.low ? ", Spanne Tief bis Hoch" : ""}</span>}
        </div>
        <SourceTag s={sec} />
      </div>
    </div>
  );
}
function RangeTabs({ range, setRange }) {
  return (
    <div role="tablist" className="flex rounded-[10px] border border-line bg-base p-0.5">
      {RANGES.map(r => (
        <button key={r} role="tab" aria-selected={range === r} onClick={() => setRange(r)}
          className={`num h-8 w-11 rounded-lg text-xs font-medium transition-colors ${range === r ? "bg-raised text-fg shadow-[inset_0_1px_0_rgba(255,255,255,.06)]" : "text-fg3 hover:text-fg"}`}>{r}</button>
      ))}
    </div>
  );
}

/* ---------------------------------------------------------------------
   BEWERTUNGS-SKALA
--------------------------------------------------------------------- */
function ValuationDial({ score }) {
  const R = 84, CX = 100, CY = 96;
  const pt = (s, r = R) => { const a = Math.PI * (1 - s / 100); return [CX + r * Math.cos(a), CY - r * Math.sin(a)]; };
  const arc = (a, b) => { const [x1, y1] = pt(a), [x2, y2] = pt(b); return `M${x1} ${y1}A${R} ${R} 0 0 1 ${x2} ${y2}`; };
  const active = valuationOf(score).tone, [mx, my] = pt(score), [nx, ny] = pt(score, R - 24);
  return (
    <svg viewBox="0 0 200 112" className="mx-auto block w-full max-w-[280px]" aria-hidden="true">
      {[[0, 37, "pos"], [39, 60, "warn"], [62, 100, "neg"]].map(([a, b, t]) => <path key={t} d={arc(a, b)} stroke={TONE_HEX[t]} strokeOpacity={t === active ? 1 : 0.22} strokeWidth="10" fill="none" strokeLinecap="round" />)}
      {Array.from({ length: 11 }, (_, i) => { const [a1, b1] = pt(i * 10, R - 14), [a2, b2] = pt(i * 10, R - 18); return <line key={i} x1={a1} y1={b1} x2={a2} y2={b2} stroke="rgba(237,237,237,.18)" />; })}
      <line x1={CX} y1={CY} x2={nx} y2={ny} stroke="#ededed" strokeWidth="2" strokeLinecap="round" />
      <circle cx={CX} cy={CY} r="5" fill="#ededed" />
      <circle cx={mx} cy={my} r="7" fill="#19191b" stroke="#ededed" strokeWidth="2.5" />
    </svg>
  );
}

/* ---------------------------------------------------------------------
   ABSCHNITTE
--------------------------------------------------------------------- */
function PhaseBadge({ phase }) {
  if (!phase) return null;
  const P = { bull: ["Bullenmarkt", "text-pos", TrendingUp], bear: ["Bärenmarkt", "text-neg", TrendingDown], neutral: ["Seitwärtsphase", "text-warn", Minus] }[phase.phase];
  const Ico = P[2];
  return (
    <span className="inline-flex items-center">
      <span className={`inline-flex h-8 items-center gap-2 rounded-lg border border-line bg-raised px-3 text-sm font-medium ${P[1]}`}><Ico size={16} strokeWidth={1.75} />{P[0]}</span>
      <Tip k="phase" />
    </span>
  );
}

function AssetHeader({ a, ai, watched, onToggleWatch }) {
  const { ref, quote, profile, phase } = a;
  const q = D(quote);
  const name = D(profile)?.name || q?.name || ref.name;
  const abs = q ? q.price - q.prevClose : null;
  return (
    <div className="enter flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-fg2">
          <span className="font-mono text-fg">{ref.symbol}</span><span>{TYPE_LABEL[ref.kind]}</span><span>{ref.exchange}</span>
          {D(profile)?.industry && <span>{D(profile).industry}</span>}
        </div>
        <div className="mt-2 flex items-center gap-2">
          <h1 className="truncate text-2xl font-medium tracking-[-0.01em] md:text-[28px] md:leading-9">{name}</h1>
          <button onClick={onToggleWatch} aria-pressed={watched} title={watched ? "Aus Beobachtungsliste entfernen" : "Zur Beobachtungsliste"}
            className={`grid size-8 shrink-0 place-items-center rounded-lg transition-colors hover:bg-raised ${watched ? "text-accent" : "text-fg3 hover:text-fg"}`}>
            <Star size={17} strokeWidth={1.5} fill={watched ? "currentColor" : "none"} />
          </button>
        </div>
        {q ? (
          <div className="mt-4 flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <span className="num text-4xl font-medium tracking-[-0.02em] md:text-5xl">{fmtPrice(q.price, q.currency)}</span>
            <span className="flex items-baseline gap-2">
              <Change value={q.changePct} className="text-base" />
              <span className="num text-sm text-fg2">{abs >= 0 ? "+" : "−"}{nf(Math.abs(abs), dec(q.price))} {sym(q.currency)} {ref.kind === "crypto" ? "in 24 Std." : "heute"}</span>
            </span>
          </div>
        ) : quote.status === "loading" ? <div className="mt-4 h-12 w-64 animate-pulse rounded-lg bg-card" /> : <div className="mt-4"><Missing s={quote} what="Kurs" /></div>}
        <div className="mt-3 flex items-center gap-3 text-xs text-fg2">
          <span className="inline-flex items-center gap-2"><span className={`size-1.5 rounded-full ${ref.kind === "crypto" ? "bg-pos" : "bg-fg3"}`} />{ref.kind === "crypto" ? "Handel rund um die Uhr" : q?.time ? `Kurs von ${new Date(q.time).toLocaleString("de-DE", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} Uhr` : "Börsenkurs"}</span>
          <SourceTag s={quote} />
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <PhaseBadge phase={phase} />
        <AiLink prompt={buildPrompt(flat(a))} ai={ai} primary />
      </div>
    </div>
  );
}
const flat = a => ({ ref: a.ref, quote: D(a.quote), profile: D(a.profile), analysts: D(a.analysts), target: D(a.target), fund: D(a.fund), etf: D(a.etf), news: D(a.news), phase: a.phase, valuation: a.valuation });

function KeyStats({ a }) {
  const { ref, phase } = a, q = D(a.quote), p = D(a.profile), e = D(a.etf), c = q?.crypto, cur = q?.currency;
  const hi = p?.high52 ?? q?.high52 ?? phase?.high, lo = p?.low52 ?? q?.low52 ?? phase?.low;
  const first = ref.kind === "etf"
    ? [["Fondsvolumen", e?.aum ? fmtBig(e.aum, cur) : "–", "aum"], ["Laufende Kosten", e?.ter != null ? `${nf(e.ter)} % p. a.` : "–", "ter"]]
    : ref.kind === "crypto"
      ? [["Marktwert", fmtBig(c?.marketCap, "USD"), "mcap", c?.rank ? `Rang ${c.rank}` : null], ["Handelsvolumen 24 h", fmtBig(c?.volume, "USD")]]
      : [["Marktwert", fmtBig(p?.marketCap, cur), "mcap"], ["KGV", p?.pe != null ? (p.pe > 0 ? nf(p.pe, 1) : "negativ") : "–", "kgv", p?.peg ? `PEG ${nf(p.peg, 1)}` : null]];
  const stats = [
    ...first,
    ["200-Tage-Linie", phase ? fmtPrice(phase.s200, cur) : "–", "sma200", phase ? `${fmtPct(phase.distance)} Abstand` : null],
    ["52-Wochen-Spanne", hi ? `${nf(lo, dec(lo))} – ${nf(hi, dec(hi))}` : "–", null, hi && q ? `${fmtPct(pct(q.price, hi))} zum Hoch` : null]
  ];
  return (
    <div className="enter grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line lg:grid-cols-4">
      {stats.map(([l, v, tip, sub]) => (
        <div key={l} className="bg-card px-5 py-4">
          <Label tip={tip}>{l}</Label>
          <div className="num mt-2 text-lg font-medium">{v}</div>
          <div className="num mt-0.5 min-h-4 text-xs text-fg3">{sub}</div>
        </div>
      ))}
    </div>
  );
}

function ValuationPanel({ a, ai }) {
  const v = a.valuation;
  const loading = [a.quote, a.profile, a.target, a.year].some(s => s.status === "loading");
  return (
    <Panel title="Günstig oder teuer" tip="rule" aside={<span className="text-xs text-fg3">Regelbasiert</span>}
      foot={<div className="flex flex-wrap items-center justify-between gap-3"><span className="text-xs text-fg2">Ausführlicher mit aktuellen Quellen</span><AiLink prompt={buildPrompt(flat(a))} ai={ai} small /></div>}>
      {!v ? (loading ? <div className="h-64 animate-pulse rounded-xl bg-base" /> : <Missing s={{ status: "error", error: { kind: "data" } }} what="Bewertung" />) : (
        <>
          <ValuationDial score={v.score} />
          <div className="mt-1 text-center">
            <div className={`text-2xl font-medium ${TONE_TEXT[valuationOf(v.score).tone]}`}>{valuationOf(v.score).text}</div>
            <div className="mt-1 text-xs text-fg2">{valuationOf(v.score).sub} · Wert {v.score} von 100 · Basis: {v.basis}</div>
          </div>
          {v.metrics.length > 0 && (
            <div className="mt-6 grid gap-px overflow-hidden rounded-xl border border-line bg-line" style={{ gridTemplateColumns: `repeat(${v.metrics.length}, minmax(0,1fr))` }}>
              {v.metrics.map(m => (
                <div key={m.label} className="bg-base px-3 py-3 text-center">
                  <div className="flex items-center justify-center text-xs text-fg2">{m.label}<Tip k={m.tip} /></div>
                  <div className="num mt-1 text-sm font-medium">{m.value}</div>
                </div>
              ))}
            </div>
          )}
          <ul className="mt-6 space-y-3">
            {v.reasons.map((r, i) => <li key={i} className="flex gap-3 text-sm leading-6 text-fg2"><span className="mt-2.5 size-1 shrink-0 rounded-full bg-fg3" />{r}</li>)}
          </ul>
        </>
      )}
    </Panel>
  );
}

function TargetPanel({ a, ai, onSettings }) {
  const q = D(a.quote), t = D(a.target);
  if (a.ref.kind !== "stock") {
    return (
      <Panel title="Kursziel in 12 Monaten" tip="target">
        <p className="text-sm leading-6 text-fg2">Für {a.ref.kind === "etf" ? "ETFs" : "Kryptowährungen"} veröffentlichen Analysten keine klassischen Kursziele. Prognosen von Banken und Research-Häusern findet die KI über eine aktuelle Recherche.</p>
        <div className="mt-5"><AiLink prompt={buildPrompt(flat(a)) + "\nNenne zusätzlich aktuelle 12-Monats-Prognosen von Banken oder Research-Häusern mit Quelle."} ai={ai} small>Prognosen recherchieren</AiLink></div>
      </Panel>
    );
  }
  if (!t || !q) return <Panel title="Kursziel in 12 Monaten" tip="target"><Missing s={a.target.status === "ok" ? a.quote : a.target} what="Kursziel" onSettings={onSettings} /></Panel>;
  const hasRange = t.low && t.high;
  const lo = Math.min(hasRange ? t.low : t.avg, q.price), hi = Math.max(hasRange ? t.high : t.avg, q.price);
  const pos = v => (hi === lo ? 50 : ((v - lo) / (hi - lo)) * 100);
  const pot = pct(t.avg, q.price);
  return (
    <Panel title="Kursziel in 12 Monaten" tip="target" foot={<SourceTag s={a.target} />}>
      <div className="flex items-end justify-between gap-4">
        <div>
          <div className="text-xs text-fg2">Durchschnitt der Analysten</div>
          <div className="num mt-1 text-3xl font-medium tracking-[-0.01em] text-accent">{fmtPrice(t.avg, q.currency)}</div>
        </div>
        <div className="text-right">
          <div className="text-xs text-fg2">{pot >= 0 ? "Potenzial" : "Rückgang"}</div>
          <Change value={pot} className="mt-1 text-lg" />
        </div>
      </div>
      <div className="relative mt-8 h-10">
        <div className="absolute inset-x-0 top-4 h-1.5 rounded-full bg-raised" />
        {hasRange && <div className="absolute top-4 h-1.5 rounded-full bg-fg3/50" style={{ left: `${pos(t.low)}%`, width: `${pos(t.high) - pos(t.low)}%` }} />}
        <div className="absolute top-[11px] size-3 -translate-x-1/2 rounded-full border-2 border-card bg-accent" style={{ left: `${pos(t.avg)}%` }} />
        <div className="absolute top-1.5 h-[26px] w-0.5 -translate-x-1/2 rounded-full bg-fg" style={{ left: `${pos(q.price)}%` }} />
        <div className="absolute -top-5 -translate-x-1/2 text-[11px] text-fg2" style={{ left: `clamp(16px, ${pos(q.price)}%, calc(100% - 16px))` }}>Heute</div>
      </div>
      {hasRange ? (
        <dl className="mt-4 grid grid-cols-3 gap-4 text-sm">
          {[["Tief", t.low], ["Ø", t.avg], ["Hoch", t.high]].map(([l, v], i) => (
            <div key={l} className={i === 1 ? "text-center" : i === 2 ? "text-right" : ""}>
              <dt className="text-xs text-fg2">{l}</dt><dd className="num mt-1 font-medium">{fmtPrice(v, q.currency)}</dd><dd className="num text-xs text-fg3">{fmtPct(pct(v, q.price), 0)}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="mt-4 text-xs leading-5 text-fg2">Niedrigstes und höchstes Kursziel gibt es nur in Bezahltarifen. Die KI kann die Spanne aktuell recherchieren.</p>
      )}
      <p className="mt-5 text-sm leading-6 text-fg2">
        {hasRange && t.low > q.price ? "Selbst das niedrigste Kursziel liegt über dem heutigen Kurs." : hasRange && t.high < q.price ? "Der heutige Kurs liegt bereits über dem höchsten Kursziel." : pot >= 0 ? `Bis zum Durchschnittsziel fehlen ${nf(pot, 0)} %.` : `Der Kurs liegt ${nf(-pot, 0)} % über dem Durchschnittsziel.`} Kursziele werden häufig angepasst und sind keine Garantie.
      </p>
    </Panel>
  );
}

function SentimentPanel({ a, onSettings }) {
  const an = D(a.analysts), n = D(a.news);
  const total = an ? an.buy + an.hold + an.sell : 0;
  const P = v => (total ? Math.round((v / total) * 100) : 0);
  const mood = n?.score == null ? null : n.score >= 60 ? ["Bullish", "text-pos"] : n.score <= 40 ? ["Bearish", "text-neg"] : ["Neutral", "text-warn"];
  return (
    <Panel title="Analysten und Stimmung" tip="sentiment">
      {a.ref.kind === "stock" && (an && total ? (
        <div>
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-xs text-fg2">Empfehlungen von {total} Analysten{an.period ? `, Stand ${new Date(an.period).toLocaleDateString("de-DE", { month: "short", year: "numeric" })}` : ""}</span>
            <span className="num text-sm font-medium text-pos">{P(an.buy)} % Kaufen</span>
          </div>
          <div className="mt-3 flex h-2 gap-0.5 overflow-hidden rounded-full">
            <div className="bg-pos" style={{ width: `${P(an.buy)}%` }} /><div className="bg-fg3/60" style={{ width: `${P(an.hold)}%` }} /><div className="bg-neg" style={{ width: `${P(an.sell)}%` }} />
          </div>
          <div className="num mt-3 grid grid-cols-3 text-xs text-fg2">
            <span><span className="mr-1.5 inline-block size-2 rounded-full bg-pos" />Kaufen {P(an.buy)} %</span>
            <span className="text-center"><span className="mr-1.5 inline-block size-2 rounded-full bg-fg3/60" />Halten {P(an.hold)} %</span>
            <span className="text-right"><span className="mr-1.5 inline-block size-2 rounded-full bg-neg" />Verkaufen {P(an.sell)} %</span>
          </div>
          <div className="mt-2 text-right"><SourceTag s={a.analysts} /></div>
        </div>
      ) : <Missing s={a.analysts} what="Analysten-Empfehlungen" onSettings={onSettings} />)}
      {a.ref.kind !== "stock" && <p className="rounded-xl border border-line bg-base px-4 py-3 text-xs leading-5 text-fg2">Für {a.ref.kind === "etf" ? "ETFs" : "Kryptowährungen"} gibt es keine klassischen Analysten-Empfehlungen. Hier zählt vor allem die Stimmung in den Nachrichten.</p>}

      <div className={`${a.ref.kind === "stock" ? "mt-6 border-t border-line pt-6" : "mt-6"}`}>
        {n ? (
          <>
            {mood && (
              <>
                <div className="flex items-baseline justify-between">
                  <span className="text-xs text-fg2">Stimmung in {n.count} Artikeln</span>
                  <span className={`text-sm font-medium ${mood[1]}`}>{mood[0]} <span className="num text-fg3">{n.score}</span></span>
                </div>
                <div className="relative mt-4 h-1.5 rounded-full bg-raised">
                  <div className="absolute inset-y-0 left-1/2 w-px bg-fg3/50" />
                  <div className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card bg-fg" style={{ left: `${n.score}%` }} />
                </div>
                <div className="mt-2 flex justify-between text-[11px] text-fg3"><span>Bearish</span><span>Bullish</span></div>
              </>
            )}
            <div className="mt-5 text-xs text-fg2">Aktuelle Schlagzeilen</div>
            <ul className="mt-2 divide-y divide-line">
              {n.items.slice(0, 5).map((it, i) => (
                <li key={i} className="py-2.5">
                  {it.url ? <a href={it.url} target="_blank" rel="noopener noreferrer" className="text-sm leading-6 text-fg transition-colors hover:text-accent">{it.title}</a> : <span className="text-sm leading-6 text-fg">{it.title}</span>}
                  <div className="mt-0.5 text-[11px] text-fg3">{it.source} · {ago(it.time)}</div>
                </li>
              ))}
            </ul>
            <div className="mt-2 text-right"><SourceTag s={a.news} /></div>
          </>
        ) : <Missing s={a.news} what="News und Stimmung" onSettings={onSettings} />}
      </div>
    </Panel>
  );
}

function QuarterMetric({ title, k, quarters, isEps, tip, cur }) {
  const q = quarters, cv = q[0]?.[k];
  if (cv == null) return null;
  const pv = q[1]?.[k], yv = q[4]?.[k];
  const val = v => (isEps ? `${nf(v)} ${sym(cur)}` : fmtBig(v, cur));
  const bars = [[q[4], yv], [q[1], pv], [q[0], cv]].filter(([x, v]) => x && v != null);
  const max = Math.max(...bars.map(([, v]) => Math.abs(v)));
  return (
    <div className="flex flex-col rounded-xl border border-line bg-base p-4">
      <Label tip={tip}>{title}</Label>
      <div className="num mt-2 text-2xl font-medium">{val(cv)}</div>
      <div className="mt-4 flex h-20 items-end gap-3">
        {bars.map(([x, v], i) => (
          <div key={x.date} className="flex flex-1 flex-col items-center gap-2">
            <div className={`w-full rounded ${i === bars.length - 1 ? "bg-accent" : "bg-raised"}`} style={{ height: `${Math.max((Math.abs(v) / max) * 56, 4)}px` }} />
            <span className="font-mono text-[11px] text-fg3">{qLabel(x.date)}</span>
          </div>
        ))}
      </div>
      <div className="mt-4 grid grid-cols-2 border-t border-line pt-3 text-sm">
        <div><div className="flex items-center text-xs text-fg2">zum Vorquartal<Tip k="qoq" /></div><Change value={pv ? pct(cv, pv) : null} className="mt-1" /></div>
        <div><div className="flex items-center text-xs text-fg2">zum Vorjahr<Tip k="yoy" /></div><Change value={yv ? pct(cv, yv) : null} className="mt-1" /></div>
      </div>
    </div>
  );
}
function FundamentalsStock({ a, ai, onSettings }) {
  const f = D(a.fund), cur = f?.currency || D(a.quote)?.currency;
  return (
    <Panel title="Quartalszahlen" aside={<SourceTag s={a.fund} />}>
      {f ? (
        <>
          <div className="text-xs text-fg2">Letztes gemeldetes Quartal: {qLabel(f.quarters[0].date)}, endet am {new Date(f.quarters[0].date).toLocaleDateString("de-DE")}</div>
          <div className="mt-4 grid gap-3 md:grid-cols-3">
            <QuarterMetric title="Umsatz" k="revenue" quarters={f.quarters} cur={cur} />
            <QuarterMetric title="Nettogewinn" k="netIncome" quarters={f.quarters} cur={cur} />
            <QuarterMetric title="Gewinn je Aktie" k="eps" quarters={f.quarters} cur={cur} isEps tip="eps" />
          </div>
          {f.epsOnly && <p className="mt-3 text-xs text-fg2">Umsatz und Nettogewinn kommen von Alpha Vantage. Mit einem Schlüssel dort erscheinen sie hier.</p>}
        </>
      ) : <Missing s={a.fund} what="Quartalszahlen" onSettings={onSettings} />}
      <div className="mt-4 grid gap-4 rounded-xl border border-line bg-base p-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
        <div>
          <Label tip="guidance">Prognose des Managements</Label>
          <p className="mt-1 text-sm leading-6 text-fg2">Ob die Prognose angehoben, bestätigt oder gesenkt wurde, liefert keine Gratis-Quelle als Zahl. Die KI recherchiert sie aus aktuellen Berichten.</p>
        </div>
        <AiLink prompt={buildPrompt(flat(a), "guidance")} ai={ai} small>Prognose recherchieren</AiLink>
      </div>
    </Panel>
  );
}
function FundamentalsEtf({ a, onSettings }) {
  const e = D(a.etf);
  if (!e || !e.top?.length) return <Panel title="Fondsdaten" aside={<SourceTag s={a.etf} />}><Missing s={a.etf.status === "ok" ? { status: "error", error: { kind: "data" } } : a.etf} what="Positionen und Sektoren" onSettings={onSettings} />{a.ref.mic && <p className="mt-3 text-xs leading-5 text-fg2">Für ETFs an europäischen Börsen liefern die Gratis-Quellen oft keine Positionen. US-gelistete ETFs auf denselben Index haben meist vollständige Daten.</p>}</Panel>;
  const max = Math.max(...e.top.map(t => t[1]));
  return (
    <Panel title="Fondsdaten" aside={<SourceTag s={a.etf} />}>
      <div className="grid gap-6 md:grid-cols-2">
        <div>
          <div className="mb-3 flex justify-between text-xs text-fg2"><span>Größte Positionen</span>{e.holdingsCount && <span className="num">{nf(e.holdingsCount, 0)} insgesamt</span>}</div>
          <ul className="space-y-3">
            {e.top.map(([n, w]) => (
              <li key={n} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1.5 text-sm">
                <span className="truncate">{n}</span><span className="num text-fg2">{nf(w, 1)} %</span>
                <span className="col-span-2 h-1 rounded-full bg-raised"><span className="block h-full rounded-full bg-fg3" style={{ width: `${(w / max) * 100}%` }} /></span>
              </li>
            ))}
          </ul>
        </div>
        {e.sectors?.length > 0 && (
          <div>
            <div className="mb-3 text-xs text-fg2">Sektoren</div>
            <ul className="divide-y divide-line">
              {e.sectors.map(([n, w], i) => (
                <li key={n} className="flex items-center justify-between py-2 text-sm">
                  <span className="flex items-center gap-2"><span className={`size-2 rounded-full ${i === 0 ? "bg-accent" : "bg-fg3"}`} />{n}</span>
                  <span className="num text-fg2">{nf(w, 1)} %</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Panel>
  );
}
function FundamentalsCrypto({ a }) {
  const c = D(a.quote)?.crypto;
  if (!c) return null;
  const share = c.maxSupply ? (c.supply / c.maxSupply) * 100 : null;
  return (
    <Panel title="Angebot und Rekord" aside={<SourceTag s={a.quote} />}>
      <div className="grid gap-6 md:grid-cols-2">
        <div>
          <div className="flex items-baseline justify-between text-xs text-fg2"><span>Im Umlauf</span>{c.maxSupply && <span className="num">max. {fmtBig(c.maxSupply)} {a.ref.symbol}</span>}</div>
          <div className="num mt-2 text-2xl font-medium">{fmtBig(c.supply)} <span className="text-base text-fg2">{a.ref.symbol}</span></div>
          {share != null && <><div className="mt-4 h-1.5 rounded-full bg-raised"><div className="h-full rounded-full bg-accent" style={{ width: `${share}%` }} /></div><div className="num mt-2 text-xs text-fg3">{nf(share, 1)} % des Höchstangebots</div></>}
        </div>
        <ul className="divide-y divide-line">
          {[["Allzeithoch", fmtPrice(c.ath, "USD")], ["Abstand zum Hoch", fmtPct(c.athChange)], ["Hoch erreicht am", c.athDate ? new Date(c.athDate).toLocaleDateString("de-DE") : "–"], ["Veränderung 7 Tage", fmtPct(c.change7d)], ["Veränderung 1 Jahr", fmtPct(c.change1y)]].filter(([, v]) => v !== "–").map(([k, v]) => (
            <li key={k} className="flex justify-between py-2.5 text-sm"><span className="text-fg2">{k}</span><span className="num font-medium">{v}</span></li>
          ))}
        </ul>
      </div>
    </Panel>
  );
}

/* ---------------------------------------------------------------------
   ANALYSE-ANSICHT
--------------------------------------------------------------------- */
/* ---------------------------------------------------------------------
   KI-ANTWORT DIREKT IN DER APP (Gemini)
--------------------------------------------------------------------- */
/* Kleines, sicheres Markdown: Überschriften, Listen, Fett, Tabellen – als React-Elemente */
function inlineMd(t) {
  return t.split(/(\*\*[^*]+\*\*)/g).map((x, i) => x.startsWith("**") && x.endsWith("**") ? <strong key={i} className="font-medium text-fg">{x.slice(2, -2)}</strong> : x.replace(/\*([^*]+)\*/g, "$1"));
}
function Md({ text }) {
  const lines = text.replace(/\r/g, "").split("\n"), out = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i].trimEnd();
    if (!l.trim()) continue;
    if (/^\s*\|/.test(l)) {
      const rows = [];
      while (i < lines.length && /^\s*\|/.test(lines[i])) { rows.push(lines[i]); i++; }
      i--;
      const cells = rows.filter(r => !/^\s*\|[\s:|-]+\|\s*$/.test(r)).map(r => r.trim().replace(/^\||\|$/g, "").split("|").map(c => c.trim()));
      out.push(<div key={i} className="my-3 overflow-x-auto"><table className="w-full text-left text-sm"><tbody>{cells.map((c, ri) => <tr key={ri} className={ri === 0 ? "border-b border-line-strong text-xs text-fg2" : "border-b border-line"}>{c.map((v, ci) => <td key={ci} className="px-2 py-1.5 align-top">{inlineMd(v)}</td>)}</tr>)}</tbody></table></div>);
      continue;
    }
    const h = l.match(/^#{1,6}\s+(.*)/);
    if (h || /^\*\*[^*]+\*\*:?$/.test(l.trim())) { out.push(<h4 key={i} className="mt-4 mb-1 text-sm font-medium text-fg first:mt-0">{(h ? h[1] : l.trim()).replace(/\*\*/g, "").replace(/:$/, "")}</h4>); continue; }
    const li = l.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)/);
    if (li) { out.push(<div key={i} className="flex gap-2.5 text-sm leading-6 text-fg2"><span className="mt-2.5 size-1 shrink-0 rounded-full bg-fg3" /><span>{inlineMd(li[1])}</span></div>); continue; }
    out.push(<p key={i} className="text-sm leading-6 text-fg2">{inlineMd(l)}</p>);
  }
  return <div className="space-y-1.5">{out}</div>;
}
function useInsight(prompt, cacheKey) {
  const key = `kwai:${cacheKey}:${new Date().toLocaleDateString("de-DE")}`;
  const [st, setSt] = useState(() => { const c = store.get(key, null); return c ? { status: "ok", ...c } : { status: "idle" }; });
  useEffect(() => { const c = store.get(key, null); setSt(c ? { status: "ok", ...c } : { status: "idle" }); }, [key]);
  const run = async () => {
    setSt({ status: "loading" });
    try { const r = await live.askGemini(prompt); store.set(key, r); setSt({ status: "ok", ...r }); }
    catch (e) { setSt({ status: "error", error: e }); }
  };
  return [st, run];
}
function InsightBody({ st, run, onSettings, emptyText }) {
  const hasKey = !!live.getKeys().gemini;
  if (!hasKey) return (
    <div className="text-sm leading-6 text-fg2">
      <p>{emptyText} Dafür brauchst du einen kostenlosen Schlüssel von Google Gemini.</p>
      <KeyLinks ids={["gemini"]} className="mt-2" />
      {onSettings && <button onClick={onSettings} className="mt-3 inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-raised px-3 text-xs text-fg transition-colors hover:bg-[#2a2a2d]"><KeyRound size={14} strokeWidth={1.5} />Schlüssel eintragen</button>}
    </div>
  );
  if (st.status === "idle") return <button onClick={run} className="inline-flex h-10 items-center gap-2 rounded-[10px] bg-fg px-4 text-sm font-medium text-page shadow-[inset_0_1px_0_rgba(255,255,255,.4)]"><Sparkles size={15} strokeWidth={1.5} />Einschätzung von Gemini holen</button>;
  if (st.status === "loading") return <div className="flex items-center gap-3 text-sm text-fg2"><RefreshCw size={15} strokeWidth={1.5} className="animate-spin" />Gemini wertet die Daten aus …</div>;
  if (st.status === "error") return (
    <div className="text-sm leading-6 text-fg2">
      <div className="flex items-center gap-2 text-fg"><AlertTriangle size={15} strokeWidth={1.5} className="text-fg3" />{st.error.kind === "limit" ? "Gemini-Limit erreicht" : st.error.kind === "key" ? "Gemini-Schlüssel ungültig" : "Gemini hat nicht geantwortet"}</div>
      <p className="mt-1 font-mono text-[11px] text-fg3">{st.error.message}</p>
      <button onClick={run} className="mt-3 inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-raised px-3 text-xs">Nochmal versuchen</button>
    </div>
  );
  return (
    <div>
      <Md text={st.text} />
      {st.sources?.length > 0 && (
        <div className="mt-4 border-t border-line pt-3">
          <div className="mb-1.5 text-xs text-fg2">Quellen</div>
          <ul className="space-y-1">{st.sources.slice(0, 5).map((x, i) => <li key={i} className="truncate text-xs"><a href={x.url} target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">{x.title}</a></li>)}</ul>
        </div>
      )}
      <div className="mt-3 flex items-center justify-between gap-3 text-[11px] text-fg3">
        <span className="font-mono">Gemini · {ago(st.at)}{st.search ? " · mit Websuche" : ""}</span>
        <button onClick={run} className="inline-flex items-center gap-1 hover:text-fg"><RefreshCw size={12} strokeWidth={1.5} />neu erstellen</button>
      </div>
    </div>
  );
}
function InsightPanel({ a, ai, onSettings }) {
  const [st, run] = useInsight(buildPrompt(flat(a), "short"), refId(a.ref));
  return (
    <Panel title="KI-Einschätzung" aside={<AiLink prompt={buildPrompt(flat(a))} ai={ai} small>{`Ausführlich mit ${(AI[ai] || AI.claude).name}`}</AiLink>}>
      <InsightBody st={st} run={run} onSettings={onSettings} emptyText="Hier kann Gemini die Zahlen dieser Seite direkt in der App einschätzen." />
    </Panel>
  );
}

/* ---------------------------------------------------------------------
   BEGRÜSSUNG & ZITAT DES TAGES
--------------------------------------------------------------------- */
const QUOTES = [
  ["Sei ängstlich, wenn andere gierig sind, und gierig, wenn andere ängstlich sind.", "Warren Buffett", "Aktien"],
  ["Preis ist, was du zahlst. Wert ist, was du bekommst.", "Warren Buffett", "Aktien"],
  ["Die Börse transferiert Geld von den Ungeduldigen zu den Geduldigen.", "Warren Buffett", "Aktien"],
  ["Regel Nr. 1: Verliere nie Geld. Regel Nr. 2: Vergiss nie Regel Nr. 1.", "Warren Buffett", "Aktien"],
  ["Das große Geld liegt nicht im Kaufen oder Verkaufen, sondern im Warten.", "Charlie Munger", "Aktien"],
  ["An der Börse ist alles möglich, auch das Gegenteil.", "André Kostolany", "Börse"],
  ["Erst die Schmerzen, dann das Vergnügen.", "André Kostolany", "Börse"],
  ["Kurzfristig ist der Markt eine Abstimmungsmaschine, langfristig eine Waage.", "Benjamin Graham", "Aktien"],
  ["Wisse, was du besitzt, und wisse, warum du es besitzt.", "Peter Lynch", "Aktien"],
  ["Bullenmärkte werden im Pessimismus geboren und sterben in der Euphorie.", "John Templeton", "Börse"],
  ["Suche nicht die Nadel im Heuhaufen. Kauf einfach den Heuhaufen.", "John C. Bogle", "ETF"],
  ["Investieren sollte so spannend sein, wie Farbe beim Trocknen zuzusehen.", "Paul Samuelson", "ETF"],
  ["Wenn du es nicht verstehst, habe ich keine Zeit, dich zu überzeugen.", "Satoshi Nakamoto", "Bitcoin"],
  ["Running bitcoin.", "Hal Finney, Januar 2009", "Bitcoin"],
  ["Not your keys, not your coins.", "Krypto-Weisheit", "Krypto"],
  ["HODL: halten statt hektisch handeln.", "Krypto-Szene", "Krypto"],
  ["Bitcoin ist das Internet des Geldes.", "Andreas Antonopoulos", "Bitcoin"],
  ["Kaufe bei Kanonendonner, verkaufe bei Violinen.", "Börsenweisheit", "Börse"],
  ["The trend is your friend.", "Börsenweisheit", "Börse"],
  ["Hin und Her macht Taschen leer.", "Börsenweisheit", "Börse"],
  ["Die Hausse nährt die Hausse.", "Börsenweisheit", "Börse"]
];
const dayIndex = () => { const d = new Date(); return Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 864e5); };
const greetingWord = () => { const h = new Date().getHours(); return h < 5 ? "Gute Nacht" : h < 11 ? "Guten Morgen" : h < 17 ? "Guten Tag" : h < 22 ? "Guten Abend" : "Gute Nacht"; };
function NameInput({ name, onName, autoFocus, compact }) {
  const [v, setV] = useState(name || "");
  const save = e => { e?.preventDefault?.(); onName(v.trim()); };
  return (
    <form onSubmit={save} className="flex gap-2">
      <input value={v} onChange={e => setV(e.target.value)} autoFocus={autoFocus} maxLength={30} placeholder="Dein Vorname" aria-label="Dein Vorname"
        className={`min-w-0 flex-1 rounded-[10px] border border-line bg-base px-3 text-sm outline-none focus:border-line-strong ${compact ? "h-9" : "h-10"}`} />
      <button type="submit" disabled={!v.trim() || v.trim() === name} className={`shrink-0 rounded-[10px] border border-line bg-raised px-4 text-sm transition-colors hover:bg-[#2a2a2d] disabled:opacity-40 ${compact ? "h-9" : "h-10"}`}>Speichern</button>
    </form>
  );
}
function Greeting({ name, onName }) {
  const [qi, setQi] = useState(() => dayIndex() % QUOTES.length);
  const [ask, setAsk] = useState(false);
  const [q, who, tag] = QUOTES[qi];
  return (
    <div className="enter flex flex-col gap-3 border-b border-line pb-4 md:flex-row md:items-center md:justify-between md:gap-8">
      <div className="shrink-0">
        {name && !ask ? (
          <h2 className="text-lg font-medium">{greetingWord()}, {name} <button onClick={() => setAsk(true)} className="ml-1 align-middle text-xs font-normal text-fg3 hover:text-fg">ändern</button></h2>
        ) : (
          <div className="w-72 max-w-full">
            <div className="mb-1.5 text-sm text-fg">{greetingWord()}. Wie heißt du?</div>
            <NameInput name={name} compact autoFocus={ask} onName={n => { onName(n); setAsk(false); }} />
          </div>
        )}
      </div>
      <figure className="flex min-w-0 items-start gap-3 md:max-w-[640px] md:justify-end">
        <div className="min-w-0 md:text-right">
          <blockquote className="text-sm leading-6 text-fg2">„{q}“</blockquote>
          <figcaption className="mt-0.5 text-xs text-fg3">{who} · <span className="text-fg3">{tag}</span></figcaption>
        </div>
        <button onClick={() => setQi(i => (i + 1) % QUOTES.length)} title="Anderes Zitat" aria-label="Anderes Zitat" className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg text-fg3 transition-colors hover:bg-card hover:text-fg"><RefreshCw size={15} strokeWidth={1.5} /></button>
      </figure>
    </div>
  );
}

function AnalysisView({ ref_, settings, watched, onToggleWatch, onSettings, name, onName }) {
  const [nonce, setNonce] = useState(0);
  const s = useAnalysis(ref_, nonce);
  const yr = D(s.year), weekly = s.year?.weekly;
  const phase = useMemo(() => marketPhase(yr, weekly), [yr, weekly]);
  const a = { ref: ref_, ...s, phase };
  a.valuation = evaluate({ ref: ref_, quote: D(s.quote), profile: D(s.profile), target: D(s.target), phase });
  const ai = settings.ai;
  return (
    <div className="space-y-4 md:space-y-6">
      {settings.greeting !== false && <Greeting name={name} onName={onName} />}
      {!live.hasAnyKey() && <NoKeysBanner onSettings={onSettings} crypto={ref_.kind === "crypto"} />}
      <AssetHeader a={a} ai={ai} watched={watched} onToggleWatch={onToggleWatch} />
      <KeyStats a={a} />
      <div className="enter grid gap-4 md:gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Panel title="Kursverlauf">
          <PriceChart ref_={ref_} quote={D(s.quote)} yearSec={s.year} target={D(s.target)} showSma={settings.showSma} showTargets={settings.showTargets} />
        </Panel>
        <TargetPanel a={a} ai={ai} onSettings={onSettings} />
      </div>
      <div className="grid gap-4 md:gap-6 lg:grid-cols-2">
        <ValuationPanel a={a} ai={ai} />
        <SentimentPanel a={a} onSettings={onSettings} />
      </div>
      <InsightPanel a={a} ai={ai} onSettings={onSettings} />
      {ref_.kind === "stock" && <FundamentalsStock a={a} ai={ai} onSettings={onSettings} />}
      {ref_.kind === "etf" && <FundamentalsEtf a={a} onSettings={onSettings} />}
      {ref_.kind === "crypto" && <FundamentalsCrypto a={a} />}
      <div className="flex flex-col items-center gap-3 pt-2 pb-4 text-center">
        <button onClick={() => { live.clearCache(); setNonce(n => n + 1); }} className="inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs text-fg2 transition-colors hover:bg-card hover:text-fg"><RefreshCw size={14} strokeWidth={1.5} />Alle Daten neu laden</button>
        <p className="max-w-2xl text-xs leading-5 text-fg3">Keine Anlageberatung. Die Einschätzungen sind vereinfachte, regelbasierte Auswertungen öffentlicher Daten und ersetzen keine eigene Prüfung. Kurse können verzögert sein.</p>
      </div>
    </div>
  );
}
function NoKeysBanner({ onSettings, crypto }) {
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-line bg-card px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="text-sm leading-6">
        <span className="font-medium">Noch keine Schlüssel eingetragen.</span> <span className="text-fg2">{crypto ? "Kryptowährungen laufen schon ohne Schlüssel. " : ""}Für Aktien und ETFs trage in den Einstellungen deine kostenlosen Schlüssel ein. Hier bekommst du sie:</span>
        <KeyLinks ids={["finnhub", "twelvedata", "alphavantage", "coingecko"]} className="mt-2 sm:columns-2" />
      </div>
      <button onClick={onSettings} className="inline-flex h-9 shrink-0 items-center gap-2 rounded-[10px] bg-fg px-4 text-sm font-medium text-page shadow-[inset_0_1px_0_rgba(255,255,255,.4)]"><KeyRound size={15} strokeWidth={1.5} />Schlüssel eintragen</button>
    </div>
  );
}

/* ---------------------------------------------------------------------
   SUCHE & BEOBACHTUNGSLISTE
--------------------------------------------------------------------- */
function SearchBox({ onSelect }) {
  const [q, setQ] = useState(""), [open, setOpen] = useState(false), [res, setRes] = useState([]), [busy, setBusy] = useState(false), [hi, setHi] = useState(0);
  const inputRef = useRef(null);
  useEffect(() => {
    if (!q.trim()) { setRes([]); return; }
    setBusy(true);
    const t = setTimeout(() => live.search(q).then(r => { setRes(r); setHi(0); setBusy(false); }), 300);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => {
    const k = e => { if (e.key === "/" && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); inputRef.current?.focus(); } };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, []);
  const pick = r => { onSelect(r); setQ(""); setOpen(false); inputRef.current?.blur(); };
  const onKey = e => {
    if (e.key === "ArrowDown") { e.preventDefault(); setHi(h => Math.min(h + 1, res.length - 1)); }
    if (e.key === "ArrowUp") { e.preventDefault(); setHi(h => Math.max(h - 1, 0)); }
    if (e.key === "Enter" && res[hi]) pick(res[hi]);
    if (e.key === "Escape") { setOpen(false); inputRef.current?.blur(); }
  };
  return (
    <div className="relative">
      <div className="flex h-10 items-center gap-2 rounded-[10px] border border-line bg-base px-3 transition-colors focus-within:border-line-strong">
        <Search {...ICON} className="text-fg3" />
        <input ref={inputRef} value={q} onChange={e => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)} onKeyDown={onKey}
          placeholder="Name, Kürzel oder ISIN" aria-label="Aktie, ETF oder Kryptowährung suchen" className="min-w-0 flex-1 bg-transparent text-sm text-fg outline-none placeholder:text-fg3" />
        {q ? <button aria-label="Suche leeren" onClick={() => setQ("")} className="text-fg3 hover:text-fg"><X size={14} strokeWidth={1.5} /></button>
           : <kbd className="hidden rounded border border-line-strong px-1.5 font-mono text-[11px] leading-5 text-fg3 md:block">/</kbd>}
      </div>
      {open && q.trim() && (
        <div className="pop absolute inset-x-0 top-12 z-40 max-h-96 overflow-y-auto rounded-xl border border-line-strong bg-raised p-1 shadow-[0_16px_40px_rgba(0,0,0,.5)] md:w-[360px]">
          {busy && !res.length ? <p className="px-3 py-3 text-xs text-fg3">Suche …</p> : res.length ? res.map((r, i) => (
            <button key={refId(r)} onMouseDown={() => pick(r)} onMouseEnter={() => setHi(i)} className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors ${i === hi ? "bg-card" : ""}`}>
              <span className="w-14 shrink-0 truncate font-mono text-xs text-fg2">{r.symbol}</span>
              <span className="min-w-0 flex-1"><span className="block truncate text-sm">{r.name}</span><span className="block text-[11px] text-fg3">{TYPE_LABEL[r.kind]} · {r.exchange}{r.currency ? ` · ${r.currency}` : ""}</span></span>
            </button>
          )) : <p className="px-3 py-3 text-xs leading-5 text-fg2">Keine Treffer. Versuche das Börsenkürzel, zum Beispiel SAP oder MSFT.</p>}
        </div>
      )}
    </div>
  );
}
function useWatchQuote(r) {
  const [q, setQ] = useState(null);
  useEffect(() => { let alive = true; src(r).loadQuote(r).then(x => alive && setQ(x.data), () => {}); return () => { alive = false; }; }, [refId(r)]); // eslint-disable-line
  return q;
}
function WatchRow({ r, on, onSelect, compact }) {
  const q = useWatchQuote(r);
  const ch = q?.changePct;
  if (compact) return (
    <button onClick={() => onSelect(r)} className={`flex h-12 shrink-0 flex-col justify-center rounded-[10px] border px-3 text-left transition-colors ${on ? "border-line-strong bg-raised" : "border-line bg-card"}`}>
      <span className="font-mono text-xs text-fg">{r.symbol}</span>
      <span className={`num text-[11px] ${ch == null ? "text-fg3" : ch >= 0 ? "text-pos" : "text-neg"}`}>{ch == null ? "–" : fmtPct(ch)}</span>
    </button>
  );
  return (
    <button onClick={() => onSelect(r)} aria-current={on} className={`grid h-12 w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 rounded-lg px-3 text-left transition-colors ${on ? "bg-raised shadow-[inset_0_1px_0_rgba(255,255,255,.05)]" : "hover:bg-card"}`}>
      <span className="min-w-0"><span className="block truncate text-sm text-fg">{r.name}</span><span className="block font-mono text-[11px] text-fg3">{r.symbol}</span></span>
      <span className="text-right">
        <span className="num block text-sm text-fg">{q ? fmtPrice(q.price, q.currency) : "–"}</span>
        <span className={`num block text-[11px] ${ch == null ? "text-fg3" : ch >= 0 ? "text-pos" : "text-neg"}`}>{ch == null ? " " : fmtPct(ch)}</span>
      </span>
    </button>
  );
}
function Watchlist({ list, current, onSelect, compact }) {
  if (compact) return <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">{list.map(r => <WatchRow key={refId(r)} r={r} compact on={current && refId(r) === refId(current)} onSelect={onSelect} />)}</div>;
  return <ul className="space-y-0.5">{list.map(r => <li key={refId(r)}><WatchRow r={r} on={current && refId(r) === refId(current)} onSelect={onSelect} /></li>)}</ul>;
}

/* ---------------------------------------------------------------------
   EINSTELLUNGEN
--------------------------------------------------------------------- */
function Switch({ on, onChange, label, desc }) {
  return (
    <button role="switch" aria-checked={on} onClick={() => onChange(!on)} className="flex w-full items-center gap-4 py-4 text-left short:py-2.5">
      <span className="flex-1"><span className="block text-sm text-fg">{label}</span><span className="mt-0.5 block text-xs leading-5 text-fg2 short:hidden">{desc}</span></span>
      <span className={`flex h-6 w-10 shrink-0 items-center rounded-full p-0.5 transition-colors ${on ? "bg-accent" : "bg-raised"}`}><span className={`size-5 rounded-full bg-fg shadow transition-transform duration-200 ${on ? "translate-x-4" : ""}`} /></span>
    </button>
  );
}
function KeyRow({ id, value, onChange }) {
  const p = PROVIDERS[id];
  const [show, setShow] = useState(false), [test, setTest] = useState(null);
  const run = async () => { setTest({ busy: true }); setTest(await live.testKey(id, value.trim())); };
  return (
    <div className="py-3.5 short:py-2">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={`k-${id}`} className="text-sm text-fg">{p.name} <span className="text-xs text-fg2 short:hidden">· {p.hint}</span></label>
        <a href={p.url} target="_blank" rel="noopener noreferrer" className="inline-flex shrink-0 items-center gap-1 font-mono text-[11px] text-accent hover:underline">{shortUrl(p.url)}<ExternalLink size={11} strokeWidth={1.5} /></a>
      </div>
      <div className="mt-2 flex gap-2">
        <div className="flex h-10 flex-1 items-center rounded-[10px] border border-line bg-base pr-1 pl-3 focus-within:border-line-strong">
          <input id={`k-${id}`} type={show ? "text" : "password"} autoComplete="off" spellCheck="false" value={value} onChange={e => { onChange(e.target.value); setTest(null); }}
            placeholder={id === "coingecko" ? "optional" : "API-Schlüssel einfügen"} className="min-w-0 flex-1 bg-transparent font-mono text-sm outline-none placeholder:font-sans placeholder:text-fg3" />
          <button onClick={() => setShow(s => !s)} aria-label={show ? "Schlüssel verbergen" : "Schlüssel anzeigen"} className="grid size-8 place-items-center rounded-lg text-fg3 hover:text-fg">{show ? <EyeOff size={15} strokeWidth={1.5} /> : <Eye size={15} strokeWidth={1.5} />}</button>
        </div>
        <button onClick={run} disabled={!value.trim() && id !== "coingecko"} className="h-10 shrink-0 rounded-[10px] border border-line bg-raised px-3 text-sm transition-colors hover:bg-[#2a2a2d] disabled:opacity-40">Testen</button>
      </div>
      {test && <div className={`mt-2 text-xs ${test.busy ? "text-fg3" : test.ok ? "text-pos" : "text-neg"}`}>{test.busy ? "Prüfe …" : test.msg}</div>}
    </div>
  );
}
function SettingsView({ settings, setSettings, onIntro, onKeysSaved, name, onName, onPrivacy }) {
  const [keys, setKeysState] = useState(live.getKeys);
  const [saved, setSaved] = useState(false);
  const set = k => v => setSettings(s => ({ ...s, [k]: v }));
  const save = () => { const k = Object.fromEntries(Object.entries(keys).map(([a, b]) => [a, b.trim()])); live.setKeys(k); live.clearCache(); setSaved(true); setTimeout(() => setSaved(false), 2000); onKeysSaved(); };
  return (
    <div className="enter mx-auto max-w-6xl space-y-5 short:space-y-4">
      <h1 className="text-2xl font-medium">Einstellungen</h1>
      <div className="grid items-start gap-5 short:gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
      <Panel title="Datenquellen" aside={<span className="text-xs text-fg3">nur auf diesem Rechner gespeichert</span>}>
        <p className="text-sm leading-6 text-fg2 short:hidden">Vier kostenlose Datendienste und optional Gemini für die KI-Einschätzung. Jeder Schlüssel ist in zwei Minuten erstellt.</p>
        <div className="mt-1 divide-y divide-line">
          {Object.keys(PROVIDERS).map(id => <KeyRow key={id} id={id} value={keys[id] || ""} onChange={v => setKeysState(k => ({ ...k, [id]: v }))} />)}
        </div>
        <div className="mt-3 flex items-center gap-4">
          <button onClick={save} className="h-10 shrink-0 rounded-[10px] bg-fg px-5 text-sm font-medium text-page shadow-[inset_0_1px_0_rgba(255,255,255,.4)]">Speichern</button>
          {saved ? <span className="flex items-center gap-1.5 text-sm text-pos"><Check size={15} strokeWidth={1.75} />Gespeichert</span>
            : <span className="text-xs leading-5 text-fg3">Die Schlüssel gehen nur direkt an den jeweiligen Dienst. Die Gratis-Tarife sind für private Nutzung.</span>}
        </div>
      </Panel>
      <div className="space-y-5 short:space-y-4">
      <Panel title="KI-Auswertung">
        <p className="text-sm leading-6 text-fg2 short:hidden">Für die Knöpfe „Auswerten“ und „Recherchieren“. Gemini und Copilot bekommen den Auftrag per Zwischenablage.</p>
        <div className="mt-3 grid grid-cols-3 gap-2 short:mt-0">
          {Object.entries(AI).map(([id, c]) => (
            <button key={id} onClick={() => set("ai")(id)} aria-pressed={settings.ai === id}
              className={`flex h-10 items-center justify-center gap-1.5 rounded-[10px] border text-sm transition-colors ${settings.ai === id ? "border-accent/50 bg-accent/10 text-fg" : "border-line text-fg2 hover:text-fg"}`}>
              {settings.ai === id && <Check size={15} strokeWidth={1.75} className="text-accent" />}{c.name}
            </button>
          ))}
        </div>
      </Panel>
      <Panel title="Darstellung">
        <div className="mb-3 flex items-center gap-3"><span className="w-20 shrink-0 text-sm text-fg">Dein Name</span><div className="flex-1"><NameInput name={name} onName={onName} compact /></div></div>
        <div className="-mb-4 divide-y divide-line border-t border-line short:-mb-3">
          <Switch on={settings.greeting !== false} onChange={set("greeting")} label="Begrüßung und Zitat des Tages" desc="Oben in der Analyse, mit Zitaten aus Börse, Aktien und Krypto" />
          <Switch on={settings.showTips} onChange={set("showTips")} label="Erklärungen zu Fachbegriffen" desc="Info-Symbol neben Begriffen wie KGV oder TER" />
          <Switch on={settings.showSma} onChange={set("showSma")} label="200-Tage-Linie im Chart" desc="Gestrichelte Trendlinie in den Zeiträumen 1J und 5J" />
          <Switch on={settings.showTargets} onChange={set("showTargets")} label="Kursziel im Chart" desc="Durchschnittliches Kursziel für die nächsten 12 Monate im Zeitraum 1J" />
        </div>
      </Panel>
      <Panel title={`Über die App · Version ${APP_VERSION}`} aside={<button onClick={onPrivacy} className="text-xs text-accent hover:underline">Datenschutz</button>}>
        <div className="-mt-1 grid gap-2 sm:grid-cols-2">
          <button onClick={onIntro} className="h-10 rounded-[10px] border border-line bg-raised text-sm font-medium transition-colors hover:bg-[#2a2a2d]">Neuigkeiten anzeigen</button>
          {window.kursWerk && <button onClick={() => window.kursWerk.checkUpdate(true)} className="inline-flex h-10 items-center justify-center gap-2 rounded-[10px] border border-line text-sm text-fg2 transition-colors hover:text-fg sm:col-span-2"><RefreshCw size={15} strokeWidth={1.5} />Nach Updates suchen</button>}
          <button onClick={() => { live.clearCache(); onKeysSaved(); }} className="inline-flex h-10 items-center justify-center gap-2 rounded-[10px] border border-line text-sm text-fg2 transition-colors hover:text-fg"><Trash2 size={15} strokeWidth={1.5} />Zwischenspeicher leeren</button>
        </div>
      </Panel>
      </div>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------------
   FEEDBACK & START-INFO
--------------------------------------------------------------------- */
/* ---------------------------------------------------------------------
   INFO-INHALTE: Neuigkeiten aller Versionen, Einstellungstipps
--------------------------------------------------------------------- */
const CHANGELOG = [
  { v: "2.0", date: "18.12.2026", items: ["Neue Seite „Unterstützen“ mit frechem Zwinker-Smiley", "Freiwillige Spende über PayPal: Kaffee, Pizza, Turbo oder eigener Betrag", "KursWerk weiterempfehlen per E-Mail"] },
  { v: "1.9", date: "18.12.2026", items: ["Feedback schickt auf Wunsch die wichtigsten Daten mit: System, Bildschirm, Einstellungen, Datenquellen und die letzten Fehler", "Fehlerprotokoll im Hintergrund, ohne Schlüssel oder persönliche Daten", "Bildschirmfoto der letzten Ansicht zum Einfügen in die E-Mail", "Neue Datenschutz-Info unter Infos, mit Knopf zum Löschen aller lokalen Daten"] },
  { v: "1.8", date: "18.12.2026", items: ["KI-Einschätzung direkt in der Analyse, mit kostenlosem Gemini-Schlüssel und Websuche", "Anlageplaner: Vorschlag auch direkt in der App über Gemini", "Mehr KIs zur Auswahl: Claude, ChatGPT, Gemini, Copilot und Perplexity", "Antworten werden pro Tag gespeichert und lassen sich neu erstellen"] },
  { v: "1.7", date: "18.12.2026", items: ["Neuer Anlageplaner: Betrag, Dauer, Risiko und Interessen eingeben", "Aktuelle Daten der Beobachtungsliste fließen automatisch in den Auftrag ein", "Claude oder ChatGPT erstellt daraus einen konkreten Aufteilungsvorschlag in Euro"] },
  { v: "1.6", date: "18.12.2026", items: ["Persönliche Begrüßung mit deinem Namen, passend zur Tageszeit", "Zitat des Tages aus Börse, Aktien, ETF, Bitcoin und Krypto, mit Knopf für ein anderes Zitat", "Name beim ersten Start oder jederzeit in den Einstellungen eintragen", "Begrüßung in den Einstellungen abschaltbar"] },
  { v: "1.5", date: "18.12.2026", items: ["Keine Demo-Daten mehr: KursWerk zeigt von Anfang an nur echte Daten", "Start-Bildschirme, Infos, Einstellungen und Feedback passen ohne Scrollen auf 14- bis 17-Zoll-Bildschirme", "Das Fenster passt sich beim ersten Start an die Bildschirmgröße an", "Ohne Schlüssel laufen Kryptowährungen sofort, für Aktien gibt es direkte Links zu den Schlüsseln"] },
  { v: "1.4", date: "18.12.2026", items: ["Einstellungstipps beim Start, dauerhaft abschaltbar", "Neuigkeiten-Bildschirm einmalig nach jedem Update", "Neuer Bereich „Infos“ mit Tipps, allen Neuigkeiten und Begriffserklärungen", "Feedback mit Vorlagen, Versand per E-Mail oder über Teilen", "Updates kommen jetzt direkt aus dem GitHub-Repo"] },
  { v: "1.3", date: "18.12.2026", items: ["Eigene Windows-App mit Fenster, Startmenü-Eintrag und Desktop-Symbol", "Sucht beim Start nach Updates und fragt vor der Installation", "Links zu den kostenlosen Schlüsseln direkt in der App"] },
  { v: "1.2", date: "18.12.2026", items: ["Echte Kurse aus Finnhub, Twelve Data, Alpha Vantage und CoinGecko", "Suche nach allen Aktien, ETFs und Kryptowährungen", "Beobachtungsliste mit Stern", "KI-Auswertung mit Claude oder ChatGPT"] },
  { v: "1.1", date: "18.12.2026", items: ["Neues Design mit Seitenleiste und großem Chart", "Kursziele als Fächer im Chart"] },
  { v: "1.0", date: "18.12.2026", items: ["Erste Version mit Demo-Daten"] }
];
const SETUP_TIPS = [
  { icon: KeyRound, title: "Kostenlose Schlüssel eintragen", text: "Ohne Schlüssel lädt KursWerk nur Kryptowährungen. Für Aktien und ETFs trägst du die Schlüssel unter Einstellungen → Datenquellen ein.", links: ["finnhub", "twelvedata", "alphavantage", "coingecko"] },
  { icon: Check, title: "Jeden Schlüssel testen", text: "Nach dem Einfügen auf „Testen“ klicken. „Verbunden“ in Grün heißt, alles passt. Danach „Speichern“ nicht vergessen." },
  { icon: Sparkles, title: "KI-Auswertung vorbereiten", text: "Unter Einstellungen Claude, ChatGPT, Gemini, Copilot oder Perplexity wählen. Mit einem kostenlosen Gemini-Schlüssel erscheint die Einschätzung sogar direkt in der App.", links: ["gemini"] },
  { icon: Star, title: "Werte mit dem Stern merken", text: "Der Stern neben dem Namen legt einen Wert in die Beobachtungsliste. Mit der Taste / springst du in die Suche." },
  { icon: RefreshCw, title: "Tageslimits im Blick behalten", text: "Alpha Vantage erlaubt 25 Abrufe am Tag, das reicht für etwa 6 neue Aktien. Bereits geladene Werte bleiben einen Tag gespeichert." },
  { icon: Info, title: "Erklärungen nutzen", text: "Das kleine i neben Fachbegriffen erklärt sie. Wenn du sie nicht mehr brauchst, kannst du sie in den Einstellungen ausblenden." }
];

function TipList({ tips = SETUP_TIPS, compact }) {
  return (
    <ul className="divide-y divide-line">
      {tips.map(t => { const Ico = t.icon; return (
        <li key={t.title} className={`flex gap-4 ${compact ? "py-4" : "py-5"}`}>
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-raised text-fg2"><Ico size={17} strokeWidth={1.5} /></span>
          <div className="min-w-0">
            <div className="text-sm font-medium">{t.title}</div>
            <p className="mt-1 text-sm leading-6 text-fg2">{t.text}</p>
            {t.links && <KeyLinks ids={t.links} className="mt-2" />}
          </div>
        </li>
      ); })}
    </ul>
  );
}
function Changes({ entries }) {
  return (
    <div className="space-y-8">
      {entries.map((c, i) => (
        <section key={c.v}>
          <div className="flex items-baseline gap-3">
            <h3 className="text-base font-medium">Version {c.v}</h3>
            <span className="font-mono text-[11px] text-fg3">{c.date}</span>
            {i === 0 && c.v === APP_VERSION && <span className="rounded-md bg-accent/10 px-2 py-0.5 text-[11px] text-accent">installiert</span>}
          </div>
          <ul className="mt-3 space-y-2">{c.items.map(n => <li key={n} className="flex gap-3 text-sm leading-6 text-fg2"><Check size={16} strokeWidth={1.75} className="mt-1 shrink-0 text-accent" />{n}</li>)}</ul>
        </section>
      ))}
    </div>
  );
}

/* ---------- Vollbild-Rahmen für Start-Bildschirme ----------
   Inhalt mittig, Knöpfe unten fest. Scrollt nur, wenn das Fenster wirklich zu klein ist. */
function StartScreen({ children, footer }) {
  useEffect(() => { const o = document.body.style.overflow; document.body.style.overflow = "hidden"; return () => { document.body.style.overflow = o; }; }, []);
  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-page">
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="enter mx-auto flex min-h-full w-full max-w-6xl flex-col justify-center px-6 py-8 short:py-5 md:px-10">{children}</div>
      </div>
      <div className="border-t border-line bg-base">
        <div className="mx-auto w-full max-w-6xl px-6 py-4 short:py-3 md:px-10">{footer}</div>
      </div>
    </div>
  );
}

/* Kacheln mit Tipps: 1 Spalte (schmal), 2 (Tablet), 3 (Laptop) */
function TipGrid() {
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {SETUP_TIPS.map(t => { const Ico = t.icon; return (
        <li key={t.title} className="rounded-xl border border-line bg-card p-4 short:p-3.5">
          <div className="flex items-center gap-3">
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-raised text-fg2"><Ico size={16} strokeWidth={1.5} /></span>
            <span className="text-sm font-medium">{t.title}</span>
          </div>
          <p className="mt-2.5 text-sm leading-6 text-fg2 short:mt-2 short:text-[13px] short:leading-5">{t.text}</p>
          {t.links && <KeyLinks ids={t.links} className="mt-2" />}
        </li>
      ); })}
    </ul>
  );
}

/* Einmalig nach jeder neuen Version: Neuigkeiten + Umfang, nebeneinander */
function WhatsNewScreen({ onClose, name, onName }) {
  const scope = [
    [TrendingUp, "Trend auf einen Blick", "Bullen- oder Bärenmarkt anhand der 200-Tage-Linie"],
    [Gauge, "Günstig oder teuer", "Bewertungsskala mit nachvollziehbarer Begründung"],
    [Building2, "Quartalszahlen", "Umsatz, Gewinn und EPS zu Vorquartal und Vorjahr"],
    [Users, "Analysten und News", "Empfehlungen, Kursziel, Stimmung und Schlagzeilen"],
    [Sparkles, "KI-Auswertung", "Ein Klick öffnet Claude oder ChatGPT mit allen Zahlen"]
  ];
  return (
    <StartScreen footer={
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
        <span className="text-xs text-fg3">Alle Neuigkeiten findest du jederzeit unter Infos.</span>
        <button onClick={onClose} className="h-11 rounded-xl bg-fg px-10 text-sm font-medium text-page shadow-[inset_0_1px_0_rgba(255,255,255,.4)] transition-transform active:scale-[.99]">Weiter</button>
      </div>
    }>
      <div className="grid gap-10 short:gap-6 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] md:gap-14">
        <div>
          <Wordmark large />
          <p className="mt-4 text-base leading-7 text-fg2 short:mt-3 short:leading-6">{name ? `${greetingWord()}, ${name}. ` : ""}Aktien, ETFs und Kryptowährungen in wenigen Sekunden verstehen, mit klaren Urteilen statt Tabellen.</p>
          {!name && <div className="mt-5 max-w-sm short:mt-3"><div className="mb-1.5 text-sm">Wie heißt du? <span className="text-fg3">Für deine Begrüßung</span></div><NameInput name={name} onName={onName} /></div>}
          <h2 className="mt-8 mb-3 text-sm font-medium short:mt-5">Neu in Version {APP_VERSION}</h2>
          <ul className="space-y-2.5 short:space-y-1.5">{CHANGELOG[0].items.map(n => <li key={n} className="flex gap-3 text-sm leading-6 text-fg2"><Check size={16} strokeWidth={1.75} className="mt-1 shrink-0 text-accent" />{n}</li>)}</ul>
        </div>
        <div className="rounded-2xl border border-line bg-card px-5 py-2 short:py-1">
          <h2 className="pt-4 pb-1 text-sm font-medium short:pt-3">Das kann KursWerk</h2>
          <ul className="divide-y divide-line">
            {scope.map(([Ico, t, d]) => <li key={t} className="flex gap-4 py-3.5 short:py-2.5"><Ico size={18} strokeWidth={1.5} className="mt-0.5 shrink-0 text-fg2" /><div><div className="text-sm font-medium">{t}</div><div className="mt-0.5 text-sm text-fg2 short:text-[13px]">{d}</div></div></li>)}
          </ul>
        </div>
      </div>
    </StartScreen>
  );
}

/* Bei jedem Start, bis „nicht mehr anzeigen“ angehakt ist */
function TipsScreen({ onClose, onSettings, name }) {
  const [skip, setSkip] = useState(false);
  const done = go => { if (skip) store.set("kw_tips_skip", true); onClose(); if (go) onSettings(); };
  return (
    <StartScreen footer={
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <label className="flex cursor-pointer items-center gap-3 text-sm text-fg2 select-none">
          <input type="checkbox" checked={skip} onChange={e => setSkip(e.target.checked)} className="peer sr-only" />
          <span className={`grid size-5 shrink-0 place-items-center rounded-md border transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-accent ${skip ? "border-accent bg-accent text-accent-ink" : "border-line-strong bg-base"}`}>{skip && <Check size={14} strokeWidth={2.25} />}</span>
          Diese Tipps beim Start nicht mehr anzeigen
        </label>
        <div className="grid gap-2 sm:grid-cols-2 md:flex">
          <button onClick={() => done(true)} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-line bg-raised px-5 text-sm font-medium transition-colors hover:bg-[#2a2a2d]"><Settings size={16} strokeWidth={1.5} />Zu den Einstellungen</button>
          <button onClick={() => done(false)} className="h-11 rounded-xl bg-fg px-10 text-sm font-medium text-page shadow-[inset_0_1px_0_rgba(255,255,255,.4)] transition-transform active:scale-[.99]">Los geht's</button>
        </div>
      </div>
    }>
      <div className="mb-6 flex flex-col gap-2 short:mb-4 md:flex-row md:items-end md:justify-between md:gap-10">
        <div>
          <div className="flex items-center gap-2 text-fg2"><Lightbulb size={18} strokeWidth={1.5} /><span className="text-sm">Tipps zur Einrichtung</span></div>
          <h1 className="mt-2 text-3xl font-medium tracking-[-0.01em] short:text-2xl">{name ? `${name}, so holst du alles aus KursWerk` : "So holst du alles aus KursWerk"}</h1>
        </div>
        <p className="max-w-md text-sm leading-6 text-fg2">Sechs kurze Hinweise, damit echte Kurse und die KI-Auswertung von Anfang an funktionieren. Alles steht auch dauerhaft unter Infos.</p>
      </div>
      <TipGrid />
    </StartScreen>
  );
}

/* ---------------------------------------------------------------------
   INFOS – dauerhaft zum Nachlesen
--------------------------------------------------------------------- */
/* ---------------------------------------------------------------------
   DATENSCHUTZ
--------------------------------------------------------------------- */
const PRIVACY = [
  { icon: KeyRound, title: "Was auf deinem Rechner bleibt", text: "Schlüssel, Name, Beobachtungsliste, Einstellungen, zwischengespeicherte Kurse, KI-Antworten und das Fehlerprotokoll liegen nur lokal in KursWerk auf diesem Rechner. Es gibt kein Konto, keinen Server des Entwicklers, keine Werbung und keine Nutzungsstatistik." },
  { icon: ChartLine, title: "Datendienste", text: "Für Kurse und Kennzahlen fragt KursWerk Finnhub, Twelve Data, Alpha Vantage und CoinGecko direkt ab. Übertragen werden das Kürzel des Werts und dein Schlüssel, technisch bedingt auch deine IP-Adresse. Es gelten die Datenschutzregeln der Dienste." },
  { icon: Sparkles, title: "KI-Auswertung", text: "Die Knöpfe zu Claude, ChatGPT, Gemini, Copilot oder Perplexity öffnen deinen Browser. Dort gibst du den Auftrag mit allen Zahlen der Seite und deinem Anlageprofil selbst unter deinem eigenen Konto ab. Bei der Einschätzung direkt in der App geht der Auftrag an Google Gemini; im Gratis-Tarif kann Google Eingaben zur Verbesserung seiner Dienste nutzen. Persönliche Daten außer dem Anlageprofil sind darin nicht enthalten." },
  { icon: RefreshCw, title: "Update-Abruf", text: "Beim Start liest die App eine kleine Versionsdatei aus dem GitHub-Repo des Entwicklers. Dabei werden keine Daten über dich übertragen, außer der technisch nötigen IP-Adresse." },
  { icon: MessageSquare, title: "Feedback", text: "Feedback geht nur raus, wenn du es selbst über dein E-Mail-Programm oder über Teilen verschickst. Technische Infos und das Fehlerprotokoll hängst du freiwillig an; sie enthalten nie Schlüssel. Ein Bildschirmfoto landet nur in der Zwischenablage und wird erst verschickt, wenn du es selbst einfügst." }
];
function PrivacyInfo() {
  const [done, setDone] = useState(false);
  const wipe = () => {
    if (!window.confirm?.("Alle lokalen Daten von KursWerk löschen? Schlüssel, Name, Beobachtungsliste, Einstellungen und Zwischenspeicher sind danach weg.")) return;
    try { Object.keys(localStorage).filter(k => k.startsWith("kw")).forEach(k => localStorage.removeItem(k)); } catch {}
    setDone(true); setTimeout(() => location.reload(), 1200);
  };
  return (
    <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
      {PRIVACY.map(t => { const Ico = t.icon; return (
        <section key={t.title} className="rounded-2xl border border-line bg-card p-5 short:p-4">
          <div className="flex items-center gap-3"><span className="grid size-8 shrink-0 place-items-center rounded-lg bg-raised text-fg2"><Ico size={16} strokeWidth={1.5} /></span><h3 className="text-sm font-medium">{t.title}</h3></div>
          <p className="mt-2.5 text-sm leading-6 text-fg2 short:text-[13px] short:leading-5">{t.text}</p>
        </section>
      ); })}
      <section className="rounded-2xl border border-line bg-card p-5 short:p-4">
        <div className="flex items-center gap-3"><span className="grid size-8 shrink-0 place-items-center rounded-lg bg-raised text-fg2"><Trash2 size={16} strokeWidth={1.5} /></span><h3 className="text-sm font-medium">Deine Daten löschen</h3></div>
        <p className="mt-2.5 text-sm leading-6 text-fg2 short:text-[13px] short:leading-5">Mit einem Klick entfernst du alles, was KursWerk auf diesem Rechner gespeichert hat. Beim Deinstallieren bleiben die Daten sonst erhalten. Fragen an <a href={`mailto:${FEEDBACK_MAIL}`} className="text-accent hover:underline">{FEEDBACK_MAIL}</a>.</p>
        <button onClick={wipe} className="mt-3 inline-flex h-9 items-center gap-2 rounded-[10px] border border-neg/40 px-3 text-sm text-neg transition-colors hover:bg-neg/10">{done ? <><Check size={15} strokeWidth={1.75} />Gelöscht, App startet neu</> : <><Trash2 size={15} strokeWidth={1.5} />Alle lokalen Daten löschen</>}</button>
      </section>
    </div>
  );
}

function InfoView({ onSettings, onShowTips, start = "tipps" }) {
  const [sec, setSec] = useState(start);
  const tabs = [["tipps", "Einrichtungstipps"], ["neu", "Neuigkeiten"], ["begriffe", "Begriffe"], ["datenschutz", "Datenschutz"], ["ueber", "Über KursWerk"]];
  return (
    <div className="enter mx-auto max-w-6xl space-y-5 short:space-y-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <h1 className="text-2xl font-medium">Infos</h1>
        <div role="tablist" className="no-scrollbar -mx-4 flex gap-1 overflow-x-auto px-4 md:mx-0 md:px-0">
          {tabs.map(([id, l]) => <button key={id} role="tab" aria-selected={sec === id} onClick={() => setSec(id)} className={`h-9 shrink-0 rounded-lg px-3 text-sm transition-colors ${sec === id ? "bg-raised text-fg" : "text-fg2 hover:text-fg"}`}>{l}</button>)}
        </div>
      </div>
      {sec === "tipps" && (
        <>
          <TipGrid />
          <div className="flex flex-wrap items-center gap-3">
            <button onClick={onSettings} className="inline-flex h-10 items-center gap-2 rounded-[10px] border border-line bg-raised px-4 text-sm transition-colors hover:bg-[#2a2a2d]"><Settings size={15} strokeWidth={1.5} />Zu den Einstellungen</button>
            <button onClick={onShowTips} className="h-10 rounded-[10px] px-3 text-sm text-accent hover:underline">Tipps beim Start wieder anzeigen</button>
          </div>
        </>
      )}
      {sec === "neu" && (
        <div className="grid items-start gap-4 short:gap-3 md:grid-cols-2 xl:grid-cols-3">
          {CHANGELOG.slice(0, 2).map((c, i) => (
            <section key={c.v} className="rounded-2xl border border-line bg-card p-5 short:p-4">
              <div className="flex items-baseline gap-3">
                <h3 className="text-sm font-medium">Version {c.v}</h3>
                <span className="font-mono text-[11px] text-fg3">{c.date}</span>
                {i === 0 && <span className="rounded-md bg-accent/10 px-2 py-0.5 text-[11px] text-accent">installiert</span>}
              </div>
              <ul className="mt-3 space-y-1.5 short:mt-2 short:space-y-1">{c.items.map(n => <li key={n} className="flex gap-2.5 text-sm leading-6 text-fg2 short:text-[13px] short:leading-5"><Check size={15} strokeWidth={1.75} className="mt-1 shrink-0 text-accent" />{n}</li>)}</ul>
            </section>
          ))}
          <section className="rounded-2xl border border-line bg-card p-5 short:p-4">
            <h3 className="text-sm font-medium">Frühere Versionen</h3>
            <ul className="mt-3 space-y-2 short:mt-2 short:space-y-1.5">
              {CHANGELOG.slice(2).map(c => (
                <li key={c.v} className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-2 text-sm leading-5">
                  <span className="font-mono text-[11px] leading-5 text-fg3">{c.v}</span>
                  <span className="line-clamp-2 text-fg2 short:line-clamp-1 short:text-[13px]">{c.items.join(" · ")}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
      {sec === "begriffe" && (
        <dl className="grid gap-x-8 rounded-2xl border border-line bg-card px-5 py-2 md:grid-cols-2 xl:grid-cols-3">
          {Object.values(GLOSSARY).map(([t, d]) => <div key={t} className="border-b border-line py-3 short:py-2"><dt className="text-sm font-medium">{t}</dt><dd className="mt-0.5 text-sm leading-6 text-fg2 short:text-[13px] short:leading-5">{d}</dd></div>)}
        </dl>
      )}
      {sec === "datenschutz" && <PrivacyInfo />}
      {sec === "ueber" && (
        <div className="grid items-start gap-4 md:grid-cols-2">
          <Panel title="Über KursWerk">
            <p className="text-sm leading-6 text-fg2">KursWerk zeigt zu Aktien, ETFs und Kryptowährungen Trend, Bewertung, Quartalszahlen, Analysten und News und bereitet alles für eine KI-Auswertung vor. Die Daten kommen von Finnhub, Twelve Data, Alpha Vantage und CoinGecko.</p>
            <p className="mt-4 text-xs leading-5 text-fg3">Keine Anlageberatung. Die Einschätzungen sind vereinfachte, regelbasierte Auswertungen öffentlicher Daten und ersetzen keine eigene Prüfung.</p>
          </Panel>
          <Panel title="Kontakt und Version">
            <dl className="-my-3 divide-y divide-line text-sm">
              <div className="flex justify-between py-3"><dt className="text-fg2">Version</dt><dd className="font-mono">{APP_VERSION}</dd></div>
              <div className="flex justify-between py-3"><dt className="text-fg2">Entwickler</dt><dd>Christian Hitzler</dd></div>
              <div className="flex justify-between gap-4 py-3"><dt className="text-fg2">Kontakt</dt><dd><a href={`mailto:${FEEDBACK_MAIL}`} className="text-accent hover:underline">{FEEDBACK_MAIL}</a></dd></div>
            </dl>
          </Panel>
        </div>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------------
   FEEDBACK mit Vorlagen, E-Mail und Teilen
--------------------------------------------------------------------- */
const FEEDBACK_MAIL = "chrishitzler@web.de";
const TEMPLATES = [
  { id: "bug", icon: Bug, title: "Fehler melden", subject: "Fehler",
    body: "Was ist passiert?\n\n\nWas hast du vorher gemacht?\n\n\nWas hättest du erwartet?\n\n" },
  { id: "data", icon: AlertTriangle, title: "Zahl wirkt falsch", subject: "Zahl wirkt falsch",
    body: "Welcher Wert (Name oder Kürzel)?\n\n\nWelche Zahl wirkt falsch, und in welchem Bereich?\n\n\nWas wäre richtig, und woher weißt du das?\n\n" },
  { id: "search", icon: SearchX, title: "Wert wird nicht gefunden", subject: "Wert nicht gefunden",
    body: "Welchen Wert hast du gesucht (Name, Kürzel oder ISIN)?\n\n\nAn welcher Börse wird er gehandelt?\n\n" },
  { id: "keys", icon: KeyRound, title: "Problem mit Schlüsseln", subject: "Problem mit Schlüsseln",
    body: "Bei welchem Dienst (Finnhub, Twelve Data, Alpha Vantage, CoinGecko)?\n\n\nWelche Meldung zeigt die App beim Testen?\n\n" },
  { id: "unclear", icon: Info, title: "Etwas ist unklar", subject: "Frage",
    body: "Was ist unklar oder schwer zu verstehen?\n\n\nWo in der App?\n\n" },
  { id: "idea", icon: Lightbulb, title: "Idee für eine Funktion", subject: "Idee",
    body: "Was soll KursWerk zusätzlich können?\n\n\nWofür würdest du es nutzen?\n\n" },
  { id: "praise", icon: ThumbsUp, title: "Lob", subject: "Lob",
    body: "Was gefällt dir an KursWerk?\n\n" }
];
/* ---------------------------------------------------------------------
   ANLAGEPLANER – Vorschlag mit Claude oder ChatGPT
   Sammelt Kennzahlen der Beobachtungsliste und das Anlageprofil und
   öffnet die KI mit einem fertigen Auftrag.
--------------------------------------------------------------------- */
function usePlannerData(list) {
  const [rows, setRows] = useState({});
  useEffect(() => {
    let alive = true;
    list.forEach(async r => {
      const id = refId(r), S = src(r);
      const get = async fn => { try { return (await fn()).data; } catch { return null; } };
      const [quote, profile, target, yr] = await Promise.all([
        get(() => S.loadQuote(r)),
        r.kind !== "crypto" ? get(() => S.loadProfile(r)) : null,
        r.kind === "stock" ? get(() => S.loadTarget(r)) : null,
        (async () => { try { const x = await S.loadSeries(r, "1J"); return x; } catch { return null; } })()
      ]);
      const phase = yr ? marketPhase(yr.data, yr.weekly) : null;
      const valuation = evaluate({ ref: r, quote, profile, target, phase });
      if (alive) setRows(o => ({ ...o, [id]: { quote, profile, target, phase, valuation } }));
    });
    return () => { alive = false; };
  }, [list.map(refId).join()]); // eslint-disable-line
  return rows;
}
const RISK = [
  ["low", "Vorsichtig", "Werterhalt zuerst, kleine Schwankungen"],
  ["mid", "Ausgewogen", "Wachstum mit vertretbaren Schwankungen"],
  ["high", "Mutig", "Hohe Rendite-Chance, große Schwankungen ok"]
];
const INTERESTS = ["Breite ETFs", "Einzelaktien", "Dividenden", "Technologie", "Nachhaltigkeit", "Bitcoin", "Andere Kryptowährungen", "Tagesgeld als Reserve"];
function PlannerView({ watch, ai, onSettings }) {
  const [p, setP] = useState(() => ({ amount: 20000, mode: "once", monthly: 200, years: 10, risk: "mid", interests: ["Breite ETFs", "Einzelaktien", "Bitcoin"], notes: "", useWatch: true, ...store.get("kw_planner", {}) }));
  useEffect(() => store.set("kw_planner", p), [p]);
  const set = k => v => setP(o => ({ ...o, [k]: v }));
  const rows = usePlannerData(watch);
  const eur = v => `${nf(v, 0)} €`;
  const toggle = i => set("interests")(p.interests.includes(i) ? p.interests.filter(x => x !== i) : [...p.interests, i]);

  const prompt = useMemo(() => {
    const L = [];
    L.push(`Ich möchte ${p.mode === "plan" ? `${eur(p.amount)} einmalig und zusätzlich ${eur(p.monthly)} pro Monat per Sparplan` : `${eur(p.amount)} einmalig`} anlegen. Anlagedauer: ${p.years} Jahre. Risikobereitschaft: ${RISK.find(r => r[0] === p.risk)[1]} (${RISK.find(r => r[0] === p.risk)[2]}).`);
    if (p.interests.length) L.push(`Interessiert mich: ${p.interests.join(", ")}.`);
    if (p.notes.trim()) L.push(`Weitere Wünsche oder Vorhandenes: ${p.notes.trim()}`);
    L.push("Ich wohne in Deutschland und lege in Euro an. Mir ist klar, dass das spekulativ ist und zu Verlusten führen kann.");
    if (p.useWatch) {
      const lines = watch.map(r => {
        const d = rows[refId(r)]; if (!d?.quote) return null;
        const v = d.valuation, ph = d.phase;
        return `- ${d.profile?.name || r.name} (${r.symbol}, ${TYPE_LABEL[r.kind]}): Kurs ${fmtPrice(d.quote.price, d.quote.currency)}${ph ? `, ${ph.phase === "bull" ? "Aufwärtstrend" : ph.phase === "bear" ? "Abwärtstrend" : "seitwärts"}, ${fmtPct(ph.distance, 0)} zur 200-Tage-Linie, ${fmtPct(ph.fromHigh, 0)} zum 52-W-Hoch` : ""}${d.profile?.pe ? `, KGV ${nf(d.profile.pe, 1)}` : ""}${d.target?.avg ? `, Ø Kursziel ${fmtPrice(d.target.avg, d.quote.currency)}` : ""}${v ? `, App-Bewertung ${valuationOf(v.score).text}` : ""}`;
      }).filter(Boolean);
      if (lines.length) { L.push("", `Aktuelle Daten meiner Beobachtungsliste (KursWerk, ${new Date().toLocaleDateString("de-DE")}):`, ...lines); }
    }
    L.push("", "Bitte erstelle mir einen konkreten Anlagevorschlag:",
      "1. Aufteilung in Prozent und Euro auf konkrete Anlagen (mit Name, ISIN oder Kürzel), gern auch über meine Beobachtungsliste hinaus.",
      "2. Begründung je Position in 1–2 Sätzen, auf Basis aktueller Zahlen (bitte aktuell recherchieren und Quellen nennen).",
      "3. Ob ich alles auf einmal oder gestaffelt investieren sollte, und warum.",
      "4. Eine vorsichtigere und eine mutigere Variante als kurze Alternative.",
      "5. Die drei größten Risiken dieses Vorschlags und woran ich merke, dass ich umschichten sollte.",
      "Antworte auf Deutsch, übersichtlich mit einer Tabelle für die Aufteilung.");
    return L.join("\n");
  }, [p, rows, watch]); // eslint-disable-line
  const cfg = AI[ai] || AI.claude;
  const loaded = watch.filter(r => rows[refId(r)]?.quote).length;
  const [st, run] = useInsight(prompt, `plan-${p.amount}-${p.mode}-${p.monthly}-${p.years}-${p.risk}-${p.interests.join("+")}-${p.notes.length}`);
  const [modal, setModal] = useState(false);
  const openGemini = () => { setModal(true); if (st.status === "idle" && live.getKeys().gemini) run(); };

  return (
    <div className="enter mx-auto max-w-6xl space-y-5 short:space-y-4">
      <div className="flex flex-col gap-1 md:flex-row md:items-baseline md:justify-between md:gap-6">
        <h1 className="text-2xl font-medium">Anlageplaner</h1>
        <p className="text-sm text-fg2">Dein Profil plus aktuelle Daten, ausgewertet von {cfg.name}</p>
      </div>
      <div className="grid items-start gap-5 short:gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Panel title="1. Was möchtest du anlegen">
          <div className="grid gap-4 short:gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="pl-amount" className="text-xs text-fg2">Betrag einmalig</label>
              <div className="mt-1.5 flex h-11 items-center rounded-[10px] border border-line bg-base px-3 focus-within:border-line-strong">
                <input id="pl-amount" type="number" min="0" step="500" value={p.amount} onChange={e => set("amount")(Math.max(0, +e.target.value || 0))} className="num min-w-0 flex-1 bg-transparent text-lg font-medium outline-none" />
                <span className="text-fg2">€</span>
              </div>
              <div className="mt-2 flex gap-1.5">{[5000, 10000, 20000, 50000].map(v => <button key={v} onClick={() => set("amount")(v)} className={`num h-7 flex-1 rounded-md text-xs transition-colors ${p.amount === v ? "bg-raised text-fg" : "text-fg3 hover:text-fg"}`}>{nf(v / 1000, 0)} T</button>)}</div>
            </div>
            <div>
              <span className="text-xs text-fg2">Anlagedauer</span>
              <div className="num mt-1.5 flex h-11 items-center text-lg font-medium">{p.years} {p.years === 1 ? "Jahr" : "Jahre"}</div>
              <input type="range" min="1" max="30" value={p.years} onChange={e => set("years")(+e.target.value)} aria-label="Anlagedauer in Jahren" className="mt-1 w-full accent-[#7aa7ff]" />
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3 short:mt-3">
            <div role="radiogroup" className="flex rounded-[10px] border border-line bg-base p-0.5">
              {[["once", "Nur einmalig"], ["plan", "Plus Sparplan"]].map(([id, l]) => <button key={id} role="radio" aria-checked={p.mode === id} onClick={() => set("mode")(id)} className={`h-8 rounded-lg px-3 text-xs font-medium transition-colors ${p.mode === id ? "bg-raised text-fg" : "text-fg3 hover:text-fg"}`}>{l}</button>)}
            </div>
            {p.mode === "plan" && <label className="flex items-center gap-2 text-sm text-fg2"><input type="number" min="0" step="25" value={p.monthly} onChange={e => set("monthly")(Math.max(0, +e.target.value || 0))} className="num h-9 w-24 rounded-[10px] border border-line bg-base px-3 text-sm text-fg outline-none focus:border-line-strong" /> € pro Monat</label>}
          </div>
          <div className="mt-5 text-xs text-fg2 short:mt-4">Risikobereitschaft</div>
          <div className="mt-1.5 grid gap-2 sm:grid-cols-3">
            {RISK.map(([id, t, d]) => (
              <button key={id} onClick={() => set("risk")(id)} aria-pressed={p.risk === id}
                className={`rounded-[10px] border px-3 py-2.5 text-left transition-colors short:py-2 ${p.risk === id ? "border-accent/50 bg-accent/10" : "border-line hover:bg-base"}`}>
                <div className="text-sm font-medium">{t}</div><div className="mt-0.5 text-xs leading-4 text-fg2">{d}</div>
              </button>
            ))}
          </div>
          <div className="mt-5 text-xs text-fg2 short:mt-4">Was interessiert dich</div>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {INTERESTS.map(i => { const on = p.interests.includes(i); return <button key={i} onClick={() => toggle(i)} aria-pressed={on} className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs transition-colors ${on ? "border-accent/40 bg-accent/10 text-fg" : "border-line text-fg2 hover:text-fg"}`}>{on && <Check size={13} strokeWidth={2} className="text-accent" />}{i}</button>; })}
          </div>
          <input value={p.notes} onChange={e => set("notes")(e.target.value)} placeholder="Optional: Wünsche, vorhandene Anlagen, Ausschlüsse" className="mt-4 h-10 w-full rounded-[10px] border border-line bg-base px-3 text-sm outline-none placeholder:text-fg3 focus:border-line-strong short:mt-3" />
        </Panel>
        <Panel title="2. Datengrundlage und Vorschlag" aside={<span className="num text-xs text-fg3">{loaded} von {watch.length} geladen</span>}>
          <label className="flex cursor-pointer items-center gap-3 text-sm text-fg2 select-none">
            <input type="checkbox" checked={p.useWatch} onChange={e => set("useWatch")(e.target.checked)} className="peer sr-only" />
            <span className={`grid size-5 shrink-0 place-items-center rounded-md border transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-accent ${p.useWatch ? "border-accent bg-accent text-accent-ink" : "border-line-strong bg-base"}`}>{p.useWatch && <Check size={14} strokeWidth={2.25} />}</span>
            Daten meiner Beobachtungsliste mitschicken
          </label>
          <ul className={`mt-3 max-h-[clamp(8rem,calc(100dvh-30rem),18rem)] divide-y divide-line overflow-y-auto rounded-[10px] border border-line bg-base px-3 ${p.useWatch ? "" : "opacity-40"}`}>
            {watch.length ? watch.map(r => { const d = rows[refId(r)], v = d?.valuation; return (
              <li key={refId(r)} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-3 py-2 text-sm">
                <span className="min-w-0 truncate">{r.name} <span className="font-mono text-[11px] text-fg3">{r.symbol}</span></span>
                <span className="num text-xs text-fg2">{d?.quote ? fmtPrice(d.quote.price, d.quote.currency) : d ? "keine Daten" : "lädt …"}</span>
                <span className={`w-14 text-right text-xs ${v ? TONE_TEXT[valuationOf(v.score).tone] : "text-fg3"}`}>{v ? valuationOf(v.score).text : "–"}</span>
              </li>
            ); }) : <li className="py-3 text-xs text-fg3">Die Beobachtungsliste ist leer. Mit dem Stern in der Analyse fügst du Werte hinzu.</li>}
          </ul>
          <div className="mt-4 flex flex-wrap gap-2">
            <AiLink prompt={prompt} ai={ai} primary>Vorschlag mit {cfg.name} erstellen</AiLink>
            <button onClick={openGemini} className="inline-flex h-10 items-center gap-2 rounded-[10px] border border-line bg-raised px-4 text-sm font-medium transition-colors hover:bg-[#2a2a2d]"><Sparkles size={15} strokeWidth={1.5} />Direkt hier mit Gemini</button>
          </div>
          <details className="mt-3 text-xs text-fg2">
            <summary className="cursor-pointer select-none">Auftrag an {cfg.name} ansehen</summary>
            <pre className="mt-2 max-h-48 overflow-y-auto rounded-lg border border-line bg-base p-3 font-mono text-[11px] leading-5 whitespace-pre-wrap text-fg2">{prompt}</pre>
          </details>
          <p className="mt-3 text-xs leading-5 text-fg3">{cfg.name} recherchiert aktuelle Kurse und Kennzahlen selbst. Die Entscheidung liegt bei dir.</p>
        </Panel>
      </div>
      {modal && createPortal(
        <div className="fixed inset-0 z-[70] grid place-items-center bg-black/60 p-4" onClick={e => e.target === e.currentTarget && setModal(false)} onKeyDown={e => e.key === "Escape" && setModal(false)} tabIndex={-1} ref={el => el?.focus()}>
          <div className="pop flex max-h-[90dvh] w-full max-w-3xl flex-col rounded-2xl border border-line-strong bg-card shadow-[0_24px_64px_rgba(0,0,0,.6)]">
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <h2 className="text-sm font-medium">Anlagevorschlag von Gemini · {eur(p.amount)}{p.mode === "plan" ? ` + ${eur(p.monthly)}/Monat` : ""} · {p.years} J.</h2>
              <button onClick={() => setModal(false)} aria-label="Schließen" className="grid size-8 place-items-center rounded-lg text-fg3 hover:bg-raised hover:text-fg"><X size={16} strokeWidth={1.5} /></button>
            </div>
            <div className="min-h-0 overflow-y-auto px-5 py-4"><InsightBody st={st} run={run} onSettings={() => { setModal(false); onSettings(); }} emptyText="Gemini kann den Vorschlag direkt hier in der App erstellen." /></div>
          </div>
        </div>, document.body
      )}
    </div>
  );
}

/* Technische Infos für Feedback: System, App, Datenquellen, letzte Fehler – nie Schlüssel */
function buildTechInfo({ current, sys, settings }) {
  const keys = live.getKeys(), okMap = live.diag.okMap();
  const t = x => new Date(x).toLocaleString("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  const L = ["— Technische Infos —"];
  L.push(`KursWerk ${APP_VERSION} ${window.kursWerk ? "(Windows-App)" : "(Browser)"}`);
  if (sys) L.push(`System: ${sys.os} ${sys.arch} · Bildschirm ${sys.screen} · Fenster ${sys.window} · RAM ${sys.ram} · Sprache ${sys.locale} · Electron ${sys.electron}`);
  else L.push(`System: ${navigator.userAgent.match(/Windows NT [\d.]+|Mac OS X [\d_]+|Android [\d.]+|Linux/)?.[0] || "unbekannt"} · Bildschirm ${screen.width}×${screen.height} @ ${Math.round(devicePixelRatio * 100)} % · Fenster ${innerWidth}×${innerHeight} · Sprache ${navigator.language}`);
  if (sys?.update) L.push(`Update-Abruf: ${sys.update}`);
  if (current) L.push(`Angezeigter Wert: ${current.name} (${current.symbol}${current.exchange ? `, ${current.exchange}` : ""}, ${TYPE_LABEL[current.kind]})`);
  if (settings) L.push(`Einstellungen: KI ${(AI[settings.ai] || AI.claude).name} · Erklärungen ${settings.showTips ? "an" : "aus"} · Begrüßung ${settings.greeting !== false ? "an" : "aus"} · Beobachtungsliste ${store.get("kw_watch", []).length} Werte`);
  L.push("Datenquellen: " + Object.entries(PROVIDERS).map(([id, p]) => `${p.name} ${keys[id] ? "Schlüssel ja" : "kein Schlüssel"}${okMap[id] ? `, zuletzt ok ${ago(okMap[id])}` : ""}`).join(" · "));
  L.push(`Zwischenspeicher: ${live.diag.cacheCount()} Einträge`);
  const groups = [];
  live.diag.list().forEach(e => {
    const name = PROVIDERS[e.provider]?.name || (e.provider === "app" ? "App" : e.provider);
    const msg = e.msg.startsWith(name + ": ") ? e.msg.slice(name.length + 2) : e.msg;
    const g = groups.find(x => x.name === name && x.msg === msg);
    if (g) g.n++; else groups.push({ name, msg, url: e.url, t: e.t, n: 1 });
  });
  L.push(groups.length ? "Letzte Fehler:" : "Letzte Fehler: keine");
  groups.slice(0, 6).forEach(g => L.push(`  ${t(g.t)} ${g.name}: ${g.msg}${g.n > 1 ? ` (${g.n}×)` : ""}${g.url ? ` [${g.url}]` : ""}`));
  L.push(`Erstellt: ${new Date().toLocaleString("de-DE")}`);
  return L.join("\n");
}

/* ---------------------------------------------------------------------
   UNTERSTÜTZEN – Spendenseite mit frechem Zwinker-Smiley
--------------------------------------------------------------------- */
const DONATE = { paypal: "https://paypal.me/ChristianHitzler" }; // Betrag wird als /<n>EUR angehängt
function WinkSmiley({ size = 280 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 200 200" role="img" aria-label="Zwinkernder Smiley mit herausgestreckter Zunge">
      <defs>
        <radialGradient id="sm-face" cx="38%" cy="32%" r="75%">
          <stop offset="0%" stopColor="#ffe27a" /><stop offset="55%" stopColor="#ffc83d" /><stop offset="100%" stopColor="#f0a419" />
        </radialGradient>
        <radialGradient id="sm-tongue" cx="50%" cy="30%" r="80%"><stop offset="0%" stopColor="#ff8a93" /><stop offset="100%" stopColor="#e2475a" /></radialGradient>
      </defs>
      <ellipse cx="100" cy="186" rx="58" ry="8" fill="#000" opacity=".35" />
      <circle cx="100" cy="96" r="84" fill="url(#sm-face)" />
      <ellipse cx="72" cy="52" rx="26" ry="14" fill="#fff" opacity=".35" transform="rotate(-25 72 52)" />
      {/* offenes Auge mit Glanzpunkt */}
      <ellipse cx="70" cy="80" rx="11" ry="15" fill="#3b2410" />
      <circle cx="74" cy="74" r="4" fill="#fff" />
      {/* zwinkerndes Auge */}
      <path d="M116 82 Q130 70 145 82" fill="none" stroke="#3b2410" strokeWidth="7" strokeLinecap="round" />
      {/* freche Augenbraue */}
      <path d="M56 58 Q70 50 84 56" fill="none" stroke="#3b2410" strokeWidth="5" strokeLinecap="round" />
      <path d="M116 60 Q131 54 146 62" fill="none" stroke="#3b2410" strokeWidth="5" strokeLinecap="round" />
      {/* Bäckchen */}
      <ellipse cx="52" cy="112" rx="12" ry="7" fill="#ff7a59" opacity=".35" />
      <ellipse cx="150" cy="112" rx="12" ry="7" fill="#ff7a59" opacity=".35" />
      {/* schiefes Grinsen mit Zunge */}
      <path d="M58 116 Q100 160 146 110" fill="#3b2410" stroke="#3b2410" strokeWidth="6" strokeLinejoin="round" strokeLinecap="round" />
      <path d="M104 130 Q100 158 118 162 Q134 164 132 138 Z" fill="url(#sm-tongue)" stroke="#3b2410" strokeWidth="4" strokeLinejoin="round" />
      <path d="M118 140 L120 156" stroke="#b8323f" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}
const TIERS = [
  { icon: Coffee, name: "Kaffee", amount: 3, text: "Hält den Entwickler beim nächsten Update wach" },
  { icon: Pizza, name: "Pizza", amount: 10, text: "Eine Pizza für die nächste Nachtschicht am Code", popular: true },
  { icon: Rocket, name: "Turbo", amount: 25, text: "Für neue Funktionen und mehr Daten in KursWerk" }
];
function SupportView({ name }) {
  const [custom, setCustom] = useState(5);
  const pay = n => `${DONATE.paypal}/${Math.max(1, Math.round(n))}EUR`;
  return (
    <div className="enter mx-auto flex max-w-6xl items-center md:min-h-[calc(100dvh-5rem)] short:md:min-h-[calc(100dvh-2.75rem)]">
      <div className="grid w-full items-center gap-8 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-14">
        <div className="flex flex-col items-center text-center lg:items-start lg:text-left">
          <div className="origin-bottom animate-[wink_4s_ease-in-out_infinite] [&>svg]:size-[clamp(180px,34dvh,320px)]"><WinkSmiley size={300} /></div>
          <h1 className="mt-6 text-3xl font-medium tracking-[-0.01em] short:mt-3 short:text-2xl">KursWerk bleibt kostenlos{name ? `, ${name}` : ""}</h1>
          <p className="mt-3 max-w-md text-base leading-7 text-fg2 short:leading-6">Keine Werbung, kein Abo, keine Datensammelei. Wenn dir die App ein paar gute Entscheidungen oder einfach Zeit gespart hat, freut sich der Entwickler über einen kleinen Dank. Ganz freiwillig, versprochen.</p>
        </div>
        <div>
          <div className="grid gap-3 sm:grid-cols-3">
            {TIERS.map(t => { const Ico = t.icon; return (
              <div key={t.name} className={`relative flex flex-col rounded-2xl border bg-card p-5 short:p-4 ${t.popular ? "border-accent/50" : "border-line"}`}>
                {t.popular && <span className="absolute -top-2.5 left-5 rounded-md bg-accent px-2 py-0.5 text-[11px] font-medium text-accent-ink">Beliebt</span>}
                <Ico size={22} strokeWidth={1.5} className="text-fg2" />
                <div className="mt-3 text-sm font-medium">{t.name}</div>
                <div className="num mt-1 text-3xl font-medium">{t.amount} €</div>
                <p className="mt-2 flex-1 text-xs leading-5 text-fg2">{t.text}</p>
                <a href={pay(t.amount)} target="_blank" rel="noopener noreferrer" className={`mt-4 inline-flex h-10 items-center justify-center gap-2 rounded-[10px] text-sm font-medium transition-colors ${t.popular ? "bg-fg text-page shadow-[inset_0_1px_0_rgba(255,255,255,.4)] hover:bg-white" : "border border-line bg-raised hover:bg-[#2a2a2d]"}`}><Heart size={15} strokeWidth={1.5} />Unterstützen</a>
              </div>
            ); })}
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-card px-5 py-4 short:py-3">
            <span className="text-sm text-fg">Eigener Betrag</span>
            <div className="flex h-10 items-center rounded-[10px] border border-line bg-base px-3 focus-within:border-line-strong">
              <input type="number" min="1" step="1" value={custom} onChange={e => setCustom(Math.max(1, +e.target.value || 1))} aria-label="Eigener Betrag in Euro" className="num w-16 bg-transparent text-sm outline-none" />
              <span className="text-sm text-fg2">€</span>
            </div>
            <a href={pay(custom)} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center gap-2 rounded-[10px] border border-line bg-raised px-4 text-sm font-medium transition-colors hover:bg-[#2a2a2d]">Mit PayPal senden</a>
          </div>
          <div className="mt-6 text-xs text-fg2 short:mt-4">Oder anders unterstützen</div>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            <a href={`${DONATE.paypal}`} target="_blank" rel="noopener noreferrer" className="flex h-11 items-center gap-3 rounded-[10px] border border-line px-3 text-sm text-fg2 transition-colors hover:bg-card hover:text-fg"><Heart size={16} strokeWidth={1.5} className="text-fg3" />PayPal.me</a>
            <a href={`mailto:?subject=${encodeURIComponent("Kennst du KursWerk?")}&body=${encodeURIComponent("Schau dir mal KursWerk an, eine kostenlose App für Aktien, ETFs und Krypto: https://github.com/catcar727/KursWerk")}`} className="flex h-11 items-center gap-3 rounded-[10px] border border-line px-3 text-sm text-fg2 transition-colors hover:bg-card hover:text-fg"><Share2 size={16} strokeWidth={1.5} className="text-fg3" />Weiterempfehlen</a>
          </div>
          <p className="mt-4 text-xs leading-5 text-fg3">Die Zahlung läuft direkt über PayPal an Christian Hitzler. KursWerk selbst speichert dabei nichts.</p>
        </div>
      </div>
    </div>
  );
}

function FeedbackView({ current, settings, onPrivacy }) {
  const [tpl, setTpl] = useState(null);
  const [text, setText] = useState("");
  const [name, setName] = useState(() => store.get("kw_fb_name", "") || store.get("kw_name", ""));
  const [tech, setTech] = useState(true);
  const [msg, setMsg] = useState("");
  const [shareOpen, setShareOpen] = useState(false);
  const pick = t => {
    const dirty = text.trim() && !TEMPLATES.some(x => x.body === text);
    if (dirty && !window.confirm?.("Deinen bisherigen Text durch die Vorlage ersetzen?")) { setTpl(t); return; }
    setTpl(t); setText(t.body);
  };
  const [sys, setSys] = useState(null);
  const [shotMsg, setShotMsg] = useState("");
  useEffect(() => { window.kursWerk?.sysinfo?.().then(setSys).catch(() => {}); }, []);
  const techInfo = useMemo(() => "\n\n" + buildTechInfo({ current, sys, settings }), [current, sys, settings]);
  const copyShot = async () => { try { const ok = await window.kursWerk.copyShot(); setShotMsg(ok ? "Bildschirmfoto kopiert – in der E-Mail mit Strg+V einfügen" : "Kein Bildschirmfoto vorhanden"); } catch { setShotMsg("Bildschirmfoto nicht möglich"); } setTimeout(() => setShotMsg(""), 4000); };
  const subject = `KursWerk ${APP_VERSION} – ${tpl ? tpl.subject : "Feedback"}`;
  const body = `${text.trim()}${name.trim() ? `\n\nViele Grüße\n${name.trim()}` : ""}${tech ? techInfo : ""}`;
  const ready = text.trim() && text.trim() !== tpl?.body.trim();
  const flash = m => { setMsg(m); setTimeout(() => setMsg(""), 2500); };
  useEffect(() => store.set("kw_fb_name", name), [name]);
  const mailUrl = to => `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  const share = async () => {
    if (navigator.share) { try { await navigator.share({ title: subject, text: body }); return; } catch (e) { if (e?.name === "AbortError") return; } }
    setShareOpen(o => !o);
  };
  const copy = async () => { try { await navigator.clipboard.writeText(`${subject}\n\n${body}`); flash("Text kopiert"); } catch { flash("Kopieren nicht möglich"); } setShareOpen(false); };
  return (
    <div className="enter mx-auto max-w-6xl space-y-5 short:space-y-4">
      <div className="flex flex-col gap-1 md:flex-row md:items-baseline md:justify-between md:gap-6">
        <h1 className="text-2xl font-medium">Feedback</h1>
        <p className="text-sm text-fg2">Geht direkt an Christian Hitzler · <span className="font-mono text-[13px]">{FEEDBACK_MAIL}</span></p>
      </div>
      <div className="grid items-start gap-5 short:gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
        <Panel title="1. Worum geht es">
          <div className="grid gap-2 sm:grid-cols-2">
            {TEMPLATES.map(t => { const Ico = t.icon, on = tpl?.id === t.id; return (
              <button key={t.id} onClick={() => pick(t)} aria-pressed={on}
                className={`flex h-11 items-center gap-3 rounded-[10px] border px-3 text-left text-sm transition-colors short:h-10 ${on ? "border-accent/50 bg-accent/10 text-fg" : "border-line text-fg2 hover:bg-base hover:text-fg"}`}>
                <Ico size={16} strokeWidth={1.5} className={on ? "text-accent" : "text-fg3"} />{t.title}
              </button>
            ); })}
          </div>
          <div className="mt-5 border-t border-line pt-4 short:mt-4">
            <label htmlFor="fb-name" className="text-xs text-fg2">Dein Name <span className="text-fg3">optional</span></label>
            <input id="fb-name" value={name} onChange={e => setName(e.target.value)} className="mt-1.5 h-10 w-full rounded-[10px] border border-line bg-base px-3 text-sm outline-none focus:border-line-strong" />
            <label className="mt-4 flex cursor-pointer items-center gap-3 text-sm text-fg2 select-none short:mt-3">
              <input type="checkbox" checked={tech} onChange={e => setTech(e.target.checked)} className="peer sr-only" />
              <span className={`grid size-5 shrink-0 place-items-center rounded-md border transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-accent ${tech ? "border-accent bg-accent text-accent-ink" : "border-line-strong bg-base"}`}>{tech && <Check size={14} strokeWidth={2.25} />}</span>
              Technische Infos anhängen <span className="text-xs text-fg3">(ohne Schlüssel)</span>
            </label>
            <details className="mt-2 text-xs text-fg2">
              <summary className="cursor-pointer select-none">Was wird mitgeschickt</summary>
              <pre className="mt-2 max-h-36 overflow-y-auto rounded-lg border border-line bg-base p-3 font-mono text-[11px] leading-5 whitespace-pre-wrap text-fg2">{techInfo.trim()}</pre>
            </details>
            {window.kursWerk?.copyShot && (
              <div className="mt-3 flex flex-wrap items-center gap-3 short:mt-2">
                <button onClick={copyShot} className="inline-flex h-9 items-center gap-2 rounded-[10px] border border-line bg-raised px-3 text-xs transition-colors hover:bg-[#2a2a2d]"><Copy size={14} strokeWidth={1.5} />Bildschirmfoto der letzten Ansicht kopieren</button>
                {shotMsg && <span className="text-xs text-pos">{shotMsg}</span>}
              </div>
            )}
            <div className="mt-2 flex flex-wrap gap-x-4 text-[11px] text-fg3">
              <button onClick={() => { live.diag.clear(); setSys(s => s ? { ...s } : s); }} className="hover:text-fg">Fehlerprotokoll leeren</button>
              {onPrivacy && <button onClick={onPrivacy} className="hover:text-fg">Datenschutz</button>}
            </div>
          </div>
        </Panel>
        <Panel title="2. Nachricht und senden">
          <textarea id="fb" value={text} onChange={e => setText(e.target.value)} placeholder="Wähle links eine Vorlage oder schreib einfach los"
            className="h-[clamp(9rem,calc(100dvh-27rem),22rem)] w-full resize-none rounded-[10px] border border-line bg-base p-3 text-sm leading-6 outline-none transition-colors placeholder:text-fg3 focus:border-line-strong" />
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            <a href={ready ? mailUrl(FEEDBACK_MAIL) : undefined} aria-disabled={!ready}
              className={`inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-fg text-sm font-medium text-page shadow-[inset_0_1px_0_rgba(255,255,255,.4)] ${ready ? "" : "pointer-events-none opacity-30"}`}>
              <Mail size={16} strokeWidth={1.5} />Per E-Mail an Chris
            </a>
            <div className="relative">
              <button onClick={share} disabled={!ready} className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-line bg-raised text-sm font-medium transition-colors hover:bg-[#2a2a2d] disabled:opacity-30">
                <Share2 size={16} strokeWidth={1.5} />Teilen
              </button>
              {shareOpen && ready && (
                <div className="pop absolute inset-x-0 bottom-13 z-30 rounded-xl border border-line-strong bg-raised p-1 shadow-[0_16px_40px_rgba(0,0,0,.5)]">
                  <a href={`https://wa.me/?text=${encodeURIComponent(`${subject}\n\n${body}`)}`} target="_blank" rel="noopener noreferrer" onClick={() => setShareOpen(false)} className="flex h-10 items-center gap-3 rounded-lg px-3 text-sm hover:bg-card"><MessageCircle size={16} strokeWidth={1.5} className="text-fg3" />WhatsApp</a>
                  <a href={mailUrl("")} onClick={() => setShareOpen(false)} className="flex h-10 items-center gap-3 rounded-lg px-3 text-sm hover:bg-card"><Send size={16} strokeWidth={1.5} className="text-fg3" />E-Mail an jemand anderen</a>
                  <button onClick={copy} className="flex h-10 w-full items-center gap-3 rounded-lg px-3 text-left text-sm hover:bg-card"><Copy size={16} strokeWidth={1.5} className="text-fg3" />Text kopieren (für Teams oder Chat)</button>
                </div>
              )}
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-fg3">
            <details className="group">
              <summary className="cursor-pointer select-none text-fg2">Vorschau anzeigen</summary>
              <pre className="mt-2 max-h-40 overflow-y-auto rounded-lg border border-line bg-base p-3 font-mono text-[11px] leading-5 whitespace-pre-wrap text-fg2">{subject}{"\n\n"}{body || "–"}</pre>
            </details>
            {msg ? <span className="text-pos">{msg}</span> : !ready && <span>Erst eine Nachricht schreiben</span>}
          </div>
        </Panel>
      </div>
    </div>
  );
}

function Wordmark({ large }) {
  return (
    <div className="flex items-baseline gap-2">
      <span className="flex items-center gap-2">
        <svg width={large ? 28 : 20} height={large ? 28 : 20} viewBox="0 0 20 20" aria-hidden="true"><rect width="20" height="20" rx="5" fill="#ededed" /><path d="M4 13.5 8 9.5l3 2.5 5-6" fill="none" stroke="#141415" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
        <span className={`${large ? "text-3xl" : "text-[15px]"} font-medium tracking-[-0.01em]`}>{APP_NAME}</span>
      </span>
      <span className="font-mono text-[11px] text-fg3">v{APP_VERSION}</span>
    </div>
  );
}
/* ---------------------------------------------------------------------
   APP-SHELL
--------------------------------------------------------------------- */
const NAV = [["analyse", "Analyse", ChartLine], ["planer", "Anlageplaner", PiggyBank], ["infos", "Infos", BookOpen], ["settings", "Einstellungen", Settings], ["feedback", "Feedback", MessageSquare], ["support", "Unterstützen", Heart]];
export default function App() {
  const [watch, setWatch] = useState(() => store.get("kw_watch", DEFAULT_WATCH));
  const [current, setCurrent] = useState(() => store.get("kw_current", live.hasAnyKey() ? DEFAULT_WATCH[1] : DEFAULT_WATCH[3]));
  const [tab, setTab] = useState("analyse");
  const [settings, setSettings] = useState(() => ({ showTips: true, showSma: true, showTargets: true, ai: "claude", ...store.get("kw_settings", {}) }));
  // Start-Bildschirme: erst Neuigkeiten (einmal je Version), dann Tipps (bis abgeschaltet)
  const [whatsNew, setWhatsNew] = useState(() => store.get("kw_intro_seen", "") !== APP_VERSION);
  const [tips, setTips] = useState(() => !store.get("kw_tips_skip", false));
  const [epoch, setEpoch] = useState(0);
  const [userName, setUserName] = useState(() => store.get("kw_name", ""));
  const [infoStart, setInfoStart] = useState("tipps");
  const saveName = n => { setUserName(n); store.set("kw_name", n); };
  useEffect(() => store.set("kw_settings", settings), [settings]);
  useEffect(() => store.set("kw_watch", watch), [watch]);
  useEffect(() => store.set("kw_current", current), [current]);
  const closeWhatsNew = () => { setWhatsNew(false); store.set("kw_intro_seen", APP_VERSION); };
  const go = async (t, fromNav) => { if (fromNav && t === "infos") setInfoStart("tipps"); if (t === "feedback" && tab !== "feedback") { try { await window.kursWerk?.snap?.(); } catch {} } setTab(t); window.scrollTo({ top: 0 }); };
  const select = r => { setCurrent(r); go("analyse"); };
  const watched = watch.some(w => refId(w) === refId(current));
  const toggleWatch = () => setWatch(w => (watched ? w.filter(x => refId(x) !== refId(current)) : [...w, current]));
  const toSettings = () => go("settings");
  const showTipsAgain = () => { store.del("kw_tips_skip"); setTips(true); };

  return (
    <TipsContext.Provider value={settings.showTips}>
      {whatsNew ? <WhatsNewScreen onClose={closeWhatsNew} name={userName} onName={saveName} /> : tips && <TipsScreen onClose={() => setTips(false)} onSettings={toSettings} name={userName} />}
      <div className="min-h-dvh md:grid md:grid-cols-[272px_minmax(0,1fr)]">
        <div className="hidden border-r border-line bg-base md:block">
          <aside className="sticky top-0 flex h-dvh flex-col px-3 py-5">
            <div className="px-2"><Wordmark /></div>
            <div className="mt-6 px-1"><SearchBox onSelect={select} /></div>
            <div className="mt-6 mb-2 flex items-center justify-between px-3 text-xs text-fg3"><span>Beobachtungsliste</span><span className="num">{watch.length}</span></div>
            <div className="min-h-0 flex-1 overflow-y-auto">
              {watch.length ? <Watchlist key={epoch} list={watch} current={tab === "analyse" ? current : null} onSelect={select} /> : <p className="px-3 text-xs leading-5 text-fg3">Mit dem Stern neben dem Namen merkst du dir Werte.</p>}
            </div>
            <nav className="mt-3 space-y-0.5 border-t border-line pt-3">
              {NAV.map(([id, label, Ico]) => (
                <button key={id} onClick={() => go(id, true)} aria-current={tab === id} className={`flex h-9 w-full items-center gap-2.5 rounded-lg px-3 text-sm transition-colors ${tab === id ? "bg-raised text-fg" : "text-fg2 hover:bg-card hover:text-fg"}`}><Ico {...ICON} />{label}</button>
              ))}
            </nav>
          </aside>
        </div>
        <main className="min-w-0">
          <header className="border-b border-line px-4 pt-4 pb-3 md:hidden">
            <Wordmark />
            {tab === "analyse" && <div className="mt-3 space-y-3"><SearchBox onSelect={select} /><Watchlist key={epoch} compact list={watch} current={current} onSelect={select} /></div>}
          </header>
          <div className="mx-auto max-w-[1400px] px-4 pt-6 pb-28 md:px-8 md:pt-8 md:pb-12 short:md:pt-5 short:md:pb-6">
            {tab === "analyse" && <AnalysisView key={refId(current) + epoch} ref_={current} settings={settings} watched={watched} onToggleWatch={toggleWatch} onSettings={toSettings} name={userName} onName={saveName} />}
            {tab === "planer" && <PlannerView watch={watch} ai={settings.ai} onSettings={toSettings} />}
            {tab === "infos" && <InfoView key={infoStart} start={infoStart} onSettings={toSettings} onShowTips={showTipsAgain} />}
            {tab === "settings" && <SettingsView settings={settings} setSettings={setSettings} onIntro={() => setWhatsNew(true)} onKeysSaved={() => setEpoch(e => e + 1)} name={userName} onName={saveName} onPrivacy={() => { setInfoStart("datenschutz"); go("infos"); }} />}
            {tab === "support" && <SupportView name={userName} />}
            {tab === "feedback" && <FeedbackView current={current} settings={settings} onPrivacy={() => { setInfoStart("datenschutz"); go("infos"); }} />}
          </div>
        </main>
      </div>
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-base/95 backdrop-blur md:hidden" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
        <div className="grid grid-cols-6">
          {NAV.map(([id, label, Ico]) => <button key={id} onClick={() => go(id, true)} className={`flex h-16 flex-col items-center justify-center gap-1 text-[11px] transition-colors ${tab === id ? "text-fg" : "text-fg3"}`}><Ico size={20} strokeWidth={1.5} />{label}</button>)}
        </div>
      </nav>
    </TipsContext.Provider>
  );
}

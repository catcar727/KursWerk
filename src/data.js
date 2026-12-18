/* =====================================================================
   KursWerk – Datenschicht
   Kombiniert vier kostenlose Quellen direkt aus dem Browser:
     Finnhub      – Kurs, Profil, Kennzahlen, Analysten, News     (Schlüssel)
     Twelve Data  – Kursverlauf für den Chart, Suche              (Schlüssel, Suche ohne)
     Alpha Vantage– Quartalszahlen, Kursziel, News-Stimmung, ETF  (Schlüssel)
     CoinGecko    – Kryptowährungen                                (ohne Schlüssel, Demo-Schlüssel optional)
   Jede Abfrage wird im Browser zwischengespeichert (localStorage).
   Fällt eine Quelle aus oder ist ihr Tageslimit erreicht, nutzt die App
   die nächste Quelle in der Liste.
   ===================================================================== */

/* ---------- Schlüssel & Einstellungen (nur lokal im Browser) ---------- */
export const PROVIDERS = {
  finnhub: { name: "Finnhub", url: "https://finnhub.io/register", hint: "Kurs, Kennzahlen, Analysten, News" },
  twelvedata: { name: "Twelve Data", url: "https://twelvedata.com/pricing", hint: "Kursverlauf für den Chart" },
  alphavantage: { name: "Alpha Vantage", url: "https://www.alphavantage.co/support/#api-key", hint: "Quartalszahlen, Kursziel, Stimmung" },
  coingecko: { name: "CoinGecko", url: "https://www.coingecko.com/en/api/pricing", hint: "Kryptowährungen, Schlüssel optional" },
  gemini: { name: "Google Gemini", url: "https://aistudio.google.com/apikey", hint: "KI-Einschätzung direkt in der App, optional", ai: true }
};
export const DATA_PROVIDERS = Object.keys(PROVIDERS).filter(k => !PROVIDERS[k].ai);

export const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  del(k) { try { localStorage.removeItem(k); } catch {} }
};
export const getKeys = () => ({ finnhub: "", twelvedata: "", alphavantage: "", coingecko: "", gemini: "", ...store.get("kw_keys", {}) });
export const setKeys = k => store.set("kw_keys", k);
export const hasAnyKey = () => { const k = getKeys(); return DATA_PROVIDERS.some(p => k[p]); };

/* ---------- Fehlerarten ---------- */
export class LimitError extends Error { constructor(p) { super(`${PROVIDERS[p].name}: Abruflimit erreicht`); this.provider = p; this.kind = "limit"; } }
export class KeyError extends Error { constructor(p, msg) { super(msg || `${PROVIDERS[p].name}: Schlüssel fehlt`); this.provider = p; this.kind = "key"; } }
export class DataError extends Error { constructor(p, msg) { super(`${PROVIDERS[p].name}: ${msg}`); this.provider = p; this.kind = "data"; } }

/* ---------- Cache ---------- */
const MIN = 60e3, HOUR = 60 * MIN, DAY = 24 * HOUR;
const CACHE_PREFIX = "kwc:";
function cacheGet(key, ttl) {
  const e = store.get(CACHE_PREFIX + key, null);
  return e && Date.now() - e.t < ttl ? e : null;
}
function cacheSet(key, v) {
  try { localStorage.setItem(CACHE_PREFIX + key, JSON.stringify({ t: Date.now(), v })); }
  catch { clearCache(true); try { localStorage.setItem(CACHE_PREFIX + key, JSON.stringify({ t: Date.now(), v })); } catch {} }
}
export function clearCache(onlyOld = false) {
  try {
    const ks = [];
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith(CACHE_PREFIX)) ks.push(k); }
    ks.forEach(k => { if (!onlyOld || Date.now() - (store.get(k, {}).t || 0) > DAY) localStorage.removeItem(k); });
  } catch {}
}

/* ---------- HTTP mit Provider-Fehlerbehandlung ---------- */
/* ---------- Fehlerprotokoll für Feedback (ohne Schlüssel) ---------- */
const cleanUrl = u => { try { const x = new URL(u); const f = x.searchParams.get("function"); return x.host + x.pathname + (f ? `?function=${f}` : ""); } catch { return ""; } };
export const diag = {
  push(e) { const l = store.get("kw_diag", []); l.unshift({ t: Date.now(), ...e }); store.set("kw_diag", l.slice(0, 20)); },
  list() { return store.get("kw_diag", []); },
  ok(p) { const o = store.get("kw_diag_ok", {}); o[p] = Date.now(); store.set("kw_diag_ok", o); },
  okMap() { return store.get("kw_diag_ok", {}); },
  clear() { store.del("kw_diag"); },
  cacheCount() { let n = 0; try { for (let i = 0; i < localStorage.length; i++) if (localStorage.key(i).startsWith(CACHE_PREFIX)) n++; } catch {} return n; }
};
async function http(provider, url, ttl) {
  try { const r = await httpRaw(provider, url, ttl); if (!r.cached) diag.ok(provider); return r; }
  catch (e) { diag.push({ provider, kind: e.kind || "data", msg: String(e.message || e).slice(0, 120), url: cleanUrl(url) }); throw e; }
}
async function httpRaw(provider, url, ttl) {
  const hit = cacheGet(url, ttl);
  if (hit) return { json: hit.v, at: hit.t, cached: true };
  let res;
  try { res = await fetch(url, provider === "coingecko" ? {} : {}); }
  catch { throw new DataError(provider, "nicht erreichbar (Internet oder Browser blockiert)"); }
  if (res.status === 429) throw new LimitError(provider);
  if (res.status === 401 || res.status === 403) throw new KeyError(provider, `${PROVIDERS[provider].name}: Schlüssel ungültig oder Daten nicht im Gratis-Tarif`);
  if (!res.ok) throw new DataError(provider, `Fehler ${res.status}`);
  const json = await res.json();
  // Anbieter-spezifische Fehler im JSON
  if (provider === "alphavantage") {
    if (json.Note || (json.Information && /limit|rate|premium/i.test(json.Information))) throw new LimitError(provider);
    if (json["Error Message"]) throw new DataError(provider, "Wert nicht gefunden");
    if (json.Information) throw new DataError(provider, json.Information.slice(0, 80));
  }
  if (provider === "twelvedata" && json.status === "error") {
    if (json.code === 429) throw new LimitError(provider);
    if (json.code === 401 || json.code === 403) throw new KeyError(provider, `${PROVIDERS[provider].name}: ${json.code === 403 ? "nicht im Gratis-Tarif" : "Schlüssel ungültig"}`);
    throw new DataError(provider, json.message ? json.message.slice(0, 80) : "Fehler");
  }
  if (provider === "finnhub" && json && json.error) throw new KeyError(provider, `Finnhub: ${json.error}`);
  cacheSet(url, json);
  return { json, at: Date.now(), cached: false };
}
const need = p => { const k = getKeys()[p]; if (!k && p !== "coingecko") throw new KeyError(p); return k; };

/* ---------- Symbol-Übersetzung je Anbieter ---------- */
const EX = { XETR: { fh: ".DE", av: ".DEX", cur: "EUR" }, XFRA: { fh: ".F", av: ".FRK", cur: "EUR" }, LSE: { fh: ".L", av: ".LON", cur: "GBP" }, XLON: { fh: ".L", av: ".LON", cur: "GBP" }, XSWX: { fh: ".SW", av: ".SWX", cur: "CHF" }, XAMS: { fh: ".AS", av: ".AMS", cur: "EUR" }, XPAR: { fh: ".PA", av: ".PAR", cur: "EUR" } };
const fhSym = r => r.symbol + (EX[r.mic]?.fh || "");
const avSym = r => r.symbol + (EX[r.mic]?.av || "");
const tdParams = r => r.kind === "crypto" ? `symbol=${encodeURIComponent((r.symbol || "BTC").toUpperCase() + "/USD")}` : `symbol=${encodeURIComponent(r.symbol)}${r.mic ? `&mic_code=${r.mic}` : ""}`;

/* Abfolge mehrerer Quellen: die erste, die klappt, gewinnt */
async function firstOf(tasks) {
  const errors = [];
  for (const [provider, fn] of tasks) {
    try { const out = await fn(); if (out != null) return { ...out, provider }; }
    catch (e) { errors.push(e); }
  }
  const err = new Error(errors.map(e => e.message).join(" · ") || "Keine Quelle verfügbar");
  err.errors = errors;
  err.kind = errors.some(e => e.kind === "limit") ? "limit" : errors.some(e => e.kind === "key") ? "key" : "data";
  throw err;
}
const num = v => (v == null || v === "None" || v === "-" || v === "" ? null : Number.isFinite(+v) ? +v : null);

/* =====================================================================
   SUCHE
   ===================================================================== */
export async function search(q) {
  q = q.trim();
  if (q.length < 1) return [];
  const out = [];
  // Twelve Data: Suche funktioniert ohne Schlüssel
  try {
    const { json } = await http("twelvedata", `https://api.twelvedata.com/symbol_search?symbol=${encodeURIComponent(q)}&outputsize=12`, HOUR);
    (json.data || [])
      .filter(d => /Common Stock|ETF|Depositary/i.test(d.instrument_type))
      .slice(0, 8)
      .forEach(d => out.push({ kind: /ETF/i.test(d.instrument_type) ? "etf" : "stock", symbol: d.symbol, mic: d.mic_code, exchange: d.exchange, name: d.instrument_name, currency: d.currency, country: d.country }));
  } catch {
    // Ausweichen auf Finnhub
    try {
      const k = need("finnhub");
      const { json } = await http("finnhub", `https://finnhub.io/api/v1/search?q=${encodeURIComponent(q)}&token=${k}`, HOUR);
      (json.result || []).filter(d => !d.symbol.includes(".") || d.symbol.endsWith(".DE")).slice(0, 8).forEach(d => {
        const de = d.symbol.endsWith(".DE");
        out.push({ kind: /ETP|ETF/i.test(d.type) ? "etf" : "stock", symbol: d.symbol.replace(/\.DE$/, ""), mic: de ? "XETR" : "", exchange: de ? "Xetra" : "USA", name: d.description, currency: de ? "EUR" : "USD" });
      });
    } catch {}
  }
  // CoinGecko: Kryptowährungen
  try {
    const k = getKeys().coingecko;
    const { json } = await http("coingecko", `https://api.coingecko.com/api/v3/search?query=${encodeURIComponent(q)}${k ? `&x_cg_demo_api_key=${k}` : ""}`, HOUR);
    (json.coins || []).slice(0, 4).forEach(c => out.push({ kind: "crypto", symbol: c.symbol.toUpperCase(), cgId: c.id, exchange: "Krypto", name: c.name, currency: "USD", rank: c.market_cap_rank }));
  } catch {}
  return out;
}

/* =====================================================================
   EINZELNE DATENBEREICHE
   Jede Funktion liefert { data, provider, at } oder wirft einen Fehler.
   ===================================================================== */

/* ---- Kurs & Stammdaten ---- */
export function loadQuote(r) {
  if (r.kind === "crypto") return firstOf([
    ["coingecko", async () => {
      const k = getKeys().coingecko;
      const { json, at } = await http("coingecko", `https://api.coingecko.com/api/v3/coins/${r.cgId}?localization=false&tickers=false&community_data=false&developer_data=false&sparkline=false${k ? `&x_cg_demo_api_key=${k}` : ""}`, 2 * MIN);
      const m = json.market_data;
      return { at, data: {
        name: json.name, price: m.current_price.usd, prevClose: m.current_price.usd / (1 + (m.price_change_percentage_24h || 0) / 100),
        changePct: m.price_change_percentage_24h, currency: "USD", exchange: "Krypto · rund um die Uhr",
        crypto: { marketCap: m.market_cap.usd, volume: m.total_volume.usd, ath: m.ath.usd, athChange: m.ath_change_percentage.usd, athDate: m.ath_date?.usd, supply: m.circulating_supply, maxSupply: m.max_supply, rank: json.market_cap_rank, change7d: m.price_change_percentage_7d, change1y: m.price_change_percentage_1y }
      } };
    }],
    ["twelvedata", async () => quoteTD(r)]
  ]);
  return firstOf([
    ["finnhub", async () => {
      const k = need("finnhub");
      const { json, at } = await http("finnhub", `https://finnhub.io/api/v1/quote?symbol=${encodeURIComponent(fhSym(r))}&token=${k}`, 2 * MIN);
      if (!json.c) throw new DataError("finnhub", "kein Kurs für diesen Wert");
      return { at, data: { price: json.c, prevClose: json.pc, changePct: json.dp, high: json.h, low: json.l, time: json.t * 1000, currency: r.currency || EX[r.mic]?.cur || "USD" } };
    }],
    ["twelvedata", async () => quoteTD(r)],
    ["alphavantage", async () => {
      const k = need("alphavantage");
      const { json, at } = await http("alphavantage", `https://www.alphavantage.co/query?function=GLOBAL_QUOTE&symbol=${encodeURIComponent(avSym(r))}&apikey=${k}`, 10 * MIN);
      const g = json["Global Quote"];
      if (!g || !g["05. price"]) throw new DataError("alphavantage", "kein Kurs");
      return { at, data: { price: +g["05. price"], prevClose: +g["08. previous close"], changePct: parseFloat(g["10. change percent"]), currency: r.currency || EX[r.mic]?.cur || "USD" } };
    }]
  ]);
}
async function quoteTD(r) {
  const k = need("twelvedata");
  const { json, at } = await http("twelvedata", `https://api.twelvedata.com/quote?${tdParams(r)}&apikey=${k}`, 2 * MIN);
  return { at, data: { name: json.name, price: +json.close, prevClose: +json.previous_close, changePct: +json.percent_change, currency: json.currency || r.currency, exchange: json.exchange, high52: num(json.fifty_two_week?.high), low52: num(json.fifty_two_week?.low) } };
}

/* ---- Profil & Kennzahlen (Aktien/ETFs) ---- */
export function loadProfile(r) {
  return firstOf([
    ["finnhub", async () => {
      const k = need("finnhub"), s = encodeURIComponent(fhSym(r));
      const [p, m] = await Promise.all([
        http("finnhub", `https://finnhub.io/api/v1/stock/profile2?symbol=${s}&token=${k}`, DAY),
        http("finnhub", `https://finnhub.io/api/v1/stock/metric?symbol=${s}&metric=all&token=${k}`, 6 * HOUR)
      ]);
      const mt = m.json.metric || {};
      if (!p.json.name && !mt["52WeekHigh"]) throw new DataError("finnhub", "keine Kennzahlen");
      let peg = null; // PEG gibt es nur bei Alpha Vantage (gleicher, zwischengespeicherter Abruf wie das Kursziel)
      if (r.kind === "stock" && getKeys().alphavantage) { try { peg = num((await overviewAV(r)).data.PEGRatio); } catch {} }
      return { at: Math.min(p.at, m.at), data: {
        name: p.json.name, logo: p.json.logo, industry: p.json.finnhubIndustry, currency: p.json.currency,
        marketCap: p.json.marketCapitalization ? p.json.marketCapitalization * 1e6 : null,
        pe: num(mt.peTTM ?? mt.peBasicExclExtraTTM ?? mt.peNormalizedAnnual), high52: num(mt["52WeekHigh"]), low52: num(mt["52WeekLow"]),
        divYield: num(mt.currentDividendYieldTTM ?? mt.dividendYieldIndicatedAnnual), epsGrowth: num(mt.epsGrowthTTMYoy), revGrowth: num(mt.revenueGrowthTTMYoy), peg
      } };
    }],
    ["alphavantage", async () => {
      const o = await overviewAV(r);
      return { at: o.at, data: { name: o.data.Name, industry: o.data.Industry, currency: o.data.Currency, marketCap: num(o.data.MarketCapitalization), pe: num(o.data.PERatio), peg: num(o.data.PEGRatio), high52: num(o.data["52WeekHigh"]), low52: num(o.data["52WeekLow"]), divYield: num(o.data.DividendYield) != null ? num(o.data.DividendYield) * 100 : null } };
    }]
  ]);
}
async function overviewAV(r) {
  const k = need("alphavantage");
  const { json, at } = await http("alphavantage", `https://www.alphavantage.co/query?function=OVERVIEW&symbol=${encodeURIComponent(avSym(r))}&apikey=${k}`, DAY);
  if (!json.Symbol) throw new DataError("alphavantage", "keine Unternehmensdaten");
  return { at, data: json };
}

/* ---- Analysten-Empfehlungen ---- */
export function loadAnalysts(r) {
  return firstOf([
    ["finnhub", async () => {
      const k = need("finnhub");
      const { json, at } = await http("finnhub", `https://finnhub.io/api/v1/stock/recommendation?symbol=${encodeURIComponent(fhSym(r))}&token=${k}`, 12 * HOUR);
      const x = json[0]; if (!x) throw new DataError("finnhub", "keine Empfehlungen");
      return { at, data: { buy: x.strongBuy + x.buy, hold: x.hold, sell: x.sell + x.strongSell, period: x.period } };
    }],
    ["alphavantage", async () => {
      const o = await overviewAV(r), d = o.data;
      const buy = (num(d.AnalystRatingStrongBuy) || 0) + (num(d.AnalystRatingBuy) || 0), hold = num(d.AnalystRatingHold) || 0, sell = (num(d.AnalystRatingSell) || 0) + (num(d.AnalystRatingStrongSell) || 0);
      if (!buy && !hold && !sell) throw new DataError("alphavantage", "keine Empfehlungen");
      return { at: o.at, data: { buy, hold, sell } };
    }]
  ]);
}

/* ---- Kursziel (Gratis nur Durchschnitt über Alpha Vantage) ---- */
export function loadTarget(r) {
  return firstOf([
    ["alphavantage", async () => {
      const o = await overviewAV(r), avg = num(o.data.AnalystTargetPrice);
      if (!avg) throw new DataError("alphavantage", "kein Kursziel");
      return { at: o.at, data: { avg } };
    }],
    ["finnhub", async () => { // Premium – klappt nur mit Bezahlschlüssel
      const k = need("finnhub");
      const { json, at } = await http("finnhub", `https://finnhub.io/api/v1/stock/price-target?symbol=${encodeURIComponent(fhSym(r))}&token=${k}`, DAY);
      if (!json.targetMean) throw new DataError("finnhub", "kein Kursziel");
      return { at, data: { avg: json.targetMean, low: json.targetLow, high: json.targetHigh } };
    }]
  ]);
}

/* ---- Quartalszahlen ---- */
export function loadFundamentals(r) {
  return firstOf([
    ["alphavantage", async () => {
      const k = need("alphavantage"), s = encodeURIComponent(avSym(r));
      const inc = await http("alphavantage", `https://www.alphavantage.co/query?function=INCOME_STATEMENT&symbol=${s}&apikey=${k}`, DAY);
      let eps = null;
      try { eps = await http("alphavantage", `https://www.alphavantage.co/query?function=EARNINGS&symbol=${s}&apikey=${k}`, DAY); } catch {}
      const q = (inc.json.quarterlyReports || []).slice(0, 5);
      if (q.length < 2) throw new DataError("alphavantage", "keine Quartalszahlen");
      const epsMap = Object.fromEntries((eps?.json.quarterlyEarnings || []).map(e => [e.fiscalDateEnding, num(e.reportedEPS)]));
      return { at: inc.at, data: { quarters: q.map(x => ({ date: x.fiscalDateEnding, revenue: num(x.totalRevenue), netIncome: num(x.netIncome), eps: epsMap[x.fiscalDateEnding] ?? null })), currency: q[0].reportedCurrency } };
    }],
    ["finnhub", async () => {
      const k = need("finnhub");
      const { json, at } = await http("finnhub", `https://finnhub.io/api/v1/stock/earnings?symbol=${encodeURIComponent(fhSym(r))}&token=${k}`, DAY);
      if (!json.length) throw new DataError("finnhub", "keine Quartalszahlen");
      return { at, data: { quarters: json.slice(0, 5).map(e => ({ date: e.period, revenue: null, netIncome: null, eps: e.actual, epsEstimate: e.estimate, surprise: e.surprisePercent })), epsOnly: true } };
    }]
  ]);
}

/* ---- ETF-Profil ---- */
export function loadEtf(r) {
  return firstOf([
    ["alphavantage", async () => {
      const k = need("alphavantage");
      const { json, at } = await http("alphavantage", `https://www.alphavantage.co/query?function=ETF_PROFILE&symbol=${encodeURIComponent(avSym(r))}&apikey=${k}`, DAY);
      if (!json.net_assets && !json.holdings) throw new DataError("alphavantage", "keine ETF-Daten für diesen Börsenplatz");
      return { at, data: {
        aum: num(json.net_assets), ter: num(json.net_expense_ratio) != null ? num(json.net_expense_ratio) * 100 : null,
        holdingsCount: (json.holdings || []).length || null, dividendYield: num(json.dividend_yield),
        top: (json.holdings || []).slice(0, 6).map(h => [h.description || h.symbol, num(h.weight) * 100]),
        sectors: (json.sectors || []).slice(0, 5).map(s => [s.sector, num(s.weight) * 100])
      } };
    }]
  ]);
}

/* ---- News & Stimmung ---- */
export function loadNews(r) {
  if (r.kind === "crypto") return firstOf([
    ["alphavantage", async () => newsAV(`CRYPTO:${r.symbol}`)]
  ]);
  return firstOf([
    ["alphavantage", async () => newsAV(avSym(r).replace(/\..*$/, ""))],
    ["finnhub", async () => {
      const k = need("finnhub"), to = new Date(), from = new Date(Date.now() - 7 * DAY), f = d => d.toISOString().slice(0, 10);
      const { json, at } = await http("finnhub", `https://finnhub.io/api/v1/company-news?symbol=${encodeURIComponent(fhSym(r))}&from=${f(from)}&to=${f(to)}&token=${k}`, 2 * HOUR);
      if (!json.length) throw new DataError("finnhub", "keine News");
      return { at, data: { score: null, items: json.slice(0, 6).map(n => ({ title: n.headline, source: n.source, time: n.datetime * 1000, url: n.url })) } };
    }]
  ]);
}
async function newsAV(ticker) {
  const k = need("alphavantage");
  const { json, at } = await http("alphavantage", `https://www.alphavantage.co/query?function=NEWS_SENTIMENT&tickers=${encodeURIComponent(ticker)}&limit=50&apikey=${k}`, 6 * HOUR);
  const feed = json.feed || [];
  if (!feed.length) throw new DataError("alphavantage", "keine News");
  const scores = feed.map(f => (f.ticker_sentiment || []).find(t => t.ticker === ticker)).filter(Boolean).map(t => +t.ticker_sentiment_score);
  const avg = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null;
  const parseT = s => new Date(`${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}T${s.slice(9, 11)}:${s.slice(11, 13)}:00Z`).getTime();
  return { at, data: {
    score: avg == null ? null : Math.round(Math.max(0, Math.min(100, 50 + avg * 140))), // −0,35…+0,35 → 0…100
    count: scores.length,
    items: feed.slice(0, 6).map(f => ({ title: f.title, source: f.source, time: parseT(f.time_published), url: f.url }))
  } };
}

/* ---- Kursverlauf ----
   range: 1T | 1W | 1M | 1J | 5J  →  [{ t: ms, p: Kurs }] aufsteigend */
const TD_RANGE = { "1T": ["5min", 80, 5 * MIN], "1W": ["1h", 40, 30 * MIN], "1M": ["1day", 23, HOUR], "1J": ["1day", 460, 6 * HOUR], "5J": ["1week", 262, DAY] };
const CG_DAYS = { "1T": 1, "1W": 7, "1M": 30, "1J": 365 };
export function loadSeries(r, range) {
  const td = ["twelvedata", async () => {
    const k = need("twelvedata"), [iv, n, ttl] = TD_RANGE[range];
    const { json, at } = await http("twelvedata", `https://api.twelvedata.com/time_series?${tdParams(r)}&interval=${iv}&outputsize=${n}&apikey=${k}`, ttl);
    const v = (json.values || []).map(x => ({ t: new Date(x.datetime.replace(" ", "T")).getTime(), p: +x.close })).reverse();
    if (v.length < 2) throw new DataError("twelvedata", "keine Kursdaten");
    return { at, data: v };
  }];
  if (r.kind === "crypto") {
    const cg = ["coingecko", async () => {
      if (!CG_DAYS[range]) throw new DataError("coingecko", "5 Jahre nur mit Twelve Data");
      const k = getKeys().coingecko;
      const { json, at } = await http("coingecko", `https://api.coingecko.com/api/v3/coins/${r.cgId}/market_chart?vs_currency=usd&days=${CG_DAYS[range]}${range === "1J" ? "&interval=daily" : ""}${k ? `&x_cg_demo_api_key=${k}` : ""}`, range === "1T" ? 5 * MIN : HOUR);
      return { at, data: (json.prices || []).map(([t, p]) => ({ t, p })) };
    }];
    return firstOf(range === "5J" ? [td, cg] : [cg, td]);
  }
  const av = ["alphavantage", async () => {
    const k = need("alphavantage"), s = encodeURIComponent(avSym(r));
    const fn = { "1M": ["TIME_SERIES_DAILY", "Time Series (Daily)", 23], "1J": ["TIME_SERIES_WEEKLY", "Weekly Time Series", 53], "5J": ["TIME_SERIES_WEEKLY", "Weekly Time Series", 262] }[range];
    if (!fn) throw new DataError("alphavantage", "Tagesverlauf nur mit Twelve Data");
    const { json, at } = await http("alphavantage", `https://www.alphavantage.co/query?function=${fn[0]}&symbol=${s}&apikey=${k}`, 6 * HOUR);
    const obj = json[fn[1]] || {};
    const v = Object.entries(obj).slice(0, fn[2]).map(([d, x]) => ({ t: new Date(d).getTime(), p: +x["4. close"] })).reverse();
    if (v.length < 2) throw new DataError("alphavantage", "keine Kursdaten");
    return { at, data: v, weekly: fn[0] !== "TIME_SERIES_DAILY" };
  }];
  return firstOf([td, av]);
}

/* =====================================================================
   SCHLÜSSEL TESTEN
   ===================================================================== */
export async function testKey(p, key) {
  const urls = {
    finnhub: `https://finnhub.io/api/v1/quote?symbol=AAPL&token=${key}`,
    twelvedata: `https://api.twelvedata.com/api_usage?apikey=${key}`,
    alphavantage: `https://www.alphavantage.co/query?function=GLOBAL_QUOTE&symbol=IBM&apikey=${key}`,
    coingecko: `https://api.coingecko.com/api/v3/ping${key ? `?x_cg_demo_api_key=${key}` : ""}`,
    gemini: `https://generativelanguage.googleapis.com/v1beta/models?key=${key}`
  };
  const res = await fetch(urls[p]).catch(() => null);
  if (!res) return { ok: false, msg: "Nicht erreichbar" };
  if (res.status === 429) return { ok: true, msg: "Gültig, Limit gerade erreicht" };
  if (!res.ok) return { ok: false, msg: `Abgelehnt (${res.status})` };
  const j = await res.json().catch(() => ({}));
  if (p === "alphavantage" && (j["Error Message"] || (j.Information && /invalid|apikey/i.test(j.Information)))) return { ok: false, msg: "Schlüssel ungültig" };
  if (p === "alphavantage" && (j.Note || j.Information)) return { ok: true, msg: "Gültig, Tageslimit erreicht" };
  if (p === "twelvedata" && j.status === "error") return { ok: false, msg: "Schlüssel ungültig" };
  if (p === "finnhub" && j.error) return { ok: false, msg: "Schlüssel ungültig" };
  return { ok: true, msg: "Verbunden" };
}

/* =====================================================================
   GOOGLE GEMINI – KI-Einschätzung direkt in der App (Gratis-Stufe)
   Versucht zuerst mit Google-Suche (aktuelle Quellen), sonst ohne.
   ===================================================================== */
const GEMINI_MODELS = ["gemini-flash-latest", "gemini-2.5-flash"];
export async function askGemini(prompt) {
  const k = getKeys().gemini;
  if (!k) throw new KeyError("gemini", "Gemini: Schlüssel fehlt");
  let lastErr = null;
  for (const m of GEMINI_MODELS) {
    for (const search of [true, false]) {
      const body = { contents: [{ role: "user", parts: [{ text: prompt }] }], ...(search ? { tools: [{ google_search: {} }] } : {}) };
      let res;
      try {
        res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent?key=${encodeURIComponent(k)}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      } catch { throw new DataError("gemini", "nicht erreichbar"); }
      if (res.status === 429) { lastErr = new LimitError("gemini"); continue; }
      const j = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = j?.error?.message || "";
        if (/api key/i.test(msg)) throw new KeyError("gemini", "Gemini: Schlüssel ungültig");
        lastErr = new DataError("gemini", msg.slice(0, 80) || `Fehler ${res.status}`);
        if (res.status === 404) break; // Modell gibt es nicht → nächstes Modell
        continue;
      }
      const c = j.candidates?.[0];
      const text = (c?.content?.parts || []).map(x => x.text || "").join("").trim();
      if (!text) { lastErr = new DataError("gemini", "leere Antwort"); continue; }
      const sources = (c.groundingMetadata?.groundingChunks || []).map(g => g.web).filter(w => w && /^https?:/.test(w.uri)).map(w => ({ title: w.title || w.uri, url: w.uri }));
      diag.ok("gemini");
      return { text, sources, model: m, search, at: Date.now() };
    }
  }
  const err = lastErr || new DataError("gemini", "keine Antwort");
  diag.push({ provider: "gemini", kind: err.kind || "data", msg: err.message, url: "generativelanguage.googleapis.com" });
  throw err;
}

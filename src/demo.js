/* KursWerk – Demo-Daten (nur solange keine Schlüssel eingetragen sind).
   Ausgedachte, realistische Werte im selben Format wie die echte Datenschicht. */

function mulberry32(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const gauss = r => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
function genDaily(seed, last, vol, phases) {
  const r = mulberry32(seed), l = [0];
  phases.forEach(p => { for (let i = 0; i < p.days; i++) l.push(l[l.length - 1] + p.drift + vol * gauss(r)); });
  const o = Math.log(last) - l[l.length - 1];
  return l.map(x => Math.exp(x + o));
}

const D = {
  AAPL: { price: 248.3, prev: 245.1, cur: "USD", seed: 11, vol: 0.016, phases: [{ days: 800, drift: 0.0006 }, { days: 200, drift: -0.0004 }, { days: 260, drift: 0.0011 }],
    profile: { name: "Apple Inc.", industry: "Technologie", marketCap: 3.68e12, pe: 33.1, peg: 2.6, divYield: 0.4 },
    analysts: { buy: 26, hold: 12, sell: 3 }, target: { avg: 265, low: 200, high: 325 },
    quarters: [["2026-09-27", 102.5e9, 27.6e9, 1.85], ["2026-06-28", 94.0e9, 23.4e9, 1.57], ["2026-03-29", 95.4e9, 24.8e9, 1.65], ["2025-12-27", 124.3e9, 36.3e9, 2.40], ["2025-09-27", 94.9e9, 24.8e9, 1.64]],
    news: 64 },
  NVDA: { price: 182.4, prev: 178.95, cur: "USD", seed: 23, vol: 0.028, phases: [{ days: 600, drift: 0.0025 }, { days: 300, drift: 0.0016 }, { days: 120, drift: -0.0012 }, { days: 240, drift: 0.0014 }],
    profile: { name: "NVIDIA Corp.", industry: "Halbleiter", marketCap: 4.45e12, pe: 45.2, peg: 1.1, divYield: 0.02 },
    analysts: { buy: 49, hold: 7, sell: 2 }, target: { avg: 235, low: 160, high: 300 },
    quarters: [["2026-10-26", 57.0e9, 31.9e9, 1.30], ["2026-07-27", 46.7e9, 26.4e9, 1.05], ["2026-04-27", 44.1e9, 18.8e9, 0.76], ["2026-01-26", 39.3e9, 22.1e9, 0.89], ["2025-10-26", 35.1e9, 19.3e9, 0.81]],
    news: 72 },
  EUNL: { price: 108.42, prev: 108.05, cur: "EUR", seed: 37, vol: 0.008, phases: [{ days: 700, drift: 0.0004 }, { days: 150, drift: -0.0003 }, { days: 410, drift: 0.0006 }],
    profile: { name: "iShares Core MSCI World UCITS ETF" },
    etf: { aum: 105e9, ter: 0.2, holdingsCount: 1320, top: [["NVIDIA", 5.3], ["Apple", 4.6], ["Microsoft", 4.2], ["Amazon", 2.6], ["Alphabet A", 2.0], ["Meta", 1.7]], sectors: [["Technologie", 27], ["Finanzen", 16], ["Industrie", 11], ["Gesundheit", 10], ["Konsum", 10]] },
    news: 58 },
  BTC: { price: 87450, prev: 89310, cur: "USD", seed: 37, vol: 0.022, phases: [{ days: 700, drift: 0.0012 }, { days: 380, drift: 0.001 }, { days: 120, drift: 0.0012 }, { days: 60, drift: -0.005 }],
    crypto: { marketCap: 1.74e12, volume: 38.2e9, ath: 121616, athChange: -28.1, supply: 19.93e6, maxSupply: 21e6, rank: 1 },
    news: 36 }
};
const NEWS = {
  AAPL: ["Apple übertrifft Erwartungen bei Services-Umsatz", "iPhone-Nachfrage in China bleibt Thema", "Analysten heben Kursziele nach Quartalszahlen an"],
  NVDA: ["Rechenzentrumsumsatz wächst weiter kräftig", "Neue Chip-Generation laut Management ausverkauft", "Exportbeschränkungen bleiben ein Risiko"],
  EUNL: ["Globale Aktienmärkte profitieren von sinkenden Zinsen", "Tech-Schwergewichte prägen den Weltindex", "Sparpläne auf Welt-ETFs bleiben beliebt"],
  BTC: ["Abflüsse aus Bitcoin-ETFs belasten den Kurs", "Gewinnmitnahmen nach dem Allzeithoch", "Institutionelle Nachfrage bleibt langfristig Treiber"]
};

export const DEMO_IDS = Object.keys(D);
export const isDemoRef = r => DEMO_IDS.includes(r.kind === "crypto" ? r.symbol : r.symbol);

const cache = {};
function daily(id) {
  if (cache[id]) return cache[id];
  const d = D[id], v = genDaily(d.seed, d.price, d.vol, d.phases), now = Date.now(), step = id === "BTC" ? 864e5 : 864e5 * 7 / 5;
  return (cache[id] = v.map((p, i) => ({ t: now - (v.length - 1 - i) * step, p })));
}

const ok = data => Promise.resolve({ data, provider: "demo", at: Date.now() });
const none = () => Promise.reject(Object.assign(new Error("In den Demo-Daten nicht enthalten"), { kind: "data" }));

export const demo = {
  loadQuote: r => { const d = D[r.symbol]; return ok({ name: d.profile?.name || "Bitcoin", price: d.price, prevClose: d.prev, changePct: (d.price / d.prev - 1) * 100, currency: d.cur, crypto: d.crypto }); },
  loadProfile: r => D[r.symbol].profile ? ok({ ...D[r.symbol].profile }) : none(),
  loadAnalysts: r => D[r.symbol].analysts ? ok(D[r.symbol].analysts) : none(),
  loadTarget: r => D[r.symbol].target ? ok(D[r.symbol].target) : none(),
  loadFundamentals: r => D[r.symbol].quarters ? ok({ quarters: D[r.symbol].quarters.map(([date, revenue, netIncome, eps]) => ({ date, revenue, netIncome, eps })), currency: "USD" }) : none(),
  loadEtf: r => D[r.symbol].etf ? ok(D[r.symbol].etf) : none(),
  loadNews: r => ok({ score: D[r.symbol].news, count: 24, items: NEWS[r.symbol].map((title, i) => ({ title, source: "Demo", time: Date.now() - (i + 1) * 3 * 36e5, url: "" })) }),
  loadSeries: (r, range) => {
    const s = daily(r.symbol), d = D[r.symbol];
    if (range === "1T" || range === "1W") {
      const n = range === "1T" ? 78 : 40, rnd = mulberry32(d.seed + n), out = [d.prev];
      for (let i = 1; i < n; i++) out.push(out[i - 1] * Math.exp((d.vol / (range === "1T" ? 7 : 3)) * gauss(rnd)));
      const k = Math.log(d.price) - Math.log(out[n - 1]), span = range === "1T" ? 6.5 * 36e5 : 5 * 864e5, now = Date.now();
      return ok(out.map((p, i) => ({ t: now - span + (span * i) / (n - 1), p: p * Math.exp(k * (i / (n - 1))) })));
    }
    if (range === "1M") return ok(s.slice(-23));
    if (range === "1J") return ok(s.slice(-460));
    return ok(s.filter((_, i) => (s.length - 1 - i) % 5 === 0)).then(x => ({ ...x, weekly: true }));
  }
};

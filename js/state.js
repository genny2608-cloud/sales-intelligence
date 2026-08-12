// ============================================================
// STATE & QUERY ENGINE — filtri globali e aggregazioni in memoria
// row: [cIdx, mese, canale, sede, tipo, imp, iva, lrd, nDoc]
// ============================================================
import { CANALI, SEDI, TIPI, MESI, CANALE_WEB, CLIENTE_WEB } from "./config.js";

export const state = {
  meta: null,
  anni: {},          // anno → dataset { anno, clienti, rows }
  web: {},           // anno → doc web_{anno} { mesi: { "1": {imp,iva,lrd,nd} } }
  filtri: {
    annoA: null,
    annoB: null,
    meseDa: 1,
    meseA: 12,
    canali: new Set(CANALI.map(c => c.id)),
    sedi: new Set(SEDI.map((_, i) => i))
  },
  clienteSel: null,  // cod cliente selezionato per la pagina dettaglio
  listeners: []
};

export function onChange(fn) { state.listeners.push(fn); }
export function notify() { state.listeners.forEach(fn => fn()); }

export function anniDisponibili() {
  return Object.keys(state.anni).map(Number).sort((a, b) => b - a);
}

// ---------- Corrispettivi Web: merge nel dataset annuale ----------
// Rimuove le righe web esistenti e re-inserisce quelle di state.web[anno]
// sul cliente contenitore CLIENTE_WEB (idempotente: chiamabile dopo ogni
// caricamento/ri-import senza rischio di doppi conteggi).
export function applicaWeb(anno) {
  anno = Number(anno);
  const w = state.web[anno];
  let ds = state.anni[anno];
  if (ds) ds.rows = ds.rows.filter(r => r[2] !== CANALE_WEB);

  const mesi = w && w.mesi ? Object.keys(w.mesi) : [];
  if (!mesi.length) {
    // se il dataset esisteva solo per il web, rimuovilo
    if (ds && !ds.rows.length) delete state.anni[anno];
    return;
  }
  if (!ds) {
    ds = { anno, clienti: [], rows: [] };
    state.anni[anno] = ds;
  }
  let idx = ds.clienti.findIndex(c => c.cod === CLIENTE_WEB.cod);
  if (idx === -1) {
    idx = ds.clienti.length;
    ds.clienti.push({ cod: CLIENTE_WEB.cod, nome: CLIENTE_WEB.nome });
  }
  for (const m of mesi) {
    const d = w.mesi[m];
    // row: [cIdx, mese, canale, sede, tipo, imp, iva, lrd, nDoc]
    ds.rows.push([idx, Number(m), CANALE_WEB, 0, TIPI.VENDITA, d.imp, d.iva, d.lrd, d.nd]);
  }
}

// ---------- formattazione ----------
const eur0 = new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const eur2 = new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR", minimumFractionDigits: 2 });
const num0 = new Intl.NumberFormat("it-IT", { maximumFractionDigits: 0 });
export const fmtEUR = v => eur0.format(v || 0);
export const fmtEUR2 = v => eur2.format(v || 0);
export const fmtNum = v => num0.format(v || 0);
export function fmtPct(v, dec = 1) {
  if (v === null || v === undefined || !isFinite(v)) return "—";
  return (v > 0 ? "+" : "") + v.toFixed(dec).replace(".", ",") + "%";
}
export function delta(cur, prev) {
  if (!prev) return null;
  return ((cur - prev) / Math.abs(prev)) * 100;
}
export const short = v => {
  const a = Math.abs(v || 0);
  if (a >= 1e6) return (v / 1e6).toFixed(1).replace(".", ",") + " M€";
  if (a >= 1e3) return (v / 1e3).toFixed(0) + " k€";
  return fmtEUR(v);
};

// ---------- filtro righe ----------
function passa(r, f, ignoraMesi = false) {
  if (!f.canali.has(r[2])) return false;
  if (!f.sedi.has(r[3])) return false;
  if (!ignoraMesi && (r[1] < f.meseDa || r[1] > f.meseA)) return false;
  return true;
}

export function righeFiltrate(anno, { ignoraMesi = false } = {}) {
  const ds = state.anni[anno];
  if (!ds) return [];
  const f = state.filtri;
  // PARI PERIODO: l'anno di confronto (annoB) viene limitato automaticamente
  // ai mesi effettivamente presenti nell'anno principale (annoA), così i
  // KPI e i delta confrontano finestre temporali omogenee (es. Gen–Lug).
  let meseMax = f.meseA;
  if (!ignoraMesi && anno === f.annoB && anno !== f.annoA)
    meseMax = Math.min(meseMax, capConfronto());
  return ds.rows.filter(r => {
    if (!f.canali.has(r[2])) return false;
    if (!f.sedi.has(r[3])) return false;
    if (!ignoraMesi && (r[1] < f.meseDa || r[1] > meseMax)) return false;
    return true;
  });
}

/** Ultimo mese con dati sull'intero anno (indipendente dai filtri). */
export function ultimoMeseDatiAnno(anno) {
  const ds = state.anni[anno];
  if (!ds) return 0;
  let max = 0;
  for (const r of ds.rows) if (Math.abs(r[5]) > 0.005 && r[1] > max) max = r[1];
  return max;
}

/** Mese massimo applicato all'anno di confronto (pari periodo con annoA). */
export function capConfronto() {
  const f = state.filtri;
  if (!f.annoB || f.annoB === f.annoA) return 12;
  return ultimoMeseDatiAnno(f.annoA) || 12;
}

/** Etichetta dell'anno di confronto, es. "2025 · Gen–Lug" se limitato a pari periodo. */
export function etichettaB() {
  const f = state.filtri;
  if (!f.annoB) return "";
  const cap = Math.min(f.meseA, capConfronto());
  if (cap >= f.meseA) return String(f.annoB);
  return `${f.annoB} · ${MESI[f.meseDa - 1]}–${MESI[cap - 1]}`;
}

// ---------- aggregazioni ----------
export function totali(anno) {
  const t = { imp: 0, iva: 0, lrd: 0, nd: 0, vendite: 0, rettifiche: 0, nDocVendita: 0 };
  for (const r of righeFiltrate(anno)) {
    t.imp += r[5]; t.iva += r[6]; t.lrd += r[7]; t.nd += r[8];
    if (r[4] === TIPI.VENDITA) { t.vendite += r[5]; t.nDocVendita += r[8]; }
    else t.rettifiche += r[5]; // già negativo
  }
  return t;
}

export function perMese(anno, campo = 5) {
  const out = new Array(12).fill(0);
  for (const r of righeFiltrate(anno, { ignoraMesi: true })) out[r[1] - 1] += r[campo];
  return out;
}

export function perMeseTipo(anno) {
  const vend = new Array(12).fill(0), rett = new Array(12).fill(0), docs = new Array(12).fill(0);
  for (const r of righeFiltrate(anno, { ignoraMesi: true })) {
    if (r[4] === TIPI.VENDITA) { vend[r[1] - 1] += r[5]; docs[r[1] - 1] += r[8]; }
    else rett[r[1] - 1] += r[5];
  }
  return { vend, rett, docs };
}

export function perCanale(anno) {
  const out = new Map();
  for (const r of righeFiltrate(anno)) {
    const k = r[2];
    const o = out.get(k) || { canale: k, nome: CANALI[k]?.nome || "?", gruppo: CANALI[k]?.gruppo, imp: 0, nd: 0 };
    o.imp += r[5]; o.nd += r[8];
    out.set(k, o);
  }
  return [...out.values()].sort((a, b) => b.imp - a.imp);
}

export function perGruppoCanale(anno) {
  const out = new Map();
  for (const c of perCanale(anno)) {
    const o = out.get(c.gruppo) || { gruppo: c.gruppo, imp: 0, nd: 0 };
    o.imp += c.imp; o.nd += c.nd;
    out.set(c.gruppo, o);
  }
  return [...out.values()].sort((a, b) => b.imp - a.imp);
}

export function perSede(anno) {
  const out = new Map();
  for (const r of righeFiltrate(anno)) {
    const o = out.get(r[3]) || { sede: r[3], nome: SEDI[r[3]], imp: 0, nd: 0 };
    o.imp += r[5]; o.nd += r[8];
    out.set(r[3], o);
  }
  return [...out.values()].sort((a, b) => b.imp - a.imp);
}

export function perCanaleMese(anno) {
  // Map canaleId → array 12 imp
  const out = new Map();
  for (const r of righeFiltrate(anno, { ignoraMesi: true })) {
    let arr = out.get(r[2]);
    if (!arr) { arr = new Array(12).fill(0); out.set(r[2], arr); }
    arr[r[1] - 1] += r[5];
  }
  return out;
}

/** Aggregato per cliente (chiave = cod). campiExtra: mesi[12], canali Map */
export function perCliente(anno, { conMesi = false, conCanali = false } = {}) {
  const ds = state.anni[anno];
  if (!ds) return new Map();
  const out = new Map();
  for (const r of righeFiltrate(anno)) {
    const cl = ds.clienti[r[0]];
    let o = out.get(cl.cod);
    if (!o) {
      o = { cod: cl.cod, nome: cl.nome, imp: 0, vendite: 0, rettifiche: 0, nd: 0, nDocVendita: 0 };
      if (conMesi) o.mesi = new Array(12).fill(0);
      if (conCanali) o.canali = new Map();
      out.set(cl.cod, o);
    }
    o.imp += r[5]; o.nd += r[8];
    if (r[4] === TIPI.VENDITA) { o.vendite += r[5]; o.nDocVendita += r[8]; }
    else o.rettifiche += r[5];
    if (conMesi) o.mesi[r[1] - 1] += r[5];
    if (conCanali) o.canali.set(r[2], (o.canali.get(r[2]) || 0) + r[5]);
  }
  return out;
}

/** Righe filtrate del singolo cliente (per pagina dettaglio). */
export function righeCliente(anno, cod) {
  const ds = state.anni[anno];
  if (!ds) return [];
  const idx = ds.clienti.findIndex(c => c.cod === cod);
  if (idx === -1) return [];
  return ds.rows.filter(r => r[0] === idx && passa(r, state.filtri, true));
}

/** Classificazione ABC su lista clienti ordinata per imp desc (80/95). */
export function classificaABC(lista) {
  const tot = lista.reduce((s, c) => s + Math.max(c.imp, 0), 0) || 1;
  let cum = 0;
  for (const c of lista) {
    cum += Math.max(c.imp, 0);
    c.abc = cum / tot <= 0.8 ? "A" : cum / tot <= 0.95 ? "B" : "C";
    c.quota = c.imp / tot * 100;
  }
  return lista;
}

/** Ricerca clienti su tutti gli anni caricati. */
export function cercaClienti(testo, limite = 12) {
  const q = testo.trim().toUpperCase();
  if (q.length < 2) return [];
  const visti = new Map();
  for (const anno of anniDisponibili()) {
    for (const cl of state.anni[anno].clienti) {
      if (!visti.has(cl.cod) && (cl.nome.toUpperCase().includes(q) || cl.cod.includes(q))) {
        visti.set(cl.cod, cl);
        if (visti.size >= limite) return [...visti.values()];
      }
    }
  }
  return [...visti.values()];
}

export function nomeCliente(cod) {
  for (const anno of anniDisponibili()) {
    const cl = state.anni[anno].clienti.find(c => c.cod === cod);
    if (cl) return cl.nome;
  }
  return cod;
}

/** Ultimo mese con dati nell'anno (per confronti a parità di periodo). */
export function ultimoMeseConDati(anno) {
  const m = perMese(anno);
  for (let i = 11; i >= 0; i--) if (Math.abs(m[i]) > 0.005) return i + 1;
  return 0;
}

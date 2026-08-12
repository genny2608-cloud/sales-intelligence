// ============================================================
// PARSER CSV — export Ad Hoc Infinity (Zucchetti)
// Tre tracciati: Fatturato contabile · Corrispettivi · Resi su corrispettivi
// ============================================================
import { CAUSALI, SUFFISSO_SEDE, CLIENTI_ESCLUSI, ALIQUOTA_SCORPORO, TIPI } from "./config.js";

// ---------- utilità ----------

/** Converte numeri in formato italiano ("1.234,56", "'-49,18") in float. */
export function numIT(v) {
  if (v === null || v === undefined) return 0;
  let s = String(v).trim().replace(/^'/, "");
  if (!s) return 0;
  s = s.replace(/\./g, "").replace(",", ".");
  const n = parseFloat(s);
  return isNaN(n) ? 0 : n;
}

/** Converte date "'DD-MM-YYYY" → {anno, mese} oppure null. */
export function dataIT(v) {
  if (!v) return null;
  const s = String(v).trim().replace(/^'/, "");
  const m = s.match(/^(\d{2})-(\d{2})-(\d{4})/);
  if (!m) return null;
  return { giorno: +m[1], mese: +m[2], anno: +m[3] };
}

function pulisci(s) {
  return String(s || "").trim().replace(/^'/, "").replace(/\s+/g, " ");
}

function isEscluso(nome) {
  const n = pulisci(nome).toUpperCase();
  return CLIENTI_ESCLUSI.some(e => n === e || n.startsWith(e + " "));
}

// ---------- Parser 1: Fatturato contabile ----------
// Colonne (indice): 0 grp1 "Intestatario: COD NOME" · 2 causale · 3 descr causale
// 4 imponibile · 9 lordo · 11 data reg · 13 num doc · 15 imposta
export function parseFatturato(righe, annoAtteso) {
  const movs = [];
  const stats = { righe: 0, importate: 0, scartate: 0, causaliIgnote: {}, fuoriAnno: 0,
                  totImponibile: 0, totImposta: 0, totLordo: 0 };

  for (let i = 1; i < righe.length; i++) {
    const r = righe[i];
    if (!r || r.length < 16) continue;
    stats.righe++;

    const grp1 = pulisci(r[0]);
    if (!grp1.toUpperCase().startsWith("INTESTATARIO")) { stats.scartate++; continue; }

    const d = dataIT(r[11]);
    if (!d) { stats.scartate++; continue; }
    if (annoAtteso && d.anno !== annoAtteso) { stats.fuoriAnno++; continue; }

    const causale = pulisci(r[2]);
    const map = CAUSALI[causale];
    if (!map) {
      stats.causaliIgnote[causale + " · " + pulisci(r[3])] =
        (stats.causaliIgnote[causale + " · " + pulisci(r[3])] || 0) + 1;
      stats.scartate++;
      continue;
    }

    // "Intestatario: 1859 AUTOMAR" → cod=1859, nome=AUTOMAR
    const resto = grp1.replace(/^INTESTATARIO\s*:?\s*/i, "");
    const sp = resto.indexOf(" ");
    const cod = sp === -1 ? resto : resto.slice(0, sp);
    const nome = sp === -1 ? resto : resto.slice(sp + 1).trim();

    const imp = numIT(r[4]);
    const iva = numIT(r[15]);
    const lrd = numIT(r[9]) || (imp + iva);

    movs.push({
      cod: cod.toUpperCase(), nome: nome || cod,
      mese: d.mese, canale: map.canale, sede: map.sede, tipo: map.tipo,
      imp, iva, lrd, nd: 1
    });
    stats.importate++;
    stats.totImponibile += imp; stats.totImposta += iva; stats.totLordo += lrd;
  }
  return { movs, stats };
}

// ---------- Parser 2/3: Corrispettivi e Resi su corrispettivi ----------
// Colonne: 0 totale doc (ivato) · 2 data reg · 4 suffisso protocollo · 7 cod soggetto · 8 ragione sociale
export function parseCorrispettivi(righe, annoAtteso, isReso) {
  const movs = [];
  const stats = { righe: 0, importate: 0, scartate: 0, esclusi: 0, fuoriAnno: 0,
                  totLordo: 0, totImponibile: 0, totImposta: 0, totEsclusi: 0 };
  const divisore = 1 + ALIQUOTA_SCORPORO / 100;

  for (let i = 1; i < righe.length; i++) {
    const r = righe[i];
    if (!r || r.length < 9) continue;
    stats.righe++;

    const d = dataIT(r[2]);
    if (!d) { stats.scartate++; continue; }
    if (annoAtteso && d.anno !== annoAtteso) { stats.fuoriAnno++; continue; }

    const lordoAbs = Math.abs(numIT(r[0]));
    if (!lordoAbs) { stats.scartate++; continue; }

    const nome = pulisci(r[8]);
    if (isEscluso(nome)) { stats.esclusi++; stats.totEsclusi += lordoAbs; continue; }

    const cod = pulisci(r[7]).toUpperCase() || nome.toUpperCase();
    const segno = isReso ? -1 : 1;
    const lrd = segno * lordoAbs;
    const imp = Math.round((lrd / divisore) * 100) / 100;
    const iva = Math.round((lrd - imp) * 100) / 100;
    const sede = SUFFISSO_SEDE[pulisci(r[4]).toUpperCase()] || 0;

    movs.push({
      cod, nome: nome || cod,
      mese: d.mese, canale: isReso ? 12 : 11, sede,
      tipo: isReso ? TIPI.RESO : TIPI.VENDITA,
      imp, iva, lrd, nd: 1
    });
    stats.importate++;
    stats.totLordo += lrd; stats.totImponibile += imp; stats.totImposta += iva;
  }
  return { movs, stats };
}

// ---------- Parser 4: Corrispettivi Web (Prospetto del venduto) ----------
// Tracciato: una riga per intestatario, senza date. Colonne (indice):
// 61 "Totali per Intestatario: ..." · 63 imponibile · 64 imposta
// 70/71 gran totale del report (solo su ultima riga) → usato come
// SECONDO calcolo indipendente per la quadratura.
// I valori sono GIÀ imponibili: nessuno scorporo IVA.
export function parseCorrispettiviWeb(righe) {
  const stats = { righe: 0, importate: 0, scartate: 0,
                  totImponibile: 0, totImposta: 0, totLordo: 0,
                  totReport: null, totReportImposta: null, quadra: null };

  for (let i = 1; i < righe.length; i++) {
    const r = righe[i];
    if (!r || r.length < 65) continue;
    stats.righe++;

    const lbl = pulisci(r[61]);
    if (!/^TOTALI PER INTESTATARIO/i.test(lbl.toUpperCase())) { stats.scartate++; continue; }

    stats.totImponibile += numIT(r[63]);
    stats.totImposta += numIT(r[64]);
    stats.importate++;

    // gran totale del report (presente solo sull'ultima riga dati)
    if (r.length > 71 && String(r[70] || "").trim()) {
      stats.totReport = numIT(r[70]);
      stats.totReportImposta = numIT(r[71]);
    }
  }

  stats.totImponibile = Math.round(stats.totImponibile * 100) / 100;
  stats.totImposta = Math.round(stats.totImposta * 100) / 100;
  stats.totLordo = Math.round((stats.totImponibile + stats.totImposta) * 100) / 100;
  if (stats.totReport !== null)
    stats.quadra = Math.abs(stats.totImponibile - stats.totReport) < 0.011;

  // dato mensile aggregato: nd = numero di intestatari (acquirenti) nel mese
  const mese = {
    imp: stats.totImponibile,
    iva: stats.totImposta,
    lrd: stats.totLordo,
    nd: stats.importate
  };
  return { mese, stats };
}

// ---------- Aggregazione: movimenti → dataset compatto per Firestore ----------
// rows: [cIdx, mese, canale, sede, tipo, imp, iva, lrd, nDoc]
export function aggrega(anno, tuttiMovs) {
  const clientiMap = new Map();   // cod → idx
  const clienti = [];
  const aggMap = new Map();       // "c|m|ch|s|t" → row

  for (const mv of tuttiMovs) {
    let c = clientiMap.get(mv.cod);
    if (c === undefined) {
      c = clienti.length;
      clientiMap.set(mv.cod, c);
      clienti.push({ cod: mv.cod, nome: mv.nome });
    } else if (mv.nome && mv.nome !== mv.cod && clienti[c].nome === clienti[c].cod) {
      clienti[c].nome = mv.nome;
    }
    const key = c + "|" + mv.mese + "|" + mv.canale + "|" + mv.sede + "|" + mv.tipo;
    let row = aggMap.get(key);
    if (!row) {
      row = [c, mv.mese, mv.canale, mv.sede, mv.tipo, 0, 0, 0, 0];
      aggMap.set(key, row);
    }
    row[5] += mv.imp; row[6] += mv.iva; row[7] += mv.lrd; row[8] += mv.nd;
  }

  const rows = [...aggMap.values()].map(r => [
    r[0], r[1], r[2], r[3], r[4],
    Math.round(r[5] * 100) / 100,
    Math.round(r[6] * 100) / 100,
    Math.round(r[7] * 100) / 100,
    r[8]
  ]);

  return { anno, clienti, rows };
}

/** Legge un File CSV con PapaParse (gestisce BOM e righe malformate). */
export function leggiCSV(file) {
  return new Promise((resolve, reject) => {
    Papa.parse(file, {
      skipEmptyLines: true,
      complete: res => resolve(res.data),
      error: reject
    });
  });
}

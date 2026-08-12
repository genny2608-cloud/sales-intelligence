// ============================================================
// PAGINA — Pivot drill-down: canale → sede → cliente → mese
// Tabella gerarchica espandibile con export CSV, per la verifica
// analitica e la quadratura (aggiunta il 12/08/2026).
// ============================================================
import { CANALI, SEDI, MACRO, MESI } from "../config.js";
import { state, righeFiltrate, totali, fmtEUR, fmtPct, fmtNum, delta, etichettaB } from "../state.js";

const aperti = new Set();   // chiavi dei nodi espansi (persiste tra i render)

export function renderPivot(el) {
  const A = state.filtri.annoA, B = state.filtri.annoB;
  const lB = B ? etichettaB() : "";

  const albero = costruisci(A);
  const alberoB = B ? costruisci(B) : null;
  const tot = totali(A).imp;
  const totB = B ? totali(B).imp : 0;

  el.innerHTML = `
  <div class="page-title"><h1>Pivot Canale → Sede → Cliente → Mese</h1>
    <span class="sub">Imponibile netto ${A}${B ? ` vs ${lB}` : ""} · clic su una riga per espandere · filtri globali applicati</span></div>

  <div class="card">
    <div class="tbl-toolbar">
      <button class="btn ghost" id="pv-expand">Espandi canali</button>
      <button class="btn ghost" id="pv-collapse">Comprimi tutto</button>
      <button class="btn ghost" id="pv-export">⇓ Esporta CSV (dettaglio completo)</button>
    </div>
    <div class="tbl-wrap" style="max-height:640px"><table id="pv-table">
      <thead><tr><th>Voce</th><th>Netto ${A}</th>${B ? `<th>Netto ${lB}</th><th>Δ €</th><th>Δ %</th>` : ""}<th>Docs</th><th>Quota</th></tr></thead>
      <tbody></tbody>
    </table></div>
  </div>`;

  const disegna = () => {
    const righe = [];
    const totale = Math.max(Math.abs(tot), 0.01);
    for (const m of ordina(albero)) {
      righe.push(riga(m, 0, alberoB?.get(m.chiave), totale, B));
      if (aperti.has(m.chiave)) {
        for (const s of ordina(m.figli)) {
          righe.push(riga(s, 1, alberoB?.get(m.chiave)?.figli.get(s.chiave), totale, B));
          if (aperti.has(s.chiave)) {
            for (const c of ordina(s.figli)) {
              righe.push(riga(c, 2, alberoB?.get(m.chiave)?.figli.get(s.chiave)?.figli.get(c.chiave), totale, B));
              if (aperti.has(c.chiave)) {
                for (const me of ordina(c.figli, true))
                  righe.push(riga(me, 3, alberoB?.get(m.chiave)?.figli.get(s.chiave)?.figli.get(c.chiave)?.figli.get(me.chiave), totale, B, true));
              }
            }
          }
        }
      }
    }
    // riga totale
    righe.push(`<tr style="border-top:2px solid var(--border)"><td><b>TOTALE</b></td><td><b>${fmtEUR(tot)}</b></td>
      ${B ? `<td><b>${fmtEUR(totB)}</b></td><td class="${tot - totB >= 0 ? "pos" : "neg"}"><b>${fmtEUR(tot - totB)}</b></td>
      <td class="${(delta(tot, totB) ?? 0) >= 0 ? "pos" : "neg"}"><b>${fmtPct(delta(tot, totB))}</b></td>` : ""}
      <td></td><td>100%</td></tr>`);
    document.querySelector("#pv-table tbody").innerHTML = righe.join("");
    document.querySelectorAll("#pv-table [data-chiave]").forEach(tr => tr.onclick = () => {
      const k = tr.dataset.chiave;
      aperti.has(k) ? aperti.delete(k) : aperti.add(k);
      disegna();
    });
  };

  document.getElementById("pv-expand").onclick = () => {
    for (const m of albero.values()) aperti.add(m.chiave);
    disegna();
  };
  document.getElementById("pv-collapse").onclick = () => { aperti.clear(); disegna(); };
  document.getElementById("pv-export").onclick = () => esporta(A, B, albero, alberoB);
  disegna();
}

// ---------- costruzione albero macro → sede → cliente → mese ----------
function costruisci(anno) {
  const ds = state.anni[anno];
  const out = new Map();
  if (!ds) return out;
  for (const r of righeFiltrate(anno)) {
    const mIdx = CANALI[r[2]]?.macro ?? 0;
    const kM = "M" + mIdx;
    const kS = kM + "|S" + r[3];
    const cl = ds.clienti[r[0]];
    const kC = kS + "|C" + cl.cod;
    const kMese = kC + "|m" + r[1];

    const nM = nodo(out, kM, MACRO[mIdx]);
    const nS = nodo(nM.figli, kS, SEDI[r[3]]);
    const nC = nodo(nS.figli, kC, cl.nome + " · " + cl.cod);
    const nMese = nodo(nC.figli, kMese, MESI[r[1] - 1]);
    nMese.ordine = r[1];
    for (const n of [nM, nS, nC, nMese]) { n.imp += r[5]; n.nd += r[8]; }
  }
  return out;
}

function nodo(map, chiave, nome) {
  let n = map.get(chiave);
  if (!n) { n = { chiave, nome, imp: 0, nd: 0, figli: new Map() }; map.set(chiave, n); }
  return n;
}

const ordina = (map, perMeseFlag = false) =>
  [...map.values()].sort((a, b) => perMeseFlag ? a.ordine - b.ordine : b.imp - a.imp);

function riga(n, liv, nB, totale, B, foglia = false) {
  const pad = 12 + liv * 26;
  const freccia = foglia ? "" : `<span style="display:inline-block;width:14px;color:var(--muted)">${aperti.has(n.chiave) ? "▾" : "▸"}</span>`;
  const impB = nB?.imp || 0;
  const d = B && impB ? delta(n.imp, impB) : null;
  const stile = liv === 0 ? "font-weight:700" : liv === 1 ? "font-weight:600" : "";
  return `<tr ${foglia ? "" : `data-chiave="${n.chiave}" class="clickable"`}>
    <td style="padding-left:${pad}px;${stile}">${freccia}${n.nome}</td>
    <td class="${n.imp < 0 ? "neg" : ""}" style="${stile}">${fmtEUR(n.imp)}</td>
    ${B ? `<td>${fmtEUR(impB)}</td>
      <td class="${n.imp - impB >= 0 ? "pos" : "neg"}">${fmtEUR(n.imp - impB)}</td>
      <td class="${(d ?? 0) >= 0 ? "pos" : "neg"}">${d === null ? (n.imp ? "nuovo" : "—") : fmtPct(d)}</td>` : ""}
    <td>${fmtNum(n.nd)}</td>
    <td>${(Math.max(n.imp, 0) / totale * 100).toFixed(1).replace(".", ",")}%</td></tr>`;
}

// ---------- export CSV piatto (tutti i livelli, sempre completo) ----------
function esporta(A, B, albero, alberoB) {
  const righe = [["Canale", "Sede", "Cliente", "Mese", `Netto ${A}`, B ? `Netto ${B}` : null, "Docs"].filter(Boolean).join(";")];
  const n = v => String(Math.round(v * 100) / 100).replace(".", ",");
  for (const m of ordina(albero)) for (const s of ordina(m.figli)) for (const c of ordina(s.figli)) for (const me of ordina(c.figli, true)) {
    const b = alberoB?.get(m.chiave)?.figli.get(s.chiave)?.figli.get(c.chiave)?.figli.get(me.chiave);
    righe.push([m.nome, s.nome, `"${c.nome.replace(/"/g, '""')}"`, me.nome,
      n(me.imp), B ? n(b?.imp || 0) : null, me.nd].filter(v => v !== null).join(";"));
  }
  const blob = new Blob(["﻿" + righe.join("\r\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `pivot_canale_sede_cliente_mese_${A}${B ? "_vs_" + B : ""}.csv`;
  a.click();
}

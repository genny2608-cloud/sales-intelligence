// ============================================================
// PAGINA — Dettaglio Cliente (drill-down completo)
// ============================================================
import { MESI, CANALI, SEDI, PALETTE, TIPI } from "../config.js";
import {
  state, righeCliente, anniDisponibili, nomeCliente,
  fmtEUR, fmtPct, fmtNum, delta, capConfronto, etichettaB
} from "../state.js";
import { chart, axisX, axisY, tooltipEUR, barSerie, lineSerie } from "../charts.js";

export function renderCliente(el) {
  const cod = state.clienteSel;
  if (!cod) {
    el.innerHTML = `<div class="empty"><div class="big">◎</div>
      <h2>Nessun cliente selezionato</h2>
      <p>Usa la ricerca in alto o clicca su un cliente in "Analisi Clienti" per aprire il dettaglio.</p></div>`;
    return;
  }
  const A = state.filtri.annoA, B = state.filtri.annoB;
  const lB = B ? etichettaB() : "";     // pari periodo, es. "2025 · Gen–Lug"
  const cap = capConfronto();           // ultimo mese con dati dell'anno A
  const nome = nomeCliente(cod);
  const anni = anniDisponibili();

  // aggregati per anno del cliente (pp = totali limitati a pari periodo, per i confronti)
  const datiAnno = {};
  for (const a of anni) {
    const rr = righeCliente(a, cod);
    const d = { imp: 0, vendite: 0, rettifiche: 0, nd: 0, mesi: new Array(12).fill(0), canali: new Map(), sedi: new Map(),
                pp: { imp: 0, nd: 0, canali: new Map() } };
    for (const r of rr) {
      d.imp += r[5];
      if (r[4] === TIPI.VENDITA) { d.vendite += r[5]; d.nd += r[8]; }
      else d.rettifiche += r[5];
      d.mesi[r[1] - 1] += r[5];
      d.canali.set(r[2], (d.canali.get(r[2]) || 0) + r[5]);
      d.sedi.set(r[3], (d.sedi.get(r[3]) || 0) + r[5]);
      if (r[1] <= cap) {
        d.pp.imp += r[5];
        if (r[4] === TIPI.VENDITA) d.pp.nd += r[8];
        d.pp.canali.set(r[2], (d.pp.canali.get(r[2]) || 0) + r[5]);
      }
    }
    datiAnno[a] = d;
  }
  const dA = datiAnno[A] || { imp: 0, vendite: 0, rettifiche: 0, nd: 0, mesi: [], canali: new Map() };
  const dB = B ? datiAnno[B] : null;
  // per i confronti si usano i totali pari periodo dell'anno B
  const dBc = dB ? dB.pp : null;
  const ticket = dA.nd ? dA.vendite / dA.nd : 0;
  const incResi = dA.vendite ? Math.abs(dA.rettifiche) / dA.vendite * 100 : 0;
  const mesiAttivi = dA.mesi.filter(v => Math.abs(v) > 0.005).length;

  el.innerHTML = `
  <div class="page-title"><h1>${nome}</h1>
    <span class="sub">cod. ${cod} · dettaglio ${A}${B ? ` vs ${lB} (confronto a pari periodo)` : ""} · filtri canale/sede applicati</span></div>

  <div class="kpi-grid">
    <div class="kpi"><div class="k-label">Fatturato netto ${A}</div><div class="k-value">${fmtEUR(dA.imp)}</div>
      ${dBc ? `<div class="k-delta ${dA.imp >= dBc.imp ? "up" : "down"}">${fmtPct(delta(dA.imp, dBc.imp))} <span class="vs">vs ${lB}</span></div>` : ""}</div>
    <div class="kpi cyan"><div class="k-label">Documenti</div><div class="k-value">${fmtNum(dA.nd)}</div>
      ${dBc ? `<div class="k-delta ${dA.nd >= dBc.nd ? "up" : "down"}">${fmtPct(delta(dA.nd, dBc.nd))} <span class="vs">vs ${lB}</span></div>` : ""}</div>
    <div class="kpi green"><div class="k-label">Documento medio</div><div class="k-value">${fmtEUR(ticket)}</div></div>
    <div class="kpi red"><div class="k-label">Resi + Note credito</div><div class="k-value">${fmtEUR(dA.rettifiche)}</div>
      <div class="k-delta">incidenza ${incResi.toFixed(1).replace(".", ",")}%</div></div>
    <div class="kpi amber"><div class="k-label">Mesi attivi</div><div class="k-value">${mesiAttivi} / 12</div></div>
  </div>

  <div class="grid cols-32">
    <div class="card">
      <h3>Andamento mensile</h3>
      <div class="c-sub">Imponibile netto per mese — tutti gli anni caricati</div>
      <div id="cl-ch-mesi" class="chart"></div>
    </div>
    <div class="card">
      <h3>Mix canali · ${A}</h3>
      <div class="c-sub">Ripartizione fatturato netto per canale</div>
      <div id="cl-ch-canali" class="chart"></div>
    </div>
  </div>

  <div class="grid cols-2">
    <div class="card">
      <h3>Storico annuale</h3>
      <div class="c-sub">Fatturato netto per anno (a parità di filtri)</div>
      <div id="cl-ch-anni" class="chart short"></div>
    </div>
    <div class="card">
      <h3>Dettaglio per canale e sede · ${A}</h3>
      <div class="tbl-wrap" style="max-height:280px"><table>
        <thead><tr><th>Canale</th><th>Netto ${A}</th>${B ? `<th>Netto ${lB}</th><th>Δ %</th>` : ""}</tr></thead>
        <tbody>${tabellaCanali(dA, dBc, B)}</tbody>
      </table></div>
    </div>
  </div>`;

  // mensile multi-anno
  chart("cl-ch-mesi", {
    tooltip: tooltipEUR, xAxis: axisX(MESI), yAxis: axisY(),
    series: anni.map((a, i) =>
      a === A
        ? barSerie(String(a), (datiAnno[a]?.mesi || []).map(r2), PALETTE[0])
        : lineSerie(String(a), (datiAnno[a]?.mesi || []).map(r2), PALETTE[(i % (PALETTE.length - 1)) + 1]))
  });

  // mix canali donut
  const mix = [...dA.canali.entries()].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  chart("cl-ch-canali", {
    legend: { bottom: 0, top: undefined },
    tooltip: { trigger: "item", valueFormatter: v => fmtEUR(v) },
    series: [{
      type: "pie", radius: ["45%", "70%"], center: ["50%", "44%"],
      label: { color: "#e8ecf8", fontSize: 11 },
      itemStyle: { borderColor: "#0f1630", borderWidth: 2 },
      data: mix.map(([k, v]) => ({ name: CANALI[k]?.nome || k, value: r2(v) }))
    }]
  });

  // storico annuale
  chart("cl-ch-anni", {
    legend: false, tooltip: tooltipEUR,
    xAxis: axisX(anni.slice().reverse().map(String)),
    yAxis: axisY(),
    series: [{
      type: "bar",
      data: anni.slice().reverse().map(a => r2(datiAnno[a]?.imp || 0)),
      itemStyle: { color: "#4f8cff", borderRadius: [6, 6, 0, 0] },
      barMaxWidth: 60,
      label: { show: true, position: "top", color: "#8b94b8", fontSize: 11, formatter: p => fmtEUR(p.value) }
    }]
  });
}

function tabellaCanali(dA, dB, B) {
  const chiavi = new Set([...dA.canali.keys(), ...(dB ? dB.canali.keys() : [])]);
  return [...chiavi]
    .map(k => ({ k, a: dA.canali.get(k) || 0, b: dB ? dB.canali.get(k) || 0 : 0 }))
    .sort((x, y) => y.a - x.a)
    .map(({ k, a, b }) => {
      const d = B && b ? delta(a, b) : null;
      return `<tr><td>${CANALI[k]?.nome || k}</td><td><b>${fmtEUR(a)}</b></td>
        ${B ? `<td>${fmtEUR(b)}</td><td class="${(d ?? 0) >= 0 ? "pos" : "neg"}">${d === null ? (a ? "nuovo" : "—") : fmtPct(d)}</td>` : ""}</tr>`;
    }).join("");
}

const r2 = v => Math.round(v * 100) / 100;

// ============================================================
// PAGINA — Trend & Stagionalità
// ============================================================
import { MESI, PALETTE } from "../config.js";
import { state, perMese, perMeseTipo, anniDisponibili, fmtEUR, fmtPct, fmtNum, delta, ultimoMeseDatiAnno } from "../state.js";
import { chart, axisX, axisY, tooltipEUR, lineSerie, barSerie } from "../charts.js";

export function renderTrend(el) {
  const A = state.filtri.annoA, B = state.filtri.annoB;
  const anni = anniDisponibili();

  el.innerHTML = `
  <div class="page-title"><h1>Trend &amp; Stagionalità</h1>
    <span class="sub">Analisi temporale dell'imponibile netto — tutti i mesi (i filtri mese non si applicano ai grafici temporali)</span></div>

  <div class="grid cols-2">
    <div class="card">
      <h3>Confronto pluriennale per mese</h3>
      <div class="c-sub">Tutti gli anni caricati sovrapposti</div>
      <div id="ch-multi" class="chart"></div>
    </div>
    <div class="card">
      <h3>Vendite vs Rettifiche · ${A}</h3>
      <div class="c-sub">Vendite lorde e resi/NC per mese</div>
      <div id="ch-vr" class="chart"></div>
    </div>
  </div>

  <div class="grid cols-2">
    <div class="card">
      <h3>Crescita YoY per mese ${B ? `(${A} vs ${B})` : ""}</h3>
      <div class="c-sub">${B ? "Variazione percentuale mensile" : "Seleziona un anno di confronto nei filtri"}</div>
      <div id="ch-yoy" class="chart"></div>
    </div>
    <div class="card">
      <h3>Documenti emessi per mese · ${A}</h3>
      <div class="c-sub">Numero documenti di vendita ${B ? `vs ${B}` : ""}</div>
      <div id="ch-docs" class="chart"></div>
    </div>
  </div>

  <div class="card">
    <h3>Tabella mensile dettagliata</h3>
    <div class="c-sub">Imponibile netto, variazioni e run-rate</div>
    <div class="tbl-wrap"><table id="tbl-mesi">
      <thead><tr><th>Mese</th><th>${A}</th>${B ? `<th>${B}</th><th>Δ €</th><th>Δ %</th>` : ""}<th>Cumulato ${A}</th>${B ? `<th>Cumulato ${B}</th><th>Δ cum. %</th>` : ""}</tr></thead>
      <tbody></tbody>
    </table></div>
  </div>`;

  // multi-anno
  chart("ch-multi", {
    tooltip: tooltipEUR, xAxis: axisX(MESI), yAxis: axisY(),
    series: anni.map((a, i) => lineSerie(String(a), perMese(a).map(r2), PALETTE[i % PALETTE.length], a === A))
  });

  // vendite vs rettifiche
  const { vend, rett } = perMeseTipo(A);
  chart("ch-vr", {
    tooltip: tooltipEUR, xAxis: axisX(MESI), yAxis: axisY(),
    series: [
      barSerie("Vendite", vend.map(r2), PALETTE[0]),
      barSerie("Resi + NC", rett.map(r2), "#ff5c7a")
    ]
  });

  // YoY %
  if (B) {
    const mA = perMese(A), mB = perMese(B);
    const yoy = mA.map((v, i) => mB[i] && Math.abs(v) > 0.005 ? r2(delta(v, mB[i])) : null);
    chart("ch-yoy", {
      legend: false,
      tooltip: { trigger: "axis", valueFormatter: v => v === null ? "—" : fmtPct(v) },
      xAxis: axisX(MESI),
      yAxis: { type: "value", splitLine: { lineStyle: { color: "rgba(255,255,255,.06)" } }, axisLabel: { formatter: "{value}%", color: "#8b94b8" } },
      series: [{
        type: "bar", data: yoy,
        itemStyle: { color: p => (p.value ?? 0) >= 0 ? "#2dd4a0" : "#ff5c7a", borderRadius: [4, 4, 0, 0] },
        barMaxWidth: 30,
        label: { show: true, position: "top", fontSize: 10, color: "#8b94b8", formatter: p => p.value === null ? "" : fmtPct(p.value, 0) }
      }]
    });
  } else {
    document.getElementById("ch-yoy").innerHTML = `<div class="empty" style="padding:40px 10px"><p>Nessun confronto selezionato.</p></div>`;
  }

  // documenti
  const docsA = perMeseTipo(A).docs;
  const serieDocs = [barSerie(String(A), docsA, PALETTE[0])];
  if (B) serieDocs.push(barSerie(String(B), perMeseTipo(B).docs, PALETTE[1]));
  chart("ch-docs", {
    tooltip: { trigger: "axis", valueFormatter: v => fmtNum(v) },
    xAxis: axisX(MESI), yAxis: { type: "value", splitLine: { lineStyle: { color: "rgba(255,255,255,.06)" } }, axisLabel: { color: "#8b94b8" } },
    series: serieDocs
  });

  // tabella — i delta si fermano all'ultimo mese con dati dell'anno A (pari periodo)
  const mA = perMese(A), mB = B ? perMese(B) : null;
  const uA = ultimoMeseDatiAnno(A);
  let cumA = 0, cumB = 0;
  document.querySelector("#tbl-mesi tbody").innerHTML = MESI.map((m, i) => {
    cumA += mA[i];
    let cols = `<td>${m}</td><td><b>${fmtEUR(mA[i])}</b></td>`;
    if (mB) {
      cumB += mB[i];
      const oltre = uA > 0 && i + 1 > uA;   // mese non ancora presente nell'anno A
      if (oltre) {
        cols += `<td>${fmtEUR(mB[i])}</td><td>—</td><td>—</td>
          <td>${fmtEUR(cumA)}</td><td>${fmtEUR(cumB)}</td><td>—</td>`;
      } else {
        const dAbs = mA[i] - mB[i];
        const dPct = delta(mA[i], mB[i]);
        const dCum = delta(cumA, cumB);
        cols += `<td>${fmtEUR(mB[i])}</td>
          <td class="${dAbs >= 0 ? "pos" : "neg"}">${fmtEUR(dAbs)}</td>
          <td class="${(dPct ?? 0) >= 0 ? "pos" : "neg"}">${fmtPct(dPct)}</td>
          <td>${fmtEUR(cumA)}</td><td>${fmtEUR(cumB)}</td>
          <td class="${(dCum ?? 0) >= 0 ? "pos" : "neg"}">${fmtPct(dCum)}</td>`;
      }
    } else {
      cols += `<td>${fmtEUR(cumA)}</td>`;
    }
    return `<tr>${cols}</tr>`;
  }).join("");
}

const r2 = v => Math.round(v * 100) / 100;

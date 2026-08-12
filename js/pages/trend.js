// ============================================================
// PAGINA — Trend & Stagionalità
// Grafici rimossi il 12/08/2026 su richiesta: "Documenti emessi"
// e "Vendite vs Rettifiche" (le NC sono già nettate ovunque).
// Aggiunti: trend per macro-canale con YoY, mix % canali,
// heatmap stagionalità mese × canale/sede.
// ============================================================
import { MESI, PALETTE, MACRO, SEDI } from "../config.js";
import { state, perMese, perMacroMese, perSedeMese, anniDisponibili, fmtEUR, fmtPct, delta, ultimoMeseDatiAnno } from "../state.js";
import { chart, axisX, axisY, tooltipEUR, lineSerie, barSerie } from "../charts.js";

let heatDim = "macro";   // "macro" | "sede" (persiste tra i render)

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
      <h3>Crescita YoY per mese ${B ? `(${A} vs ${B})` : ""}</h3>
      <div class="c-sub">${B ? "Variazione percentuale mensile" : "Seleziona un anno di confronto nei filtri"}</div>
      <div id="ch-yoy" class="chart"></div>
    </div>
  </div>

  <div class="grid cols-2">
    <div class="card">
      <h3>Trend mensile per macro-canale · ${A}</h3>
      <div class="c-sub">Imponibile netto dei 4 canali (NC e resi nettati) — chi cresce e chi cala, mese per mese</div>
      <div id="ch-macro" class="chart"></div>
    </div>
    <div class="card">
      <h3>Mix % canali per mese · ${A}</h3>
      <div class="c-sub">Composizione percentuale del fatturato — evoluzione del peso di ogni canale</div>
      <div id="ch-mixm" class="chart"></div>
    </div>
  </div>

  <div class="card">
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
      <div>
        <h3>Stagionalità · ${A}</h3>
        <div class="c-sub">Heatmap mese × ${heatDim === "macro" ? "canale" : "sede"} — individua i pattern ricorrenti</div>
      </div>
      <select id="heat-dim" style="background:var(--panel);border:1px solid var(--border);color:var(--text);border-radius:9px;padding:7px 10px;font-size:13px">
        <option value="macro" ${heatDim === "macro" ? "selected" : ""}>per canale</option>
        <option value="sede" ${heatDim === "sede" ? "selected" : ""}>per sede</option>
      </select>
    </div>
    <div id="ch-heat" class="chart tall"></div>
  </div>

  <div class="card">
    <h3>Tabella mensile dettagliata</h3>
    <div class="c-sub">Imponibile netto, variazioni e cumulato</div>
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

  // trend per macro-canale (linee) — con confronto tratteggiato se B selezionato
  const macA = perMacroMese(A);
  const serieMacro = MACRO.map((nome, i) => lineSerie(nome, macA[i].map(r2), PALETTE[i]));
  if (B) {
    const macB = perMacroMese(B);
    MACRO.forEach((nome, i) => {
      if (macB[i].some(v => Math.abs(v) > 0.005))
        serieMacro.push({
          name: `${nome} ${B}`, type: "line", data: macB[i].map(r2), smooth: true,
          symbol: "none", lineStyle: { width: 1.5, type: "dashed", color: PALETTE[i], opacity: .55 },
          itemStyle: { color: PALETTE[i], opacity: .55 }
        });
    });
  }
  chart("ch-macro", {
    tooltip: tooltipEUR, legend: { type: "scroll" },
    xAxis: axisX(MESI), yAxis: axisY(), series: serieMacro
  });

  // mix % canali per mese (barre impilate 100%)
  const totMese = MESI.map((_, m) => MACRO.reduce((s, __, i) => s + Math.max(macA[i][m], 0), 0));
  chart("ch-mixm", {
    tooltip: {
      trigger: "axis", axisPointer: { type: "shadow" },
      formatter: par => par[0].axisValue + "<br>" + par.map(p =>
        `${p.marker} ${p.seriesName}: <b>${p.value === null ? "—" : String(p.value).replace(".", ",") + "%"}</b>`).join("<br>")
    },
    xAxis: axisX(MESI),
    yAxis: { type: "value", max: 100, splitLine: { lineStyle: { color: "rgba(255,255,255,.06)" } }, axisLabel: { formatter: "{value}%", color: "#8b94b8" } },
    series: MACRO.map((nome, i) => ({
      name: nome, type: "bar", stack: "mix", barMaxWidth: 30,
      itemStyle: { color: PALETTE[i] },
      data: macA[i].map((v, m) => totMese[m] > 0.005 ? r2(Math.max(v, 0) / totMese[m] * 100) : null)
    }))
  });

  // heatmap stagionalità
  disegnaHeat(A);
  document.getElementById("heat-dim").onchange = e => { heatDim = e.target.value; renderTrend(el); };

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

function disegnaHeat(A) {
  const isMacro = heatDim === "macro";
  const matrici = isMacro ? perMacroMese(A) : perSedeMese(A);
  const etichette = isMacro ? MACRO : SEDI;
  // solo righe con dati
  const righe = etichette.map((n, i) => ({ n, i })).filter(r => matrici[r.i].some(v => Math.abs(v) > 0.005));
  const dati = [];
  let max = 0;
  righe.forEach((r, y) => matrici[r.i].forEach((v, m) => {
    dati.push([m, y, r2(v)]);
    if (v > max) max = v;
  }));
  chart("ch-heat", {
    legend: false,
    grid: { left: 10, right: 16, top: 10, bottom: 50, containLabel: true },
    tooltip: { position: "top", formatter: p => `${righe[p.value[1]].n} · ${MESI[p.value[0]]}: <b>${fmtEUR(p.value[2])}</b>` },
    xAxis: { type: "category", data: MESI, splitArea: { show: true }, axisLabel: { color: "#8b94b8", fontSize: 11 } },
    yAxis: { type: "category", data: righe.map(r => r.n), splitArea: { show: true }, axisLabel: { color: "#e8ecf8", fontSize: 11 } },
    visualMap: {
      min: 0, max: Math.max(max, 1), calculable: true, orient: "horizontal",
      left: "center", bottom: 0, textStyle: { color: "#8b94b8" },
      inRange: { color: ["#131b3a", "#1d3a6e", "#2f6bc4", "#4f8cff", "#7cc4ff"] },
      formatter: v => Math.round(v / 1000) + "k"
    },
    series: [{
      type: "heatmap", data: dati,
      label: { show: true, fontSize: 9, color: "#e8ecf8", formatter: p => Math.abs(p.value[2]) > 0.005 ? Math.round(p.value[2] / 1000) + "k" : "" },
      emphasis: { itemStyle: { shadowBlur: 8, shadowColor: "rgba(0,0,0,.4)" } }
    }]
  });
}

const r2 = v => Math.round(v * 100) / 100;

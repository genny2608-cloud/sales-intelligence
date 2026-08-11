// ============================================================
// PAGINA — Executive Overview
// ============================================================
import { MESI, PALETTE } from "../config.js";
import {
  state, totali, perMese, perGruppoCanale, perCliente, classificaABC,
  fmtEUR, fmtPct, fmtNum, delta, short, ultimoMeseConDati, etichettaB
} from "../state.js";
import { chart, axisX, axisY, tooltipEUR, lineSerie, barSerie } from "../charts.js";
import { vaiA } from "../app.js";

export function renderOverview(el) {
  const f = state.filtri;
  const A = f.annoA, B = f.annoB;
  const lB = B ? etichettaB() : null;   // es. "2025 · Gen–Lug" (pari periodo)
  const tA = totali(A);
  const tB = B ? totali(B) : null;

  const ticketA = tA.nDocVendita ? tA.vendite / tA.nDocVendita : 0;
  const ticketB = tB && tB.nDocVendita ? tB.vendite / tB.nDocVendita : 0;
  const clientiA = perCliente(A);
  const clientiB = B ? perCliente(B) : new Map();
  const incResiA = tA.vendite ? Math.abs(tA.rettifiche) / tA.vendite * 100 : 0;
  const incResiB = tB && tB.vendite ? Math.abs(tB.rettifiche) / tB.vendite * 100 : null;

  const periodoLbl = f.meseDa === 1 && f.meseA === 12 ? "anno intero" :
    `${MESI[f.meseDa - 1]} – ${MESI[f.meseA - 1]}`;

  el.innerHTML = `
  <div class="page-title"><h1>Executive Overview</h1>
    <span class="sub">Imponibile netto (vendite − resi − note credito) · ${A} · ${periodoLbl}${B ? ` · confronto ${lB} (pari periodo)` : ""}</span></div>

  <div class="kpi-grid">
    ${kpi("Fatturato netto", fmtEUR(tA.imp), tB ? delta(tA.imp, tB.imp) : null, lB, "")}
    ${kpi("Vendite lorde", fmtEUR(tA.vendite), tB ? delta(tA.vendite, tB.vendite) : null, lB, "cyan")}
    ${kpi("Resi + Note credito", fmtEUR(tA.rettifiche), null, null, "red",
      `incidenza ${incResiA.toFixed(1).replace(".", ",")}%${incResiB !== null ? ` <span class="vs">(${lB}: ${incResiB.toFixed(1).replace(".", ",")}%)</span>` : ""}`)}
    ${kpi("Clienti attivi", fmtNum(clientiA.size), tB ? delta(clientiA.size, clientiB.size) : null, lB, "green")}
    ${kpi("Documenti emessi", fmtNum(tA.nDocVendita), tB ? delta(tA.nDocVendita, tB.nDocVendita) : null, lB, "amber")}
    ${kpi("Scontrino / doc medio", fmtEUR(ticketA), ticketB ? delta(ticketA, ticketB) : null, lB, "")}
  </div>

  <div class="grid cols-32">
    <div class="card">
      <h3>Andamento mensile ${A}${B ? ` vs ${B}` : ""}</h3>
      <div class="c-sub">Imponibile netto per mese di registrazione (filtri canale/sede applicati)</div>
      <div id="ch-trend" class="chart"></div>
    </div>
    <div class="card">
      <h3>Mix per macro-canale</h3>
      <div class="c-sub">Quota di fatturato netto ${A}</div>
      <div id="ch-mix" class="chart"></div>
    </div>
  </div>

  <div class="card">
    <h3>Top 12 clienti · ${A}</h3>
    <div class="c-sub">Fatturato netto nel periodo filtrato — clic sulla card per il dettaglio cliente</div>
    <div class="top-clients" id="top-clients"></div>
  </div>

  <div class="grid cols-2">
    <div class="card">
      <h3>Cumulato progressivo (YTD)</h3>
      <div class="c-sub">Imponibile netto cumulato per mese</div>
      <div id="ch-cum" class="chart short"></div>
    </div>
    <div class="card">
      <h3>Variazione mensile ${B ? `${A} vs ${B}` : ""}</h3>
      <div class="c-sub">${B ? "Delta assoluto per mese" : "Seleziona un anno di confronto"}</div>
      <div id="ch-delta" class="chart short"></div>
    </div>
  </div>`;

  // ---- trend mensile
  const mA = perMese(A);
  const serie = [lineSerie(String(A), mA.map(v => r2(v)), PALETTE[0], true)];
  if (B) serie.push(lineSerie(String(B), perMese(B).map(v => r2(v)), PALETTE[1]));
  chart("ch-trend", {
    tooltip: tooltipEUR, xAxis: axisX(MESI), yAxis: axisY(), series: serie
  });

  // ---- mix macro canali
  const gruppi = perGruppoCanale(A).filter(g => g.imp > 0);
  chart("ch-mix", {
    legend: { bottom: 0, top: undefined },
    tooltip: { trigger: "item", valueFormatter: v => fmtEUR(v) },
    series: [{
      type: "pie", radius: ["48%", "72%"], center: ["50%", "44%"],
      label: { color: "#e8ecf8", fontSize: 11, formatter: p => `${p.name}\n${p.percent}%` },
      itemStyle: { borderColor: "#0f1630", borderWidth: 2 },
      data: gruppi.map(g => ({ name: g.gruppo, value: r2(g.imp) }))
    }]
  });

  // ---- top clienti card
  const lista = classificaABC([...clientiA.values()].sort((a, b) => b.imp - a.imp));
  const top = lista.slice(0, 12);
  const maxImp = top[0]?.imp || 1;
  document.getElementById("top-clients").innerHTML = top.map((c, i) => {
    const prev = clientiB.get(c.cod);
    const d = prev ? delta(c.imp, prev.imp) : null;
    return `
    <div class="tc-card" data-cod="${c.cod}">
      <div class="tc-rank ${i < 3 ? "r" + (i + 1) : ""}">${i + 1}</div>
      <div class="tc-name" title="${c.nome}">${c.nome}</div>
      <div class="tc-code">cod. ${c.cod} · quota ${c.quota.toFixed(1).replace(".", ",")}% · classe ${c.abc}</div>
      <div class="tc-val">${fmtEUR(c.imp)}</div>
      <div class="tc-meta">
        <span>${fmtNum(c.nDocVendita)} doc.</span>
        <span class="tc-delta ${d === null ? "" : d >= 0 ? "up" : "down"}">${d === null ? (B ? "nuovo" : "") : fmtPct(d)}</span>
      </div>
      <div class="tc-bar"><i style="width:${Math.max(c.imp / maxImp * 100, 2)}%"></i></div>
    </div>`;
  }).join("");
  document.querySelectorAll(".tc-card").forEach(c =>
    c.onclick = () => vaiA("cliente", c.dataset.cod));

  // ---- cumulato
  const cumA = cumula(mA);
  const serieCum = [lineSerie(String(A), cumA, PALETTE[0], true)];
  if (B) serieCum.push(lineSerie(String(B), cumula(perMese(B)), PALETTE[1]));
  chart("ch-cum", { tooltip: tooltipEUR, xAxis: axisX(MESI), yAxis: axisY(), series: serieCum });

  // ---- delta mensile
  if (B) {
    const mB = perMese(B);
    const dd = mA.map((v, i) => r2(v - mB[i]));
    const uMese = Math.max(ultimoMeseConDati(A), 1);
    chart("ch-delta", {
      legend: false, tooltip: tooltipEUR,
      xAxis: axisX(MESI), yAxis: axisY(),
      series: [{
        type: "bar", data: dd.slice(0, uMese).concat(new Array(12 - uMese).fill(null)),
        itemStyle: { color: p => p.value >= 0 ? "#2dd4a0" : "#ff5c7a", borderRadius: [4, 4, 0, 0] },
        barMaxWidth: 30
      }]
    });
  } else {
    document.getElementById("ch-delta").innerHTML =
      `<div class="empty" style="padding:40px 10px"><p>Nessun anno di confronto selezionato.</p></div>`;
  }
}

function kpi(label, value, d, annoB, classe, extra) {
  const deltaHtml = d !== null && d !== undefined
    ? `<div class="k-delta ${d >= 0 ? "up" : "down"}">${fmtPct(d)} <span class="vs">vs ${annoB}</span></div>`
    : extra ? `<div class="k-delta">${extra}</div>` : "";
  return `<div class="kpi ${classe}"><div class="k-label">${label}</div>
    <div class="k-value">${value}</div>${deltaHtml}</div>`;
}

const r2 = v => Math.round(v * 100) / 100;
function cumula(arr) {
  let s = 0;
  return arr.map(v => { s += v; return r2(s); });
}

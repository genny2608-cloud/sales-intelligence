// ============================================================
// PAGINA — Resi & Note Credito
// ============================================================
import { MESI, TIPI, CANALI } from "../config.js";
import { state, righeFiltrate, perMeseTipo, fmtEUR, fmtPct, fmtNum, delta, etichettaB } from "../state.js";
import { chart, axisX, axisY, tooltipEUR, barSerie, lineSerie } from "../charts.js";
import { vaiA } from "../app.js";

export function renderResi(el) {
  const A = state.filtri.annoA, B = state.filtri.annoB;
  const lB = B ? etichettaB() : "";   // pari periodo, es. "2025 · Gen–Lug"
  const dA = analizza(A);
  const dB = B ? analizza(B) : null;

  const incA = dA.vendite ? Math.abs(dA.tot) / dA.vendite * 100 : 0;
  const incB = dB && dB.vendite ? Math.abs(dB.tot) / dB.vendite * 100 : null;

  el.innerHTML = `
  <div class="page-title"><h1>Resi &amp; Note Credito</h1>
    <span class="sub">Rettifiche di vendita: resi su corrispettivi + note credito · ${A}${B ? ` vs ${lB}` : ""}</span></div>

  <div class="kpi-grid">
    <div class="kpi red"><div class="k-label">Totale rettifiche ${A}</div><div class="k-value">${fmtEUR(dA.tot)}</div>
      ${dB ? `<div class="k-delta ${Math.abs(dA.tot) <= Math.abs(dB.tot) ? "up" : "down"}">${fmtPct(delta(Math.abs(dA.tot), Math.abs(dB.tot)))} <span class="vs">vs ${lB}</span></div>` : ""}</div>
    <div class="kpi amber"><div class="k-label">Incidenza su vendite</div>
      <div class="k-value">${incA.toFixed(2).replace(".", ",")}%</div>
      ${incB !== null ? `<div class="k-delta ${incA <= incB ? "up" : "down"}">${lB}: ${incB.toFixed(2).replace(".", ",")}%</div>` : ""}</div>
    <div class="kpi"><div class="k-label">Note credito</div><div class="k-value">${fmtEUR(dA.nc)}</div>
      <div class="k-delta">${fmtNum(dA.ncN)} documenti</div></div>
    <div class="kpi cyan"><div class="k-label">Resi corrispettivi</div><div class="k-value">${fmtEUR(dA.resi)}</div>
      <div class="k-delta">${fmtNum(dA.resiN)} resi</div></div>
    <div class="kpi green"><div class="k-label">Clienti con rettifiche</div><div class="k-value">${fmtNum(dA.clienti.size)}</div></div>
  </div>

  <div class="grid cols-2">
    <div class="card">
      <h3>Andamento mensile rettifiche</h3>
      <div class="c-sub">Valore assoluto per mese ${B ? `— linea: ${B}` : ""}</div>
      <div id="re-ch-mesi" class="chart"></div>
    </div>
    <div class="card">
      <h3>Incidenza % su vendite per mese · ${A}</h3>
      <div class="c-sub">|Rettifiche| / vendite lorde del mese</div>
      <div id="re-ch-inc" class="chart"></div>
    </div>
  </div>

  <div class="card">
    <h3>Top 20 clienti per rettifiche · ${A}</h3>
    <div class="c-sub">Clic sulla riga per aprire il dettaglio cliente</div>
    <div class="tbl-wrap" style="max-height:480px"><table>
      <thead><tr><th>Cliente</th><th>Rettifiche</th><th>Note credito</th><th>Resi corr.</th><th>Vendite ${A}</th><th>Incidenza</th></tr></thead>
      <tbody>${topClienti(dA)}</tbody>
    </table></div>
  </div>`;

  // mensile
  const serieM = [barSerie(String(A), dA.mesi.map(v => r2(Math.abs(v))), "#ff5c7a")];
  if (dB) serieM.push(lineSerie(String(B), dB.mesi.map(v => r2(Math.abs(v))), "#ffb547"));
  chart("re-ch-mesi", { tooltip: tooltipEUR, xAxis: axisX(MESI), yAxis: axisY(), series: serieM });

  // incidenza
  const { vend } = perMeseTipo(A);
  const inc = dA.mesi.map((v, i) => vend[i] > 0.005 ? r2(Math.abs(v) / vend[i] * 100) : null);
  chart("re-ch-inc", {
    legend: false,
    tooltip: { trigger: "axis", valueFormatter: v => v === null ? "—" : String(v).replace(".", ",") + "%" },
    xAxis: axisX(MESI),
    yAxis: { type: "value", splitLine: { lineStyle: { color: "rgba(255,255,255,.06)" } }, axisLabel: { formatter: "{value}%", color: "#8b94b8" } },
    series: [lineSerie("Incidenza", inc, "#ffb547", true)]
  });

  document.querySelectorAll("tr.clickable").forEach(tr =>
    tr.onclick = () => vaiA("cliente", tr.dataset.cod));
}

function analizza(anno) {
  const ds = state.anni[anno];
  const out = { tot: 0, nc: 0, resi: 0, ncN: 0, resiN: 0, vendite: 0, mesi: new Array(12).fill(0), clienti: new Map() };
  if (!ds) return out;
  for (const r of righeFiltrate(anno)) {
    if (r[4] === TIPI.VENDITA) { out.vendite += r[5]; continue; }
    out.tot += r[5];
    if (r[4] === TIPI.NOTA_CREDITO) { out.nc += r[5]; out.ncN += r[8]; }
    else { out.resi += r[5]; out.resiN += r[8]; }
    const cl = ds.clienti[r[0]];
    const o = out.clienti.get(cl.cod) || { cod: cl.cod, nome: cl.nome, tot: 0, nc: 0, resi: 0 };
    o.tot += r[5];
    if (r[4] === TIPI.NOTA_CREDITO) o.nc += r[5]; else o.resi += r[5];
    out.clienti.set(cl.cod, o);
  }
  // grafico mensile: tutto l'anno (i grafici temporali non subiscono il taglio pari periodo)
  for (const r of righeFiltrate(anno, { ignoraMesi: true }))
    if (r[4] !== TIPI.VENDITA) out.mesi[r[1] - 1] += r[5];
  return out;
}

function topClienti(dA) {
  // vendite per cliente per calcolare incidenza
  const ds = state.anni[state.filtri.annoA];
  const vendCl = new Map();
  for (const r of righeFiltrate(state.filtri.annoA)) {
    if (r[4] !== TIPI.VENDITA) continue;
    const cod = ds.clienti[r[0]].cod;
    vendCl.set(cod, (vendCl.get(cod) || 0) + r[5]);
  }
  return [...dA.clienti.values()]
    .sort((a, b) => a.tot - b.tot)
    .slice(0, 20)
    .map(c => {
      const v = vendCl.get(c.cod) || 0;
      const inc = v ? Math.abs(c.tot) / v * 100 : null;
      return `<tr class="clickable" data-cod="${c.cod}">
        <td><b>${c.nome}</b> <small style="color:var(--muted)">${c.cod}</small></td>
        <td class="neg"><b>${fmtEUR(c.tot)}</b></td>
        <td>${fmtEUR(c.nc)}</td><td>${fmtEUR(c.resi)}</td>
        <td>${fmtEUR(v)}</td>
        <td class="${inc !== null && inc > 10 ? "neg" : ""}">${inc === null ? "—" : inc.toFixed(1).replace(".", ",") + "%"}</td>
      </tr>`;
    }).join("");
}

const r2 = v => Math.round(v * 100) / 100;

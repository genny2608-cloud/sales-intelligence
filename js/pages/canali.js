// ============================================================
// PAGINA — Canali & Sedi
// ============================================================
import { MESI, CANALI, PALETTE } from "../config.js";
import { state, perCanale, perSede, perCanaleMese, fmtEUR, fmtPct, fmtNum, delta, etichettaB } from "../state.js";
import { chart, axisX, axisY, tooltipEUR, barSerie } from "../charts.js";

export function renderCanali(el) {
  const A = state.filtri.annoA, B = state.filtri.annoB;
  const lB = B ? etichettaB() : "";   // pari periodo, es. "2025 · Gen–Lug"
  const canA = perCanale(A);
  const canB = B ? new Map(perCanale(B).map(c => [c.canale, c])) : new Map();
  const sedA = perSede(A);
  const sedB = B ? new Map(perSede(B).map(s => [s.sede, s])) : new Map();

  el.innerHTML = `
  <div class="page-title"><h1>Canali &amp; Sedi</h1>
    <span class="sub">Performance per canale di vendita e punto vendita · ${A}${B ? ` vs ${lB}` : ""}</span></div>

  <div class="card">
    <h3>Evoluzione mensile per canale · ${A}</h3>
    <div class="c-sub">Area impilata dell'imponibile netto (canali con valori negativi esclusi dall'area)</div>
    <div id="ca-ch-stack" class="chart tall"></div>
  </div>

  <div class="grid cols-2">
    <div class="card">
      <h3>Ranking canali</h3>
      <div class="c-sub">Imponibile netto ${A}${B ? ` (barre) vs ${lB} (barre chiare)` : ""}</div>
      <div id="ca-ch-rank" class="chart tall"></div>
    </div>
    <div class="card">
      <h3>Tabella canali</h3>
      <div class="tbl-wrap" style="max-height:420px"><table>
        <thead><tr><th>Canale</th><th>Netto ${A}</th>${B ? `<th>Netto ${lB}</th><th>Δ %</th>` : ""}<th>Docs</th><th>Quota</th></tr></thead>
        <tbody>${tabCanali(canA, canB, B)}</tbody>
      </table></div>
    </div>
  </div>

  <div class="grid cols-2">
    <div class="card">
      <h3>Performance per sede</h3>
      <div class="c-sub">Banco + corrispettivi con sede identificata (N/D = fatture e web senza sede)</div>
      <div id="ca-ch-sedi" class="chart"></div>
    </div>
    <div class="card">
      <h3>Tabella sedi</h3>
      <div class="tbl-wrap"><table>
        <thead><tr><th>Sede</th><th>Netto ${A}</th>${B ? `<th>Netto ${lB}</th><th>Δ %</th>` : ""}<th>Docs</th></tr></thead>
        <tbody>${sedA.map(s => {
          const b = sedB.get(s.sede);
          const d = b ? delta(s.imp, b.imp) : null;
          return `<tr><td><b>${s.nome}</b></td><td><b>${fmtEUR(s.imp)}</b></td>
            ${B ? `<td>${fmtEUR(b?.imp || 0)}</td><td class="${(d ?? 0) >= 0 ? "pos" : "neg"}">${d === null ? "—" : fmtPct(d)}</td>` : ""}
            <td>${fmtNum(s.nd)}</td></tr>`;
        }).join("")}</tbody>
      </table></div>
    </div>
  </div>`;

  // stacked area mensile
  const cm = perCanaleMese(A);
  const serieStack = [...cm.entries()]
    .map(([k, arr]) => ({ k, arr, tot: arr.reduce((s, v) => s + v, 0) }))
    .sort((a, b) => b.tot - a.tot)
    .map(({ k, arr }, i) => ({
      name: CANALI[k]?.nome || k, type: "line", stack: "tot", smooth: true,
      symbol: "none", lineStyle: { width: 1 },
      areaStyle: { opacity: .55 },
      itemStyle: { color: PALETTE[i % PALETTE.length] },
      data: arr.map(r2)
    }));
  chart("ca-ch-stack", {
    tooltip: { trigger: "axis", valueFormatter: v => fmtEUR(v) },
    legend: { type: "scroll" },
    xAxis: axisX(MESI), yAxis: axisY(),
    series: serieStack
  });

  // ranking orizzontale
  const rank = canA.slice().reverse();
  const serieRank = [{
    name: String(A), type: "bar", barMaxWidth: 18,
    itemStyle: { color: "#4f8cff", borderRadius: [0, 5, 5, 0] },
    data: rank.map(c => r2(c.imp)),
    label: { show: true, position: "right", color: "#8b94b8", fontSize: 10, formatter: p => fmtEUR(p.value) }
  }];
  if (B) serieRank.push({
    name: String(B), type: "bar", barMaxWidth: 18,
    itemStyle: { color: "rgba(124,92,255,.45)", borderRadius: [0, 5, 5, 0] },
    data: rank.map(c => r2(canB.get(c.canale)?.imp || 0))
  });
  chart("ca-ch-rank", {
    tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, valueFormatter: v => fmtEUR(v) },
    grid: { left: 10, right: 70 },
    xAxis: { type: "value", splitLine: { lineStyle: { color: "rgba(255,255,255,.06)" } }, axisLabel: { color: "#8b94b8", formatter: v => v / 1000 + "k" } },
    yAxis: { type: "category", data: rank.map(c => c.nome), axisLabel: { color: "#e8ecf8", fontSize: 11 }, axisLine: { show: false }, axisTick: { show: false } },
    series: serieRank
  });

  // sedi bar
  const serieSedi = [barSerie(String(A), sedA.map(s => r2(s.imp)), "#4f8cff")];
  if (B) serieSedi.push(barSerie(String(B), sedA.map(s => r2(sedB.get(s.sede)?.imp || 0)), "#7c5cff"));
  chart("ca-ch-sedi", {
    tooltip: tooltipEUR, xAxis: axisX(sedA.map(s => s.nome)), yAxis: axisY(),
    series: serieSedi
  });
}

function tabCanali(canA, canB, B) {
  const tot = canA.reduce((s, c) => s + Math.max(c.imp, 0), 0) || 1;
  return canA.map(c => {
    const b = canB.get(c.canale);
    const d = b && b.imp ? delta(c.imp, b.imp) : null;
    return `<tr><td><b>${c.nome}</b> <small style="color:var(--muted)">${c.gruppo}</small></td>
      <td class="${c.imp < 0 ? "neg" : ""}"><b>${fmtEUR(c.imp)}</b></td>
      ${B ? `<td>${fmtEUR(b?.imp || 0)}</td><td class="${(d ?? 0) >= 0 ? "pos" : "neg"}">${d === null ? "—" : fmtPct(d)}</td>` : ""}
      <td>${fmtNum(c.nd)}</td>
      <td>${(Math.max(c.imp, 0) / tot * 100).toFixed(1).replace(".", ",")}%</td></tr>`;
  }).join("");
}

const r2 = v => Math.round(v * 100) / 100;

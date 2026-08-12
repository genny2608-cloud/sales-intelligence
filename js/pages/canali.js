// ============================================================
// PAGINA — Canali & Sedi
// 12/08/2026: raggruppamento sede corretto (ora include TUTTI i
// documenti: banco, corrispettivi e resi Truck inclusi; le fatture
// B2B restano in "Centrale / non attribuita" perché il tracciato
// non contiene la sede). Aggiunti: 4 macro-canali con NC nettate,
// trend sedi mensile e verifica di quadratura.
// ============================================================
import { MESI, CANALI, SEDI, MACRO, PALETTE } from "../config.js";
import { state, totali, perCanale, perMacro, perSede, perCanaleMese, perSedeMese, nomeCanale, fmtEUR, fmtEUR2, fmtPct, fmtNum, delta, etichettaB } from "../state.js";
import { chart, axisX, axisY, tooltipEUR, barSerie, lineSerie } from "../charts.js";

export function renderCanali(el) {
  const A = state.filtri.annoA, B = state.filtri.annoB;
  const lB = B ? etichettaB() : "";   // pari periodo, es. "2025 · Gen–Lug"
  const canA = perCanale(A);
  const canB = B ? new Map(perCanale(B).map(c => [c.nome, c])) : new Map();
  const macA = perMacro(A);
  const macB = B ? new Map(perMacro(B).map(m => [m.macro, m])) : new Map();
  const sedA = perSede(A);
  const sedB = B ? new Map(perSede(B).map(s => [s.sede, s])) : new Map();

  // ---- verifica di quadratura: totale = Σ macro-canali = Σ sedi (netto NC)
  const tot = totali(A).imp;
  const sumMacro = macA.reduce((s, m) => s + m.imp, 0);
  const sumSedi = sedA.reduce((s, x) => s + x.imp, 0);
  const quadra = Math.abs(tot - sumMacro) < 0.02 && Math.abs(tot - sumSedi) < 0.02;

  el.innerHTML = `
  <div class="page-title"><h1>Canali &amp; Sedi</h1>
    <span class="sub">Performance per canale di vendita e punto vendita · ${A}${B ? ` vs ${lB}` : ""}</span></div>

  <div class="${quadra ? "ok-box" : "err-box"}" style="margin-bottom:18px">
    ${quadra ? "✓" : "✗"} <b>Quadratura ${A}</b> — totale netto ${fmtEUR2(tot)} ·
    Σ 4 canali ${fmtEUR2(sumMacro)} · Σ sedi ${fmtEUR2(sumSedi)}
    ${quadra ? "" : "<br><b>ATTENZIONE: i totali non coincidono — verifica il mapping causali.</b>"}
  </div>

  <div class="grid cols-2">
    <div class="card">
      <h3>I 4 macro-canali · ${A}</h3>
      <div class="c-sub">Imponibile netto (NC e resi nettati sul canale di origine)${B ? ` vs ${lB}` : ""}</div>
      <div id="ca-ch-macro" class="chart"></div>
    </div>
    <div class="card">
      <h3>Tabella macro-canali</h3>
      <div class="tbl-wrap"><table>
        <thead><tr><th>Canale</th><th>Netto ${A}</th>${B ? `<th>Netto ${lB}</th><th>Δ %</th>` : ""}<th>Docs</th><th>Quota</th></tr></thead>
        <tbody>${macA.map(m => {
          const b = macB.get(m.macro);
          const d = b && b.imp ? delta(m.imp, b.imp) : null;
          return `<tr><td><b>${m.gruppo}</b></td><td><b>${fmtEUR(m.imp)}</b></td>
            ${B ? `<td>${fmtEUR(b?.imp || 0)}</td><td class="${(d ?? 0) >= 0 ? "pos" : "neg"}">${d === null ? "—" : fmtPct(d)}</td>` : ""}
            <td>${fmtNum(m.nd)}</td>
            <td>${(Math.max(m.imp, 0) / Math.max(sumMacro, 1) * 100).toFixed(1).replace(".", ",")}%</td></tr>`;
        }).join("")}
        <tr style="border-top:2px solid var(--border)"><td><b>TOTALE</b></td><td><b>${fmtEUR(sumMacro)}</b></td>
          ${B ? `<td><b>${fmtEUR([...macB.values()].reduce((s, m) => s + m.imp, 0))}</b></td><td></td>` : ""}
          <td>${fmtNum(macA.reduce((s, m) => s + m.nd, 0))}</td><td>100%</td></tr>
        </tbody>
      </table></div>
    </div>
  </div>

  <div class="card">
    <h3>Evoluzione mensile per canale di dettaglio · ${A}</h3>
    <div class="c-sub">Area impilata dell'imponibile netto</div>
    <div id="ca-ch-stack" class="chart tall"></div>
  </div>

  <div class="grid cols-2">
    <div class="card">
      <h3>Ranking canali di dettaglio</h3>
      <div class="c-sub">Imponibile netto ${A}${B ? ` (barre) vs ${lB} (barre chiare)` : ""}</div>
      <div id="ca-ch-rank" class="chart tall"></div>
    </div>
    <div class="card">
      <h3>Tabella canali di dettaglio</h3>
      <div class="tbl-wrap" style="max-height:420px"><table>
        <thead><tr><th>Canale</th><th>Netto ${A}</th>${B ? `<th>Netto ${lB}</th><th>Δ %</th>` : ""}<th>Docs</th><th>Quota</th></tr></thead>
        <tbody>${tabCanali(canA, canB, B)}</tbody>
      </table></div>
    </div>
  </div>

  <div class="grid cols-2">
    <div class="card">
      <h3>Performance per sede · ${A}</h3>
      <div class="c-sub">Tutti i documenti: banco, corrispettivi e resi con sede; fatture B2B in "Centrale / non attribuita"</div>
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
        }).join("")}
        <tr style="border-top:2px solid var(--border)"><td><b>TOTALE</b></td><td><b>${fmtEUR(sumSedi)}</b></td>
          ${B ? `<td><b>${fmtEUR([...sedB.values()].reduce((s, x) => s + x.imp, 0))}</b></td><td></td>` : ""}
          <td>${fmtNum(sedA.reduce((s, x) => s + x.nd, 0))}</td></tr>
        </tbody>
      </table></div>
    </div>
  </div>

  <div class="card">
    <h3>Trend mensile per sede · ${A}</h3>
    <div class="c-sub">Imponibile netto mensile di ogni sede — confronto diretto dei punti vendita</div>
    <div id="ca-ch-sedi-mese" class="chart"></div>
  </div>`;

  // macro-canali barre (A vs B)
  const serieMacroBar = [barSerie(String(A), macA.map(m => r2(m.imp)), "#4f8cff")];
  if (B) serieMacroBar.push(barSerie(String(B), macA.map(m => r2(macB.get(m.macro)?.imp || 0)), "rgba(124,92,255,.55)"));
  chart("ca-ch-macro", {
    tooltip: tooltipEUR, xAxis: axisX(macA.map(m => m.gruppo)), yAxis: axisY(),
    series: serieMacroBar
  });

  // stacked area mensile (canali dettaglio, unificati)
  const cm = perCanaleMese(A);
  const unif = new Map();  // nome unificato → array 12
  for (const [k, arr] of cm.entries()) {
    const nome = nomeCanale(k);
    const dest = unif.get(nome) || new Array(12).fill(0);
    arr.forEach((v, i) => dest[i] += v);
    unif.set(nome, dest);
  }
  const serieStack = [...unif.entries()]
    .map(([nome, arr]) => ({ nome, arr, tot: arr.reduce((s, v) => s + v, 0) }))
    .sort((a, b) => b.tot - a.tot)
    .map(({ nome, arr }, i) => ({
      name: nome, type: "line", stack: "tot", smooth: true,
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
    data: rank.map(c => r2(canB.get(c.nome)?.imp || 0))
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

  // trend mensile per sede (linee)
  const sm = perSedeMese(A);
  chart("ca-ch-sedi-mese", {
    tooltip: tooltipEUR, legend: { type: "scroll" },
    xAxis: axisX(MESI), yAxis: axisY(),
    series: SEDI.map((nome, i) => ({ nome, arr: sm[i] }))
      .filter(s => s.arr.some(v => Math.abs(v) > 0.005))
      .map((s, i) => lineSerie(s.nome, s.arr.map(r2), PALETTE[i % PALETTE.length]))
  });
}

function tabCanali(canA, canB, B) {
  const tot = canA.reduce((s, c) => s + Math.max(c.imp, 0), 0) || 1;
  return canA.map(c => {
    const b = canB.get(c.nome);
    const d = b && b.imp ? delta(c.imp, b.imp) : null;
    return `<tr><td><b>${c.nome}</b> <small style="color:var(--muted)">${MACRO[c.macro] ?? ""}</small></td>
      <td class="${c.imp < 0 ? "neg" : ""}"><b>${fmtEUR(c.imp)}</b></td>
      ${B ? `<td>${fmtEUR(b?.imp || 0)}</td><td class="${(d ?? 0) >= 0 ? "pos" : "neg"}">${d === null ? "—" : fmtPct(d)}</td>` : ""}
      <td>${fmtNum(c.nd)}</td>
      <td>${(Math.max(c.imp, 0) / tot * 100).toFixed(1).replace(".", ",")}%</td></tr>`;
  }).join("");
}

const r2 = v => Math.round(v * 100) / 100;

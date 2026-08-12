// ============================================================
// PAGINA — Dettaglio Cliente (drill-down completo)
// ============================================================
import { MESI, CANALI, SEDI, PALETTE, TIPI } from "../config.js";
import {
  state, righeCliente, anniDisponibili, nomeCliente, nomeCanale,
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
      <h3>Andamento mensile ${A}${B ? ` vs ${B}` : ""}</h3>
      <div class="c-sub">Barre affiancate anno corrente vs precedente — tooltip con variazione assoluta e %</div>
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
      <h3>Cumulato progressivo YTD ${A}${B ? ` vs ${B}` : ""}</h3>
      <div class="c-sub">Come evolve il fatturato del cliente rispetto allo stesso periodo dell'anno precedente</div>
      <div id="cl-ch-cum" class="chart short"></div>
    </div>
    <div class="card">
      <h3>Storico annuale</h3>
      <div class="c-sub">Fatturato netto per anno (a parità di filtri)</div>
      <div id="cl-ch-anni" class="chart short"></div>
    </div>
  </div>

  <div class="grid cols-2">
    <div class="card">
      <h3>Dettaglio per canale e sede · ${A}</h3>
      <div class="tbl-wrap" style="max-height:280px"><table>
        <thead><tr><th>Canale</th><th>Netto ${A}</th>${B ? `<th>Netto ${lB}</th><th>Δ %</th>` : ""}</tr></thead>
        <tbody>${tabellaCanali(dA, dBc, B)}</tbody>
      </table></div>
    </div>
    <div class="card">
      <h3>Variazione mensile ${B ? `${A} vs ${B}` : ""}</h3>
      <div class="c-sub">${B ? "Delta assoluto per mese — verde cresce, rosso cala" : "Seleziona un anno di confronto nei filtri"}</div>
      <div id="cl-ch-delta" class="chart short"></div>
    </div>
  </div>`;

  // ---- istogramma mensile A vs B: barre affiancate, colori distinti,
  //      tooltip con variazione vs stesso mese anno precedente (€ e %)
  const mesiA = dA.mesi || new Array(12).fill(0);
  const mesiB = dB ? dB.mesi : null;
  const serieMesi = [barSerie(String(A), mesiA.map(r2), PALETTE[0])];
  if (mesiB) serieMesi.push(barSerie(String(B), mesiB.map(r2), PALETTE[1]));
  chart("cl-ch-mesi", {
    tooltip: {
      trigger: "axis", axisPointer: { type: "shadow" },
      formatter: par => {
        const m = par[0].dataIndex;
        let html = `<b>${MESI[m]}</b><br>` + par.map(p =>
          `${p.marker} ${p.seriesName}: <b>${fmtEUR(p.value || 0)}</b>`).join("<br>");
        if (mesiB) {
          const dAbs = mesiA[m] - mesiB[m];
          const dPct = delta(mesiA[m], mesiB[m]);
          html += `<br><span style="color:${dAbs >= 0 ? "#2dd4a0" : "#ff5c7a"}">Δ vs ${B}: <b>${fmtEUR(dAbs)}</b>` +
                  ` (${dPct === null ? "—" : fmtPct(dPct)})</span>`;
        }
        return html;
      }
    },
    xAxis: axisX(MESI), yAxis: axisY(),
    series: serieMesi
  });

  // ---- cumulato progressivo YTD A vs B (pari periodo)
  const cum = arr => { let s = 0; return arr.map(v => { s += v; return r2(s); }); };
  const serieCum = [lineSerie(String(A), cum(mesiA), PALETTE[0], true)];
  if (mesiB) serieCum.push(lineSerie(String(B), cum(mesiB), PALETTE[1]));
  chart("cl-ch-cum", {
    tooltip: {
      trigger: "axis",
      formatter: par => {
        const m = par[0].dataIndex;
        let html = `<b>${MESI[m]} (cumulato)</b><br>` + par.map(p =>
          `${p.marker} ${p.seriesName}: <b>${fmtEUR(p.value || 0)}</b>`).join("<br>");
        if (par.length === 2) {
          const dAbs = par[0].value - par[1].value;
          const dPct = delta(par[0].value, par[1].value);
          html += `<br><span style="color:${dAbs >= 0 ? "#2dd4a0" : "#ff5c7a"}">Δ YTD: <b>${fmtEUR(dAbs)}</b>` +
                  ` (${dPct === null ? "—" : fmtPct(dPct)})</span>`;
        }
        return html;
      }
    },
    xAxis: axisX(MESI), yAxis: axisY(), series: serieCum
  });

  // ---- delta mensile assoluto
  if (mesiB) {
    const uMese = Math.max(cap, 1);
    const dd = mesiA.map((v, i) => i < uMese ? r2(v - mesiB[i]) : null);
    chart("cl-ch-delta", {
      legend: false, tooltip: tooltipEUR,
      xAxis: axisX(MESI), yAxis: axisY(),
      series: [{
        type: "bar", data: dd,
        itemStyle: { color: p => (p.value ?? 0) >= 0 ? "#2dd4a0" : "#ff5c7a", borderRadius: [4, 4, 0, 0] },
        barMaxWidth: 30
      }]
    });
  } else {
    document.getElementById("cl-ch-delta").innerHTML =
      `<div class="empty" style="padding:40px 10px"><p>Nessun anno di confronto selezionato.</p></div>`;
  }

  // mix canali donut (canali "unifica" accorpati)
  const mixMap = new Map();
  for (const [k, v] of dA.canali.entries())
    mixMap.set(nomeCanale(k), (mixMap.get(nomeCanale(k)) || 0) + v);
  const mix = [...mixMap.entries()].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  chart("cl-ch-canali", {
    legend: { bottom: 0, top: undefined },
    tooltip: { trigger: "item", valueFormatter: v => fmtEUR(v) },
    series: [{
      type: "pie", radius: ["45%", "70%"], center: ["50%", "44%"],
      label: { color: "#e8ecf8", fontSize: 11 },
      itemStyle: { borderColor: "#0f1630", borderWidth: 2 },
      data: mix.map(([nome, v]) => ({ name: nome, value: r2(v) }))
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
  // accorpa i canali "unifica" (es. Contrassegno) su entrambi gli anni
  const somma = (map) => {
    const out = new Map();
    if (map) for (const [k, v] of map.entries()) out.set(nomeCanale(k), (out.get(nomeCanale(k)) || 0) + v);
    return out;
  };
  const mA = somma(dA.canali), mB = somma(dB?.canali);
  const chiavi = new Set([...mA.keys(), ...mB.keys()]);
  return [...chiavi]
    .map(nome => ({ nome, a: mA.get(nome) || 0, b: mB.get(nome) || 0 }))
    .sort((x, y) => y.a - x.a)
    .map(({ nome, a, b }) => {
      const d = B && b ? delta(a, b) : null;
      return `<tr><td>${nome}</td><td><b>${fmtEUR(a)}</b></td>
        ${B ? `<td>${fmtEUR(b)}</td><td class="${(d ?? 0) >= 0 ? "pos" : "neg"}">${d === null ? (a ? "nuovo" : "—") : fmtPct(d)}</td>` : ""}</tr>`;
    }).join("");
}

const r2 = v => Math.round(v * 100) / 100;

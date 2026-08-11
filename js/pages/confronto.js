// ============================================================
// PAGINA — Confronto Periodi (periodi liberi A vs B + top movers)
// ============================================================
import { MESI_FULL, TIPI, CANALI } from "../config.js";
import { state, anniDisponibili, fmtEUR, fmtPct, fmtNum, delta } from "../state.js";
import { chart } from "../charts.js";
import { vaiA } from "../app.js";

// stato locale della pagina (persiste tra i render)
const cfg = { annoA: null, daA: 1, aA: 12, annoB: null, daB: 1, aB: 12 };

export function renderConfronto(el) {
  const anni = anniDisponibili();
  if (cfg.annoA === null || !anni.includes(cfg.annoA)) cfg.annoA = anni[0];
  if (cfg.annoB === null || !anni.includes(cfg.annoB)) cfg.annoB = anni[1] ?? anni[0];

  el.innerHTML = `
  <div class="page-title"><h1>Confronto Periodi</h1>
    <span class="sub">Confronto libero tra due finestre temporali qualsiasi (filtri canale/sede globali applicati)</span></div>

  <div class="card">
    <div class="filters" style="align-items:flex-end">
      <div class="f-group"><label>Periodo A · anno</label><select id="cf-annoA">${opz(anni, cfg.annoA)}</select></div>
      <div class="f-group"><label>da</label><select id="cf-daA">${opzMesi(cfg.daA)}</select></div>
      <div class="f-group"><label>a</label><select id="cf-aA">${opzMesi(cfg.aA)}</select></div>
      <div style="width:24px;text-align:center;color:var(--muted);font-weight:700;padding-bottom:8px">vs</div>
      <div class="f-group"><label>Periodo B · anno</label><select id="cf-annoB">${opz(anni, cfg.annoB)}</select></div>
      <div class="f-group"><label>da</label><select id="cf-daB">${opzMesi(cfg.daB)}</select></div>
      <div class="f-group"><label>a</label><select id="cf-aB">${opzMesi(cfg.aB)}</select></div>
    </div>
  </div>

  <div id="cf-body"></div>`;

  ["annoA", "daA", "aA", "annoB", "daB", "aB"].forEach(k => {
    document.getElementById("cf-" + k).onchange = e => {
      cfg[k] = Number(e.target.value);
      disegna();
    };
  });
  disegna();
}

function disegna() {
  const pA = estrai(cfg.annoA, cfg.daA, cfg.aA);
  const pB = estrai(cfg.annoB, cfg.daB, cfg.aB);
  const lblA = etichetta(cfg.annoA, cfg.daA, cfg.aA);
  const lblB = etichetta(cfg.annoB, cfg.daB, cfg.aB);

  const codici = new Set([...pA.clienti.keys(), ...pB.clienti.keys()]);
  const movers = [...codici].map(cod => {
    const a = pA.clienti.get(cod), b = pB.clienti.get(cod);
    return {
      cod, nome: a?.nome || b?.nome || cod,
      a: a?.imp || 0, b: b?.imp || 0,
      d: (a?.imp || 0) - (b?.imp || 0)
    };
  });
  const up = movers.filter(m => m.d > 0).sort((x, y) => y.d - x.d).slice(0, 10);
  const down = movers.filter(m => m.d < 0).sort((x, y) => x.d - y.d).slice(0, 10);

  document.getElementById("cf-body").innerHTML = `
  <div class="kpi-grid">
    <div class="kpi"><div class="k-label">Netto ${lblA}</div><div class="k-value">${fmtEUR(pA.imp)}</div></div>
    <div class="kpi cyan"><div class="k-label">Netto ${lblB}</div><div class="k-value">${fmtEUR(pB.imp)}</div></div>
    <div class="kpi ${pA.imp >= pB.imp ? "green" : "red"}"><div class="k-label">Delta</div>
      <div class="k-value">${fmtEUR(pA.imp - pB.imp)}</div>
      <div class="k-delta ${pA.imp >= pB.imp ? "up" : "down"}">${fmtPct(delta(pA.imp, pB.imp))}</div></div>
    <div class="kpi"><div class="k-label">Clienti A / B</div>
      <div class="k-value">${fmtNum(pA.clienti.size)} / ${fmtNum(pB.clienti.size)}</div></div>
    <div class="kpi amber"><div class="k-label">Docs A / B</div>
      <div class="k-value">${fmtNum(pA.nd)} / ${fmtNum(pB.nd)}</div></div>
  </div>

  <div class="grid cols-2" style="margin-top:20px">
    <div class="card">
      <h3>Top 10 in crescita</h3>
      <div class="c-sub">Maggior aumento di imponibile netto (A − B)</div>
      <div id="cf-ch-up" class="chart"></div>
    </div>
    <div class="card">
      <h3>Top 10 in calo</h3>
      <div class="c-sub">Maggior riduzione di imponibile netto (A − B)</div>
      <div id="cf-ch-down" class="chart"></div>
    </div>
  </div>

  <div class="card" style="margin-top:20px">
    <h3>Dettaglio variazioni clienti</h3>
    <div class="c-sub">Tutti i clienti dei due periodi ordinati per delta — clic per dettaglio</div>
    <div class="tbl-wrap" style="max-height:520px"><table>
      <thead><tr><th>Cliente</th><th>${lblA}</th><th>${lblB}</th><th>Δ €</th><th>Δ %</th></tr></thead>
      <tbody>${movers.sort((x, y) => y.d - x.d).map(m => `
        <tr class="clickable" data-cod="${m.cod}">
          <td><b>${m.nome}</b> <small style="color:var(--muted)">${m.cod}</small></td>
          <td>${fmtEUR(m.a)}</td><td>${fmtEUR(m.b)}</td>
          <td class="${m.d >= 0 ? "pos" : "neg"}"><b>${fmtEUR(m.d)}</b></td>
          <td class="${m.d >= 0 ? "pos" : "neg"}">${m.b ? fmtPct(delta(m.a, m.b)) : (m.a ? "nuovo" : "—")}</td>
        </tr>`).join("")}</tbody>
    </table></div>
  </div>`;

  barre("cf-ch-up", up, "#2dd4a0");
  barre("cf-ch-down", down.slice().reverse(), "#ff5c7a");
  document.querySelectorAll("#cf-body tr.clickable").forEach(tr =>
    tr.onclick = () => vaiA("cliente", tr.dataset.cod));
}

function barre(id, dati, colore) {
  chart(id, {
    legend: false,
    tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, valueFormatter: v => fmtEUR(v) },
    grid: { left: 10, right: 80 },
    xAxis: { type: "value", splitLine: { lineStyle: { color: "rgba(255,255,255,.06)" } }, axisLabel: { color: "#8b94b8", formatter: v => v / 1000 + "k" } },
    yAxis: {
      type: "category",
      data: dati.slice().reverse().map(m => m.nome.length > 24 ? m.nome.slice(0, 23) + "…" : m.nome),
      axisLabel: { color: "#e8ecf8", fontSize: 11 }, axisLine: { show: false }, axisTick: { show: false }
    },
    series: [{
      type: "bar", barMaxWidth: 18,
      itemStyle: { color: colore, borderRadius: [0, 5, 5, 0] },
      data: dati.slice().reverse().map(m => Math.round(m.d * 100) / 100),
      label: { show: true, position: "right", color: "#8b94b8", fontSize: 10, formatter: p => fmtEUR(p.value) }
    }]
  });
}

// estrae totali+clienti di un anno nella finestra mesi, rispettando canali/sedi globali
function estrai(anno, da, a) {
  const ds = state.anni[anno];
  const out = { imp: 0, nd: 0, clienti: new Map() };
  if (!ds) return out;
  const f = state.filtri;
  for (const r of ds.rows) {
    if (r[1] < da || r[1] > a) continue;
    if (!f.canali.has(r[2]) || !f.sedi.has(r[3])) continue;
    out.imp += r[5];
    if (r[4] === TIPI.VENDITA) out.nd += r[8];
    const cl = ds.clienti[r[0]];
    const o = out.clienti.get(cl.cod) || { cod: cl.cod, nome: cl.nome, imp: 0 };
    o.imp += r[5];
    out.clienti.set(cl.cod, o);
  }
  return out;
}

const etichetta = (anno, da, a) =>
  da === 1 && a === 12 ? String(anno) : `${MESI_FULL[da - 1].slice(0, 3)}–${MESI_FULL[a - 1].slice(0, 3)} ${anno}`;
const opz = (arr, sel) => arr.map(v => `<option value="${v}" ${v === sel ? "selected" : ""}>${v}</option>`).join("");
const opzMesi = sel => MESI_FULL.map((m, i) => `<option value="${i + 1}" ${i + 1 === sel ? "selected" : ""}>${m}</option>`).join("");

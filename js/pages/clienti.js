// ============================================================
// PAGINA — Analisi Clienti (ranking, ABC, nuovi/persi, variazioni)
// ============================================================
import { state, perCliente, classificaABC, fmtEUR, fmtPct, fmtNum, delta, etichettaB, short } from "../state.js";
import { chart } from "../charts.js";
import { vaiA } from "../app.js";

let sortKey = "imp", sortDir = -1, filtroTesto = "", filtroClasse = "", pagina = 0;
const PER_PAGINA = 50;

export function renderClienti(el) {
  const A = state.filtri.annoA, B = state.filtri.annoB;
  const lB = B ? etichettaB() : "";   // pari periodo, es. "2025 · Gen–Lug"
  const mapA = perCliente(A);
  const mapB = B ? perCliente(B) : new Map();

  // unione clienti A ∪ B
  const codici = new Set([...mapA.keys(), ...mapB.keys()]);
  const listaA = classificaABC([...mapA.values()].sort((a, b) => b.imp - a.imp));
  const abcMap = new Map(listaA.map(c => [c.cod, c]));

  const righe = [...codici].map(cod => {
    const a = mapA.get(cod);
    const b = mapB.get(cod);
    const impA = a?.imp || 0, impB = b?.imp || 0;
    return {
      cod,
      nome: a?.nome || b?.nome || cod,
      imp: impA, impB,
      dAbs: impA - impB,
      dPct: B ? (impB ? delta(impA, impB) : (impA ? Infinity : null)) : null,
      nd: a?.nDocVendita || 0,
      rettifiche: a?.rettifiche || 0,
      ticket: a?.nDocVendita ? a.vendite / a.nDocVendita : 0,
      quota: abcMap.get(cod)?.quota || 0,
      abc: abcMap.get(cod)?.abc || (impA ? "C" : "—"),
      stato: !B ? "" : (impA && !impB ? "nuovo" : (!impA && impB ? "perso" : ""))
    };
  });

  const nuovi = righe.filter(r => r.stato === "nuovo");
  const persi = righe.filter(r => r.stato === "perso");
  const inCrescita = righe.filter(r => r.dPct !== null && r.dPct > 0 && r.impB).length;
  const inCalo = righe.filter(r => r.dPct !== null && r.dPct < 0 && r.imp).length;

  el.innerHTML = `
  <div class="page-title"><h1>Analisi Clienti</h1>
    <span class="sub">${fmtNum(mapA.size)} clienti attivi nel ${A} · periodo e canali da filtri globali</span></div>

  <div class="kpi-grid">
    <div class="kpi"><div class="k-label">Clienti attivi ${A}</div><div class="k-value">${fmtNum(mapA.size)}</div>
      ${B ? `<div class="k-delta ${mapA.size >= mapB.size ? "up" : "down"}">${fmtPct(delta(mapA.size, mapB.size))} <span class="vs">vs ${lB}</span></div>` : ""}</div>
    <div class="kpi green"><div class="k-label">Nuovi clienti</div><div class="k-value">${B ? fmtNum(nuovi.length) : "—"}</div>
      <div class="k-delta">${B ? fmtEUR(nuovi.reduce((s, c) => s + c.imp, 0)) + " di fatturato" : "serve anno confronto"}</div></div>
    <div class="kpi red"><div class="k-label">Clienti persi</div><div class="k-value">${B ? fmtNum(persi.length) : "—"}</div>
      <div class="k-delta">${B ? fmtEUR(persi.reduce((s, c) => s + c.impB, 0)) + " persi vs " + lB : ""}</div></div>
    <div class="kpi cyan"><div class="k-label">In crescita</div><div class="k-value">${B ? fmtNum(inCrescita) : "—"}</div></div>
    <div class="kpi amber"><div class="k-label">In calo</div><div class="k-value">${B ? fmtNum(inCalo) : "—"}</div></div>
    <div class="kpi"><div class="k-label">Classe A (80% fatt.)</div>
      <div class="k-value">${fmtNum(listaA.filter(c => c.abc === "A").length)}</div>
      <div class="k-delta">clienti generano l'80% del fatturato</div></div>
  </div>

  <div class="grid cols-2">
    <div class="card">
      <h3>Top 10 in crescita ${B ? `· ${A} vs ${lB}` : ""}</h3>
      <div class="c-sub">${B ? "Maggior aumento assoluto di fatturato netto — clic per dettaglio" : "Seleziona un anno di confronto nei filtri"}</div>
      <div id="clx-ch-up" class="chart"></div>
    </div>
    <div class="card">
      <h3>Top 10 in calo ${B ? `· ${A} vs ${lB}` : ""}</h3>
      <div class="c-sub">${B ? "Maggior riduzione assoluta di fatturato netto — clic per dettaglio" : "Seleziona un anno di confronto nei filtri"}</div>
      <div id="clx-ch-down" class="chart"></div>
    </div>
  </div>

  <div class="card">
    <h3>Concentrazione del fatturato (Pareto) · ${A}</h3>
    <div class="c-sub">Quota cumulata dei primi 20 clienti — misura la dipendenza commerciale (regola 80/20)</div>
    <div id="clx-ch-pareto" class="chart"></div>
  </div>

  <div class="card">
    <div class="tbl-toolbar">
      <input type="text" id="cl-filter" placeholder="Filtra per nome o codice…" value="${filtroTesto}">
      <select id="cl-classe">
        <option value="">Tutte le classi</option>
        <option value="A" ${filtroClasse === "A" ? "selected" : ""}>Classe A</option>
        <option value="B" ${filtroClasse === "B" ? "selected" : ""}>Classe B</option>
        <option value="C" ${filtroClasse === "C" ? "selected" : ""}>Classe C</option>
        <option value="nuovo" ${filtroClasse === "nuovo" ? "selected" : ""}>Solo nuovi</option>
        <option value="perso" ${filtroClasse === "perso" ? "selected" : ""}>Solo persi</option>
      </select>
      <button class="btn ghost" id="cl-export">⇓ Esporta CSV</button>
    </div>
    <div class="tbl-wrap" style="max-height:600px">
      <table id="cl-table">
        <thead><tr>
          <th data-k="nome">Cliente</th>
          <th data-k="abc">Classe</th>
          <th data-k="imp">Netto ${A}</th>
          ${B ? `<th data-k="impB">Netto ${lB}</th><th data-k="dAbs">Δ €</th><th data-k="dPct">Δ %</th>` : ""}
          <th data-k="quota">Quota</th>
          <th data-k="nd">Docs</th>
          <th data-k="ticket">Doc medio</th>
          <th data-k="rettifiche">Resi/NC</th>
        </tr></thead>
        <tbody></tbody>
      </table>
    </div>
    <div class="pagination" id="cl-pag"></div>
  </div>`;

  const applica = () => {
    let out = righe;
    if (filtroTesto) {
      const q = filtroTesto.toUpperCase();
      out = out.filter(r => r.nome.toUpperCase().includes(q) || r.cod.includes(q));
    }
    if (filtroClasse === "nuovo" || filtroClasse === "perso") out = out.filter(r => r.stato === filtroClasse);
    else if (filtroClasse) out = out.filter(r => r.abc === filtroClasse);
    out.sort((a, b) => {
      let va = a[sortKey], vb = b[sortKey];
      if (va === null || va === undefined) va = -Infinity;
      if (vb === null || vb === undefined) vb = -Infinity;
      if (typeof va === "string") return sortDir * va.localeCompare(vb);
      return sortDir * (va - vb);
    });
    return out;
  };

  const disegna = () => {
    const out = applica();
    const nPag = Math.max(Math.ceil(out.length / PER_PAGINA), 1);
    if (pagina >= nPag) pagina = nPag - 1;
    const vista = out.slice(pagina * PER_PAGINA, (pagina + 1) * PER_PAGINA);
    document.querySelector("#cl-table tbody").innerHTML = vista.map(r => `
      <tr class="clickable" data-cod="${r.cod}">
        <td><b>${r.nome}</b> <small style="color:var(--muted)">${r.cod}</small>
          ${r.stato ? `<span class="badge ${r.stato === "nuovo" ? "new" : "lost"}">${r.stato}</span>` : ""}</td>
        <td><span class="badge ${r.abc}">${r.abc}</span></td>
        <td><b>${fmtEUR(r.imp)}</b></td>
        ${state.filtri.annoB ? `
          <td>${fmtEUR(r.impB)}</td>
          <td class="${r.dAbs >= 0 ? "pos" : "neg"}">${fmtEUR(r.dAbs)}</td>
          <td class="${(r.dPct ?? 0) >= 0 ? "pos" : "neg"}">${r.dPct === Infinity ? "nuovo" : fmtPct(r.dPct)}</td>` : ""}
        <td>${r.quota.toFixed(2).replace(".", ",")}%</td>
        <td>${fmtNum(r.nd)}</td>
        <td>${fmtEUR(r.ticket)}</td>
        <td class="${r.rettifiche < 0 ? "neg" : ""}">${fmtEUR(r.rettifiche)}</td>
      </tr>`).join("");
    document.querySelectorAll("#cl-table tbody tr").forEach(tr =>
      tr.onclick = () => vaiA("cliente", tr.dataset.cod));
    document.querySelectorAll("#cl-table thead th").forEach(th => {
      th.classList.toggle("sorted", th.dataset.k === sortKey);
      th.onclick = () => {
        if (sortKey === th.dataset.k) sortDir *= -1;
        else { sortKey = th.dataset.k; sortDir = -1; }
        disegna();
      };
    });
    document.getElementById("cl-pag").innerHTML = `
      <span>${fmtNum(out.length)} clienti</span>
      <button id="pg-prev" ${pagina === 0 ? "disabled" : ""}>‹</button>
      <span>pag. ${pagina + 1} / ${nPag}</span>
      <button id="pg-next" ${pagina >= nPag - 1 ? "disabled" : ""}>›</button>`;
    document.getElementById("pg-prev").onclick = () => { pagina--; disegna(); };
    document.getElementById("pg-next").onclick = () => { pagina++; disegna(); };
  };

  document.getElementById("cl-filter").oninput = e => { filtroTesto = e.target.value; pagina = 0; disegna(); };
  document.getElementById("cl-classe").onchange = e => { filtroClasse = e.target.value; pagina = 0; disegna(); };
  document.getElementById("cl-export").onclick = () => esportaCSV(applica(), A, B);
  disegna();

  // ---- ranking crescita / calo assoluto vs anno precedente
  if (B) {
    const up = righe.filter(r => r.dAbs > 0).sort((x, y) => y.dAbs - x.dAbs).slice(0, 10);
    const down = righe.filter(r => r.dAbs < 0).sort((x, y) => x.dAbs - y.dAbs).slice(0, 10);
    barreMovers("clx-ch-up", up, "#2dd4a0");
    barreMovers("clx-ch-down", down, "#ff5c7a");
  } else {
    ["clx-ch-up", "clx-ch-down"].forEach(id =>
      document.getElementById(id).innerHTML = `<div class="empty" style="padding:40px 10px"><p>Nessun confronto selezionato.</p></div>`);
  }

  // ---- Pareto: top 20 clienti, barre + curva quota cumulata
  const top20 = listaA.slice(0, 20);
  const totA = listaA.reduce((s, c) => s + Math.max(c.imp, 0), 0) || 1;
  let cum = 0;
  const curva = top20.map(c => { cum += Math.max(c.imp, 0); return Math.round(cum / totA * 1000) / 10; });
  chart("clx-ch-pareto", {
    legend: false,
    grid: { left: 10, right: 50, top: 30, bottom: 10, containLabel: true },
    tooltip: {
      trigger: "axis", axisPointer: { type: "shadow" },
      formatter: par => {
        const i = par[0].dataIndex;
        return `<b>${top20[i].nome}</b><br>Netto: <b>${fmtEUR(top20[i].imp)}</b> (quota ${top20[i].quota.toFixed(1).replace(".", ",")}%)<br>` +
               `Quota cumulata primi ${i + 1}: <b>${String(curva[i]).replace(".", ",")}%</b>`;
      }
    },
    xAxis: { type: "category", data: top20.map((c, i) => i + 1), axisLabel: { color: "#8b94b8", fontSize: 10 } },
    yAxis: [
      { type: "value", splitLine: { lineStyle: { color: "rgba(255,255,255,.06)" } }, axisLabel: { color: "#8b94b8", fontSize: 11, formatter: v => short(v) } },
      { type: "value", max: 100, splitLine: { show: false }, axisLabel: { formatter: "{value}%", color: "#8b94b8", fontSize: 11 } }
    ],
    series: [
      { type: "bar", data: top20.map(c => Math.round(c.imp * 100) / 100), barMaxWidth: 26, itemStyle: { color: "#4f8cff", borderRadius: [4, 4, 0, 0] } },
      { type: "line", yAxisIndex: 1, data: curva, smooth: true, symbol: "circle", symbolSize: 5,
        lineStyle: { width: 2.5, color: "#ffb547" }, itemStyle: { color: "#ffb547" },
        markLine: { silent: true, symbol: "none", label: { formatter: "80%", color: "#8b94b8" },
          lineStyle: { color: "rgba(255,181,71,.5)", type: "dashed" }, data: [{ yAxis: 80 }] } }
    ]
  });
}

function barreMovers(id, dati, colore) {
  const c = chart(id, {
    legend: false,
    tooltip: {
      trigger: "axis", axisPointer: { type: "shadow" },
      formatter: par => {
        const m = dati.slice().reverse()[par[0].dataIndex];
        return `<b>${m.nome}</b><br>Δ: <b>${fmtEUR(m.dAbs)}</b> (${m.dPct === Infinity ? "nuovo" : fmtPct(m.dPct)})<br>` +
               `${fmtEUR(m.impB)} → ${fmtEUR(m.imp)}`;
      }
    },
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
      data: dati.slice().reverse().map(m => Math.round(m.dAbs * 100) / 100),
      label: { show: true, position: "right", color: "#8b94b8", fontSize: 10, formatter: p => fmtEUR(p.value) }
    }]
  });
  if (c) c.on("click", p => vaiA("cliente", dati.slice().reverse()[p.dataIndex].cod));
}

function esportaCSV(righe, A, B) {
  const head = ["Codice", "Cliente", "Classe", `Netto ${A}`, B ? `Netto ${B}` : null, B ? "Delta" : null,
    "Quota %", "Documenti", "Doc medio", "Resi/NC"].filter(Boolean);
  const csv = [head.join(";")].concat(righe.map(r => [
    r.cod, `"${r.nome.replace(/"/g, '""')}"`, r.abc,
    n(r.imp), B ? n(r.impB) : null, B ? n(r.dAbs) : null,
    n(r.quota), r.nd, n(r.ticket), n(r.rettifiche)
  ].filter(v => v !== null).join(";"))).join("\r\n");
  const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `analisi_clienti_${A}${B ? "_vs_" + B : ""}.csv`;
  a.click();
}
const n = v => String(Math.round(v * 100) / 100).replace(".", ",");

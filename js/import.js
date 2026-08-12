// ============================================================
// PAGINA — Importa Dati (CSV Ad Hoc Infinity → Firestore)
// ============================================================
import { CLIENTI_ESCLUSI, ALIQUOTA_SCORPORO, MESI_FULL, CLIENTE_WEB } from "../config.js";
import { leggiCSV, parseFatturato, parseCorrispettivi, parseCorrispettiviWeb, aggrega } from "../parse.js";
import { isConfigured, salvaDataset, eliminaAnno, leggiMeta, caricaDataset,
         salvaMeseWeb, eliminaMeseWeb } from "../firestore.js";
import { state, fmtEUR2, fmtNum, anniDisponibili, applicaWeb } from "../state.js";
import { toast, aggiornaFiltriUI } from "../app.js";

// stato locale
const files = { fatturato: null, corrispettivi: null, resi: null };
let risultato = null;
let fileWeb = null;
let risWeb = null;

export function renderImport(el) {
  const annoDefault = new Date().getFullYear();

  el.innerHTML = `
  <div class="page-title"><h1>Importa Dati</h1>
    <span class="sub">Carica gli export CSV di Ad Hoc Infinity e sincronizza Firestore</span></div>

  ${!isConfigured() ? `<div class="err-box"><b>Firebase non configurato.</b>
    Apri <b>js/config.js</b> e incolla la firebaseConfig del progetto (Console Firebase →
    Impostazioni progetto → Le tue app). Puoi comunque fare l'anteprima locale dei file.</div>` : ""}

  <div class="card">
    <div class="step"><div class="step-n">1</div><div style="flex:1">
      <h3>Anno di competenza</h3>
      <div class="c-sub">Le righe con data fuori da quest'anno vengono scartate e segnalate</div>
      <input type="text" id="im-anno" value="${annoDefault}" style="width:110px;background:var(--panel);border:1px solid var(--border);color:var(--text);border-radius:9px;padding:8px 10px;font-size:14px;font-weight:700">
    </div></div>
  </div>

  <div class="grid cols-3">
    ${zona("fatturato", "Fatturato contabile", "Documenti contabili emessi (fatture, NC, ricevute fiscali)")}
    ${zona("corrispettivi", "Corrispettivi", `Scontrini intestati — esclusi automaticamente: ${CLIENTI_ESCLUSI.join(", ")}`)}
    ${zona("resi", "Resi su corrispettivi", "Resi banco — sottratti dal fatturato cliente")}
  </div>

  <div class="card">
    <div class="step"><div class="step-n">2</div><div style="flex:1">
      <h3>Elabora e verifica quadratura</h3>
      <div class="c-sub">Parsing, esclusioni, scorporo IVA ${ALIQUOTA_SCORPORO}% su corrispettivi/resi, aggregazione cliente×mese×canale</div>
      <button class="btn" id="im-elabora">Elabora file</button>
      <div id="im-report" style="margin-top:14px"></div>
    </div></div>
  </div>

  <div class="card">
    <div class="step"><div class="step-n">3</div><div style="flex:1">
      <h3>Carica su Firestore</h3>
      <div class="c-sub">Sovrascrive i dati dell'anno selezionato nella collection <b>bi_vendite</b></div>
      <button class="btn" id="im-upload" disabled>Carica su Firestore</button>
      <div class="progress" id="im-prog" style="display:none"><i style="width:0%"></i></div>
      <div id="im-esito" style="margin-top:12px"></div>
    </div></div>
  </div>

  <div class="card" style="border-left:3px solid #22d3ee">
    <h3>Corrispettivi Web — vendite online a privati</h3>
    <div class="c-sub">Export Ad Hoc "Prospetto del venduto" (per intestatario, tipo doc. Corrispettivo)
      filtrato su <b>un solo mese</b> (Da/A data registrazione). I valori sono già imponibili:
      nessuno scorporo IVA. Il caricamento sostituisce <b>solo il mese selezionato</b> ed è
      indipendente dai tre file sopra. Tutti gli acquirenti confluiscono nel cliente
      "${CLIENTE_WEB.nome}".</div>

    <div style="display:flex;gap:16px;align-items:stretch;flex-wrap:wrap;margin-top:10px">
      <div style="min-width:180px">
        <label style="display:block;font-size:12px;color:var(--muted);margin-bottom:6px">Mese di competenza (anno del punto 1)</label>
        <select id="w-mese" style="width:100%;background:var(--panel);border:1px solid var(--border);color:var(--text);border-radius:9px;padding:8px 10px;font-size:14px;font-weight:700">
          ${MESI_FULL.map((m, i) => `<option value="${i + 1}" ${i + 1 === meseWebDefault() ? "selected" : ""}>${m}</option>`).join("")}
        </select>
      </div>
      <div class="import-zone" id="dz-web" style="flex:1;min-width:240px">
        <h4>CSV Corrispettivi Web del mese</h4>
        <p>Prospetto del venduto — un file per mese</p>
        <button class="btn ghost" type="button">Scegli file CSV</button>
        <input type="file" id="fi-web" accept=".csv" hidden>
        <div class="file-ok" id="fo-web">${fileWeb ? "✓ " + fileWeb.name : ""}</div>
      </div>
    </div>

    <div style="margin-top:12px">
      <button class="btn" id="w-elabora">Elabora e verifica quadratura</button>
      <button class="btn" id="w-upload" disabled style="margin-left:8px">Carica mese su Firestore</button>
    </div>
    <div id="w-report" style="margin-top:12px"></div>
    <div id="w-esito" style="margin-top:6px"></div>

    <h3 style="margin-top:18px">Mesi web caricati</h3>
    <div id="w-mesi">${tabellaMesiWeb()}</div>
  </div>

  <div class="card">
    <h3>Dataset presenti su Firestore</h3>
    <div class="c-sub">Anni disponibili nelle dashboard</div>
    <div id="im-anni">${listaAnni()}</div>
  </div>`;

  // bind dropzone
  ["fatturato", "corrispettivi", "resi"].forEach(k => {
    const dz = document.getElementById("dz-" + k);
    const inp = document.getElementById("fi-" + k);
    dz.onclick = () => inp.click();
    inp.onchange = () => setFile(k, inp.files[0]);
    dz.ondragover = e => { e.preventDefault(); dz.classList.add("drag"); };
    dz.ondragleave = () => dz.classList.remove("drag");
    dz.ondrop = e => {
      e.preventDefault(); dz.classList.remove("drag");
      if (e.dataTransfer.files[0]) setFile(k, e.dataTransfer.files[0]);
    };
  });

  document.getElementById("im-elabora").onclick = elabora;
  document.getElementById("im-upload").onclick = upload;
  bindElimina();

  // --- bind area Corrispettivi Web ---
  const dzW = document.getElementById("dz-web");
  const inpW = document.getElementById("fi-web");
  dzW.onclick = () => inpW.click();
  inpW.onchange = () => setFileWeb(inpW.files[0]);
  dzW.ondragover = e => { e.preventDefault(); dzW.classList.add("drag"); };
  dzW.ondragleave = () => dzW.classList.remove("drag");
  dzW.ondrop = e => {
    e.preventDefault(); dzW.classList.remove("drag");
    if (e.dataTransfer.files[0]) setFileWeb(e.dataTransfer.files[0]);
  };
  document.getElementById("w-elabora").onclick = elaboraWeb;
  document.getElementById("w-upload").onclick = uploadWeb;
  document.getElementById("w-mese").onchange = () => { risWeb = null; document.getElementById("w-upload").disabled = true; };
  document.getElementById("im-anno").oninput = () => {
    risWeb = null;
    document.getElementById("w-upload").disabled = true;
    document.getElementById("w-mesi").innerHTML = tabellaMesiWeb();
    bindEliminaWeb();
  };
  bindEliminaWeb();
}

/** Mese proposto: il mese precedente a quello corrente. */
function meseWebDefault() {
  const m = new Date().getMonth(); // 0-based
  return m === 0 ? 12 : m;
}

function zona(id, titolo, sub) {
  return `
  <div class="import-zone" id="dz-${id}">
    <h4>${titolo}</h4>
    <p>${sub}</p>
    <button class="btn ghost" type="button">Scegli file CSV</button>
    <input type="file" id="fi-${id}" accept=".csv" hidden>
    <div class="file-ok" id="fo-${id}">${files[id] ? "✓ " + files[id].name : ""}</div>
  </div>`;
}

function setFile(k, f) {
  files[k] = f;
  risultato = null;
  document.getElementById("fo-" + k).textContent = f ? "✓ " + f.name : "";
  document.getElementById("im-upload").disabled = true;
  document.getElementById("im-report").innerHTML = "";
}

async function elabora() {
  const anno = parseInt(document.getElementById("im-anno").value);
  if (!anno || anno < 2000 || anno > 2100) { toast("Anno non valido", "err"); return; }
  if (!files.fatturato && !files.corrispettivi && !files.resi) {
    toast("Seleziona almeno un file CSV", "err"); return;
  }
  const rep = document.getElementById("im-report");
  rep.innerHTML = `<div class="spinner"></div>`;

  try {
    const movs = [];
    const statsTot = {};
    if (files.fatturato) {
      const righe = await leggiCSV(files.fatturato);
      const { movs: m, stats } = parseFatturato(righe, anno);
      movs.push(...m); statsTot.fatturato = stats;
    }
    if (files.corrispettivi) {
      const righe = await leggiCSV(files.corrispettivi);
      const { movs: m, stats } = parseCorrispettivi(righe, anno, false);
      movs.push(...m); statsTot.corrispettivi = stats;
    }
    if (files.resi) {
      const righe = await leggiCSV(files.resi);
      const { movs: m, stats } = parseCorrispettivi(righe, anno, true);
      movs.push(...m); statsTot.resi = stats;
    }
    const dataset = aggrega(anno, movs);
    risultato = { dataset, stats: statsTot };

    rep.innerHTML = reportHTML(anno, statsTot, dataset);
    document.getElementById("im-upload").disabled = !isConfigured();
    if (!isConfigured()) toast("Anteprima OK — configura Firebase per salvare", "");
  } catch (err) {
    console.error(err);
    rep.innerHTML = `<div class="err-box">Errore elaborazione: ${err.message}</div>`;
  }
}

function reportHTML(anno, s, dataset) {
  const blocchi = [];
  if (s.fatturato) {
    const f = s.fatturato;
    const ignote = Object.entries(f.causaliIgnote);
    blocchi.push(`<div class="ok-box quadratura"><b>Fatturato contabile</b> — righe lette ${fmtNum(f.righe)},
      importate <b>${fmtNum(f.importate)}</b>, scartate ${fmtNum(f.scartate)}, fuori anno ${fmtNum(f.fuoriAnno)}<br>
      Imponibile <b>${fmtEUR2(f.totImponibile)}</b> · Imposta <b>${fmtEUR2(f.totImposta)}</b> · Lordo <b>${fmtEUR2(f.totLordo)}</b><br>
      <small>⇧ Confronta questi totali con la stampa "Fatturato contabile" di Ad Hoc Infinity per la quadratura.</small></div>`);
    if (ignote.length) blocchi.push(`<div class="warn-box"><b>Causali non mappate (righe scartate):</b><br>
      ${ignote.map(([k, v]) => `${k} → ${v} righe`).join("<br>")}<br>
      <small>Aggiungile in js/config.js → CAUSALI se vanno incluse.</small></div>`);
  }
  if (s.corrispettivi) {
    const c = s.corrispettivi;
    blocchi.push(`<div class="ok-box quadratura"><b>Corrispettivi</b> — righe ${fmtNum(c.righe)},
      importate <b>${fmtNum(c.importate)}</b>, escluse ${CLIENTI_ESCLUSI.join("/")} <b>${fmtNum(c.esclusi)}</b>
      (${fmtEUR2(c.totEsclusi)}), fuori anno ${fmtNum(c.fuoriAnno)}<br>
      Lordo <b>${fmtEUR2(c.totLordo)}</b> · Imponibile scorporato <b>${fmtEUR2(c.totImponibile)}</b> · IVA <b>${fmtEUR2(c.totImposta)}</b></div>`);
  }
  if (s.resi) {
    const r = s.resi;
    blocchi.push(`<div class="ok-box quadratura"><b>Resi su corrispettivi</b> — righe ${fmtNum(r.righe)},
      importati <b>${fmtNum(r.importate)}</b>, esclusi ${fmtNum(r.esclusi)} (${fmtEUR2(r.totEsclusi)})<br>
      Lordo <b>${fmtEUR2(r.totLordo)}</b> · Imponibile <b>${fmtEUR2(r.totImponibile)}</b> (segno negativo = riduzione fatturato)</div>`);
  }
  blocchi.push(`<div class="ok-box"><b>Dataset ${anno} pronto:</b> ${fmtNum(dataset.rows.length)} righe aggregate ·
    ${fmtNum(dataset.clienti.length)} clienti · ~${(JSON.stringify(dataset).length / 1024).toFixed(0)} KB</div>`);
  return blocchi.join("");
}

async function upload() {
  if (!risultato) return;
  const btn = document.getElementById("im-upload");
  const prog = document.getElementById("im-prog");
  btn.disabled = true;
  prog.style.display = "block";
  try {
    const meta = await salvaDataset(risultato.dataset, risultato.stats,
      p => prog.firstElementChild.style.width = (p * 100).toFixed(0) + "%");
    state.meta = meta;
    state.anni[risultato.dataset.anno] = risultato.dataset;
    applicaWeb(risultato.dataset.anno);   // re-innesta gli eventuali corrispettivi web
    document.getElementById("im-esito").innerHTML =
      `<div class="ok-box">✓ Anno ${risultato.dataset.anno} caricato su Firestore
       (${meta.anni[risultato.dataset.anno].chunks} documenti). Le dashboard sono aggiornate.</div>`;
    document.getElementById("im-anni").innerHTML = listaAnni();
    bindElimina();
    aggiornaFiltriUI();
    toast(`Anno ${risultato.dataset.anno} sincronizzato`, "ok");
  } catch (err) {
    console.error(err);
    document.getElementById("im-esito").innerHTML =
      `<div class="err-box">Errore Firestore: ${err.message}<br>
       <small>Verifica firebaseConfig e regole di sicurezza della collection bi_vendite.</small></div>`;
  }
  btn.disabled = false;
}

function listaAnni() {
  const anni = anniDisponibili();
  if (!anni.length) return `<p style="color:var(--muted);font-size:13px">Nessun anno caricato.</p>`;
  return `<div class="tbl-wrap"><table>
    <thead><tr><th>Anno</th><th>Clienti</th><th>Righe aggregate</th><th>Aggiornato il</th><th></th></tr></thead>
    <tbody>${anni.map(a => {
      const m = state.meta?.anni?.[a];
      return `<tr><td><b>${a}</b></td>
        <td>${fmtNum(state.anni[a].clienti.length)}</td>
        <td>${fmtNum(state.anni[a].rows.length)}</td>
        <td>${m ? new Date(m.aggiornatoIl).toLocaleString("it-IT") : "solo locale"}</td>
        <td><button class="btn danger" data-del="${a}" style="padding:5px 12px;font-size:11px">Elimina</button></td></tr>`;
    }).join("")}</tbody></table></div>`;
}

// ============================================================
// CORRISPETTIVI WEB
// ============================================================

function setFileWeb(f) {
  fileWeb = f;
  risWeb = null;
  document.getElementById("fo-web").textContent = f ? "✓ " + f.name : "";
  document.getElementById("w-upload").disabled = true;
  document.getElementById("w-report").innerHTML = "";
  document.getElementById("w-esito").innerHTML = "";
}

async function elaboraWeb() {
  const anno = parseInt(document.getElementById("im-anno").value);
  if (!anno || anno < 2000 || anno > 2100) { toast("Anno non valido (punto 1)", "err"); return; }
  if (!fileWeb) { toast("Seleziona il CSV Corrispettivi Web", "err"); return; }
  const mese = Number(document.getElementById("w-mese").value);
  const rep = document.getElementById("w-report");
  rep.innerHTML = `<div class="spinner"></div>`;

  try {
    const righe = await leggiCSV(fileWeb);
    const { mese: dati, stats } = parseCorrispettiviWeb(righe);
    if (!stats.importate) {
      risWeb = null;
      rep.innerHTML = `<div class="err-box">Tracciato non riconosciuto: nessuna riga
        "Totali per Intestatario" trovata. Verifica di aver esportato il
        <b>Prospetto del venduto</b> in CSV con raggruppamento per Intestatario doc.</div>`;
      return;
    }
    risWeb = { anno, mese, dati, stats };
    rep.innerHTML = reportWebHTML(anno, mese, stats);
    document.getElementById("w-upload").disabled = !isConfigured();
    if (!isConfigured()) toast("Anteprima OK — configura Firebase per salvare", "");
  } catch (err) {
    console.error(err);
    rep.innerHTML = `<div class="err-box">Errore elaborazione: ${err.message}</div>`;
  }
}

function reportWebHTML(anno, mese, s) {
  const blocchi = [];
  blocchi.push(`<div class="ok-box quadratura"><b>Corrispettivi Web · ${MESI_FULL[mese - 1]} ${anno}</b>
    — righe lette ${fmtNum(s.righe)}, intestatari importati <b>${fmtNum(s.importate)}</b>, scartate ${fmtNum(s.scartate)}<br>
    Imponibile <b>${fmtEUR2(s.totImponibile)}</b> · Imposta <b>${fmtEUR2(s.totImposta)}</b> · Lordo <b>${fmtEUR2(s.totLordo)}</b><br>
    <small>Valori già imponibili: nessuno scorporo applicato.</small></div>`);
  if (s.totReport === null) {
    blocchi.push(`<div class="warn-box">Gran totale del report non trovato nel file:
      quadratura verificata solo sulla somma delle righe. Confronta l'imponibile con la stampa di Ad Hoc.</div>`);
  } else if (s.quadra) {
    blocchi.push(`<div class="ok-box">✓ Quadratura verificata con doppio calcolo: somma righe
      ${fmtEUR2(s.totImponibile)} = gran totale del report ${fmtEUR2(s.totReport)}.</div>`);
  } else {
    blocchi.push(`<div class="err-box"><b>Quadratura NON riuscita:</b> somma righe ${fmtEUR2(s.totImponibile)}
      ≠ gran totale del report ${fmtEUR2(s.totReport)}
      (Δ ${fmtEUR2(s.totImponibile - s.totReport)}). Non caricare: verifica l'export.</div>`);
  }
  blocchi.push(`<div class="warn-box">Verrà sostituito il solo mese di <b>${MESI_FULL[mese - 1]} ${anno}</b>.
    Assicurati che il CSV copra esattamente quel mese (filtro Da/A data registrazione).</div>`);
  return blocchi.join("");
}

async function uploadWeb() {
  if (!risWeb) return;
  if (risWeb.stats.quadra === false &&
      !confirm("La quadratura col gran totale del report NON riesce. Caricare comunque?")) return;
  const btn = document.getElementById("w-upload");
  btn.disabled = true;
  try {
    const { anno, mese, dati } = risWeb;
    const res = await salvaMeseWeb(anno, mese, dati);
    state.meta = res.meta;
    state.web[anno] = res.web;
    applicaWeb(anno);
    document.getElementById("w-esito").innerHTML =
      `<div class="ok-box">✓ ${MESI_FULL[mese - 1]} ${anno}: ${fmtEUR2(dati.imp)} imponibile caricato
       sul canale Corrispettivi Web. Le dashboard sono aggiornate.</div>`;
    document.getElementById("w-mesi").innerHTML = tabellaMesiWeb();
    document.getElementById("im-anni").innerHTML = listaAnni();
    bindEliminaWeb(); bindElimina();
    aggiornaFiltriUI();
    toast(`Corrispettivi Web ${MESI_FULL[mese - 1]} ${anno} sincronizzati`, "ok");
  } catch (err) {
    console.error(err);
    document.getElementById("w-esito").innerHTML =
      `<div class="err-box">Errore Firestore: ${err.message}</div>`;
  }
  btn.disabled = false;
}

function tabellaMesiWeb() {
  const anno = parseInt(document.getElementById("im-anno")?.value) || new Date().getFullYear();
  const w = state.web[anno];
  const mesi = w && w.mesi ? Object.keys(w.mesi).map(Number).sort((a, b) => a - b) : [];
  if (!mesi.length) return `<p style="color:var(--muted);font-size:13px">Nessun mese web caricato per il ${anno}.</p>`;
  const tot = { imp: 0, iva: 0, lrd: 0, nd: 0 };
  const righe = mesi.map(m => {
    const d = w.mesi[String(m)];
    tot.imp += d.imp; tot.iva += d.iva; tot.lrd += d.lrd; tot.nd += d.nd;
    return `<tr><td><b>${MESI_FULL[m - 1]}</b></td>
      <td>${fmtEUR2(d.imp)}</td><td>${fmtEUR2(d.iva)}</td><td>${fmtEUR2(d.lrd)}</td>
      <td>${fmtNum(d.nd)}</td>
      <td>${d.aggiornatoIl ? new Date(d.aggiornatoIl).toLocaleDateString("it-IT") : ""}</td>
      <td><button class="btn danger" data-delweb="${m}" style="padding:5px 12px;font-size:11px">Elimina</button></td></tr>`;
  }).join("");
  return `<div class="tbl-wrap"><table>
    <thead><tr><th>Mese ${anno}</th><th>Imponibile</th><th>Imposta</th><th>Lordo</th><th>Acquirenti</th><th>Aggiornato</th><th></th></tr></thead>
    <tbody>${righe}
    <tr><td><b>Totale</b></td><td><b>${fmtEUR2(tot.imp)}</b></td><td><b>${fmtEUR2(tot.iva)}</b></td>
      <td><b>${fmtEUR2(tot.lrd)}</b></td><td><b>${fmtNum(tot.nd)}</b></td><td></td><td></td></tr>
    </tbody></table></div>`;
}

function bindEliminaWeb() {
  document.querySelectorAll("[data-delweb]").forEach(b => b.onclick = async () => {
    const anno = parseInt(document.getElementById("im-anno").value);
    const mese = Number(b.dataset.delweb);
    if (!confirm(`Eliminare i corrispettivi web di ${MESI_FULL[mese - 1]} ${anno}?`)) return;
    try {
      const res = await eliminaMeseWeb(anno, mese);
      state.meta = res.meta;
      if (res.web) state.web[anno] = res.web; else delete state.web[anno];
      applicaWeb(anno);
      document.getElementById("w-mesi").innerHTML = tabellaMesiWeb();
      document.getElementById("im-anni").innerHTML = listaAnni();
      bindEliminaWeb(); bindElimina();
      aggiornaFiltriUI();
      toast(`${MESI_FULL[mese - 1]} ${anno} eliminato dal canale web`, "ok");
    } catch (err) { toast("Errore eliminazione: " + err.message, "err"); }
  });
}

function bindElimina() {
  document.querySelectorAll("[data-del]").forEach(b => b.onclick = async () => {
    const anno = Number(b.dataset.del);
    if (!confirm(`Eliminare definitivamente i dati ${anno} da Firestore?\n(I corrispettivi web dell'anno NON vengono toccati: si gestiscono dalla sezione dedicata.)`)) return;
    try {
      await eliminaAnno(anno);
      delete state.anni[anno];
      applicaWeb(anno);   // se esistono dati web, l'anno resta visibile con il solo canale web
      state.meta = await leggiMeta();
      document.getElementById("im-anni").innerHTML = listaAnni();
      bindElimina();
      aggiornaFiltriUI();
      toast(`Anno ${anno} eliminato`, "ok");
    } catch (err) { toast("Errore eliminazione: " + err.message, "err"); }
  });
}

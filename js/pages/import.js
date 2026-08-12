// ============================================================
// PAGINA — Importa Dati (CSV Ad Hoc Infinity → Firestore)
// ============================================================
import { CLIENTI_ESCLUSI, ALIQUOTA_SCORPORO } from "../config.js";
import { leggiCSV, parseFatturato, parseCorrispettivi, aggrega } from "../parse.js";
import { isConfigured, salvaDataset, eliminaAnno, leggiMeta, caricaDataset } from "../firestore.js";
import { state, fmtEUR2, fmtNum, anniDisponibili, invalidaCache } from "../state.js";
import { toast, aggiornaFiltriUI } from "../app.js";

// stato locale
const files = { fatturato: null, corrispettivi: null, resi: null };
let risultato = null;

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
    blocchi.push(avvisoSuffissi(c, "Corrispettivi"));
  }
  if (s.resi) {
    const r = s.resi;
    blocchi.push(`<div class="ok-box quadratura"><b>Resi su corrispettivi</b> — righe ${fmtNum(r.righe)},
      importati <b>${fmtNum(r.importate)}</b>, esclusi ${fmtNum(r.esclusi)} (${fmtEUR2(r.totEsclusi)})<br>
      Lordo <b>${fmtEUR2(r.totLordo)}</b> · Imponibile <b>${fmtEUR2(r.totImponibile)}</b> (segno negativo = riduzione fatturato)</div>`);
    blocchi.push(avvisoSuffissi(r, "Resi"));
  }
  blocchi.push(`<div class="ok-box"><b>Dataset ${anno} pronto:</b> ${fmtNum(dataset.rows.length)} righe aggregate ·
    ${fmtNum(dataset.clienti.length)} clienti · ~${(JSON.stringify(dataset).length / 1024).toFixed(0)} KB</div>`);
  return blocchi.filter(Boolean).join("");
}

// Documenti con suffisso protocollo non mappato: importati in "Centrale / non
// attribuita" ma SEGNALATI (mai esclusi silenziosamente).
function avvisoSuffissi(stats, etichetta) {
  const ignoti = Object.entries(stats.suffissiIgnoti || {});
  if (!ignoti.length) return "";
  return `<div class="warn-box"><b>${etichetta}: suffissi protocollo non mappati</b> —
    documenti importati in sede "Centrale / non attribuita":<br>
    ${ignoti.map(([k, v]) => `${k} → ${v} righe`).join("<br>")}<br>
    <small>Aggiungi il suffisso in js/config.js → SUFFISSO_SEDE per attribuirli alla sede corretta.</small></div>`;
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
    invalidaCache();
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

function bindElimina() {
  document.querySelectorAll("[data-del]").forEach(b => b.onclick = async () => {
    const anno = Number(b.dataset.del);
    if (!confirm(`Eliminare definitivamente i dati ${anno} da Firestore?`)) return;
    try {
      await eliminaAnno(anno);
      delete state.anni[anno];
      invalidaCache();
      state.meta = await leggiMeta();
      document.getElementById("im-anni").innerHTML = listaAnni();
      bindElimina();
      aggiornaFiltriUI();
      toast(`Anno ${anno} eliminato`, "ok");
    } catch (err) { toast("Errore eliminazione: " + err.message, "err"); }
  });
}

// ============================================================
// APP — bootstrap, router hash, filtri globali
// ============================================================
import { CANALI, SEDI, MESI_FULL } from "./config.js";
import { state, onChange, notify, anniDisponibili, applicaWeb } from "./state.js";
import { isConfigured, leggiMeta, caricaDataset, caricaWeb } from "./firestore.js";
import { initAuth } from "./auth.js";
import { resizeAll } from "./charts.js";
import { renderOverview } from "./pages/overview.js";
import { renderTrend } from "./pages/trend.js";
import { renderClienti } from "./pages/clienti.js";
import { renderCliente } from "./pages/cliente.js";
import { renderCanali } from "./pages/canali.js";
import { renderResi } from "./pages/resi.js";
import { renderConfronto } from "./pages/confronto.js";
import { renderImport } from "./pages/import.js";

const PAGES = {
  overview: renderOverview,
  trend: renderTrend,
  clienti: renderClienti,
  cliente: renderCliente,
  canali: renderCanali,
  resi: renderResi,
  confronto: renderConfronto,
  import: renderImport
};

export function toast(msg, tipo = "") {
  const t = document.createElement("div");
  t.className = "toast-item " + tipo;
  t.textContent = msg;
  document.getElementById("toast").appendChild(t);
  setTimeout(() => t.remove(), 5000);
}

// ---------- router ----------
function pageCorrente() {
  const h = location.hash.replace(/^#\//, "");
  const [p, arg] = h.split("/");
  return { p: PAGES[p] ? p : "overview", arg: arg ? decodeURIComponent(arg) : null };
}

export function vaiA(pagina, arg) {
  location.hash = "#/" + pagina + (arg ? "/" + encodeURIComponent(arg) : "");
}

function render() {
  const { p, arg } = pageCorrente();
  document.querySelectorAll("#nav a").forEach(a =>
    a.classList.toggle("active", a.dataset.page === p));
  if (p === "cliente" && arg) state.clienteSel = arg;

  const el = document.getElementById("page");
  const haDati = anniDisponibili().length > 0;

  if (!haDati && p !== "import") {
    el.innerHTML = emptyState();
    return;
  }
  PAGES[p](el);
  requestAnimationFrame(() => resizeAll());
}

function emptyState() {
  if (!isConfigured()) return `
    <div class="empty"><div class="big">⚙</div>
    <h2>Configura Firebase</h2>
    <p>Apri <b>js/config.js</b> e incolla la <b>firebaseConfig</b> del tuo progetto
    (la stessa del Recupero Crediti). Poi ricarica la pagina e importa i CSV.</p>
    <button class="btn" onclick="location.hash='#/import'">Vai all'importazione</button></div>`;
  return `
    <div class="empty"><div class="big">◇</div>
    <h2>Nessun dato disponibile</h2>
    <p>Importa i file CSV esportati da Ad Hoc Infinity (Fatturato contabile,
    Corrispettivi, Resi su corrispettivi) per popolare le dashboard.</p>
    <button class="btn" onclick="location.hash='#/import'">Importa i dati</button></div>`;
}

// ---------- filtri globali ----------
function opzioni(sel, arr, val) {
  sel.innerHTML = arr.map(([v, t]) => `<option value="${v}" ${String(v) === String(val) ? "selected" : ""}>${t}</option>`).join("");
}

export function aggiornaFiltriUI() {
  const anni = anniDisponibili();
  const f = state.filtri;
  if (anni.length && (!f.annoA || !anni.includes(f.annoA))) f.annoA = anni[0];
  if (f.annoB === null && anni.length > 1) f.annoB = anni.find(a => a !== f.annoA) ?? 0;

  opzioni(document.getElementById("f-annoA"), anni.map(a => [a, a]), f.annoA);
  opzioni(document.getElementById("f-annoB"),
    [[0, "— nessuno —"], ...anni.filter(a => a !== f.annoA).map(a => [a, a])], f.annoB || 0);
  opzioni(document.getElementById("f-meseDa"), MESI_FULL.map((m, i) => [i + 1, m]), f.meseDa);
  opzioni(document.getElementById("f-meseA"), MESI_FULL.map((m, i) => [i + 1, m]), f.meseA);

  costruisciMultiselect("canali", CANALI.map(c => [c.id, c.nome]), f.canali, "Tutti i canali");
  costruisciMultiselect("sedi", SEDI.map((s, i) => [i, s]), f.sedi, "Tutte le sedi");
  aggiornaStatoDati();
}

function costruisciMultiselect(nome, items, set, tuttiLabel) {
  const panel = document.getElementById(`ms-${nome}-panel`);
  const btn = document.getElementById(`ms-${nome}-btn`);
  panel.innerHTML = `
    <div class="ms-actions">
      <button data-act="all">Tutti</button>
      <button data-act="none">Nessuno</button>
    </div>` +
    items.map(([v, t]) => `
      <label><input type="checkbox" value="${v}" ${set.has(v) ? "checked" : ""}> ${t}</label>`).join("");
  const aggiornaBtn = () => {
    btn.textContent = set.size === items.length ? tuttiLabel :
      set.size === 0 ? "Nessuno" : `${set.size} selezionati`;
  };
  aggiornaBtn();
  panel.querySelectorAll("input").forEach(cb => cb.onchange = () => {
    const v = Number(cb.value);
    cb.checked ? set.add(v) : set.delete(v);
    aggiornaBtn(); render();
  });
  panel.querySelectorAll("[data-act]").forEach(b => b.onclick = () => {
    set.clear();
    if (b.dataset.act === "all") items.forEach(([v]) => set.add(v));
    panel.querySelectorAll("input").forEach(cb => cb.checked = set.has(Number(cb.value)));
    aggiornaBtn(); render();
  });
}

function aggiornaStatoDati() {
  const el = document.getElementById("data-status");
  const anni = anniDisponibili();
  if (!anni.length) { el.textContent = "Nessun dato caricato"; return; }
  el.innerHTML = anni.map(a => {
    const m = state.meta?.anni?.[a];
    const dt = m ? new Date(m.aggiornatoIl).toLocaleDateString("it-IT") : "";
    return `<b>${a}</b> · ${state.anni[a].clienti.length} clienti · agg. ${dt}`;
  }).join("<br>");
}

function bindFiltri() {
  const f = state.filtri;
  document.getElementById("f-annoA").onchange = e => {
    f.annoA = Number(e.target.value);
    if (f.annoB === f.annoA) f.annoB = 0;
    aggiornaFiltriUI(); render();
  };
  document.getElementById("f-annoB").onchange = e => { f.annoB = Number(e.target.value) || 0; render(); };
  document.getElementById("f-meseDa").onchange = e => {
    f.meseDa = Number(e.target.value);
    if (f.meseA < f.meseDa) { f.meseA = f.meseDa; aggiornaFiltriUI(); }
    render();
  };
  document.getElementById("f-meseA").onchange = e => {
    f.meseA = Number(e.target.value);
    if (f.meseDa > f.meseA) { f.meseDa = f.meseA; aggiornaFiltriUI(); }
    render();
  };
  document.getElementById("f-reset").onclick = () => {
    f.meseDa = 1; f.meseA = 12;
    f.canali = new Set(CANALI.map(c => c.id));
    f.sedi = new Set(SEDI.map((_, i) => i));
    aggiornaFiltriUI(); render();
  };

  // apertura/chiusura pannelli multiselect
  ["canali", "sedi"].forEach(n => {
    document.getElementById(`ms-${n}-btn`).onclick = e => {
      e.stopPropagation();
      document.querySelectorAll(".ms-panel").forEach(p =>
        p.id !== `ms-${n}-panel` && p.classList.remove("open"));
      document.getElementById(`ms-${n}-panel`).classList.toggle("open");
    };
  });
  document.addEventListener("click", e => {
    if (!e.target.closest(".multiselect"))
      document.querySelectorAll(".ms-panel").forEach(p => p.classList.remove("open"));
  });

  // ricerca cliente
  const inp = document.getElementById("f-search");
  const sug = document.getElementById("search-suggest");
  inp.oninput = async () => {
    const { cercaClienti } = await import("./state.js");
    const res = cercaClienti(inp.value);
    sug.innerHTML = res.map(c =>
      `<div data-cod="${c.cod}">${c.nome}<small>${c.cod}</small></div>`).join("");
    sug.classList.toggle("open", res.length > 0);
    sug.querySelectorAll("div").forEach(d => d.onclick = () => {
      sug.classList.remove("open"); inp.value = "";
      vaiA("cliente", d.dataset.cod);
    });
  };
  inp.onkeydown = e => {
    if (e.key === "Enter") {
      const primo = sug.querySelector("div");
      if (primo) primo.click();
    }
    if (e.key === "Escape") sug.classList.remove("open");
  };
  document.addEventListener("click", e => {
    if (!e.target.closest(".f-group.grow")) sug.classList.remove("open");
  });
}

// ---------- caricamento dati ----------
async function caricaTutto() {
  if (!isConfigured()) { render(); return; }
  const page = document.getElementById("page");
  page.innerHTML = `<div class="spinner"></div>`;
  try {
    state.meta = await leggiMeta();
    const anniDs = Object.keys(state.meta?.anni || {}).map(Number);
    const anniWeb = Object.keys(state.meta?.web || {}).map(Number);
    const anni = [...new Set([...anniDs, ...anniWeb])].sort((a, b) => b - a);
    for (const a of anni) {
      if (state.meta?.anni?.[a]) {
        const ds = await caricaDataset(a, state.meta.anni[a]);
        if (ds) state.anni[a] = ds;
      }
      if (state.meta?.web?.[a]) {
        const w = await caricaWeb(a);
        if (w) state.web[a] = w;
      }
      applicaWeb(a);   // innesta i corrispettivi web nel dataset in memoria
    }
    if (anni.length) toast(`Dati caricati: ${anni.join(", ")}`, "ok");
  } catch (err) {
    console.error(err);
    toast("Errore caricamento da Firestore: " + err.message, "err");
  }
  aggiornaFiltriUI();
  render();
}

// ---------- avvio (con autenticazione) ----------
window.addEventListener("hashchange", render);
onChange(() => { aggiornaFiltriUI(); render(); });
bindFiltri();
aggiornaFiltriUI();

let datiCaricati = false;
initAuth(
  () => {            // login avvenuto
    if (!datiCaricati) { datiCaricati = true; caricaTutto(); }
    else render();
  },
  () => {            // logout
    datiCaricati = false;
    state.anni = {};
    state.meta = null;
    document.getElementById("page").innerHTML = "";
    aggiornaFiltriUI();
  }
);

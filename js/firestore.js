// ============================================================
// LAYER FIRESTORE — salvataggio/caricamento dataset annuali
// Strategia: dataset aggregato serializzato JSON e suddiviso in
// chunk < 900KB → pochissime letture/scritture, costi minimi.
// Cache locale (localStorage) invalidata via timestamp meta.
// ============================================================
import { firebaseConfig, COLLECTION } from "./config.js";
import { initializeApp, getApps, getApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getFirestore, doc, getDoc, setDoc, deleteDoc, collection, getDocs, query, where
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const CHUNK_SIZE = 850000; // caratteri per documento (limite Firestore 1MB)
const CACHE_PREFIX = "biv_";

let db = null;
export function isConfigured() {
  return firebaseConfig.projectId && !firebaseConfig.projectId.startsWith("INCOLLA");
}
function getDb() {
  if (!db) {
    const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
    db = getFirestore(app);
  }
  return db;
}

// ---------- META ----------
export async function leggiMeta() {
  if (!isConfigured()) return null;
  const snap = await getDoc(doc(getDb(), COLLECTION, "meta"));
  return snap.exists() ? snap.data() : { anni: {} };
}

// ---------- SALVATAGGIO dataset annuale ----------
export async function salvaDataset(dataset, statsImport, onProgress) {
  const d = getDb();
  const anno = dataset.anno;
  const json = JSON.stringify(dataset);
  const chunks = [];
  for (let i = 0; i < json.length; i += CHUNK_SIZE) chunks.push(json.slice(i, i + CHUNK_SIZE));

  // elimina eventuali chunk precedenti in eccesso
  // (solo i chunk "anno_*": i documenti "web_*" hanno vita propria)
  const old = await getDocs(query(collection(d, COLLECTION), where("anno", "==", anno)));
  const daEliminare = [];
  old.forEach(s => { if (s.id !== "meta" && s.id.startsWith("anno_")) daEliminare.push(s.id); });

  for (let i = 0; i < chunks.length; i++) {
    await setDoc(doc(d, COLLECTION, `anno_${anno}_c${i}`), {
      anno, chunk: i, totChunks: chunks.length, j: chunks[i]
    });
    if (onProgress) onProgress((i + 1) / (chunks.length + 1));
  }
  for (const id of daEliminare) {
    const idx = parseInt(id.split("_c")[1]);
    if (idx >= chunks.length) await deleteDoc(doc(d, COLLECTION, id));
  }

  const meta = (await leggiMeta()) || { anni: {} };
  meta.anni = meta.anni || {};
  meta.anni[anno] = {
    chunks: chunks.length,
    righe: dataset.rows.length,
    clienti: dataset.clienti.length,
    stats: statsImport || null,
    aggiornatoIl: new Date().toISOString()
  };
  meta.updatedAt = new Date().toISOString();
  await setDoc(doc(d, COLLECTION, "meta"), meta);
  if (onProgress) onProgress(1);

  try { localStorage.setItem(CACHE_PREFIX + anno, JSON.stringify({ ts: meta.anni[anno].aggiornatoIl, dataset })); }
  catch (e) { /* quota piena: ignora, si rileggerà da Firestore */ }
  return meta;
}

// ---------- CARICAMENTO dataset annuale (con cache) ----------
export async function caricaDataset(anno, metaAnno) {
  // cache locale valida?
  try {
    const cached = localStorage.getItem(CACHE_PREFIX + anno);
    if (cached) {
      const { ts, dataset } = JSON.parse(cached);
      if (metaAnno && ts === metaAnno.aggiornatoIl) return dataset;
    }
  } catch (e) { /* cache corrotta: prosegui */ }

  const d = getDb();
  const n = metaAnno ? metaAnno.chunks : 1;
  const parti = [];
  for (let i = 0; i < n; i++) {
    const snap = await getDoc(doc(d, COLLECTION, `anno_${anno}_c${i}`));
    if (!snap.exists()) return null;
    parti.push(snap.data().j);
  }
  const dataset = JSON.parse(parti.join(""));
  try {
    localStorage.setItem(CACHE_PREFIX + anno,
      JSON.stringify({ ts: metaAnno ? metaAnno.aggiornatoIl : "", dataset }));
  } catch (e) { /* quota piena */ }
  return dataset;
}

// ============================================================
// CORRISPETTIVI WEB — un documento per anno (web_{anno}), con i
// totali per mese: { mesi: { "1": {imp, iva, lrd, nd}, ... } }.
// Documento piccolo (12 righe max): nessun chunking necessario.
// Indipendente dai chunk "anno_*": l'import dei 3 file annuali
// non lo tocca, e viceversa.
// ============================================================

export async function caricaWeb(anno) {
  const snap = await getDoc(doc(getDb(), COLLECTION, `web_${anno}`));
  return snap.exists() ? snap.data() : null;
}

/** Salva/sostituisce i dati web di UN mese. dati = {imp, iva, lrd, nd}. */
export async function salvaMeseWeb(anno, mese, dati) {
  const d = getDb();
  const ref = doc(d, COLLECTION, `web_${anno}`);
  const snap = await getDoc(ref);
  const cur = snap.exists() ? snap.data() : { tipo: "web", anno, mesi: {} };
  cur.mesi = cur.mesi || {};
  const ora = new Date().toISOString();
  cur.mesi[String(mese)] = { ...dati, aggiornatoIl: ora };
  cur.aggiornatoIl = ora;
  await setDoc(ref, cur);

  const meta = (await leggiMeta()) || { anni: {} };
  meta.web = meta.web || {};
  meta.web[anno] = { mesi: Object.keys(cur.mesi).length, aggiornatoIl: ora };
  meta.updatedAt = ora;
  await setDoc(doc(d, COLLECTION, "meta"), meta);
  return { web: cur, meta };
}

/** Elimina i dati web di UN mese; rimuove il documento se resta vuoto. */
export async function eliminaMeseWeb(anno, mese) {
  const d = getDb();
  const ref = doc(d, COLLECTION, `web_${anno}`);
  const snap = await getDoc(ref);
  if (!snap.exists()) return { web: null, meta: await leggiMeta() };
  const cur = snap.data();
  delete (cur.mesi || {})[String(mese)];
  const ora = new Date().toISOString();
  const meta = (await leggiMeta()) || { anni: {} };
  meta.web = meta.web || {};

  let webOut = null;
  if (Object.keys(cur.mesi || {}).length === 0) {
    await deleteDoc(ref);
    delete meta.web[anno];
  } else {
    cur.aggiornatoIl = ora;
    await setDoc(ref, cur);
    meta.web[anno] = { mesi: Object.keys(cur.mesi).length, aggiornatoIl: ora };
    webOut = cur;
  }
  meta.updatedAt = ora;
  await setDoc(doc(d, COLLECTION, "meta"), meta);
  return { web: webOut, meta };
}

// ---------- ELIMINAZIONE anno ----------
export async function eliminaAnno(anno) {
  const d = getDb();
  const meta = await leggiMeta();
  const n = meta?.anni?.[anno]?.chunks || 20;
  for (let i = 0; i < n; i++) {
    await deleteDoc(doc(d, COLLECTION, `anno_${anno}_c${i}`)).catch(() => {});
  }
  if (meta?.anni?.[anno]) {
    delete meta.anni[anno];
    meta.updatedAt = new Date().toISOString();
    await setDoc(doc(d, COLLECTION, "meta"), meta);
  }
  localStorage.removeItem(CACHE_PREFIX + anno);
}

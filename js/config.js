// ============================================================
// CONFIGURAZIONE — Sales Intelligence Ciro Ricambi S.r.l.
// ============================================================

// >>> INCOLLA QUI la firebaseConfig del progetto Firebase
// (la stessa usata per Recupero Crediti — Console Firebase >
//  Impostazioni progetto > Le tue app > Configurazione SDK)
export const firebaseConfig = {
  apiKey: "AIzaSyDjS8gKwkFrUpYXIiAzhJ3CKTG5gBR2YG0",
  authDomain: "ciro-ricambi-crediti.firebaseapp.com",
  projectId: "ciro-ricambi-crediti",
  storageBucket: "ciro-ricambi-crediti.firebasestorage.app",
  messagingSenderId: "1092321909035",
  appId: "1:1092321909035:web:67bda499917a27c0698d6e"
};

// Collection Firestore dedicata a questo progetto (separata dal recupero crediti)
export const COLLECTION = "bi_vendite";

// Aliquota IVA per lo scorporo dei corrispettivi e resi su corrispettivi (totali ivati)
export const ALIQUOTA_SCORPORO = 22;

// Nominativi da ESCLUDERE dai corrispettivi e resi (vendite banco anonime)
export const CLIENTI_ESCLUSI = ["MECCANICO", "PRIVATO"];

// ---------- Canali (indice fisso: NON riordinare, i dati salvati usano l'indice) ----------
// macro: uno dei 4 macro-canali direzionali (Fatturato · Web · Corrispettivi · Banco).
//        Le rettifiche (NC, resi) confluiscono nel macro-canale di origine come valore
//        negativo: nessuna riga separata "Rettifiche" nei report.
// unifica: canali diversi che nei report confluiscono in un unico totale
//          (es. "Contrassegno" = fatture contrassegno + contrassegno web).
export const MACRO = ["Fatturato", "Web / e-commerce", "Corrispettivi", "Banco"];
export const CANALI = [
  { id: 0,  nome: "Fatture",               gruppo: "Fatturato",     macro: 0 },
  { id: 1,  nome: "Fatture Web",           gruppo: "Web B2C",       macro: 1 },
  { id: 2,  nome: "Fatture Contrassegno",  gruppo: "Web B2C",       macro: 1, unifica: "Contrassegno" },
  // Gruppo "Web B2C": scontrini delle vendite online a privati (Amazon, eBay,
  // sito e-commerce, contrassegno web). Entrano dal Fatturato contabile con le
  // causali 00081_2_* — NON vanno importati anche dal Prospetto del venduto:
  // sarebbero conteggiati due volte (verificato il 12/08/2026: stessi documenti,
  // serie COAMA/COEBA/COWEB/CONTR = causali 00081_2_1/2/4/3).
  { id: 3,  nome: "Amazon",                gruppo: "Web B2C",       macro: 1 },
  { id: 4,  nome: "eBay",                  gruppo: "Web B2C",       macro: 1 },
  { id: 5,  nome: "Sito e-commerce",       gruppo: "Web B2C",       macro: 1 },
  { id: 6,  nome: "Contrassegno Web",      gruppo: "Web B2C",       macro: 1, unifica: "Contrassegno" },
  { id: 7,  nome: "Banco Nola",            gruppo: "Banco",         macro: 3 },
  { id: 8,  nome: "Banco Saviano",         gruppo: "Banco",         macro: 3 },
  { id: 9,  nome: "Banco Ottaviano",       gruppo: "Banco",         macro: 3 },
  { id: 10, nome: "Banco Truck",           gruppo: "Banco",         macro: 3 },
  { id: 11, nome: "Corrispettivi a credito", gruppo: "Corrispettivi", macro: 2 },
  { id: 12, nome: "Resi corrispettivi",    gruppo: "Corrispettivi", macro: 2 },  // negativi, nettati sui corrispettivi
  { id: 13, nome: "Note credito",          gruppo: "Fatturato",     macro: 0 }   // negative, nettate sul fatturato
];

// ---------- Sedi (indice fisso) ----------
// Le fatture B2B non hanno la sede nel tracciato "Fatturato contabile":
// restano in "Centrale / non attribuita" (scelta validata da Genny il 12/08/2026).
export const SEDI = ["Centrale / non attribuita", "Nola", "Saviano", "Ottaviano", "Truck"];

// ---------- Tipi movimento ----------
export const TIPI = { VENDITA: 0, NOTA_CREDITO: 1, RESO: 2 };

// ---------- Mapping causali contabili (Fatturato contabile — Ad Hoc Infinity) ----------
// canale: indice CANALI · sede: indice SEDI · tipo: TIPI
export const CAUSALI = {
  "00001":     { canale: 0,  sede: 0, tipo: 0 },  // Fattura di vendita (serie /AC e /DF — sede non nel tracciato)
  "00141":     { canale: 0,  sede: 0, tipo: 0 },  // Fattura split payment
  "ND":        { canale: 0,  sede: 0, tipo: 0 },  // Nota di debito
  "00001.1":   { canale: 1,  sede: 1, tipo: 0 },  // Fattura di vendita web (spedizione da Nola)
  "00001.2":   { canale: 2,  sede: 1, tipo: 0 },  // Fattura contrassegno → totale unico "Contrassegno"
  "00001.3":   { canale: 2,  sede: 1, tipo: 1 },  // NC contrassegno → nettata sul totale "Contrassegno"
  "00068":     { canale: 13, sede: 0, tipo: 1 },  // Nota credito a cliente → nettata sul Fatturato
  "00068.4":   { canale: 13, sede: 3, tipo: 1 },  // Nota credito contanti Ottaviano
  "00081_2_1": { canale: 3,  sede: 1, tipo: 0 },  // Ricevuta fiscale Amazon (resi inclusi, stessa causale)
  "00081_2_2": { canale: 4,  sede: 1, tipo: 0 },  // Ricevuta fiscale eBay
  "00081_2_4": { canale: 5,  sede: 1, tipo: 0 },  // Ricevuta fiscale e-commerce
  "00081_2_3": { canale: 6,  sede: 1, tipo: 0 },  // Ricevuta fiscale contrassegno web → totale unico "Contrassegno"
  "00081":     { canale: 7,  sede: 1, tipo: 0 },  // Ricevuta generica Nola
  "0081":      { canale: 8,  sede: 2, tipo: 0 },  // Ricevuta generica Saviano
  "0082":      { canale: 9,  sede: 3, tipo: 0 },  // Ricevuta generica Ottaviano
  "0083":      { canale: 10, sede: 4, tipo: 0 }   // Ricevuta generica Truck
};

// ---------- Mapping suffisso protocollo corrispettivi/resi → sede ----------
// CORTR e RCOR2..5 aggiunti il 12/08/2026: prima corrispettivi Truck e tutti i
// resi finivano in sede N/D (bug raggruppamento sede).
export const SUFFISSO_SEDE = {
  CORNO: 1, CORSA: 2, COROT: 3, CORTR: 4,   // corrispettivi
  RCOR2: 1, RCOR3: 2, RCOR4: 3, RCOR5: 4    // resi su corrispettivi
};

export const MESI = ["Gen","Feb","Mar","Apr","Mag","Giu","Lug","Ago","Set","Ott","Nov","Dic"];
export const MESI_FULL = ["Gennaio","Febbraio","Marzo","Aprile","Maggio","Giugno","Luglio","Agosto","Settembre","Ottobre","Novembre","Dicembre"];

// Palette grafici
export const PALETTE = ["#4f8cff","#7c5cff","#2dd4a0","#ffb547","#38d0e0","#ff5c7a","#a3e635","#f472b6","#94a3b8","#fb923c","#60a5fa","#c084fc","#34d399","#fbbf24"];

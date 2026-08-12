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
export const CANALI = [
  { id: 0,  nome: "Fatture",               gruppo: "Fatturato" },
  { id: 1,  nome: "Fatture Web",           gruppo: "Fatturato" },
  { id: 2,  nome: "Fatture Contrassegno",  gruppo: "Fatturato" },
  { id: 3,  nome: "Amazon",                gruppo: "E-commerce" },
  { id: 4,  nome: "eBay",                  gruppo: "E-commerce" },
  { id: 5,  nome: "E-commerce",            gruppo: "E-commerce" },
  { id: 6,  nome: "Contrassegno Web",      gruppo: "E-commerce" },
  { id: 7,  nome: "Banco Nola",            gruppo: "Banco" },
  { id: 8,  nome: "Banco Saviano",         gruppo: "Banco" },
  { id: 9,  nome: "Banco Ottaviano",       gruppo: "Banco" },
  { id: 10, nome: "Banco Truck",           gruppo: "Banco" },
  { id: 11, nome: "Corrispettivi a credito", gruppo: "Corrispettivi" },
  { id: 12, nome: "Resi corrispettivi",    gruppo: "Rettifiche" },
  { id: 13, nome: "Note credito",          gruppo: "Rettifiche" },
  { id: 14, nome: "Corrispettivi Web",     gruppo: "E-commerce" }
];

// ---------- Corrispettivi Web (vendite online a privati) ----------
// Tracciato "Prospetto del venduto" per intestatario: valori GIÀ imponibili
// (nessuno scorporo). Il file non contiene date → si carica un CSV per mese.
// Tutti gli acquirenti confluiscono in un unico cliente contenitore.
export const CANALE_WEB = 14;
export const CLIENTE_WEB = { cod: "WEB", nome: "Vendite Web (privati)" };

// ---------- Sedi (indice fisso) ----------
export const SEDI = ["N/D", "Nola", "Saviano", "Ottaviano", "Truck"];

// ---------- Tipi movimento ----------
export const TIPI = { VENDITA: 0, NOTA_CREDITO: 1, RESO: 2 };

// ---------- Mapping causali contabili (Fatturato contabile — Ad Hoc Infinity) ----------
// canale: indice CANALI · sede: indice SEDI · tipo: TIPI
export const CAUSALI = {
  "00001":     { canale: 0,  sede: 0, tipo: 0 },  // Fattura di vendita
  "00141":     { canale: 0,  sede: 0, tipo: 0 },  // Fattura split payment
  "ND":        { canale: 0,  sede: 0, tipo: 0 },  // Nota di debito
  "00001.1":   { canale: 1,  sede: 0, tipo: 0 },  // Fattura di vendita web
  "00001.2":   { canale: 2,  sede: 0, tipo: 0 },  // Fattura contrassegno
  "00001.3":   { canale: 13, sede: 0, tipo: 1 },  // Nota di credito contrassegno
  "00068":     { canale: 13, sede: 0, tipo: 1 },  // Nota credito a cliente
  "00068.4":   { canale: 13, sede: 3, tipo: 1 },  // Nota credito contanti Ottaviano
  "00081_2_1": { canale: 3,  sede: 0, tipo: 0 },  // Ricevuta fiscale Amazon
  "00081_2_2": { canale: 4,  sede: 0, tipo: 0 },  // Ricevuta fiscale eBay
  "00081_2_4": { canale: 5,  sede: 0, tipo: 0 },  // Ricevuta fiscale e-commerce
  "00081_2_3": { canale: 6,  sede: 0, tipo: 0 },  // Ricevuta fiscale contrassegno
  "00081":     { canale: 7,  sede: 1, tipo: 0 },  // Ricevuta generica Nola
  "0081":      { canale: 8,  sede: 2, tipo: 0 },  // Ricevuta generica Saviano
  "0082":      { canale: 9,  sede: 3, tipo: 0 },  // Ricevuta generica Ottaviano
  "0083":      { canale: 10, sede: 4, tipo: 0 }   // Ricevuta generica Truck
};

// ---------- Mapping suffisso protocollo corrispettivi → sede ----------
export const SUFFISSO_SEDE = { CORNO: 1, CORSA: 2, COROT: 3 };

export const MESI = ["Gen","Feb","Mar","Apr","Mag","Giu","Lug","Ago","Set","Ott","Nov","Dic"];
export const MESI_FULL = ["Gennaio","Febbraio","Marzo","Aprile","Maggio","Giugno","Luglio","Agosto","Settembre","Ottobre","Novembre","Dicembre"];

// Palette grafici
export const PALETTE = ["#4f8cff","#7c5cff","#2dd4a0","#ffb547","#38d0e0","#ff5c7a","#a3e635","#f472b6","#94a3b8","#fb923c","#60a5fa","#c084fc","#34d399","#fbbf24","#22d3ee"];

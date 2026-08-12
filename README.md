# Sales Intelligence — Ciro Ricambi S.r.l.

Business Information per l'analisi delle vendite: trend, variazioni volumi per cliente periodo su periodo, mix canali/sedi, resi e note credito. Web app statica (GitHub Pages) collegata a **Firestore**, aggiornamento manuale tramite i CSV esportati da **Ad Hoc Infinity (Zucchetti)** — stessa logica del progetto Recupero Crediti.

---

## Struttura del progetto

```
sales-intelligence/
├── index.html              Shell dell'app (sidebar, filtri globali, router)
├── css/style.css           Design system (dark premium)
├── js/
│   ├── config.js           ⚙ firebaseConfig + mapping causali/canali/sedi
│   ├── parse.js            Parser CSV Ad Hoc (3 tracciati) + aggregazione
│   ├── firestore.js        Salvataggio/lettura dataset (chunked, cache locale)
│   ├── state.js            Filtri globali + query engine in memoria
│   ├── charts.js           Tema ECharts condiviso
│   ├── app.js              Bootstrap, router hash, filtri
│   └── pages/
│       ├── overview.js     Executive Overview (KPI, trend YoY, top client card)
│       ├── trend.js        Trend & stagionalità pluriennale
│       ├── clienti.js      Ranking clienti, ABC, nuovi/persi, export CSV
│       ├── cliente.js      Drill-down singolo cliente
│       ├── canali.js       Canali & sedi (stacked area, ranking)
│       ├── resi.js         Resi & note credito, incidenza
│       ├── confronto.js    Confronto libero tra due periodi qualsiasi
│       └── import.js       Import CSV → quadratura → Firestore
├── firestore.rules         Regole di sicurezza per la collection bi_vendite
└── .gitignore
```

## Logica dati (decisioni operative)

- **Metrica: imponibile netto.** Fatturato contabile → `PNIMPNET` nativo; **corrispettivi e resi** hanno totali ivati → scorporo IVA 22% (`totale / 1,22`), aliquota modificabile in `config.js` (`ALIQUOTA_SCORPORO`).
- **Vendite nette.** Note di credito (già negative nell'export) e resi su corrispettivi (negativizzati all'import) **riducono** il fatturato di cliente e periodo. Pagina dedicata per l'analisi delle rettifiche.
- **Esclusioni corrispettivi:** i nominativi **MECCANICO** e **PRIVATO** sono scartati (vendite banco anonime) e quantificati nel report di quadratura.
- **Canali** (da causale contabile): Fatture / Fatture Web / Fatture Contrassegno / Amazon / eBay / Sito e-commerce / Contrassegno Web (questi quattro = gruppo **Web B2C**: scontrini vendite online a privati, causali 00081_2_* — già inclusi nel Fatturato contabile, MAI importarli da altri report) / Banco Nola-Saviano-Ottaviano-Truck / Corrispettivi a credito / Resi / Note credito. Mapping completo in `config.js → CAUSALI`; causali nuove non mappate vengono **segnalate all'import** (non perse in silenzio).
- **Sedi** corrispettivi da suffisso protocollo: CORNO→Nola, CORSA→Saviano, COROT→Ottaviano.
- **Identità cliente** cross-anno e cross-file tramite codice soggetto (`ba_keysog` / codice in "Intestatario: COD NOME").

## Modello Firestore (collection `bi_vendite`)

I movimenti vengono **aggregati in fase di import** per cliente × mese × canale × sede × tipo e serializzati in documenti chunk:

| Documento | Contenuto |
|---|---|
| `meta` | Anni disponibili, n. chunk, statistiche import, timestamp |
| `anno_2026_c0..cN` | Dataset annuale JSON (chunk < 900 KB) |

Vantaggi: 2–4 letture per anno (costi Firestore minimi), cache `localStorage` invalidata dal timestamp del meta, nessun limite pratico sul numero di clienti.

---

## Installazione

### 1. Firebase (una tantum)
1. Console Firebase → progetto esistente (quello del Recupero Crediti).
2. **Firestore Database → Regole**: aggiungi il blocco `match /bi_vendite/{docId}` che trovi in `firestore.rules` alle regole già pubblicate.
3. Impostazioni progetto → Le tue app → copia la `firebaseConfig`.
4. Incollala in **`js/config.js`**.
5. In **Authentication → Settings → Domini autorizzati** verifica che ci sia `TUO-UTENTE.github.io` (se usi le regole aperte questo passaggio non serve).

### 2. GitHub (una tantum)
```bash
cd sales-intelligence
git init
git add .
git commit -m "Sales Intelligence v1.0"
git branch -M main
git remote add origin https://github.com/TUO-UTENTE/sales-intelligence.git
git push -u origin main
```
Poi su GitHub: **Settings → Pages → Source: Deploy from a branch → main / (root)** → l'app sarà su `https://TUO-UTENTE.github.io/sales-intelligence/`.

### 3. Aggiornamento dati (flusso ricorrente)
1. Da Ad Hoc Infinity esporta i tre CSV dell'anno: *Fatturato contabile*, *Corrispettivi*, *Resi su corrispettivi*.
2. Apri l'app → **Importa Dati** → seleziona l'anno → trascina i 3 file.
3. **Elabora file** → controlla la quadratura (imponibile/imposta/lordo vs stampa gestionale, righe escluse, causali ignote).
4. **Carica su Firestore** → i dati dell'anno vengono sovrascritti e le dashboard si aggiornano.

> Puoi ricaricare lo stesso anno quante volte vuoi (es. ogni mese con il file cumulato aggiornato): l'import sostituisce integralmente l'anno.

## Pagine

| Pagina | Contenuto |
|---|---|
| **Executive Overview** | KPI vs anno confronto, trend mensile YoY, mix macro-canali, card Top 12 clienti, cumulato YTD, delta mensile |
| **Trend & Stagionalità** | Confronto pluriennale, vendite vs rettifiche, crescita YoY % per mese, documenti emessi, tabella mensile con cumulati |
| **Analisi Clienti** | Ranking completo con classi ABC, nuovi/persi, in crescita/calo, filtri, ordinamento, paginazione, **export CSV** |
| **Dettaglio Cliente** | Drill-down: KPI, mensile multi-anno, mix canali, storico annuale, tabella canali |
| **Canali & Sedi** | Stacked area mensile, ranking canali A vs B, performance per punto vendita |
| **Resi & NC** | Trend rettifiche, incidenza % su vendite, top 20 clienti per resi |
| **Confronto Periodi** | Due finestre temporali libere (anno+mesi) — top mover in crescita/calo, delta per cliente |
| **Importa Dati** | Upload CSV, quadratura, gestione anni su Firestore |

**Filtri globali** (sempre attivi su tutte le pagine analitiche): anno, anno di confronto, intervallo mesi, multi-selezione canali, multi-selezione sedi, ricerca cliente con suggerimenti.

## Manutenzione

- **Nuova causale contabile in Ad Hoc** → l'import la segnala; aggiungila in `js/config.js → CAUSALI` con canale/sede/tipo e rilancia l'import.
- **Cambio aliquota IVA** → `ALIQUOTA_SCORPORO` in `config.js` (vale solo per gli import successivi).
- **Nuovi nominativi da escludere** → array `CLIENTI_ESCLUSI` in `config.js`.

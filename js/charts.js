// ============================================================
// CHART HELPERS — tema ECharts coerente col design system
// ============================================================
import { PALETTE } from "./config.js";
import { fmtEUR, short } from "./state.js";

const istanze = new Map();

// PERFORMANCE — lazy rendering: i grafici fuori viewport vengono inizializzati
// solo quando stanno per diventare visibili (cambio sezione molto più rapido).
const inAttesa = new Map();   // elemento DOM → { elId, option }
const observer = typeof IntersectionObserver !== "undefined"
  ? new IntersectionObserver(entries => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        const p = inAttesa.get(e.target);
        if (p) { inAttesa.delete(e.target); observer.unobserve(e.target); creaChart(e.target, p.elId, p.option); }
      }
    }, { rootMargin: "200px" })
  : null;

function creaChart(el, elId, option) {
  let c = istanze.get(elId);
  if (c && c.getDom() !== el) { c.dispose(); c = null; }
  if (!c) {
    c = echarts.init(el, null, { renderer: "canvas" });
    istanze.set(elId, c);
  }
  c.setOption(deepMergeBase(option), true);
  return c;
}

export function chart(elId, option) {
  const el = document.getElementById(elId);
  if (!el) return null;
  const esistente = istanze.get(elId);
  // già inizializzato sullo stesso nodo → aggiornamento diretto (veloce)
  if (esistente && esistente.getDom() === el) { esistente.setOption(deepMergeBase(option), true); return esistente; }
  // sotto la piega → rimanda l'inizializzazione a quando entra in viewport
  if (observer) {
    const rect = el.getBoundingClientRect();
    const visibile = rect.top < innerHeight + 100 && rect.bottom > -100;
    if (!visibile) { inAttesa.set(el, { elId, option }); observer.observe(el); return null; }
  }
  return creaChart(el, elId, option);
}

/** Elimina le istanze il cui nodo non è più nel DOM (chiamata a ogni cambio pagina). */
export function pruneCharts() {
  for (const [id, c] of istanze) {
    if (!document.body.contains(c.getDom())) { try { c.dispose(); } catch (e) {} istanze.delete(id); }
  }
  for (const [el] of inAttesa) {
    if (!document.body.contains(el)) { observer?.unobserve(el); inAttesa.delete(el); }
  }
}

export function resizeAll() { istanze.forEach(c => { try { c.resize(); } catch (e) {} }); }
window.addEventListener("resize", () => resizeAll());

function deepMergeBase(opt) {
  const merged = Object.assign({
    color: PALETTE,
    textStyle: { fontFamily: "Inter, sans-serif", color: "#8b94b8" },
    grid: Object.assign({ left: 10, right: 16, top: 40, bottom: 10, containLabel: true }, opt.grid || {}),
    tooltip: Object.assign({
      backgroundColor: "#1a2448", borderColor: "rgba(255,255,255,.12)",
      textStyle: { color: "#e8ecf8", fontSize: 12 },
      confine: true
    }, opt.tooltip || {}),
    legend: opt.legend === false ? undefined : Object.assign({
      textStyle: { color: "#8b94b8", fontSize: 11 }, top: 0, icon: "roundRect",
      itemWidth: 12, itemHeight: 8
    }, opt.legend || {})
  }, opt, {
    grid: Object.assign({ left: 10, right: 16, top: 40, bottom: 10, containLabel: true }, opt.grid || {}),
    tooltip: Object.assign({
      backgroundColor: "#1a2448", borderColor: "rgba(255,255,255,.12)",
      textStyle: { color: "#e8ecf8", fontSize: 12 }, confine: true
    }, opt.tooltip || {})
  });
  if (merged.legend === false) delete merged.legend;
  return merged;
}

export const axisX = (data) => ({
  type: "category", data,
  axisLine: { lineStyle: { color: "rgba(255,255,255,.15)" } },
  axisTick: { show: false },
  axisLabel: { color: "#8b94b8", fontSize: 11 }
});

export const axisY = () => ({
  type: "value",
  splitLine: { lineStyle: { color: "rgba(255,255,255,.06)" } },
  axisLabel: { color: "#8b94b8", fontSize: 11, formatter: v => short(v) }
});

export const tooltipEUR = {
  trigger: "axis",
  axisPointer: { type: "shadow" },
  valueFormatter: v => fmtEUR(v)
};

export function lineSerie(nome, data, colore, area = false) {
  return {
    name: nome, type: "line", data, smooth: true, symbol: "circle", symbolSize: 6,
    lineStyle: { width: 3, color: colore },
    itemStyle: { color: colore },
    areaStyle: area ? {
      color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
        { offset: 0, color: colore + "55" }, { offset: 1, color: colore + "05" }
      ])
    } : undefined
  };
}

export function barSerie(nome, data, colore, stack) {
  return {
    name: nome, type: "bar", data, stack,
    itemStyle: { color: colore, borderRadius: stack ? 0 : [5, 5, 0, 0] },
    barMaxWidth: 34
  };
}

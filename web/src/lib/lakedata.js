// More → Lake Data (John 12-01): the raw Army Corps history behind the app, and charts of it. New app only.
// Data = web/public/lakedata/*.json (tools/lake_history.py; loaded only when the page opens):
//   profiles.json  every dam-site oxygen/temperature profile since 1966 (+ newer ones logged in fm_water_quality)
//   secchi.json    every Secchi reading at the six profile stations
//   daily.json     CWMS daily history since 2018 (level, inflow, release, released-water °F, rain); the days since the
//                  snapshot are fetched live from the Corps API (fetchRecentDaily).
import { CWMS, dailyMean } from "./corpslive.js";

export const SUMMER_POOL = 515, WINTER_POOL = 490, NORMAL_FROM = 1989; // regular dam profiles start in 1989
export const DAILY_KEYS = ["level_ft", "inflow_cfs", "release_cfs", "water_temp_f", "rain_in"];
const LIVE = {
  level_ft: "Nolin.Elev.Inst.0.0.lrldlb-rev", inflow_cfs: "Nolin.Flow-Inflow.Ave.1Hour.6Hours.lrldlb-comp",
  release_cfs: "Nolin.Flow-Outflow.Inst.1Hour.0.lrldlb-comp", water_temp_f: "Nolin.Temp-Water.Inst.~1Day.0.lrldlb-raw",
  rain_in: "Nolin.Precip.Total.~1Day.1Day.lrldlb-rev",
};
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MDAYS = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];

/** Day of year 1–365 (Feb 29 counts as Feb 28, so every year lines up). */
export const doy = (date) => { const m = +date.slice(5, 7), d = +date.slice(8, 10); return MDAYS[m - 1] + Math.min(d, m === 2 ? 28 : 31); };
export const doyLabel = (n) => { let m = 11; while (m > 0 && MDAYS[m] >= n) m--; return `${MON[m]} ${n - MDAYS[m]}`; };
export const monthTicks = (from = 1, to = 365) => MDAYS.map((d, i) => ({ v: d + 1, label: MON[i] })).filter((t) => t.v >= from && t.v <= to);
export const dayNo = (date) => Date.parse(`${date}T12:00:00Z`) / 864e5;
export const fromDayNo = (n) => new Date(n * 864e5).toISOString().slice(0, 10);

const quant = (xs, q) => { const s = [...xs].sort((a, b) => a - b); if (!s.length) return null; const i = (s.length - 1) * q, lo = Math.floor(i); return s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (i - lo); };
const r = (x, n = 1) => (x == null ? null : Math.round(x * 10 ** n) / 10 ** n);

/** Shallowest depth where oxygen drops under th mg/L (interpolated); the deepest reading when it never does. */
export function floorDepth(z, o, th = 5) {
  const pts = z.map((d, i) => [d, o[i]]).filter((p) => p[0] != null && p[1] != null);
  for (let i = 0; i < pts.length; i++) {
    if (pts[i][1] < th) return i === 0 ? 0 : r(pts[i - 1][0] + ((pts[i - 1][1] - th) / (pts[i - 1][1] - pts[i][1])) * (pts[i][0] - pts[i - 1][0]));
  }
  return pts.length ? pts[pts.length - 1][0] : null;
}

/** One record per profile: date, year, doy, depths, °F, O₂, floor, never-low flag, surface O₂/°F, top-bottom °F. */
export function profileRecords(file, waterLog = []) {
  const by = new Map();
  for (const w of waterLog || []) { // newer surveys logged by the water-quality job (same dam site)
    if (!Array.isArray(w.profile) || w.profile.length < 3) continue;
    const d = String(w.observed_at || "").slice(0, 10), rows = [...w.profile].sort((a, b) => a.depth_ft - b.depth_ft);
    by.set(d, { d, z: rows.map((x) => +x.depth_ft), t: rows.map((x) => (x.water_temp_f ?? x.temp_f) ?? null), o: rows.map((x) => x.do_mg_l ?? null), logged: true });
  }
  for (const p of file?.profiles || []) by.set(p.d, p); // the Corps file wins
  return [...by.values()].sort((a, b) => a.d.localeCompare(b.d)).map((p) => {
    const o = p.o.filter((x) => x != null), t = p.t.filter((x) => x != null), floor = floorDepth(p.z, p.o);
    return { ...p, year: +p.d.slice(0, 4), doy: doy(p.d), floor, neverLow: !o.some((x) => x < 5), bottom: Math.max(...p.z),
      surfO2: p.o[0] ?? null, surfF: p.t[0] ?? null, dT: t.length >= 3 ? r(t[0] - t[t.length - 1]) : null };
  });
}

export const profileYears = (recs) => [...new Set(recs.map((p) => p.year))].sort((a, b) => b - a);

/** Typical range by day of year from many years: windows every `step` days, ±half each side.
 *  values = [{doy, v}] → [{x, p10, p25, med, p75, p90, n}] (windows with ≥ minN values). */
export function doyBands(values, { from = 1, to = 365, step = 7, half = 7, minN = 8 } = {}) {
  const out = [];
  for (let x = from; x <= to; x += step) {
    const v = values.filter((p) => Math.abs(p.doy - x) <= half).map((p) => p.v);
    if (v.length >= minN) out.push({ x, p10: r(quant(v, 0.1), 2), p25: r(quant(v, 0.25), 2), med: r(quant(v, 0.5), 2), p75: r(quant(v, 0.75), 2), p90: r(quant(v, 0.9), 2), n: v.length });
  }
  return out;
}

/** Normal-years profile values for a field (years NORMAL_FROM … the year before `thisYear`). */
export const normalValues = (recs, field, thisYear) =>
  recs.filter((p) => p.year >= NORMAL_FROM && p.year < thisYear && p[field] != null).map((p) => ({ doy: p.doy, v: p[field] }));

/** A depth × date grid for one year: [{d, doy, cells:[{z, v}]}], v = O₂ or °F at 5-ft steps (gaps interpolated). */
export function depthGrid(recs, year, field = "o", maxZ = 90) {
  return recs.filter((p) => p.year === year).map((p) => {
    const pts = p.z.map((z, i) => [z, p[field][i]]).filter((x) => x[1] != null);
    const cells = [];
    for (let z = 0; z <= Math.min(maxZ, p.bottom); z += 5) {
      const hi = pts.findIndex((x) => x[0] >= z);
      if (hi < 0) break;
      const v = pts[hi][0] === z || hi === 0 ? pts[hi][1] : pts[hi - 1][1] + ((pts[hi][1] - pts[hi - 1][1]) * (z - pts[hi - 1][0])) / (pts[hi][0] - pts[hi - 1][0]);
      cells.push({ z, v: r(v, 2) });
    }
    return { d: p.d, doy: p.doy, floor: p.floor, neverLow: p.neverLow, cells };
  }).filter((c) => c.cells.length);
}

/** Per year (dam): fall low (lowest surface O₂ Sep–Dec and its date), turnover date (first profile from Sep on with
 *  surface O₂ under 5), shallowest summer floor (Jul–Sep), profiles that year. Only years with ≥6 profiles. */
export function yearSummary(recs) {
  const by = new Map();
  for (const p of recs) { if (!by.has(p.year)) by.set(p.year, []); by.get(p.year).push(p); }
  const out = [];
  for (const [year, ps] of by) {
    if (ps.length < 6) continue;
    const fall = ps.filter((p) => p.doy >= 244 && p.surfO2 != null), summer = ps.filter((p) => p.doy >= 182 && p.doy < 274 && p.floor != null);
    const low = fall.reduce((b, p) => (!b || p.surfO2 < b.surfO2 ? p : b), null);
    const turn = fall.find((p) => p.surfO2 < 5);
    const sf = summer.reduce((b, p) => (!b || p.floor < b.floor ? p : b), null);
    out.push({ year, n: ps.length, fallLow: low ? { v: low.surfO2, d: low.d, doy: low.doy } : null, turnover: turn ? { d: turn.d, doy: turn.doy } : null,
      lastFall: fall.length ? fall[fall.length - 1].d : null, summerFloor: sf ? { v: sf.floor, d: sf.d } : null });
  }
  return out.sort((a, b) => a.year - b.year);
}

/** Summer (Jun–Sep) median Secchi ft per year at a station (≥2 readings). */
export function secchiByYear(rows) {
  const by = new Map();
  for (const [d, ft] of rows || []) { const m = +d.slice(5, 7); if (m < 6 || m > 9) continue; const y = +d.slice(0, 4); if (!by.has(y)) by.set(y, []); by.get(y).push(ft); }
  return [...by].filter(([, v]) => v.length >= 2).map(([year, v]) => ({ year, v: r(quant(v, 0.5), 1), n: v.length })).sort((a, b) => a.year - b.year);
}

/** daily.json → [{date, level_ft, …}] merged with live days (live wins), oldest first. */
export function dailyRows(file, live = []) {
  const keys = file?.keys || DAILY_KEYS, by = new Map();
  for (const row of file?.days || []) { const o = { date: row[0] }; keys.forEach((k, i) => { o[k] = row[i + 1] ?? null; }); by.set(o.date, o); }
  for (const o of live || []) by.set(o.date, { ...(by.get(o.date) || { date: o.date }), ...Object.fromEntries(Object.entries(o).filter(([, v]) => v != null)) });
  return [...by.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** The CWMS days since `since` (inclusive), fetched live → [{date, level_ft, …}]. Rain is the daily total. */
export async function fetchRecentDaily(since, now = Date.now(), fetcher = fetch) {
  const begin = new Date(dayNo(since) * 864e5 - 864e5), end = new Date(now + 3600e3);
  const res = await Promise.allSettled(DAILY_KEYS.map(async (k) => {
    const u = `${CWMS}?${new URLSearchParams({ name: LIVE[k], office: "LRL", begin: begin.toISOString(), end: end.toISOString(), "page-size": "20000" })}`;
    const j = await (await fetcher(u, { headers: { Accept: "application/json;version=2" } })).json();
    return [k, dailyMean((j.values || []).filter((v) => v && v[1] != null && v[1] > -900 && !(k === "rain_in" && v[1] < 0)).map((v) => [v[0], v[1]]))];
  }));
  const by = new Map();
  for (const p of res) {
    if (p.status !== "fulfilled") continue;
    const [k, days] = p.value;
    for (const { date, v } of days) { if (date < since) continue; if (!by.has(date)) by.set(date, { date }); by.get(date)[k] = k === "level_ft" ? r(v, 2) : v; }
  }
  return [...by.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** Typical value by day of year from the daily history (years before `thisYear`): [{x, p25, med, p75}]. */
export function dailyBands(rows, key, thisYear, opts = {}) {
  const v = rows.filter((x) => x[key] != null && +x.date.slice(0, 4) < thisYear).map((x) => ({ doy: doy(x.date), v: x[key] }));
  return doyBands(v, { step: 3, half: 5, minN: 10, ...opts });
}

/** Rows for the Excel download. */
export function excelSheets(profiles, secchi, daily) {
  const head = (xs) => xs.map((value) => ({ value, fontWeight: "bold" }));
  const prof = [head(["Date", "Depth (ft)", "Water °F", "Oxygen (mg/L)"])];
  for (const p of profiles) p.z.forEach((z, i) => prof.push([p.d, z, p.t[i] ?? null, p.o[i] ?? null]));
  const names = { NRR20001: "Dam", NRR20002: "2.2 mi up", NRR20003: "3.4 mi up", NRR20022: "5.4 mi up", NRR20004: "7.7 mi up", NRR20005: "10.4 mi up" };
  const sec = [head(["Date", "Station", "Where", "Secchi (ft)"])];
  for (const [st, rows] of Object.entries(secchi?.stations || {})) for (const [d, ft] of rows) sec.push([d, st, names[st] || st, ft]);
  sec.splice(1, sec.length, ...sec.slice(1).sort((a, b) => String(a[0]).localeCompare(String(b[0]))));
  const day = [head(["Date", "Lake level (ft)", "Inflow (cfs)", "Release (cfs)", "Released water °F", "Rain (in)"]), ...daily.map((x) => [x.date, ...DAILY_KEYS.map((k) => x[k] ?? null)])];
  return [{ data: day, sheet: "Daily (Corps)", stickyRowsCount: 1 }, { data: prof, sheet: "Dam profiles", stickyRowsCount: 1 }, { data: sec, sheet: "Secchi", stickyRowsCount: 1 }];
}

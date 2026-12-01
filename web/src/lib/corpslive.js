// Live Army Corps feeds for Nolin (John 12-01), read straight from the Corps' public CWMS data API (it allows any
// website). New app only.
// - Daily water temp at the dam (°F, since 2018) = the water the dam releases, drawn from deep in the lake. Through
//   summer layering it reads 7–18 °F under the surface; once the lake mixes it matches the surface within ~1 °F
//   (2018–26 vs the Corps dam profiles: Oct 16–31 +0.2, Nov ±1, Dec 0). So from mid-October through March (or
//   whenever a fresh dam profile shows the lake mixed) it IS the lake's water temp.
// - Hourly inflow, releases and the Corps' ~7-day forecasts of lake level, inflow and releases.
export const CWMS = "https://cwms-data.usace.army.mil/cwms-data/timeseries";
export const SERIES = {
  temp: "Nolin.Temp-Water.Inst.~1Day.0.lrldlb-raw",
  inflow: "Nolin.Flow-Inflow.Ave.1Hour.6Hours.lrldlb-comp",
  inflowFcst: "Nolin.Flow-Inflow.Inst.1Hour.0.National-CWMS-Forecast",
  outflow: "Nolin.Flow-Outflow.Inst.1Hour.0.lrldlb-comp",
  outflowFcst: "Nolin.Flow-Outflow.Inst.1Hour.0.National-CWMS-Forecast",
  elevFcst: "Nolin.Elev.Inst.1Hour.0.National-CWMS-Forecast",
};
// Inflow, daily mean cfs, 2025–26: median 383, 75th 1,158, 90th 2,264, 95th 4,323, 99th 17,819.
export const INFLOW_HIGH = 2300, INFLOW_VERY_HIGH = 4300;
const LAKE_UTC_OFFSET_H = -6;
const localDate = (ms) => new Date(ms + LAKE_UTC_OFFSET_H * 3600e3).toISOString().slice(0, 10);

async function series(name, begin, end, fetcher = fetch) {
  const u = `${CWMS}?${new URLSearchParams({ name, office: "LRL", begin: begin.toISOString(), end: end.toISOString(), "page-size": "5000" })}`;
  const r = await fetcher(u, { headers: { Accept: "application/json;version=2" } });
  if (!r.ok) throw new Error(`Corps ${name}: HTTP ${r.status}`);
  const j = await r.json();
  return (j.values || []).filter((v) => v && v[1] != null).map((v) => [v[0], v[1]]);
}

/** Everything the app shows, in one object (cacheable JSON). */
export async function fetchCorpsLive(now = Date.now(), fetcher = fetch) {
  const d = (days) => new Date(now + days * 864e5);
  const pick = await Promise.allSettled([
    series(SERIES.temp, d(-45), d(1), fetcher), series(SERIES.inflow, d(-3), d(1), fetcher), series(SERIES.inflowFcst, d(0), d(9), fetcher),
    series(SERIES.outflow, d(-3), d(1), fetcher), series(SERIES.outflowFcst, d(0), d(9), fetcher), series(SERIES.elevFcst, d(0), d(9), fetcher)]);
  const [temp, inflow, inflowFcst, outflow, outflowFcst, elevFcst] = pick.map((p) => (p.status === "fulfilled" ? p.value : []));
  if (pick.every((p) => p.status === "rejected")) throw pick[0].reason;
  return { at: now, temp: dailyMean(temp), inflow, inflowFcst, outflow, outflowFcst, elevFcst };
}

/** [[ms, v]] → [{date, v}] by lake-local day (mean). */
export function dailyMean(pts) {
  const by = new Map();
  for (const [ms, v] of pts || []) { const k = localDate(ms); const a = by.get(k) || [0, 0]; a[0] += v; a[1]++; by.set(k, a); }
  return [...by.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([date, [s, n]]) => ({ date, v: Math.round((s / n) * 10) / 10 }));
}

/** Is the released water a fair stand-in for the lake? Mid-Oct–Mar by the 2018–26 record, or whenever a dam
 *  profile ≤10 days old shows the lake mixed (top-to-bottom under 3.6 °F apart). */
export function lakeMixed(date, profile = null) {
  if (profile?.rows?.length >= 3) {
    const age = (Date.parse(date) - Date.parse(profile.observed_at.slice(0, 10))) / 864e5;
    const t = profile.rows.filter((r) => r.temp_f != null);
    if (age <= 10 && t.length >= 3) return Math.abs(t[0].temp_f - t[t.length - 1].temp_f) < 3.6;
  }
  const md = date.slice(5, 10);
  return md >= "10-16" || md <= "03-31";
}

/** Lake water temp from the Corps for a date (a reading that day or up to 2 days before; future days up to a week
 *  out use the latest reading) when the lake is mixed → {temp_f, date, live} or null. */
export function corpsWaterTemp(live, date, profile = null) {
  const t = live?.temp || [];
  if (!t.length || !lakeMixed(date, profile)) return null;
  const last = t[t.length - 1];
  const onOrBefore = [...t].reverse().find((x) => x.date <= date);
  if (!onOrBefore) return null;
  const gap = (Date.parse(date) - Date.parse(onOrBefore.date)) / 864e5;
  if (gap > 2 && !(onOrBefore === last && gap <= 7)) return null;
  return { temp_f: onOrBefore.v, date: onOrBefore.date, live: gap <= 1 };
}

/** Per forecast day: lake level (ft, mean), change vs the day before, mean inflow and release (cfs). */
export function corpsOutlook(live) {
  if (!live) return [];
  const el = dailyMean(live.elevFcst), inf = dailyMean(live.inflowFcst), out = dailyMean(live.outflowFcst);
  const byDate = (arr) => Object.fromEntries(arr.map((x) => [x.date, x.v]));
  const I = byDate(inf), O = byDate(out);
  return el.map((x, i) => ({ date: x.date, level_ft: x.v, change_ft: i ? Math.round((x.v - el[i - 1].v) * 100) / 100 : null, inflow_cfs: I[x.date] ?? null, release_cfs: O[x.date] ?? null }));
}

/** Inflow now (last 24 h mean) and the highest forecast day → a muddy-water flag or null. */
export function inflowFlag(live, today) {
  if (!live) return null;
  const now = live.inflow.length ? live.inflow.slice(-24).reduce((s, x) => s + x[1], 0) / Math.min(24, live.inflow.length) : null;
  const ahead = corpsOutlook(live).filter((d) => d.date >= today && d.inflow_cfs != null);
  const peak = ahead.reduce((b, d) => (!b || d.inflow_cfs > b.inflow_cfs ? d : b), null);
  const level = (v) => (v == null ? 0 : v >= INFLOW_VERY_HIGH ? 2 : v >= INFLOW_HIGH ? 1 : 0);
  const k = Math.max(level(now), level(peak?.inflow_cfs));
  if (!k) return { level: 0, now_cfs: now == null ? null : Math.round(now), text: null };
  const when = level(now) >= level(peak?.inflow_cfs) ? "now" : `around ${peak.date.slice(5).replace("-", "/")}`;
  return { level: k, now_cfs: now == null ? null : Math.round(now), peak, text: `${k === 2 ? "Very high" : "High"} inflow ${when} (${Math.round(level(now) >= level(peak?.inflow_cfs) ? now : peak.inflow_cfs).toLocaleString()} cfs; typical is ~400). Expect muddier water and current up the river arm and creek mouths — favor darker, louder baits and the clearer lower lake.` };
}

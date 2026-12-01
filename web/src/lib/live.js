// Live data for the screens: weather (Open-Meteo), lake level (USGS), Army Corps water quality (via Edge Function),
// and the trip log. Each keeps its last good answer in this browser, so a weak signal at the lake still shows the
// latest data (with its age) instead of nothing.
import { useCallback, useEffect, useState } from "react";
import { fetchCorpsLive } from "./corpslive.js";
import { fetchForecast } from "./weather.js";
import { fetchLakeLevels, parseSurfaceWaterQuality } from "./lake.js";
import { parseDamProfile } from "./oxygen.js";

const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage full or blocked: fine */ } };

/** Re-run `load` on mount, when the app comes back to the screen, and every `everyMs`. */
function useRefreshing(load, everyMs) {
  useEffect(() => {
    load();
    const t = setInterval(load, everyMs);
    const onShow = () => { if (document.visibilityState === "visible") load(); };
    document.addEventListener("visibilitychange", onShow);
    window.addEventListener("pageshow", onShow);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", onShow); window.removeEventListener("pageshow", onShow); };
  }, [load, everyMs]);
}

/** Cached fetch: answer from cache if younger than maxAgeMs, else fetch; on failure keep the cached value + error. */
function useCached(key, fetcher, maxAgeMs) {
  const [state, setState] = useState(() => { const c = read(key); return { value: c?.value ?? null, at: c?.at ?? null, error: "", loading: !c }; });
  const load = useCallback(async (force = false) => {
    const c = read(key);
    if (!force && c && Date.now() - c.at < maxAgeMs) { setState({ value: c.value, at: c.at, error: "", loading: false }); return; }
    setState((s) => ({ ...s, loading: true }));
    try { const value = await fetcher(); const at = Date.now(); write(key, { value, at }); setState({ value, at, error: "", loading: false }); }
    catch (e) { setState((s) => ({ ...s, error: e.message || String(e), loading: false })); }
  }, [key, fetcher, maxAgeMs]);
  useRefreshing(load, maxAgeMs);
  return { ...state, reload: () => load(true) };
}

const getWeather = () => fetchForecast(7);
const getLake = () => fetchLakeLevels(1);
/** {value: bundle, at, error, loading, reload} — refreshed every 30 min */
export const useWeather = () => useCached("fm.wx", getWeather, 30 * 60e3);
/** {value: [{elevation_ft, observed_at, site_name}], …} — refreshed every 30 min */
export const useLakeLevel = () => useCached("fm.lake", getLake, 30 * 60e3);

/** Latest Army Corps surface reading: live from the report (logged once, shared with everyone), else the last one logged. */
export function useWaterQuality(db) {
  const [state, setState] = useState({ reading: null, profile: null, live: false, error: "", loading: true });
  const load = useCallback(async () => {
    if (!db) return;
    let live = null, err = "", profile = null;
    try { const html = await db.usaceHtml(); live = parseSurfaceWaterQuality(html); try { profile = parseDamProfile(html); } catch { /* profile is a bonus */ } }
    catch (e) { err = e.message || String(e); }
    if (live) {
      try { await db.addWaterQuality(live); } catch { /* logging is best-effort */ }
      setState({ reading: live, profile, live: true, error: "", loading: false }); return;
    }
    try {
      const log = await db.listWaterQuality(), last = log.length ? log[log.length - 1] : null;
      // the twice-daily water-quality job also logs the full profile — use it when the Corps page can't be reached
      const prof = last && Array.isArray(last.profile) && last.profile.length >= 3
        ? { observed_at: last.observed_at, rows: last.profile.map((r) => ({ depth_ft: Number(r.depth_ft), temp_f: r.water_temp_f ?? null, do_mg_l: Number(r.do_mg_l) })).sort((a, b) => a.depth_ft - b.depth_ft) } : null;
      setState({ reading: last, profile: prof, live: false, error: err, loading: false });
    }
    catch (e) { setState({ reading: null, profile: null, live: false, error: err || e.message, loading: false }); }
  }, [db]);
  useRefreshing(load, 6 * 3600e3);
  return state;
}

/** The whole trip log (everyone's), reloaded when the app comes back to the screen. */
export function useTrips(db) {
  const [state, setState] = useState({ trips: null, error: "" });
  const load = useCallback(async () => { if (!db) return; try { setState({ trips: await db.listTrips(), error: "" }); } catch (e) { setState((s) => ({ ...s, error: e.message })); } }, [db]);
  useRefreshing(load, 5 * 60e3);
  return { ...state, reload: load };
}

/** A shared list from the database (e.g. "listLures", "listSpots"), reloaded when the app returns to the screen. */
export function useList(db, method) {
  const [state, setState] = useState({ items: null, error: "" });
  const load = useCallback(async () => { if (!db) return; try { setState({ items: await db[method](), error: "" }); } catch (e) { setState((s) => ({ ...s, error: e.message })); } }, [db, method]);
  useRefreshing(load, 10 * 60e3);
  return { ...state, reload: load };
}

/** Every logged water-quality row (with full Corps profiles since 11-12), loaded once — for the reports, the map and
 *  the depth the lure advice expects. null while loading. */
export function useWaterLog(db) {
  const [log, setLog] = useState(null);
  useEffect(() => { if (!db) return; let live = true; db.listWaterQuality().then((l) => live && setLog(l)).catch(() => live && setLog([])); return () => { live = false; }; }, [db]);
  return log;
}

/** Army Corps live feeds (dam water temp, inflow, releases, 7-day forecasts), cached 30 min. lib/corpslive.js */
export const useCorpsLive = () => useCached("fm.corpsLive", fetchCorpsLive, 30 * 60e3);

// What the Army Corps' decades of station data say is typical at a spot on a date (John 12-01). New app only.
// Data = lib/data/corps_stations.json (tools/corps_stations.py from the Corps "all data" workbook): per station
// (dam + up-lake: 0, 2.2, 3.4, 5.4, 7.7, 10.4 mi) and half-month, the 5 mg/L oxygen floor, thermocline, °F by depth,
// Secchi and turbidity. A spot gets the value interpolated between the stations on either side of it by miles from
// the dam (straight line; past the top station = the top station). Values a bin lacks fall back to the half-month
// on either side for clarity (sampling is thin in winter).
import DATA from "./data/corps_stations.json" with { type: "json" };
import { visibilityBand } from "./onwater.js";

export const STATIONS = DATA.stations;
export const CLIM_SOURCE = "Army Corps station records";
const binOf = (date) => `${date.slice(5, 7)}${Number(date.slice(8, 10)) <= 15 ? "a" : "b"}`;
const BINS = DATA.bins;
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "early Nov" / "late Nov" for a half-month bin. */
export const binLabel = (b) => `${b.endsWith("a") ? "early" : "late"} ${MON[+b.slice(0, 2) - 1]}`;
const near = (b, k) => BINS[(BINS.indexOf(b) + k + BINS.length) % BINS.length];

/** value(station, bin) → number|null, interpolated by miles. */
function interp(miles, pick) {
  const pts = STATIONS.map((s) => [s.miles, pick(s)]).filter(([, v]) => v != null).sort((a, b) => a[0] - b[0]);
  if (!pts.length) return null;
  const m = Math.max(0, miles ?? 0);
  if (m <= pts[0][0]) return pts[0][1];
  if (m >= pts[pts.length - 1][0]) return pts[pts.length - 1][1];
  for (let i = 1; i < pts.length; i++) if (m <= pts[i][0]) {
    const [m0, v0] = pts[i - 1], [m1, v1] = pts[i];
    return v0 + ((m - m0) / (m1 - m0)) * (v1 - v0);
  }
  return null;
}
const toBottom = (s, e) => e?.floor != null && s.bottom_ft != null && e.floor >= s.bottom_ft - 3; // never dropped under 5 mg/L
const r1 = (x) => (x == null ? null : Math.round(x * 10) / 10);

/** Typical oxygen floor at a spot for a date: {floor_ft|null (null = fine to the bottom there), dam_ft|null} */
export function typicalFloor(date, miles) {
  const b = binOf(date);
  const dam = STATIONS[0].half[b], damFloor = dam?.floor != null && !toBottom(STATIONS[0], dam) ? dam.floor : null;
  if (damFloor == null || damFloor >= 45) return { floor_ft: null, dam_ft: null };
  const v = interp(miles, (s) => { const e = s.half[b]; return e?.floor == null ? null : toBottom(s, e) ? null : e.floor; });
  return { floor_ft: r1(v ?? damFloor), dam_ft: damFloor };
}

/** Ratio of the typical floor at the spot to the typical floor at the dam this half-month (to carry a fresh dam
 *  profile up the lake), or null when the stations don't say. */
export function floorRatio(date, miles) {
  const { floor_ft, dam_ft } = typicalFloor(date, miles);
  if (floor_ft == null || dam_ft == null || dam_ft <= 0) return null;
  return Math.min(1.2, Math.max(0.4, floor_ft / dam_ft));
}

/** Typical Secchi (ft) and turbidity at a spot for a date, or nulls. */
export function typicalClarity(date, miles) {
  const b = binOf(date);
  for (const k of [0, -1, 1, -2, 2]) { // up to a month either side: the Corps rarely reads Secchi Dec–Feb
    const bb = near(b, k), sec = interp(miles, (s) => s.half[bb]?.secchi_ft ?? null);
    if (sec != null) return { secchi_ft: r1(sec), turbidity: r1(interp(miles, (s) => s.half[bb]?.turbidity ?? null)), bin: bb, nearest: k !== 0 ? binLabel(bb) : null };
  }
  return { secchi_ft: null, turbidity: null, bin: null, nearest: null };
}

/** Typical water °F at a depth at a spot for a date (summer layering matters: the surface is no guide at 20 ft). */
export function typicalTempAt(date, miles, depthFt) {
  const b = binOf(date), z = String(Math.max(0, Math.min(60, Math.round(depthFt / 5) * 5)));
  return r1(interp(miles, (s) => s.half[b]?.temp_f?.[z] ?? null));
}

/** The app's own words for a Secchi reading (lib/onwater visibilityBand). */
export const clarityWords = (ft) => (ft == null ? "" : visibilityBand(ft).label);

const DAM = { lat: 37.279167, lon: -86.246944 };
export const spotMiles = (spot) => (spot && spot.lat != null && spot.lon != null ? Math.hypot((Number(spot.lat) - DAM.lat) * 69.0, (Number(spot.lon) - DAM.lon) * 55.0) : null);

/** A conditions layer for a session (lib/session.js mergeConditions): the Corps' typical Secchi at the spot for the
 *  date, so clarity isn't the form's 2.5 ft default. Anything you or a partner enter still wins. */
export function corpsConditions(date, spot) {
  const m = spotMiles(spot), c = m == null ? { secchi_ft: null } : typicalClarity(date, m);
  return c.secchi_ft == null ? { values: {}, sources: {} } : { values: { secchi_ft: c.secchi_ft }, sources: { secchi_ft: "corps" } };
}

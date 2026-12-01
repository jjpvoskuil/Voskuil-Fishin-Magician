// Reports → "Clarity & color" (John 11-20/12-01). New app only. How catch rate changes with water visibility, and
// which lure colors worked at each visibility.
// Rows = lure stints (lib/groupstats.js records: fish, hours ≥0.5 h when closed). Visibility per row = the Secchi
// logged, unless its source was the form's default — then (and when none was logged) the Army Corps' typical Secchi
// for that spot and date (lib/corpsclim.js). Old-app rows don't say whether 2.5 ft was typed or left as the default;
// they count, and the report says how many there are.
// Color = color_used, else the color part of the lure's name ("Brand - Model - Color, size"); a color can sit in more
// than one family (lib/lurefilter.js COLOR_FAMILIES: "sexy shad" is shad AND chartreuse).
import { parseConditions } from "./calibration.js";
import { records } from "./groupstats.js";
import { COLOR_FAMILIES } from "./lurefilter.js";
import { spotMiles, typicalClarity } from "./corpsclim.js";

export const VIS_BANDS = [[0, 2, "Under 2 ft"], [2, 3, "2–3 ft"], [3, 4, "3–4 ft"], [4, 99, "4 ft +"]];
const bandOf = (ft) => VIS_BANDS.find(([a, b]) => ft >= a && ft < b)?.[2] ?? null;
const SIZEY = [/^\s*[\d\s/.\-]+\s*(["”'′]{1,2}|oz\.?|in\.?)?\s*$/i, /^\s*\d+\s*pack\s*$/i, /^\s*\d*(\.\d+)?\s*xd\s*$/i, /^\s*[\d\s/.\-]+\s*oz\.?\s*$/i];
const sizey = (s) => !s.trim() || SIZEY.some((re) => re.test(s));
const tidy = (s) => s.replace(/\s*[-–]\s*[\d\s/.\-]+\s*(["”'′]{1,2}|oz\.?)?\s*$/i, "").trim(); // "Smokin’ Shad- 5-1/4\"" → "Smokin’ Shad"
const firstPiece = (s) => s.split(",").map((x) => x.trim()).find((x) => !sizey(x)) || "";

/** The color words of a logged lure ("Brand - Model - Color, size" → "Color"); "" when the name doesn't say. */
export function colorText(lureUsed, colorUsed = "") {
  const cu = String(colorUsed || "").trim();
  if (cu) return tidy(cu.includes(" - ") ? firstPiece(cu.split(/\s+-\s+/).pop()) : cu);
  const segs = String(lureUsed || "").split(/\s+-\s+/).map((s) => s.trim()).filter(Boolean);
  if (segs.length >= 3) return tidy(segs.slice(2).map(firstPiece).filter(Boolean).join(" "));
  if (segs.length === 2) { const parts = segs[1].split(",").map((x) => x.trim()); return tidy(parts.length > 1 ? parts.slice(1).find((x) => !sizey(x)) || "" : ""); }
  return "";
}
export const colorFamilies = (text) => { const f = COLOR_FAMILIES.filter(([, re]) => re.test(text)).map(([n]) => n); return f.length ? f : ["Other colors"]; };

/** Report → {rows, byBand, families: [{family, cells: {band: {hours, fish, rate}}, total}], topColors: {band: [...]}, guessed, ambiguous} */
export function clarityColor(trips, spots, { from = "", to = "", owner = null } = {}) {
  const S = Object.fromEntries((spots || []).map((s) => [s.spot_id, s]));
  const keep = (trips || []).filter((r) => r.trip_date && (!from || r.trip_date >= from) && (!to || r.trip_date <= to) && (!owner || (r.owner || "").toLowerCase() === owner.toLowerCase()));
  const recs = records(keep);
  let guessed = 0, ambiguous = 0;
  const rows = [];
  keep.forEach((r, i) => {
    const x = recs[i]; if (!x.hours) return;
    const c = parseConditions(r), src = c.field_sources?.secchi_ft, logged = Number(c.secchi_ft);
    let vis = Number.isFinite(logged) && logged > 0 && src !== "default" ? logged : null, corps = false;
    if (vis == null) { const m = spotMiles(S[r.spot_id]); const t = typicalClarity(r.trip_date, m ?? 6); vis = t.secchi_ft; corps = vis != null; }
    if (vis == null) return;
    if (corps) guessed++; else if (!src && logged === 2.5) ambiguous++;
    const text = colorText(r.lure_used, r.color_used), fish = x.fish.reduce((s, f) => s + f.count, 0);
    rows.push({ band: bandOf(vis), vis, corps, color: text || "(no color logged)", families: text ? colorFamilies(text) : ["Other colors"], hours: x.hours, fish, outing: `${r.owner}|${x.outing}` });
  });
  const sum = (g) => { const h = g.reduce((s, x) => s + x.hours, 0), f = g.reduce((s, x) => s + x.fish, 0); return { hours: h, fish: f, rate: h >= 0.5 ? f / h : null, outings: new Set(g.map((x) => x.outing)).size }; };
  const bands = VIS_BANDS.map(([, , l]) => l);
  const byBand = bands.map((b) => ({ key: b, label: b, ...sum(rows.filter((x) => x.band === b)) }));
  const famNames = [...COLOR_FAMILIES.map(([n]) => n), "Other colors"];
  const families = famNames.map((fam) => {
    const g = rows.filter((x) => x.families.includes(fam));
    return { family: fam, total: sum(g), cells: Object.fromEntries(bands.map((b) => [b, sum(g.filter((x) => x.band === b))])) };
  }).filter((f) => f.total.hours > 0);
  const topColors = Object.fromEntries(bands.map((b) => {
    const by = new Map(); for (const x of rows.filter((y) => y.band === b)) { const a = by.get(x.color) || []; a.push(x); by.set(x.color, a); }
    return [b, [...by.entries()].map(([color, g]) => ({ color, ...sum(g) })).filter((c) => c.hours >= 2).sort((p, q) => q.rate - p.rate || q.fish - p.fish).slice(0, 4)];
  }));
  /** best family in a band: ≥3 h there, highest rate */
  const bestIn = (b) => families.map((f) => ({ family: f.family, ...f.cells[b] })).filter((c) => c.hours >= 3 && c.rate != null).sort((p, q) => q.rate - p.rate)[0] || null;
  return { rows: rows.length, byBand, families, topColors, bestIn, bandOf, guessed, ambiguous };
}

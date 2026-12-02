// More → Lake Data (John 12-01): the Army Corps numbers behind the app — level & flows, oxygen, temperature, clarity —
// as history charts against the normal range, plus the raw readings and an Excel download. Engine: lib/lakedata.js.
// Data files load only when this page opens (web/public/lakedata, tools/lake_history.py); recent days come live.
import { useEffect, useMemo, useState } from "react";
import Icon from "./Icon.jsx";
import { Head } from "./Shell.jsx";
import { HeatChart, Legend, TimeChart, autoTicks } from "./LakeCharts.jsx";
import STATIONS from "./lib/data/corps_stations.json" with { type: "json" };
import { corpsOutlook } from "./lib/corpslive.js";
import {
  NORMAL_FROM, SUMMER_POOL, WINTER_POOL, dailyBands, dailyRows, dayNo, depthGrid, doy, doyBands, doyLabel, excelSheets, fetchRecentDaily,
  fromDayNo, monthTicks, normalValues, profileRecords, secchiByYear, yearSummary,
} from "./lib/lakedata.js";

const KEY = "fm.lakeData";
const TABS = [["level", "Level & flow"], ["oxygen", "Oxygen"], ["temp", "Temperature"], ["clarity", "Clarity"], ["raw", "Raw data"]];
const RANGES = [["90", "90 days"], ["365", "1 year"], ["1095", "3 years"], ["all", "Since 2018"]];
const COLORS = ["var(--s1)", "var(--s2)", "var(--s3)"];
const DEF = { tab: "oxygen", range: "365", years: null, rawYear: null, rawDate: null, station: "NRR20001" };
const read = () => { try { return { ...DEF, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { return DEF; } };
const lakeToday = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Chicago" });
const longDate = (d) => new Date(`${d}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
const f1 = (v) => (v == null ? "–" : v.toFixed(1)), f0 = (v) => (v == null ? "–" : Math.round(v).toLocaleString());
const STN = { NRR20001: "Dam", NRR20022: "5.4 mi up", NRR20005: "10.4 mi up", NRR20002: "2.2 mi up", NRR20003: "3.4 mi up", NRR20004: "7.7 mi up" };

let CACHE = null; // one load per app visit
async function loadAll() {
  if (CACHE) return CACHE;
  const base = import.meta.env.BASE_URL || "/";
  const get = (f) => fetch(`${base}lakedata/${f}`).then((r) => { if (!r.ok) throw new Error(`${f}: HTTP ${r.status}`); return r.json(); });
  const [profiles, secchi, daily] = await Promise.all([get("profiles.json"), get("secchi.json"), get("daily.json")]);
  CACHE = { profiles, secchi, daily, live: [] };
  const last = daily.days[daily.days.length - 1]?.[0];
  try { if (last) CACHE.live = await fetchRecentDaily(last); } catch { /* Corps API down: history still shows */ }
  return CACHE;
}

function Card({ title, sub, children, note }) {
  return <section className="card"><div className="card-h"><span className="t">{title}</span>{sub && <span className="muted small">{sub}</span>}</div>
    <div className="card-b ld-b">{children}{note && <p className="muted small ld-note">{note}</p>}</div></section>;
}

export default function LakeDataScreen({ active, waterLog, corps, onBack, onMenu, demo }) {
  const [f, setFState] = useState(read);
  const setF = (p) => setFState((x) => { const n = { ...x, ...p }; try { localStorage.setItem(KEY, JSON.stringify(n)); } catch { /* ignore */ } return n; });
  const [data, setData] = useState(CACHE), [err, setErr] = useState(null);
  useEffect(() => { if (active && !data) loadAll().then(setData).catch((e) => setErr(String(e.message || e))); }, [active, data]);

  const recs = useMemo(() => (data ? profileRecords(data.profiles, waterLog) : []), [data, waterLog]);
  const daily = useMemo(() => (data ? dailyRows(data.daily, data.live) : []), [data]);
  const years = useMemo(() => yearSummary(recs), [recs]);
  const pickable = useMemo(() => years.map((y) => y.year).sort((a, b) => b - a), [years]);
  const sel = (f.years || pickable.slice(0, 2)).filter((y) => pickable.includes(y));
  const thisYear = +lakeToday().slice(0, 4);

  if (!active) return null;
  return (
    <div className="screen" id="screen-lakedata">
      <Head kicker="More · Army Corps" title="Lake Data" onMenu={onMenu} demo={demo}>
        <button className="iconbtn" aria-label="Back to More" onClick={onBack}><Icon name="back" size={20} /></button>
      </Head>
      <div className="body">
        <div className="chips ld-tabs">{TABS.map(([k, l]) => <button key={k} className={`chip ${f.tab === k ? "on" : ""}`} onClick={() => setF({ tab: k })}>{l}</button>)}</div>
        {err ? <p className="note-bar err">Couldn't load the lake history ({err}).</p> : !data ? <p className="note-bar">Loading 60 years of Army Corps readings…</p> : <>
          {f.tab === "level" && <LevelTab f={f} setF={setF} daily={daily} corps={corps} thisYear={thisYear} />}
          {(f.tab === "oxygen" || f.tab === "temp") && <YearPicker pickable={pickable} sel={sel} onChange={(ys) => setF({ years: ys })} />}
          {f.tab === "oxygen" && <OxygenTab recs={recs} sel={sel} years={years} thisYear={thisYear} />}
          {f.tab === "temp" && <TempTab recs={recs} sel={sel} daily={daily} thisYear={thisYear} />}
          {f.tab === "clarity" && <ClarityTab secchi={data.secchi} station={f.station} setStation={(s) => setF({ station: s })} />}
          {f.tab === "raw" && <RawTab f={f} setF={setF} recs={recs} daily={daily} data={data} />}
          <p className="muted small ld-src">Source: US Army Corps of Engineers, Louisville District — lake survey profiles at the dam (NRR20001, since 1966), Secchi readings at six stations, and the Corps' daily CWMS feeds (since 2018; recent days live). "Normal" = {NORMAL_FROM}–{thisYear - 1}.</p>
        </>}
      </div>
    </div>
  );
}

function YearPicker({ pickable, sel, onChange }) {
  const toggle = (y) => onChange(sel.includes(y) ? sel.filter((x) => x !== y) : [...sel, y].slice(-3));
  return <section className="card"><div className="card-b ld-b">
    <div className="muted small">Years to show (up to 3) — the first one also fills the depth chart</div>
    <div className="ld-years">{pickable.map((y) => { const i = sel.indexOf(y);
      return <button key={y} className={`chip ${i >= 0 ? "on" : ""}`} style={i >= 0 ? { background: COLORS[i], borderColor: COLORS[i] } : null} onClick={() => toggle(y)}>{y}</button>; })}</div>
  </div></section>;
}

// ---------- Level & flow ----------
function LevelTab({ f, setF, daily, corps, thisYear }) {
  const last = daily[daily.length - 1];
  const days = f.range === "all" ? daily.length : +f.range, rows = daily.slice(-days);
  const fc = useMemo(() => corpsOutlook(corps).filter((d) => d.level_ft != null && (!last || d.date > last.date)), [corps, last]);
  const x0 = dayNo(rows[0]?.date || lakeToday()), x1 = Math.max(dayNo(last?.date || lakeToday()), fc.length && days <= 365 ? dayNo(fc[fc.length - 1].date) : 0);
  const short = days <= 365;
  const xTicks = useMemo(() => {
    const out = [];
    if (!short) { for (let y = +fromDayNo(x0).slice(0, 4) + 1; y <= +fromDayNo(x1).slice(0, 4); y++) out.push({ v: dayNo(`${y}-01-01`), label: String(y) }); return out; }
    for (let n = x0; n <= x1; n++) { const d = fromDayNo(n); if (d.slice(8) === "01") out.push({ v: n, label: doyLabel(doy(d)).slice(0, 3) }); }
    return days <= 90 ? out : out.filter((_, i) => i % 2 === 0);
  }, [x0, x1, short, days]);
  const pts = (k) => rows.map((r) => ({ x: dayNo(r.date), y: r[k], label: longDate(r.date) }));
  const bandFor = (k) => { // typical-for-the-date band laid along the calendar
    if (!short) return [];
    const b = dailyBands(daily, k, thisYear), by = new Map(b.map((x) => [x.x, x])), out = [];
    for (let n = x0; n <= x1; n++) { const d = doy(fromDayNo(n)), m = by.get(d) || by.get(d - 1) || by.get(d + 1); if (m) out.push({ x: n, lo: m.p25, hi: m.p75, med: m.med }); }
    return out;
  };
  const lvBand = useMemo(() => bandFor("level_ft"), [daily, x0, x1, short]); // eslint-disable-line react-hooks/exhaustive-deps
  const lv = rows.map((r) => r.level_ft).filter((v) => v != null).concat(fc.map((d) => d.level_ft), lvBand.flatMap((b) => [b.lo, b.hi]));
  const lvMin = Math.min(WINTER_POOL - 1, ...lv), lvMax = Math.max(SUMMER_POOL + 2, ...lv);
  const flows = rows.flatMap((r) => [r.inflow_cfs, r.release_cfs]).filter((v) => v > 0);
  const tBand = useMemo(() => bandFor("water_temp_f"), [daily, x0, x1, short]); // eslint-disable-line react-hooks/exhaustive-deps
  const temps = rows.map((r) => r.water_temp_f).filter((v) => v != null);
  const rain = rows.filter((r) => r.rain_in != null), rainTot = rain.reduce((s, r) => s + r.rain_in, 0);
  const normal = `Normal for the date, ${2018}–${thisYear - 1} (middle half)`;
  return <>
    <div className="seg">{RANGES.map(([k, l]) => <button key={k} className={f.range === k ? "on" : ""} onClick={() => setF({ range: k })}>{l}</button>)}</div>
    <Card title="Lake level" sub={last ? `${f1(last.level_ft)} ft on ${longDate(last.date)}` : null}
      note={`Summer pool ${SUMMER_POOL} ft, winter pool ${WINTER_POOL} ft. ${fc.length && short ? "Dashed = the Corps' own forecast for the next week. " : ""}Tap or drag the chart for values.`}>
      <Legend items={[{ name: "Level", color: "var(--s1)" }, fc.length && short && { name: "Corps forecast", color: "var(--s1)", kind: "dash" }, lvBand.length && { name: normal, color: "var(--band-fill)", kind: "band" }]} />
      <TimeChart x={[x0, x1]} y={[lvMin, lvMax]} xTicks={xTicks} unit=" ft" xFmt={(n) => longDate(fromDayNo(Math.round(n)))} aria="Lake level over time with summer and winter pool"
        bands={lvBand.length ? [{ pts: lvBand, name: "Normal", fmt: (a, b) => `${f1(a)}–${f1(b)} ft` }] : []}
        refs={[{ y: SUMMER_POOL, label: `Summer pool ${SUMMER_POOL}` }, { y: WINTER_POOL, label: `Winter pool ${WINTER_POOL}` }]}
        lines={[{ name: "Level", color: "var(--s1)", pts: pts("level_ft"), fmt: (v) => `${f1(v)} ft` },
          ...(fc.length && short ? [{ name: "Forecast", color: "var(--s1)", dash: "4 4", pts: [...(last ? [{ x: dayNo(last.date), y: last.level_ft }] : []), ...fc.map((d) => ({ x: dayNo(d.date), y: d.level_ft, label: longDate(d.date) }))], fmt: (v) => `${f1(v)} ft` }] : [])]} />
    </Card>
    <Card title="Inflow & release" sub="cubic feet per second, daily average"
      note="Inflow = water coming into the lake (rain runoff up the Nolin River and creeks); release = what the dam lets out. Log scale, so big storm flows fit. Typical inflow ~400 cfs; over 2,300 is high, muddy water up the river arm.">
      <Legend items={[{ name: "Inflow", color: "var(--s1)" }, { name: "Release", color: "var(--s2)" }, { name: "High inflow 2,300", color: "var(--bad)", kind: "ref" }]} />
      <TimeChart x={[x0, x1]} y={[Math.max(5, Math.min(...flows, 100) * 0.8), Math.max(3000, ...flows) * 1.1]} yLog xTicks={xTicks} xFmt={(n) => longDate(fromDayNo(Math.round(n)))}
        yFmt={(v) => (v >= 1000 ? `${v / 1000}k` : v)} aria="Daily inflow and release" refs={[{ y: 2300, label: "", color: "var(--bad)" }]}
        lines={[{ name: "Inflow", color: "var(--s1)", width: 1.6, pts: pts("inflow_cfs").map((p) => ({ ...p, y: p.y > 0 ? p.y : null })), fmt: (v) => `${f0(v)} cfs` },
          { name: "Release", color: "var(--s2)", width: 1.6, pts: pts("release_cfs").map((p) => ({ ...p, y: p.y > 0 ? p.y : null })), fmt: (v) => `${f0(v)} cfs` }]} />
    </Card>
    {temps.length > 0 && <Card title="Water temp at the dam" sub={last?.water_temp_f != null ? `${f1(last.water_temp_f)}°F latest` : null}
      note="This is the water the dam releases, drawn from deep in the lake. While the lake is layered (spring–early fall) it runs 7–18°F colder than the surface; from mid-October through March, once the lake mixes, it matches the surface within about a degree.">
      <Legend items={[{ name: "Released water", color: "var(--s2)" }, tBand.length && { name: normal, color: "var(--band-fill)", kind: "band" }]} />
      <TimeChart x={[x0, x1]} y={[Math.floor(Math.min(...temps, ...tBand.map((b) => b.lo)) / 5) * 5, Math.ceil(Math.max(...temps, ...tBand.map((b) => b.hi)) / 5) * 5]} xTicks={xTicks}
        unit="°F" xFmt={(n) => longDate(fromDayNo(Math.round(n)))} aria="Released water temperature at the dam"
        bands={tBand.length ? [{ pts: tBand, name: "Normal", fmt: (a, b) => `${f1(a)}–${f1(b)}°F` }] : []}
        lines={[{ name: "Released water", color: "var(--s2)", pts: pts("water_temp_f"), fmt: (v) => `${f1(v)}°F` }]} />
    </Card>}
    {rain.length > 0 && <Card title="Rain at the dam" sub={`${rainTot.toFixed(1)} in over these ${rows.length} days`}>
      <TimeChart x={[x0, x1]} y={[0, Math.max(1, ...rain.map((r) => r.rain_in))]} xTicks={xTicks} xFmt={(n) => longDate(fromDayNo(Math.round(n)))} height={130} aria="Daily rain at the dam"
        lines={[{ name: "Rain", color: "var(--s1)", width: 0, dots: 2, pts: pts("rain_in").map((p) => ({ ...p, y: p.y > 0 ? p.y : null })), fmt: (v) => `${v.toFixed(2)} in` }]} />
    </Card>}
  </>;
}

// ---------- Oxygen ----------
const SEASON_X = [91, 349], seasonTicks = monthTicks(91, 349);
const yearLines = (recs, sel, field, fmt, filter = () => true) => sel.map((y, i) => ({
  name: String(y), color: COLORS[i], dots: 3, fmt,
  pts: recs.filter((p) => p.year === y && p[field] != null && filter(p)).map((p) => ({ x: p.doy, y: p[field], label: longDate(p.d) })),
}));

function OxygenTab({ recs, sel, years, thisYear }) {
  const surf = useMemo(() => doyBands(normalValues(recs, "surfO2", thisYear), { from: 91, to: 349 }), [recs, thisYear]);
  const floor = useMemo(() => doyBands(normalValues(recs, "floor", thisYear).map((p) => ({ ...p, v: Math.min(p.v, 95) })), { from: 91, to: 335 }), [recs, thisYear]);
  const grid = useMemo(() => (sel[0] ? depthGrid(recs, sel[0], "o") : []), [recs, sel]);
  const ys = years.filter((y) => y.year >= NORMAL_FROM);
  const yX = [NORMAL_FROM - 0.5, Math.max(thisYear, ...ys.map((y) => y.year)) + 0.5];
  const yTicks = autoTicks(NORMAL_FROM, yX[1], 5).map((v) => ({ v, label: String(v) }));
  const yearLeg = sel.map((y, i) => ({ name: String(y), color: COLORS[i] }));
  const low = ys.filter((y) => y.fallLow), turn = ys.filter((y) => y.turnover);
  return <>
    <Card title="Surface oxygen through the year" sub="at the dam, mg/L"
      note="Bass get sluggish under about 5 mg/L. Each fall the lake turns over: the layered water mixes and oxygen at the surface dips for a few weeks, usually in late October. Under 1 mg/L is rare.">
      <Legend items={[...yearLeg, { name: "Normal (middle half)", color: "var(--band-fill)", kind: "band" }, { name: "Normal median", color: "var(--muted)", kind: "dash" }, { name: "Low years (worst 10%)", color: "var(--muted)", kind: "dot" }]} />
      <TimeChart x={SEASON_X} y={[0, 12]} xTicks={seasonTicks} unit=" mg/L" xFmt={(v) => doyLabel(Math.round(v))} nearX={6} aria="Surface oxygen through the year, selected years against the normal range"
        bands={[{ pts: surf.map((b) => ({ x: b.x, lo: b.p25, hi: b.p75 })), name: "Normal", fmt: (a, b) => `${f1(a)}–${f1(b)} mg/L` }]}
        refs={[{ y: 5, label: "5 mg/L", color: "var(--bad)" }]}
        lines={[{ color: "var(--muted)", dash: "5 4", width: 1.5, pts: surf.map((b) => ({ x: b.x, y: b.med })) }, { color: "var(--muted)", dash: "1 3", width: 1.5, pts: surf.map((b) => ({ x: b.x, y: b.p10 })) },
          ...yearLines(recs, sel, "surfO2", (v) => `${v.toFixed(2)} mg/L`)]} />
    </Card>
    <Card title="Oxygen floor through the year" sub="depth where oxygen drops under 5 mg/L"
      note="Fish holding below the floor are short on oxygen. Spring and late fall the floor is the bottom (~95 ft at the dam); through summer it rises as the deep water uses up its oxygen. It's shallower up the lake (about a third shallower 10 mi up).">
      <Legend items={[...yearLeg, { name: "Normal (middle half)", color: "var(--band-fill)", kind: "band" }, { name: "Normal median", color: "var(--muted)", kind: "dash" }]} />
      <TimeChart x={[91, 335]} y={[0, 95]} invertY xTicks={monthTicks(91, 335)} yTicks={[0, 20, 40, 60, 80]} yFmt={(v) => `${v} ft`} nearX={6} xFmt={(v) => doyLabel(Math.round(v))}
        aria="Oxygen floor depth through the year" bands={[{ pts: floor.map((b) => ({ x: b.x, lo: b.p25, hi: b.p75 })), name: "Normal", fmt: (a, b) => `${Math.round(a)}–${Math.round(b)} ft` }]}
        lines={[{ color: "var(--muted)", dash: "5 4", width: 1.5, pts: floor.map((b) => ({ x: b.x, y: b.med })) },
          ...yearLines(recs, sel, "floor", (v) => (v >= 89 ? "to the bottom" : v === 0 ? "at the surface" : `${Math.round(v)} ft`))]} />
    </Card>
    {grid.length > 0 && <Card title={`Oxygen by depth, ${sel[0]}`} sub={`${grid.length} Corps surveys at the dam`}
      note="Each column is one survey, top of the lake at the top. Stronger blue = more oxygen; red = under 5 mg/L. The line traces the oxygen floor. Tap a column for its readings.">
      <Legend items={[{ name: "Lots of oxygen", color: "var(--s1)", kind: "band" }, { name: "Under 5 mg/L", color: "var(--heat-low)", kind: "band" }, { name: "Oxygen floor", color: "var(--text)" }]} />
      <HeatChart cols={grid} x={[91, 349]} xTicks={seasonTicks} lo={5} hi={12} low={5} color="var(--s1)" fmt={(v) => v.toFixed(1)} floorLine aria={`Oxygen by depth through ${sel[0]}`} />
    </Card>}
    <Card title="Fall low, year by year" sub="lowest surface oxygen Sep–Dec"
      note="One dot per year, from the Corps surveys. The Corps surveys every 2–4 weeks, so a short dip between surveys can be missed — a year's true low may be lower than shown.">
      <TimeChart x={yX} y={[0, 10]} xTicks={yTicks} unit=" mg/L" nearX={0.6} xFmt={(v) => String(Math.round(v))} height={170} aria="Lowest fall surface oxygen by year"
        refs={[{ y: 5, label: "5 mg/L", color: "var(--bad)" }]}
        lines={[{ name: "Fall low", color: "var(--s1)", width: 1, dots: 3.5, pts: low.map((y) => ({ x: y.year, y: y.fallLow.v, label: `${y.year} — ${longDate(y.fallLow.d)}` })), fmt: (v) => `${v.toFixed(2)} mg/L` }]} />
    </Card>
    <Card title="Turnover date, year by year" sub="first survey with surface oxygen under 5"
      note="Years without a dot never showed surface oxygen under 5 mg/L in the surveys (or weren't surveyed that fall). The real start can be up to a couple of weeks earlier than the survey that caught it.">
      <TimeChart x={yX} y={[244, 349]} invertY xTicks={yTicks} yTicks={[244, 258, 274, 288, 305, 319, 335]} yFmt={(v) => doyLabel(v)} nearX={0.6} xFmt={(v) => String(Math.round(v))} height={190} aria="Fall turnover date by year"
        lines={[{ name: "Turnover", color: "var(--s2)", width: 1, dots: 3.5, pts: turn.map((y) => ({ x: y.year, y: y.turnover.doy, label: `${y.year} — ${longDate(y.turnover.d)}` })), fmt: (v) => doyLabel(Math.round(v)) }]} />
    </Card>
  </>;
}

// ---------- Temperature ----------
function TempTab({ recs, sel, daily, thisYear }) {
  const surf = useMemo(() => doyBands(normalValues(recs, "surfF", thisYear), { from: 91, to: 349 }), [recs, thisYear]);
  const dT = useMemo(() => doyBands(normalValues(recs, "dT", thisYear), { from: 91, to: 349 }), [recs, thisYear]);
  const grid = useMemo(() => (sel[0] ? depthGrid(recs, sel[0], "t") : []), [recs, sel]);
  const yearLeg = sel.map((y, i) => ({ name: String(y), color: COLORS[i] }));
  return <>
    <Card title="Surface water temp through the year" sub="at the dam, °F (Corps surveys)">
      <Legend items={[...yearLeg, { name: "Normal (middle half)", color: "var(--band-fill)", kind: "band" }, { name: "Normal median", color: "var(--muted)", kind: "dash" }]} />
      <TimeChart x={SEASON_X} y={[35, 95]} xTicks={seasonTicks} unit="°F" nearX={6} xFmt={(v) => doyLabel(Math.round(v))} aria="Surface water temperature through the year"
        bands={[{ pts: surf.map((b) => ({ x: b.x, lo: b.p25, hi: b.p75 })), name: "Normal", fmt: (a, b) => `${f1(a)}–${f1(b)}°F` }]}
        lines={[{ color: "var(--muted)", dash: "5 4", width: 1.5, pts: surf.map((b) => ({ x: b.x, y: b.med })) }, ...yearLines(recs, sel, "surfF", (v) => `${f1(v)}°F`)]} />
    </Card>
    {grid.length > 0 && <Card title={`Temperature by depth, ${sel[0]}`} sub="at the dam"
      note="Stronger orange = warmer. Through summer a warm layer sits on cold deep water (the thermocline is where the color changes fast); in fall it mixes and every depth turns the same color. Tap a column for its readings.">
      <Legend items={[{ name: "Cold", color: "color-mix(in srgb, var(--s2) 18%, transparent)", kind: "band" }, { name: "Warm", color: "var(--s2)", kind: "band" }]} />
      <HeatChart cols={grid} x={[91, 349]} xTicks={seasonTicks} lo={48} hi={88} color="var(--s2)" fmt={(v) => `${Math.round(v)}°`} aria={`Temperature by depth through ${sel[0]}`} />
    </Card>}
    <Card title="How layered the lake is" sub="surface minus bottom, °F"
      note="Big number = strongly layered (warm on top, cold below, low oxygen deep). Near zero = mixed top to bottom (turnover, winter). The app treats under 3.6°F as mixed.">
      <Legend items={[...yearLeg, { name: "Normal (middle half)", color: "var(--band-fill)", kind: "band" }]} />
      <TimeChart x={SEASON_X} y={[-2, 40]} xTicks={seasonTicks} unit="°F" nearX={6} xFmt={(v) => doyLabel(Math.round(v))} aria="Surface minus bottom temperature through the year"
        bands={[{ pts: dT.map((b) => ({ x: b.x, lo: b.p25, hi: b.p75 })), name: "Normal", fmt: (a, b) => `${f1(a)}–${f1(b)}°F` }]}
        refs={[{ y: 3.6, label: "mixed below 3.6", color: "var(--muted)" }]}
        lines={[{ color: "var(--muted)", dash: "5 4", width: 1.5, pts: dT.map((b) => ({ x: b.x, y: b.med })) }, ...yearLines(recs, sel, "dT", (v) => `${f1(v)}°F`)]} />
    </Card>
    {daily.length > 0 && <p className="note-bar">The daily water temp the dam reports (released water) is under Level &amp; flow.</p>}
  </>;
}

// ---------- Clarity ----------
const binDoy = (b) => doy(`2026-${b.slice(0, 2)}-${b[2] === "a" ? "08" : "23"}`);
function ClarityTab({ secchi, station, setStation }) {
  const show = ["NRR20001", "NRR20022", "NRR20005"];
  const lines = show.map((id, i) => { const st = STATIONS.stations.find((s) => s.id === id);
    return { name: STN[id], color: COLORS[i], dots: 2.5, fmt: (v) => `${f1(v)} ft`, pts: Object.entries(st?.half || {}).filter(([, e]) => e.secchi_ft != null).map(([b, e]) => ({ x: binDoy(b), y: e.secchi_ft })).sort((a, b) => a.x - b.x) }; });
  const yearly = useMemo(() => secchiByYear(secchi?.stations?.[station]), [secchi, station]);
  const readings = secchi?.stations?.[station] || [], latest = readings[readings.length - 1];
  const yx = yearly.length ? [yearly[0].year - 1, yearly[yearly.length - 1].year + 1] : [1966, 2027];
  return <>
    <Card title="Typical visibility through the year" sub="Secchi depth, ft (all years)"
      note="How deep a white disk stays visible. The lower lake by the dam is clearest; the river arm up the lake is muddier, worst after spring rains. No winter readings (Dec–Feb).">
      <Legend items={lines.map((l) => ({ name: l.name, color: l.color }))} />
      <TimeChart x={[60, 335]} y={[0, 8]} xTicks={monthTicks(60, 335)} unit=" ft" nearX={8} xFmt={(v) => doyLabel(Math.round(v))} aria="Typical Secchi visibility through the year at three stations" lines={lines} />
    </Card>
    <Card title="Summer visibility, year by year" sub={latest ? `latest ${f1(latest[1])} ft on ${longDate(latest[0])}` : null}
      note="Median Secchi depth June–September each year (years with at least 2 readings). Is the lake getting clearer or muddier over time?">
      <div className="chips">{Object.keys(STN).map((id) => <button key={id} className={`chip ${station === id ? "on" : ""}`} onClick={() => setStation(id)}>{STN[id]}</button>)}</div>
      {yearly.length ? <TimeChart x={yx} y={[0, Math.max(6, ...yearly.map((y) => y.v + 0.5))]} xTicks={autoTicks(yx[0] + 1, yx[1] - 1, 5).map((v) => ({ v, label: String(v) }))} unit=" ft" nearX={0.6}
        xFmt={(v) => String(Math.round(v))} height={180} aria="Summer Secchi visibility by year"
        lines={[{ name: "Summer median", color: "var(--s1)", width: 1, dots: 3.5, pts: yearly.map((y) => ({ x: y.year, y: y.v, label: `${y.year} (${y.n} readings)` })), fmt: (v) => `${f1(v)} ft` }]} />
        : <p className="empty">Not enough summer readings at this station.</p>}
    </Card>
  </>;
}

// ---------- Raw data ----------
function RawTab({ f, setF, recs, daily, data }) {
  const ys = [...new Set(recs.map((p) => p.year))].sort((a, b) => b - a);
  const year = ys.includes(f.rawYear) ? f.rawYear : ys[0];
  const inYear = recs.filter((p) => p.year === year);
  const prof = inYear.find((p) => p.d === f.rawDate) || inYear[inYear.length - 1];
  const recent = daily.slice(-30).reverse();
  const [busy, setBusy] = useState(false);
  const download = async () => {
    setBusy(true);
    try {
      const { default: writeExcelFile } = await import("write-excel-file/browser");
      const name = "Nolin Lake - Army Corps data.xlsx";
      const blob = await writeExcelFile(excelSheets(recs, data.secchi, daily)).toBlob();
      const file = new File([blob], name, { type: blob.type || "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
      if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: name }); return; } catch (e) { if (e?.name === "AbortError") return; } }
      const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 30e3);
    } finally { setBusy(false); }
  };
  return <>
    <Card title="Dam survey readings" sub={prof ? `${longDate(prof.d)}${prof.logged ? " · from the Corps page" : ""}` : null}>
      <div className="ld-years">{ys.map((y) => <button key={y} className={`chip ${y === year ? "on" : ""}`} onClick={() => setF({ rawYear: y, rawDate: null })}>{y}</button>)}</div>
      <div className="chips">{inYear.map((p) => <button key={p.d} className={`chip ${p === prof ? "on" : ""}`} onClick={() => setF({ rawYear: year, rawDate: p.d })}>{doyLabel(p.doy)}</button>)}</div>
      {prof && <table className="ld-table"><thead><tr><th>Depth</th><th>Water °F</th><th>Oxygen mg/L</th></tr></thead>
        <tbody>{prof.z.map((z, i) => <tr key={i} className={prof.o[i] != null && prof.o[i] < 5 ? "low" : ""}><td>{z} ft</td><td className="num">{f1(prof.t[i])}</td><td className="num">{prof.o[i] == null ? "–" : prof.o[i].toFixed(2)}</td></tr>)}</tbody></table>}
      {prof && <p className="muted small ld-note">Shaded rows = under 5 mg/L. {prof.neverLow ? "Oxygen was fine all the way to the bottom." : prof.floor === 0 ? "Under 5 mg/L right from the surface." : `Oxygen floor ≈ ${Math.round(prof.floor)} ft.`}</p>}
    </Card>
    <Card title="Daily Corps numbers" sub="last 30 days">
      <div className="ld-scroll"><table className="ld-table"><thead><tr><th>Date</th><th>Level ft</th><th>Inflow</th><th>Release</th><th>°F</th><th>Rain</th></tr></thead>
        <tbody>{recent.map((r) => <tr key={r.date}><td>{doyLabel(doy(r.date))}</td><td className="num">{r.level_ft == null ? "–" : r.level_ft.toFixed(2)}</td><td className="num">{f0(r.inflow_cfs)}</td>
          <td className="num">{f0(r.release_cfs)}</td><td className="num">{f1(r.water_temp_f)}</td><td className="num">{r.rain_in == null ? "–" : r.rain_in.toFixed(2)}</td></tr>)}</tbody></table></div>
      <p className="muted small ld-note">Inflow and release in cubic feet per second; °F = released water at the dam.</p>
    </Card>
    <Card title="Download everything" note={`${daily.length.toLocaleString()} days of Corps numbers, ${recs.length.toLocaleString()} dam surveys and ${Object.values(data.secchi.stations).reduce((s, x) => s + x.length, 0)} Secchi readings, one sheet each.`}>
      <button className="btn" disabled={busy} onClick={download}>{busy ? "Building the file…" : "⤓ Excel file of all the raw data"}</button>
    </Card>
  </>;
}

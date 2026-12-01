// Reports → Clarity & color (John 12-01): catch rate by water visibility, and which lure colors worked at each.
// Engine: lib/claritycolor.js.
import { useMemo } from "react";
import { clarityColor, VIS_BANDS } from "./lib/claritycolor.js";
import { typicalClarity } from "./lib/corpsclim.js";
import { windowFor } from "./lib/reportspec.js";
import { lakeToday } from "./lib/weather.js";

const fmt = (c) => (c.rate != null && c.hours >= 1 ? c.rate.toFixed(1) : "–");

export default function ClarityReport({ trips, spots, f, me, setScreen }) {
  const win = windowFor({}, f.period), owner = f.who === "me" ? me.email : null;
  const r = useMemo(() => (spots ? clarityColor(trips, spots, { from: win.from, to: win.to, owner }) : null), [trips, spots, win.from, win.to, owner]);
  const today = lakeToday(), typ = useMemo(() => typicalClarity(today, 6.5), [today]);
  if (!r) return <section className="card"><div className="card-b"><p className="muted">Loading…</p></div></section>;
  const bands = VIS_BANDS.map(([, , l]) => l), max = Math.max(0, ...r.byBand.map((b) => b.rate || 0));
  const nowBand = typ.secchi_ft != null ? r.bandOf(typ.secchi_ft) : null, best = nowBand ? r.bestIn(nowBand) : null;
  return <section className="card">
    <div className="card-h"><span className="t">Clarity &amp; color</span><span className="muted small">{r.rows} lure stints</span></div>
    <div className="card-b setup" style={{ paddingTop: 10 }}>
      {f.period !== "all" && <p className="note-bar">Showing {f.period === "year" ? "this year" : `the last ${f.period} days`}. <button className="link" onClick={() => setScreen({ period: "all" })}>Show all our history ›</button></p>}
      {!r.rows ? <p className="empty">No finished lure stints with a visibility in this period.</p> : <>
        {best && <p style={{ margin: 0 }}><b>Water like today's (~{typ.secchi_ft} ft{typ.nearest ? `, Corps ${typ.nearest}` : ""}): best colors so far = {best.family.toLowerCase()}, {best.rate.toFixed(1)} fish/hr</b><span className="muted small"> ({best.hours.toFixed(0)} h in {nowBand} visibility)</span></p>}
        <div className="lr-h">Catch rate by visibility</div>
        <div className="rp-bars">{r.byBand.map((b) => (
          <div key={b.key} className={`rp-bar ${b.outings && b.outings < 4 ? "thin" : ""}`}>
            <span className="rp-lbl">{b.label}</span>
            <span className="rp-track"><span style={{ width: `${max > 0 && b.rate ? Math.max(2, (b.rate / max) * 100) : 0}%` }} /></span>
            <span className="rp-val"><b className="num">{b.rate != null ? `${b.rate.toFixed(2)}/hr` : "–"}</b><span className="muted small block">{b.outings} outing{b.outings === 1 ? "" : "s"} · {b.hours.toFixed(0)} h</span></span>
          </div>))}</div>
        <div className="lr-h">Color families by visibility (fish/hr)</div>
        <div className="scroll"><table className="tbl"><thead><tr><th>Colors</th>{bands.map((b) => <th key={b}>{b}</th>)}</tr></thead>
          <tbody>{r.families.map((fm) => <tr key={fm.family}><td>{fm.family}</td>{bands.map((b) => { const c = fm.cells[b], top = r.bestIn(b)?.family === fm.family;
            return <td key={b} className="num" style={top ? { fontWeight: 700 } : c.hours < 3 ? { opacity: 0.5 } : null} title={`${c.fish} fish in ${c.hours.toFixed(1)} h`}>{top ? `★ ${fmt(c)}` : fmt(c)}</td>; })}</tr>)}</tbody></table></div>
        <p className="muted small" style={{ margin: 0 }}>★ = best family in that visibility (3+ hours). Faded = under 3 hours there. A color can count in two families (sexy shad = shad and chartreuse).</p>
        <div className="lr-h">Top colors at each visibility</div>
        {bands.map((b) => r.topColors[b].length > 0 && <p key={b} style={{ margin: "4px 0" }}><b>{b}:</b> <span className="muted">{r.topColors[b].map((c) => `${c.color} ${c.rate.toFixed(1)}/hr (${c.hours.toFixed(0)} h)`).join(" · ")}</span></p>)}
        <p className="muted small" style={{ margin: 0 }}>Visibility = the Secchi depth logged on the trip; where none was logged (or it was the form's untouched default) the Army Corps' typical reading for that spot and date ({r.guessed} stints). {r.ambiguous > 0 ? `${r.ambiguous} older stints say exactly 2.5 ft, the old form's default — some may be real readings, some not. ` : ""}Color = the color logged, else the color part of the lure's name. Clearer water came mostly in late summer and early fall, so season is mixed into these numbers — one season so far.</p>
      </>}
    </div>
  </section>;
}

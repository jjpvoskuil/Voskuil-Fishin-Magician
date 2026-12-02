// Small SVG charts for More → Lake Data: a time chart (lines, a typical-range band, reference lines, tap/drag for
// values) and a depth × date heat chart. Colors come from the theme tokens (--s1… in styles.css).
import { useMemo, useRef, useState } from "react";

const W = 360, L = 38, R = 10, T = 10;
const niceStep = (span, n = 5) => { const raw = span / n, p = 10 ** Math.floor(Math.log10(raw)), f = raw / p; return (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * p; };
export const autoTicks = (lo, hi, n = 5) => { const s = niceStep(hi - lo, n), out = []; for (let v = Math.ceil(lo / s) * s; v <= hi + 1e-9; v += s) out.push(Math.round(v * 1e6) / 1e6); return out; };
const logTicks = (lo, hi) => [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000].filter((v) => v >= lo && v <= hi);

/** Legend row: [{name, color, kind: "line" | "dash" | "band" | "dot" | "ref"}]. */
export function Legend({ items }) {
  return <div className="ld-legend">{items.filter(Boolean).map((it) => (
    <span key={it.name}><i className={`ld-sw ${it.kind || "line"}`} style={{ "--c": it.color }} />{it.name}</span>))}</div>;
}

/**
 * x/y: [min, max]. lines: [{name, color, pts:[{x, y, label?}], dash?, dots?, width?, fmt?}] (break a line with y:null).
 * bands: [{pts:[{x, lo, hi}], color?, opacity?}]. refs: [{y, label, color?}]. xTicks: [{v, label}]. invertY: depth axes.
 */
export function TimeChart({ x, y, lines = [], bands = [], refs = [], xTicks = [], yTicks, yFmt = (v) => v, yLog = false, invertY = false,
  height = 210, xFmt = (v) => v, aria, unit = "", nearX }) {
  const H = height, B = 22, [hover, setHover] = useState(null), ref = useRef(null);
  const ly = (v) => (yLog ? Math.log10(Math.max(v, 1e-9)) : v);
  const [y0, y1] = [ly(y[0]), ly(y[1])];
  const X = (v) => L + ((v - x[0]) / (x[1] - x[0])) * (W - L - R);
  const Y = (v) => { const f = (ly(v) - y0) / (y1 - y0); return invertY ? T + f * (H - T - B) : H - B - f * (H - T - B); };
  const ticks = yTicks || (yLog ? logTicks(y[0], y[1]) : autoTicks(y[0], y[1]));
  const clampY = (v) => Math.max(Math.min(v, Math.max(y[0], y[1])), Math.min(y[0], y[1]));
  const path = (pts, key = "y") => {
    let d = "", pen = false;
    for (const p of pts) { if (p[key] == null || p.x < x[0] || p.x > x[1]) { pen = false; continue; } d += `${pen ? "L" : "M"}${X(p.x).toFixed(1)},${Y(clampY(p[key])).toFixed(1)}`; pen = true; }
    return d;
  };
  const area = (pts) => {
    const q = pts.filter((p) => p.lo != null && p.hi != null && p.x >= x[0] && p.x <= x[1]);
    if (q.length < 2) return "";
    return `M${q.map((p) => `${X(p.x).toFixed(1)},${Y(clampY(p.hi)).toFixed(1)}`).join("L")}L${[...q].reverse().map((p) => `${X(p.x).toFixed(1)},${Y(clampY(p.lo)).toFixed(1)}`).join("L")}Z`;
  };
  const tol = nearX ?? (x[1] - x[0]) / 25;
  const pick = (e) => {
    const svg = ref.current; if (!svg) return;
    const b = svg.getBoundingClientRect(), px = ((e.clientX - b.left) / b.width) * W;
    const xv = x[0] + ((px - L) / (W - L - R)) * (x[1] - x[0]);
    const hits = [];
    for (const ln of lines) {
      if (!ln.name) continue;
      let best = null; for (const p of ln.pts) { if (p.y == null) continue; const dx = Math.abs(p.x - xv); if (dx <= tol && (!best || dx < best.dx)) best = { ...p, dx }; }
      if (best) hits.push({ ln, p: best });
    }
    const band = bands.find((bd) => bd.name);
    let bp = null; if (band) for (const p of band.pts) { const dx = Math.abs(p.x - xv); if (dx <= tol && (!bp || dx < bp.dx)) bp = { ...p, dx }; }
    setHover(hits.length || bp ? { xv: hits[0]?.p.x ?? bp.x, hits, band: bp && { ...bp, name: band.name, fmt: band.fmt }, left: Math.min(Math.max((X(hits[0]?.p.x ?? bp.x) / W) * 100, 18), 82) } : null);
  };
  return <div className="ld-chart">
    <svg ref={ref} viewBox={`0 0 ${W} ${H}`} className="ld-svg" role="img" aria-label={aria}
      onPointerDown={pick} onPointerMove={(e) => (e.buttons || e.pointerType === "mouse") && pick(e)} onPointerLeave={() => setHover(null)}>
      {ticks.map((v) => <g key={v}><line x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} className="ld-grid" /><text x={L - 5} y={Y(v) + 3.5} className="ld-tk" textAnchor="end">{yFmt(v)}</text></g>)}
      {xTicks.map((t) => (t.v >= x[0] && t.v <= x[1]) && <text key={t.v} x={X(t.v)} y={H - 6} className="ld-tk" textAnchor="middle">{t.label}</text>)}
      {bands.map((bd, i) => <path key={i} d={area(bd.pts)} fill={bd.color || "var(--band-fill)"} opacity={bd.opacity ?? 1} />)}
      {refs.map((rf) => <g key={rf.label}><line x1={L} x2={W - R} y1={Y(rf.y)} y2={Y(rf.y)} className="ld-ref" style={{ stroke: rf.color }} />
        <text x={W - R - 2} y={Y(rf.y) - 3} className="ld-tk ld-reft" textAnchor="end" style={{ fill: rf.color }}>{rf.label}</text></g>)}
      {lines.map((ln, i) => <g key={i}>
        <path d={path(ln.pts)} fill="none" stroke={ln.color} strokeWidth={ln.width ?? 2} strokeDasharray={ln.dash} strokeLinejoin="round" strokeLinecap="round" />
        {ln.dots && ln.pts.map((p, j) => p.y != null && p.x >= x[0] && p.x <= x[1] && <circle key={j} cx={X(p.x)} cy={Y(clampY(p.y))} r={ln.dots} fill={ln.color} className="ld-dot" />)}
      </g>)}
      {hover && <line x1={X(hover.xv)} x2={X(hover.xv)} y1={T} y2={H - B} className="ld-guide" />}
      {hover?.hits.map((h, i) => <circle key={i} cx={X(h.p.x)} cy={Y(clampY(h.p.y))} r="4.5" fill={h.ln.color} className="ld-dot" />)}
    </svg>
    {hover && <div className="ld-tip" style={{ left: `${hover.left}%` }}>
      <b>{hover.hits[0]?.p.label || xFmt(hover.xv)}</b>
      {hover.hits.map((h, i) => <span key={i}><i style={{ background: h.ln.color }} />{h.ln.name}: {(h.ln.fmt || ((v) => `${v}${unit}`))(h.p.y)}{h.p.label && hover.hits[0]?.p.label !== h.p.label ? ` (${h.p.label})` : ""}</span>)}
      {hover.band && <span className="muted"><i className="band" />{hover.band.name}: {(hover.band.fmt || ((a, b) => `${a}–${b}${unit}`))(hover.band.lo, hover.band.hi, hover.band)}</span>}
    </div>}
  </div>;
}

/**
 * Depth × date heat chart for one year. cols = depthGrid() rows; color = the theme hue with strength by value.
 * lo/hi = value range; floorLine draws the 5 mg/L line through the columns.
 */
export function HeatChart({ cols, x = [91, 335], maxZ = 90, lo, hi, color, fmt, unit, floorLine = false, xTicks = [], aria, low = null }) {
  const H = 230, B = 22, [hover, setHover] = useState(null);
  const X = (v) => L + ((v - x[0]) / (x[1] - x[0])) * (W - L - R), Y = (z) => T + (z / maxZ) * (H - T - B);
  const cells = useMemo(() => cols.map((c, i) => {
    const prev = cols[i - 1], next = cols[i + 1];
    const a = Math.max(x[0], prev ? (prev.doy + c.doy) / 2 : c.doy - 7), b = Math.min(x[1], next ? (c.doy + next.doy) / 2 : c.doy + 7);
    return { ...c, a: Math.max(a, c.doy - 10), b: Math.min(b, c.doy + 10) };
  }), [cols, x]);
  const op = (v) => 0.1 + 0.9 * Math.max(0, Math.min(1, (v - lo) / (hi - lo)));
  const floor = floorLine ? cells.filter((c) => c.floor != null).map((c) => `${X(c.doy).toFixed(1)},${Y(Math.min(c.neverLow ? maxZ : c.floor, maxZ)).toFixed(1)}`) : [];
  return <div className="ld-chart">
    <svg viewBox={`0 0 ${W} ${H}`} className="ld-svg" role="img" aria-label={aria} onPointerLeave={() => setHover(null)}>
      {[0, 15, 30, 45, 60, 75, 90].filter((z) => z <= maxZ).map((z) => <text key={z} x={L - 5} y={Y(z) + 3.5} className="ld-tk" textAnchor="end">{z} ft</text>)}
      {xTicks.map((t) => (t.v >= x[0] && t.v <= x[1]) && <text key={t.v} x={X(t.v)} y={H - 6} className="ld-tk" textAnchor="middle">{t.label}</text>)}
      {cells.map((c) => <g key={c.d} onPointerDown={() => setHover(c)} onPointerEnter={() => setHover(c)}>
        {c.cells.map((k) => <rect key={k.z} x={X(c.a) + 0.5} y={Y(Math.max(0, k.z - 2.5))} width={Math.max(1, X(c.b) - X(c.a) - 1)} height={Y(Math.min(maxZ, k.z + 2.5)) - Y(Math.max(0, k.z - 2.5)) + 0.3}
          fill={low != null && k.v < low ? "var(--heat-low)" : color} fillOpacity={low != null && k.v < low ? 0.85 : op(k.v)} />)}
        <rect x={X(c.a)} y={T} width={Math.max(1, X(c.b) - X(c.a))} height={H - T - B} fill="transparent" />
      </g>)}
      {floor.length > 1 && <path d={`M${floor.join("L")}`} fill="none" className="ld-floor" />}
      {hover && <rect x={X(hover.a) + 0.5} y={T} width={Math.max(1, X(hover.b) - X(hover.a) - 1)} height={H - T - B} className="ld-sel" />}
    </svg>
    {hover && <div className="ld-tip ld-tip-heat"><b>{new Date(`${hover.d}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</b>
      <span className="ld-depths">{hover.cells.filter((k) => k.z % 10 === 0).map((k) => <span key={k.z}>{k.z} ft <b>{fmt(k.v)}</b></span>)}</span>
      {floorLine && <span className="muted">{hover.neverLow ? "Oxygen fine to the bottom" : hover.floor === 0 ? "Under 5 mg/L right from the surface" : `Under 5 mg/L below ${Math.round(hover.floor)} ft`}</span>}
    </div>}
  </div>;
}

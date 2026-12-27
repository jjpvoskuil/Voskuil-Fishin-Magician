// Spot Session building blocks: conditions summary/form, tackle-box lure picker with the trailer question,
// and the log-a-fish panel. Every value you touch is tagged "you" in conditions.field_sources.
import { useEffect, useMemo, useState } from "react";
import Icon from "./Icon.jsx";
import { NumberBox } from "./LakeSetup.jsx";
import { Sheet } from "./ui.jsx";
import { PhotoField } from "./FishPhotos.jsx";
import { FORAGE_OPTIONS } from "./lib/lures.js";
import { LIGHT_CONDITIONS, LIGHT_CONDITION_INFO, PRECIPITATION_OPTIONS, STAIN_COLOR_OPTIONS, WIND_BANDS, WIND_BAND_LABELS, WIND_DIRECTIONS,
  visibilityBand, waterTempBand } from "./lib/onwater.js";
import { FISH_ACTIVITY_OPTIONS, FISH_SPECIES_OPTIONS, FORAGE_ACTIVITY_OPTIONS, HIT_TYPE_OPTIONS, LENGTH_OPTIONS, RETRIEVE_SPEED_OPTIONS,
  RETRIEVE_STYLE_OPTIONS, WEIGHT_LB_OPTIONS, WEIGHT_OZ_OPTIONS, canTakeTrailer, itemLabel, lengthInForDropdown, weightLbForDropdown } from "./lib/session.js";
import { isTrailerEligible } from "./lib/lures.js";
import { RIGS, categoryName, defaultRigFor, rigIdOf, rigKey, styleOf } from "./lib/baits.js";
import { colorFamiliesIn, inColorFamily, inTypeFamily, typeFamiliesIn } from "./lib/lurefilter.js";
import * as S from "./lib/session.js";

const SHORT = { "Inactive / shut down": "Shut down", "Sluggish": "Sluggish", "Moderate": "Moderate", "Active": "Active", "Very active": "Very active",
  "None seen": "None", "Sparse / scattered": "Sparse", "Active / schooling": "Schooling", "Frenzied (busting bait)": "Busting" };
const SOURCE_LABEL = (s) => (s === "you" ? "" : s === "forecast" ? "forecast" : s === "estimate" ? "estimate" : s === "corps" ? "Army Corps typical" : s === "corps-live" ? "Army Corps today" : s?.startsWith("shared:") ? `from ${s.slice(7)}` : "default");

export function conditionsSummary(c) {
  return [`${c.water_temp_f}°F`, `${c.secchi_ft} ft ${c.stirred_up ? "muddy" : visibilityBand(c.secchi_ft).label === "Stained" ? (c.stain_color || "").replace(" stained", "").toLowerCase() : visibilityBand(c.secchi_ft).label.toLowerCase()}`,
    `${c.wind_band.toLowerCase()} ${c.wind_direction}`, c.light_condition.toLowerCase(), c.precipitation === "None" ? "no rain" : c.precipitation.toLowerCase(),
    `fish ${(SHORT[c.fish_activity] || c.fish_activity).toLowerCase()}`].join(" · ");
}

function Steps({ label, options, value, onChange }) {
  return (
    <div className="field">{label}
      <div className="steps" role="radiogroup" aria-label={label}>
        {options.map((o) => <button type="button" key={o} role="radio" aria-checked={value === o} className={value === o ? "on" : ""} onClick={() => onChange(o)}>{SHORT[o] || o}</button>)}
      </div>
    </div>
  );
}
const Select = ({ label, value, options, onChange, src }) => (
  <label className="field"><span>{label}{src && <span className="src"> · {src}</span>}</span>
    <select value={value} onChange={(e) => onChange(e.target.value)}>{options.map((o) => <option key={o}>{o}</option>)}</select>
  </label>
);

/** The full conditions form. cond = {values, sources}; onChange(field, value) marks the field as yours. */
export function ConditionsForm({ cond, onChange, electronics = true }) {
  const v = cond.values, src = (f) => SOURCE_LABEL(cond.sources[f]);
  const vis = visibilityBand(v.secchi_ft), band = waterTempBand(v.water_temp_f);
  return (
    <div className="setup">
      <div className="two">
        {electronics ? <NumberBox label={`Water temp (°F)${src("water_temp_f") ? ` · ${src("water_temp_f")}` : ""}`} value={v.water_temp_f} min={32} max={100} onChange={(x) => onChange("water_temp_f", x ?? 60)} />
          : <div className="field">Water temp<div className="static">{v.water_temp_f}°F <span className="muted small">estimated</span></div></div>}
        <NumberBox label={`Visibility (ft)${src("secchi_ft") ? ` · ${src("secchi_ft")}` : ""}`} value={v.secchi_ft} min={0} max={20} onChange={(x) => onChange("secchi_ft", x ?? 2.5)} />
      </div>
      <p className="muted small"><b>{band.label}</b> — {band.detail} <b>{vis.label}</b> — {vis.detail}</p>
      {vis.label === "Stained" && <div className="chips" role="radiogroup" aria-label="Stain color">
        {STAIN_COLOR_OPTIONS.map((o) => <button type="button" key={o} className={`chip ${v.stain_color === o ? "on" : ""}`} aria-pressed={v.stain_color === o} onClick={() => onChange("stain_color", o)}>{o}</button>)}
      </div>}
      <label className="check"><input type="checkbox" checked={v.stirred_up} onChange={(e) => onChange("stirred_up", e.target.checked)} /> Stirred up / muddy right now (recent wind or rain)</label>
      <div className="two">
        <Select label="Wind" value={v.wind_band} options={WIND_BAND_LABELS} onChange={(x) => onChange("wind_band", x)} src={src("wind_band")} />
        <Select label="Direction" value={v.wind_direction} options={WIND_DIRECTIONS} onChange={(x) => onChange("wind_direction", x)} src={src("wind_direction")} />
      </div>
      <p className="muted small">{WIND_BANDS.find((b) => b[2] === v.wind_band)?.[3]} {LIGHT_CONDITION_INFO[v.light_condition]?.range}</p>
      <div className="two">
        <Select label="Sky" value={v.light_condition} options={LIGHT_CONDITIONS} onChange={(x) => onChange("light_condition", x)} src={src("light_condition")} />
        <Select label="Rain" value={v.precipitation} options={PRECIPITATION_OPTIONS} onChange={(x) => onChange("precipitation", x)} src={src("precipitation")} />
      </div>
      <div className="field">Forage seen (optional)
        <div className="chips">{FORAGE_OPTIONS.map((f) => { const on = (v.forage_seen || []).includes(f); return (
          <button type="button" key={f} className={`chip ${on ? "on" : ""}`} aria-pressed={on} onClick={() => onChange("forage_seen", on ? v.forage_seen.filter((x) => x !== f) : [...(v.forage_seen || []), f])}>{f}</button>); })}</div>
      </div>
      <Steps label="Fish activity" options={FISH_ACTIVITY_OPTIONS} value={v.fish_activity} onChange={(x) => onChange("fish_activity", x)} />
      <Steps label="Forage activity" options={FORAGE_ACTIVITY_OPTIONS} value={v.forage_activity} onChange={(x) => onChange("forage_activity", x)} />
      {electronics ? <NumberBox label="Depth fish are showing on electronics (ft, optional)" value={v.fish_depth_ft} step={1} min={0} max={100} placeholder="—" onChange={(x) => onChange("fish_depth_ft", x)} />
        : <p className="muted small">Main boat & electronics are off (More) — water temp is the estimate and there's no fish-depth reading.</p>}
    </div>
  );
}

/** Own tackle-box photos (signed URLs) for a list of items, loaded while a sheet is open — as in the Tackle Box. */
function useLurePhotos(db, items, open) {
  const [urls, setUrls] = useState({});
  const thumbs = useMemo(() => (items || []).map((i) => i.thumb_path).filter(Boolean), [items]);
  useEffect(() => { if (open && thumbs.length && db?.photoUrls) db.photoUrls(thumbs).then(setUrls).catch(() => {}); }, [open, thumbs.join("|")]);
  return urls;
}
/** One tackle-box item as a tap-sized row: photo (own, else Cabela's, else icon), brand + name, type · qty. */
function LureRow({ it, urls, right, on, disabled, onClick }) {
  const img = urls[it.thumb_path] || it.image_url;
  return (
    <button className={`row lp-row ${on ? "on" : ""}`} disabled={disabled} aria-pressed={on ?? undefined} onClick={onClick}>
      {img ? <img className="lp-img" src={img} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <span className="lp-img ph"><Icon name="tackle" /></span>}
      <span className="grow"><b>{it.brand}</b> {it.description}<span className="muted small block">{categoryName(it.category) || (it.category ? it.category.replace(/_/g, " ") : "no type")} · qty {it.quantity || "?"}</span></span>
      {right}
    </button>
  );
}
const inStock = (i) => Number(i.quantity) > 0 || i.quantity === "" || i.quantity == null;
const byLabel = (a, b) => itemLabel(a).localeCompare(itemLabel(b));

/** Search the tackle box and pick lures (type + color filters, John 11-11); asks about a trailer for lures that take one. */
export function LurePicker({ open, onClose, inventory, onPick, already, db, trips, title = "Add from your tackle box", single = false }) {
  const [q, setQ] = useState("");
  const [type, setType] = useState(""), [color, setColor] = useState("");
  const [trailerFor, setTrailerFor] = useState(null);
  const [rigFor, setRigFor] = useState(null);
  const urls = useLurePhotos(db, inventory, open);
  const stock = useMemo(() => (inventory || []).filter(inStock), [inventory]);
  const types = useMemo(() => typeFamiliesIn(stock), [stock]);
  const colors = useMemo(() => colorFamiliesIn(stock.filter((i) => inTypeFamily(i, type))), [stock, type]);
  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return stock.filter((i) => inTypeFamily(i, type) && inColorFamily(i, color))
      .filter((i) => !t || `${i.brand} ${i.description} ${i.category} ${categoryName(i.category) || ""}`.toLowerCase().includes(t)).sort(byLabel);
  }, [stock, q, type, color]);
  const pick = (it) => { const stub = { label: itemLabel(it), category: it.category || null, item_id: it.item_id };
    const style = styleOf(it.category);   // soft plastic (#103): ask how it's rigged, like the trailer question for jigs
    if (style) setRigFor({ stub: { ...stub, bait_style: style }, style, rig: defaultRigFor(it, trips) });
    else if (canTakeTrailer(it)) setTrailerFor(stub); else onPick(stub); };
  const chips = (label, opts, val, set) => opts.length > 1 && <div className="lp-filter"><span className="muted small b">{label}</span>
    <div className="lp-chips">{["", ...opts].map((o) => <button key={o || "all"} className={`chip ${val === o ? "on" : ""}`} aria-pressed={val === o} onClick={() => set(o)}>{o || "All"}</button>)}</div></div>;
  return <>
    <Sheet open={open && !trailerFor && !rigFor} title={title} onClose={onClose}>
      <label className="field" style={{ paddingTop: 10 }}>Search<input type="text" value={q} placeholder="brand, name, color or type" onChange={(e) => setQ(e.target.value)} /></label>
      {chips("Type", types, type, (v) => { setType(v); if (v && color && !stock.some((i) => inTypeFamily(i, v) && inColorFamily(i, color))) setColor(""); })}
      {chips("Color", colors, color, setColor)}
      <div className="pick-list">
        {list.map((it) => { const added = already?.has(it.item_id); return (
          <LureRow key={it.item_id} it={it} urls={urls} disabled={added} onClick={() => pick(it)}
            right={<span className={added ? "muted small" : "pill"}>{added ? "added" : single ? "Use" : "+ Add"}</span>} />); })}
        {!list.length && <p className="muted" style={{ padding: "0 12px" }}>Nothing matches{type || color ? " — try All" : ""}.</p>}
        <button className="row" onClick={() => { const label = q.trim(); if (label) pick({ item_id: null, brand: "", description: label, category: null }); }} disabled={!q.trim()}>
          <span className="grow">Not in the tackle box? Add "{q.trim() || "…"}" as typed</span><Icon name="plus" size={18} /></button>
      </div>
      <button className="btn primary wide" style={{ marginTop: 10 }} onClick={onClose}>{single ? "Cancel" : "Done"}</button>
    </Sheet>
    <TrailerSheet db={db} stub={trailerFor} inventory={inventory} onClose={() => setTrailerFor(null)} onDone={(s) => { setTrailerFor(null); onPick(s); }} />
    <RigSheet ask={rigFor} verb={single ? "Use" : "Add"} onClose={() => setRigFor(null)} onDone={(s) => { setRigFor(null); onPick(s); }} />
  </>;
}

/** After picking a soft plastic (#103): how is it rigged? Preselects how it was rigged last time (else the style's
 *  usual rig). The rig becomes the lure row's lure_category — what the picks and reports learn from. */
export function RigSheet({ ask, onClose, onDone, verb = "Add" }) {
  const [rig, setRig] = useState(null);
  useEffect(() => { setRig(ask?.rig || null); }, [ask]);
  if (!ask) return null;
  const done = () => onDone({ ...ask.stub, category: rigKey(rig || ask.rig, ask.style) });
  return (
    <Sheet open title="How is it rigged?" onClose={onClose}>
      <div className="setup">
        <p className="muted small" style={{ margin: 0 }}>{ask.stub.label}</p>
        <div className="chips rig-chips" role="radiogroup" aria-label="Rig">
          {RIGS.map((r) => <button type="button" key={r.id} className={`chip ${rig === r.id ? "on" : ""}`} aria-pressed={rig === r.id} onClick={() => setRig(r.id)}>{r.name}</button>)}
        </div>
        <button className="btn primary wide big" onClick={done}>{verb} — {RIGS.find((r) => r.id === rig)?.name || "rigged"}</button>
        <p className="muted small" style={{ margin: 0 }}>You can change the rig later on the lure's card.</p>
      </div>
    </Sheet>
  );
}

/** After picking a lure that takes one: tap a trailer from the tackle box (same rows as the lure list), type one, or none. */
export function TrailerSheet({ stub, inventory, onClose, onDone, db }) {
  const [use, setUse] = useState(false);
  const [pickId, setPickId] = useState("");
  const [typed, setTyped] = useState("");
  const [q, setQ] = useState("");
  const trailers = useMemo(() => (inventory || []).filter(isTrailerEligible).filter(inStock).sort(byLabel), [inventory]);
  const urls = useLurePhotos(db, trailers, !!stub && use);
  if (!stub) return null;
  const t = q.trim().toLowerCase();
  const shown = trailers.filter((it) => !t || `${it.brand} ${it.description}`.toLowerCase().includes(t));
  const finish = () => {
    let trailer = null;
    if (use) {
      const it = trailers.find((x) => x.item_id === pickId);
      trailer = it ? { item_id: it.item_id, label: itemLabel(it), category: it.category, color: it.description || "" } : typed.trim() ? { item_id: null, label: typed.trim(), category: null, color: null } : null;
    }
    setUse(false); setPickId(""); setTyped(""); setQ("");
    onDone({ ...stub, trailer });
  };
  return (
    <Sheet open title="Add a trailer?" onClose={onClose}>
      <div className="setup">
        <b>{stub.label}</b>
        <label className="check"><input type="checkbox" checked={use} onChange={(e) => setUse(e.target.checked)} /> Used a trailer with this lure</label>
        {use && <>
          {trailers.length > 6 && <label className="field">Search trailers<input type="text" value={q} placeholder="brand, name or color" onChange={(e) => setQ(e.target.value)} /></label>}
          {trailers.length > 0 && <div className="pick-list">
            {shown.map((it) => <LureRow key={it.item_id} it={it} urls={urls} on={pickId === it.item_id} onClick={() => setPickId(pickId === it.item_id ? "" : it.item_id)}
              right={<span className={pickId === it.item_id ? "pill" : "muted small"}>{pickId === it.item_id ? "✓ Using" : "Use"}</span>} />)}
            {!shown.length && <p className="muted" style={{ padding: "0 12px" }}>No trailer matches.</p>}
          </div>}
          {!pickId && <label className="field">{trailers.length ? "Or type a trailer" : "Trailer name"}<input type="text" value={typed} placeholder="e.g. Zoom Super Chunk - Green Pumpkin" onChange={(e) => setTyped(e.target.value)} /></label>}
        </>}
        <button className="btn primary wide" onClick={finish}>Add lure</button>
      </div>
    </Sheet>
  );
}

const LAST = "fm.lastFish";
/** Log a fish: species preselected (your last one), everything else optional; remembers retrieve. */
/** Dropdown values for a stored weight/length (edit mode). */
const lbOz = (w) => { if (!w) return ["", ""]; if (w >= 10.5) return ["10+", ""]; let lb = Math.floor(w), oz = Math.round((w - lb) * 16); if (oz === 16) { lb += 1; oz = 0; } return [String(lb), String(oz)]; };
const lenSel = (l) => (!l ? "" : l < 12 ? "<12" : l > 26 ? "26+" : String(Math.round(l)));

export function FishSheet({ lure, onClose, onSave, initial, db }) {
  return lure ? <FishForm key={initial ? JSON.stringify(initial) : "new"} lure={lure} onClose={onClose} onSave={onSave} initial={initial} db={db} /> : null;
}
function FishForm({ lure, onClose, onSave, initial, db }) {
  const last = (() => { try { return JSON.parse(localStorage.getItem(LAST)) || {}; } catch { return {}; } })();
  const known = initial && FISH_SPECIES_OPTIONS.includes(initial.species);
  const [species, setSpecies] = useState(initial ? (known ? initial.species : "Other (type in species)") : last.species || "Largemouth Bass");
  const [other, setOther] = useState(initial && !known ? initial.species || "" : "");
  const [w0, l0] = [lbOz(initial?.weight_lb), lenSel(initial?.length_in)];
  const [lb, setLb] = useState(w0[0]), [oz, setOz] = useState(w0[1]), [len, setLen] = useState(l0);
  const [hits, setHits] = useState(initial?.hit_types || []);
  const [style, setStyle] = useState(initial ? initial.retrieve_style || "" : last.style || ""), [speed, setSpeed] = useState(initial ? initial.retrieve_speed || "" : last.speed || "Medium");
  const [photos, setPhotos] = useState(initial?.photos || []), [uploading, setUploading] = useState(false);
  const save = () => {
    if (uploading) return;
    const weighed = lb !== "" || oz !== "";
    if (!initial) try { localStorage.setItem(LAST, JSON.stringify({ species, style, speed })); } catch { /* ignore */ }
    // in edit mode an untouched weight/length keeps its exact stored value (dropdowns are whole oz / whole inches)
    const weightLb = initial && lb === w0[0] && oz === w0[1] ? initial.weight_lb ?? null : weighed ? weightLbForDropdown(lb === "" ? 0 : lb, oz === "" ? 0 : oz) : null;
    const lengthIn = initial && len === l0 ? initial.length_in ?? null : len === "" ? null : lengthInForDropdown(len === "<12" || len === "26+" ? len : Number(len));
    onSave({ species, speciesOther: other, weightLb, lengthIn, hitTypes: hits, retrieveStyle: style || null, retrieveSpeed: speed || null, photos });
  };
  return (
    <Sheet open title={`${initial ? "Edit fish" : "Log a fish"} · ${lure.lure_used}`} onClose={onClose}>
      <div className="setup">
        <button className="btn primary wide big" disabled={uploading} onClick={save}>{uploading ? "Saving the photo…" : initial ? "Save changes" : "Save fish"}</button>
        <div className="field">Species
          <div className="chips">{FISH_SPECIES_OPTIONS.map((s) => <button type="button" key={s} className={`chip ${species === s ? "on" : ""}`} aria-pressed={species === s} onClick={() => setSpecies(s)}>{s.replace(" (type in species)", "…")}</button>)}</div>
        </div>
        {species === "Other (type in species)" && <label className="field">Species (type it in)<input type="text" value={other} onChange={(e) => setOther(e.target.value)} /></label>}
        <div className="three">
          <label className="field">Weight lb<select value={lb} onChange={(e) => setLb(e.target.value)}><option value="">—</option>{WEIGHT_LB_OPTIONS.map((o) => <option key={o} value={o}>{o} lb</option>)}</select></label>
          <label className="field">oz<select value={oz} onChange={(e) => setOz(e.target.value)}><option value="">—</option>{WEIGHT_OZ_OPTIONS.map((o) => <option key={o} value={o}>{o} oz</option>)}</select></label>
          <label className="field">Length<select value={len} onChange={(e) => setLen(e.target.value)}><option value="">—</option>{LENGTH_OPTIONS.map((o) => <option key={o} value={o}>{o === "<12" ? "Under 12 in" : o === "26+" ? "26+ in" : `${o} in`}</option>)}</select></label>
        </div>
        <div className="field">Type of hit (any that apply)
          <div className="chips">{HIT_TYPE_OPTIONS.map((h) => { const on = hits.includes(h); return <button type="button" key={h} className={`chip ${on ? "on" : ""}`} aria-pressed={on} onClick={() => setHits(on ? hits.filter((x) => x !== h) : [...hits, h])}>{h}</button>; })}</div>
        </div>
        <label className="field">Retrieve<select value={style} onChange={(e) => setStyle(e.target.value)}><option value="">—</option>{RETRIEVE_STYLE_OPTIONS.map((o) => <option key={o}>{o}</option>)}</select></label>
        <div className="field">Speed<div className="seg">{RETRIEVE_SPEED_OPTIONS.map((o) => <button type="button" key={o} className={speed === o ? "on" : ""} onClick={() => setSpeed(o)}>{o}</button>)}</div></div>
        {db?.uploadFishPhoto && <PhotoField db={db} photos={photos} onChange={setPhotos} onBusy={setUploading} />}
        <p className="muted small">Only the species is needed — weight, length, photo and the rest are optional.</p>
      </div>
    </Sheet>
  );
}

/** "Rigged as" picker for a soft plastic already in the session. `style` = the row's bait style (rows logged before
 *  #103 have none — their rig key implies one). onChange gets the new engine key. */
export function RigSelect({ category, style, onChange }) {
  if (!S.isSoftPlastic(category, style)) return null;
  const st = style || styleOf(category) || "sp_worm";
  return <label className="rig">Rigged as
    <select value={rigIdOf(category) || ""} onChange={(e) => onChange(rigKey(e.target.value, st))}>
      {!rigIdOf(category) && <option value="">— pick a rig —</option>}
      {RIGS.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
    </select></label>;
}

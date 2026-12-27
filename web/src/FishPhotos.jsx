// Fish photos (John 12-27): take or pick a photo when logging a fish (Session) or editing a session (Trip History).
// Shrunk on the phone (lib/photo.js: 1600 px + 400 px thumb), uploaded right away to the private bucket fm-lures under
// fish/ (db.uploadFishPhoto), and kept on the fish as photos: [{path, thumb}] (or on the lure row's conditions.photos
// for old count-only rows). Shown through short-lived private links (db.photoUrls).
import { useEffect, useRef, useState } from "react";
import { Sheet } from "./ui.jsx";
import { preparePhoto } from "./lib/photo.js";

export function usePhotoUrls(db, paths) {
  const key = (paths || []).filter(Boolean).join("|");
  const [urls, setUrls] = useState({});
  useEffect(() => {
    if (!key || !db?.photoUrls) return;
    let live = true;
    db.photoUrls(key.split("|")).then((u) => { if (live) setUrls((o) => ({ ...o, ...u })); }).catch(() => {});
    return () => { live = false; };
  }, [db, key]);
  return urls;
}

/** Edit a list of photos: thumbnails with ×, plus "Add a photo" (iPhone offers Take Photo or Photo Library). */
export function PhotoField({ db, photos = [], onChange, onBusy, label = "Photo" }) {
  const input = useRef(null);
  const [busy, setBusy] = useState(false), [err, setErr] = useState(null);
  const urls = usePhotoUrls(db, photos.map((p) => p.thumb));
  const add = async (file) => {
    if (!file) return;
    setBusy(true); onBusy?.(true); setErr(null);
    try { const ref = await db.uploadFishPhoto(await preparePhoto(file)); onChange([...photos, ref]); }
    catch (e) { setErr(`Couldn't save the photo (${e?.message || e}). Try again, or add it later from Trip History.`); }
    finally { setBusy(false); onBusy?.(false); if (input.current) input.current.value = ""; }
  };
  return <div className="field">{label}
    <div className="fish-photos">
      {photos.map((p, i) => <span key={p.path} className="fp-thumb">
        {urls[p.thumb] ? <img src={urls[p.thumb]} alt={`Fish photo ${i + 1}`} /> : <span className="fp-ph">📷</span>}
        <button type="button" aria-label="Remove this photo" onClick={() => onChange(photos.filter((_, j) => j !== i))}>×</button></span>)}
      <button type="button" className="btn" disabled={busy} onClick={() => input.current?.click()}>{busy ? "Saving photo…" : photos.length ? "📷 Add another" : "📷 Add a photo"}</button>
      <input ref={input} type="file" accept="image/*" hidden onChange={(e) => add(e.target.files?.[0])} />
    </div>
    {err && <span className="muted small" style={{ color: "var(--bad)" }}>{err}</span>}
  </div>;
}

/** Read-only thumbnails; tap one for the full-size photo. */
export function PhotoStrip({ db, photos = [] }) {
  const [open, setOpen] = useState(null);
  const urls = usePhotoUrls(db, [...photos.map((p) => p.thumb), ...(open ? [open.path] : [])]);
  if (!photos.length) return null;
  return <>
    <div className="fish-photos">{photos.map((p, i) => <button key={p.path} type="button" className="fp-thumb" aria-label={`Show fish photo ${i + 1}`} onClick={() => setOpen(p)}>
      {urls[p.thumb] ? <img src={urls[p.thumb]} alt="" /> : <span className="fp-ph">📷</span>}</button>)}</div>
    <Sheet open={!!open} title="Fish photo" onClose={() => setOpen(null)}>
      {open && <div className="fp-full">{urls[open.path] || urls[open.thumb] ? <img src={urls[open.path] || urls[open.thumb]} alt="Fish photo" /> : <p className="muted">Loading…</p>}</div>}
    </Sheet>
  </>;
}

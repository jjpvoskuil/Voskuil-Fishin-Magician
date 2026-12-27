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

/** Edit a list of photos: thumbnails with ×, plus "Add a photo" (iPhone offers Take Photo or Photo Library).
 *  No signal (John 12-27): says so right away when the phone is offline, gives up after UPLOAD_WAIT ms on a weak signal,
 *  keeps the shrunk photo for "Try again", and never blocks saving the fish. */
export const UPLOAD_WAIT = 25000;
const NO_SIGNAL = "No signal — the photo wasn't saved. You can save the fish now and add the photo later from Trip History, or try again when you have coverage.";
export function withTimeout(promise, ms) {
  let t;
  return Promise.race([promise, new Promise((_, rej) => { t = setTimeout(() => rej(new Error("timeout")), ms); })]).finally(() => clearTimeout(t));
}
export function PhotoField({ db, photos = [], onChange, onBusy, label = "Photo" }) {
  const input = useRef(null);
  const [busy, setBusy] = useState(false), [err, setErr] = useState(null), [held, setHeld] = useState(null);
  const urls = usePhotoUrls(db, photos.map((p) => p.thumb));
  const latest = useRef(photos); latest.current = photos;
  const upload = async (prepared) => {
    setBusy(true); onBusy?.(true); setErr(null);
    try {
      if (typeof navigator !== "undefined" && navigator.onLine === false) throw new Error("offline");
      const ref = await withTimeout(db.uploadFishPhoto(prepared), UPLOAD_WAIT);
      setHeld(null); onChange([...latest.current, ref]);
    } catch (e) {
      setHeld(prepared);
      const m = String(e?.message || e);
      setErr(/offline|timeout|fetch|network|load failed/i.test(m) ? NO_SIGNAL : `Couldn't save the photo (${m}). Try again, or add it later from Trip History.`);
    } finally { setBusy(false); onBusy?.(false); }
  };
  const add = async (file) => {
    if (input.current) input.current.value = "";
    if (!file) return;
    let prepared;
    try { prepared = await preparePhoto(file); } catch (e) { setErr(String(e?.message || e)); return; }
    upload(prepared);
  };
  return <div className="field">{label}
    <div className="fish-photos">
      {photos.map((p, i) => <span key={p.path} className="fp-thumb">
        {urls[p.thumb] ? <img src={urls[p.thumb]} alt={`Fish photo ${i + 1}`} /> : <span className="fp-ph">📷</span>}
        <button type="button" aria-label="Remove this photo" onClick={() => onChange(photos.filter((_, j) => j !== i))}>×</button></span>)}
      {held && !busy
        ? <><button type="button" className="btn" onClick={() => upload(held)}>↻ Try again</button>
          <button type="button" className="btn" onClick={() => { setHeld(null); setErr(null); }}>Skip photo</button></>
        : <button type="button" className="btn" disabled={busy} onClick={() => input.current?.click()}>{busy ? "Saving photo…" : photos.length ? "📷 Add another" : "📷 Add a photo"}</button>}
      <input ref={input} type="file" accept="image/*" hidden onChange={(e) => add(e.target.files?.[0])} />
    </div>
    {busy && <span className="muted small">Uploading — you can still save the fish; if you save before it finishes, add the photo later from Trip History.</span>}
    {err && <span className="small fp-err" role="alert">{err}</span>}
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

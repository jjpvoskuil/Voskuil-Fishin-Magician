"""Army Corps lake stations → web/src/lib/data/corps_stations.json (public USACE data) for the app's oxygen floor,
water temp at depth and typical clarity by spot and date (lib/corpsclim.js).
Input = the Corps "all data" workbook John gets from the Louisville District Water Quality Team (Nolin_COE_AllData.xlsx,
sheet "Regular Chem Data" + "Location Info").
    python3 -I web/tools/corps_stations.py Nolin_COE_AllData.xlsx
Per station (dam + up-lake profile stations) and half-month (profiles 1981 on; Secchi/turbidity all years): profiles, oxygen floor (shallowest depth
under 5 mg/L, interpolated; bottom when never) median/p25/p75, thermocline median (steepest drop, when top−bottom ≥2 °C
in >60% of profiles), surface °F, °F by depth (5-ft steps), Secchi ft, surface turbidity (FTU)."""
import json, math, sys
from pathlib import Path
import numpy as np
import pandas as pd

STATIONS = ["NRR20001", "NRR20002", "NRR20003", "NRR20022", "NRR20004", "NRR20005"]  # dam → 10 mi up
Y0 = 1981
src = sys.argv[1]
d = pd.read_excel(src, "Regular Chem Data", dtype={"Value": str})
L = pd.read_excel(src, "Location Info").set_index("LOC_ID")
d = d[d.Location.isin(STATIONS)].copy()  # clarity/turbidity: every year; profiles: Y0 on
d["v"] = pd.to_numeric(d.Value, errors="coerce")
d["z"] = pd.to_numeric(d.Depth_ft, errors="coerce")
d["date"] = pd.to_datetime(dict(year=d.Year, month=d.Month, day=d.Day), errors="coerce")
d = d.dropna(subset=["date", "v"])
dam = L.loc["NRR20001"]
miles = lambda s: round(math.hypot((L.loc[s].Latitude - dam.Latitude) * 69.0, (L.loc[s].Longitude - dam.Longitude) * 55.0), 1)
half = lambda dt: f"{dt.month:02d}{'a' if dt.day <= 15 else 'b'}"

def floor(z, v, th=5.0):
    for i in range(len(z)):
        if v[i] < th:
            return 0.0 if i == 0 else z[i - 1] + (v[i - 1] - th) / (v[i - 1] - v[i]) * (z[i] - z[i - 1])
    return float(z[-1])

prof = []
w = d[d.Parameter.isin(["Oxygen, Dissolved", "Temperature, Water"]) & (d.Year >= Y0)].dropna(subset=["z"])
w = w.pivot_table(index=["Location", "date", "z"], columns="Parameter", values="v", aggfunc="mean").reset_index()
for (loc, dt), g in w.groupby(["Location", "date"]):
    g = g.sort_values("z")
    do, t, z = g.get("Oxygen, Dissolved"), g.get("Temperature, Water"), g.z.values
    if do is None or do.notna().sum() < 4 or z.max() < 15: continue
    m = do.notna().values
    rec = {"loc": loc, "bin": half(dt), "floor": floor(z[m], do.values[m]), "bottom": float(z[m].max())}
    if t is not None and t.notna().sum() >= 4:
        tm = t.notna().values; zt, tt = z[tm], t.values[tm]
        rec["surf_f"] = tt[0] * 9 / 5 + 32
        rec["strat"] = bool(tt[0] - tt[-1] >= 2)
        gr = -np.diff(tt) / np.diff(zt)
        rec["tc"] = float((zt[gr.argmax()] + zt[gr.argmax() + 1]) / 2) if rec["strat"] and gr.max() >= 0.3 else None
        for zz, tv in zip(zt, tt):
            if zz % 5 == 0 and zz <= 60: rec[f"t{int(zz)}"] = tv * 9 / 5 + 32
    prof.append(rec)
P = pd.DataFrame(prof)
sec = d[d.Parameter == "Secchi Disk Depth"].assign(ft=lambda x: x.v / 12, bin=lambda x: x.date.map(half))
sec = sec[sec.ft > 0]
tur = d[(d.Parameter == "Turbidity") & (d.z <= 3)].assign(bin=lambda x: x.date.map(half))

BINS = [f"{m:02d}{h}" for m in range(1, 13) for h in "ab"]
r1 = lambda x: None if x is None or (isinstance(x, float) and math.isnan(x)) else round(float(x), 1)
out = {"source": "USACE Louisville District, Nolin River Lake profile stations (Nolin_COE_AllData.xlsx), 1981–" + str(int(d.Year.max())),
       "bins": BINS, "stations": []}
for s in STATIONS:
    ps, ss, ts = P[P["loc"] == s], sec[sec.Location == s], tur[tur.Location == s]
    st = {"id": s, "lat": float(L.loc[s].Latitude), "lon": float(L.loc[s].Longitude), "miles": miles(s), "years": [int(d[d.Location == s].Year.min()), int(d[d.Location == s].Year.max())],
          "profiles": int(len(ps)), "bottom_ft": r1(ps.bottom.median()) if len(ps) else None, "half": {}}
    for b in BINS:
        g, gs, gt = ps[ps.bin == b], ss[ss.bin == b], ts[ts.bin == b]
        e = {}
        if len(g) >= 3:
            e.update(n=int(len(g)), floor=r1(g.floor.median()), floor_lo=r1(g.floor.quantile(.25)), floor_hi=r1(g.floor.quantile(.75)), surf_f=r1(g.get("surf_f", pd.Series(dtype=float)).median()))
            if "strat" in g and g.strat.mean() > 0.6: e["tc"] = r1(g.tc.dropna().median()) if g.tc.notna().any() else None
            temps = {k[1:]: r1(g[k].median()) for k in sorted([c for c in g.columns if c.startswith("t") and c[1:].isdigit()], key=lambda c: int(c[1:])) if g[k].notna().sum() >= 3}
            if temps: e["temp_f"] = temps
        if len(gs) >= 2: e.update(secchi_ft=r1(gs.ft.median()), secchi_n=int(len(gs)))
        if len(gt) >= 2: e["turbidity"] = r1(gt.v.median())
        if e: st["half"][b] = e
    out["stations"].append(st)
p = Path(__file__).resolve().parents[1] / "src/lib/data/corps_stations.json"
p.write_text(json.dumps(out, separators=(",", ":")))
print(p, round(p.stat().st_size / 1024), "KB")
for st in out["stations"]:
    a = st["half"].get("08a", {})
    print(st["id"], st["miles"], "mi", st["profiles"], "profiles", "Aug1 floor", a.get("floor"), "secchi", a.get("secchi_ft"), "| Sep2 secchi", st["half"].get("09b", {}).get("secchi_ft"))

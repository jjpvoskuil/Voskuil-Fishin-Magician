"""Raw Army Corps history for More → Lake Data (public USACE data) → web/public/lakedata/*.json, loaded by the page
only when it opens (not part of the app bundle).
    python3 -I web/tools/lake_history.py Nolin_COE_AllData.xlsx [corps_daily.json]
- profiles.json: every dam-site (NRR20001) oxygen/temperature profile, 1966 on: date, depths (ft), °F, O₂ mg/L.
- secchi.json: every Secchi reading (ft) at the six profile stations (dam → 10.4 mi up).
- daily.json (only when corps_daily.json is given = deercast-data/backups/fishin-magician/corps_daily.json): the
  CWMS daily history 2018 on (level ft, inflow cfs, release cfs, released-water °F, rain in). The page adds the days
  since the snapshot live from the Corps API, so this only needs re-running now and then."""
import json, math, sys
from pathlib import Path
import pandas as pd

STATIONS = ["NRR20001", "NRR20002", "NRR20003", "NRR20022", "NRR20004", "NRR20005"]
src = sys.argv[1]
d = pd.read_pickle(src) if src.endswith(".pkl") else pd.read_excel(src, "Regular Chem Data", dtype={"Value": str})
d = d[d.Location.isin(STATIONS)].copy()
d["v"] = pd.to_numeric(d.Value, errors="coerce")
d["z"] = pd.to_numeric(d.Depth_ft, errors="coerce")
d["date"] = pd.to_datetime(dict(year=d.Year, month=d.Month, day=d.Day), errors="coerce").dt.strftime("%Y-%m-%d")
d = d.dropna(subset=["date", "v"])
out = Path(__file__).resolve().parents[1] / "public/lakedata"
out.mkdir(parents=True, exist_ok=True)
r = lambda x, n=1: None if x is None or (isinstance(x, float) and math.isnan(x)) else round(float(x), n)

w = d[(d.Location == "NRR20001") & d.Parameter.isin(["Oxygen, Dissolved", "Temperature, Water"])].dropna(subset=["z"])
w = w.pivot_table(index=["date", "z"], columns="Parameter", values="v", aggfunc="mean").reset_index()
profs = []
for dt, g in w.groupby("date"):
    g = g.sort_values("z")
    o, t = g.get("Oxygen, Dissolved"), g.get("Temperature, Water")
    if o is None or o.notna().sum() < 3: continue
    profs.append({"d": dt, "z": [r(z, 0) if z == int(z) else r(z) for z in g.z],
                  "t": [r(x * 9 / 5 + 32) for x in (t if t is not None else [None] * len(g))], "o": [r(x, 2) for x in o]})
P = out / "profiles.json"
P.write_text(json.dumps({"source": "USACE Louisville District, Nolin River Lake dam site NRR20001", "profiles": profs}, separators=(",", ":")))
print(P, len(profs), "profiles", round(P.stat().st_size / 1024), "KB")

s = d[d.Parameter == "Secchi Disk Depth"]
sec = {st: [[dt, r(v / 12, 2)] for dt, v in s[s.Location == st].groupby("date").v.mean().items() if v > 0] for st in STATIONS}
S = out / "secchi.json"
S.write_text(json.dumps({"source": "USACE Louisville District, Nolin River Lake profile stations", "stations": sec}, separators=(",", ":")))
print(S, sum(map(len, sec.values())), "readings", round(S.stat().st_size / 1024), "KB")

if len(sys.argv) > 2:
    days = json.load(open(sys.argv[2]))["days"]
    keys = ["level_ft", "inflow_cfs", "release_cfs", "water_temp_f", "rain_in"]
    dates = sorted(days)
    D = out / "daily.json"
    D.write_text(json.dumps({"source": "USACE CWMS (cwms-data.usace.army.mil), office LRL, Nolin", "keys": keys,
                             "days": [[k] + [days[k].get(x) for x in keys] for k in dates]}, separators=(",", ":")))
    print(D, len(dates), "days", dates[0], "→", dates[-1], round(D.stat().st_size / 1024), "KB")

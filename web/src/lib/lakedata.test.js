import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dailyRows, depthGrid, doy, doyBands, doyLabel, fetchRecentDaily, floorDepth, normalValues, profileRecords, secchiByYear, yearSummary } from "./lakedata.js";

const P = JSON.parse(readFileSync(new URL("../../public/lakedata/profiles.json", import.meta.url)));
const S = JSON.parse(readFileSync(new URL("../../public/lakedata/secchi.json", import.meta.url)));
const D = JSON.parse(readFileSync(new URL("../../public/lakedata/daily.json", import.meta.url)));
const recs = profileRecords(P);

test("day of year lines up every year", () => {
  assert.equal(doy("2026-01-01"), 1); assert.equal(doy("2026-12-31"), 365); assert.equal(doy("2024-02-29"), 59); assert.equal(doy("2024-03-01"), 60);
  assert.equal(doyLabel(301), "Oct 28"); assert.equal(doyLabel(1), "Jan 1");
});

test("oxygen floor", () => {
  assert.equal(floorDepth([0, 5, 10], [8, 6, 4]), 7.5);
  assert.equal(floorDepth([0, 5, 10], [4, 3, 2]), 0);
  assert.equal(floorDepth([0, 5, 10], [8, 7, 6]), 10);
});

test("profile records: the 2025 and 2026 fall crashes", () => {
  const a = recs.find((p) => p.d === "2025-10-29"), b = recs.find((p) => p.d === "2026-10-28");
  assert.equal(a.surfO2, 0.67); assert.equal(b.surfO2, 0.56); assert.equal(a.floor, 0);
  const ys = Object.fromEntries(yearSummary(recs).map((y) => [y.year, y]));
  assert.equal(ys[2026].fallLow.d, "2026-10-28"); assert.equal(ys[2025].turnover.d, "2025-10-23");
});

test("logged profiles fill in after the Corps file; the file wins on the same date", () => {
  const log = [{ observed_at: "2026-11-26T10:00:00", profile: [{ depth_ft: 0, water_temp_f: 55, do_mg_l: 7 }, { depth_ft: 5, water_temp_f: 55, do_mg_l: 7 }, { depth_ft: 10, water_temp_f: 55, do_mg_l: 6 }] },
    { observed_at: "2026-10-28T10:00:00", profile: [{ depth_ft: 0, do_mg_l: 9 }, { depth_ft: 5, do_mg_l: 9 }, { depth_ft: 10, do_mg_l: 9 }] }];
  const r = profileRecords(P, log);
  assert.equal(r[r.length - 1].d, "2026-11-26"); assert.equal(r[r.length - 1].logged, true);
  assert.equal(r.find((p) => p.d === "2026-10-28").surfO2, 0.56);
});

test("normal bands: late-October surface oxygen ≈ 5.4", () => {
  const b = doyBands(normalValues(recs, "surfO2", 2025), { from: 220, to: 332 });
  const oct24 = b.find((x) => x.x === 297);
  assert.ok(oct24.med > 5 && oct24.med < 6, String(oct24.med)); assert.ok(oct24.p10 > 2.5 && oct24.p10 < 3.6);
});

test("depth grid", () => {
  const g = depthGrid(recs, 2026);
  assert.ok(g.length >= 10); assert.equal(g[0].cells[0].z, 0); assert.ok(g.every((c) => c.cells.every((x) => x.z % 5 === 0 && x.z <= 90)));
});

test("secchi by year + daily merge", () => {
  const s = secchiByYear(S.stations.NRR20001); assert.ok(s.length > 10); assert.ok(s.every((x) => x.v > 0));
  const rows = dailyRows(D, [{ date: "2026-12-01", level_ft: 495.2 }, { date: "2099-01-01", inflow_cfs: 10 }]);
  assert.equal(rows.find((x) => x.date === "2026-12-01").level_ft, 495.2);
  assert.equal(rows.find((x) => x.date === "2026-12-01").release_cfs, 1430.6);
  assert.equal(rows[rows.length - 1].date, "2099-01-01");
});

test("live CWMS days are averaged per lake day, missing values skipped", async () => {
  const ms = Date.parse("2026-12-02T18:00:00Z");
  const fetcher = async (u) => ({ json: async () => ({ values: u.includes("Elev") ? [[ms, 495], [ms + 3600e3, 495.4], [ms, -901, 0]] : [] }) });
  const r = await fetchRecentDaily("2026-12-02", ms, fetcher);
  assert.deepEqual(r, [{ date: "2026-12-02", level_ft: 495.2 }]);
});

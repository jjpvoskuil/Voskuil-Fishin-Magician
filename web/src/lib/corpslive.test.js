import test from "node:test";
import assert from "node:assert/strict";
import { corpsOutlook, corpsWaterTemp, dailyMean, fetchCorpsLive, inflowFlag, lakeMixed, SERIES } from "./corpslive.js";
import { estimateWaterTempF, setWaterTempOverride } from "./weather.js";

const ms = (iso) => Date.parse(iso);
const live = {
  temp: [{ date: "2026-11-29", v: 55.6 }, { date: "2026-11-30", v: 55.0 }, { date: "2026-12-01", v: 55.0 }],
  inflow: Array.from({ length: 24 }, (_, i) => [ms("2026-12-01T00:00:00Z") + i * 36e5, 300]),
  elevFcst: [[ms("2026-12-01T18:00:00Z"), 495.0], [ms("2026-12-02T18:00:00Z"), 494.2], [ms("2026-12-04T18:00:00Z"), 492.5]],
  inflowFcst: [[ms("2026-12-02T18:00:00Z"), 5000], [ms("2026-12-04T18:00:00Z"), 600]],
  outflowFcst: [[ms("2026-12-01T18:00:00Z"), 1430], [ms("2026-12-02T18:00:00Z"), 1450]],
};

test("mixed-lake window and fresh-profile override", () => {
  assert.equal(lakeMixed("2026-12-01"), true); assert.equal(lakeMixed("2026-10-20"), true); assert.equal(lakeMixed("2026-03-15"), true);
  assert.equal(lakeMixed("2026-08-01"), false); assert.equal(lakeMixed("2026-10-05"), false);
  const mixed = { observed_at: "2026-10-01T08:00:00", rows: [{ depth_ft: 0, temp_f: 72, do_mg_l: 6 }, { depth_ft: 20, temp_f: 71.5, do_mg_l: 5 }, { depth_ft: 40, temp_f: 71, do_mg_l: 4 }] };
  assert.equal(lakeMixed("2026-10-05", mixed), true);
  const layered = { observed_at: "2026-10-20T08:00:00", rows: [{ depth_ft: 0, temp_f: 75, do_mg_l: 8 }, { depth_ft: 20, temp_f: 70, do_mg_l: 5 }, { depth_ft: 40, temp_f: 66, do_mg_l: 1 }] };
  assert.equal(lakeMixed("2026-10-22", layered), false);
});

test("Corps water temp for a date; future days use the latest for a week; override reaches the estimate", () => {
  assert.deepEqual(corpsWaterTemp(live, "2026-12-01"), { temp_f: 55, date: "2026-12-01", live: true });
  assert.equal(corpsWaterTemp(live, "2026-12-06").temp_f, 55);
  assert.equal(corpsWaterTemp(live, "2026-12-10"), null);
  assert.equal(corpsWaterTemp(live, "2026-07-15"), null);
  const bundle = { daily: { time: ["2026-11-30T00:00"], temperature_2m_max: [60] } };
  const est = estimateWaterTempF(bundle, "2026-12-01");
  setWaterTempOverride((d) => corpsWaterTemp(live, d)?.temp_f ?? null);
  try { assert.equal(estimateWaterTempF(bundle, "2026-12-01"), 55); } finally { setWaterTempOverride(null); }
  assert.equal(estimateWaterTempF(bundle, "2026-12-01"), est);
});

test("outlook by day, inflow flag", () => {
  const o = corpsOutlook(live);
  assert.deepEqual(o.map((d) => d.date), ["2026-12-01", "2026-12-02", "2026-12-04"]);
  assert.equal(o[1].change_ft, -0.8); assert.equal(o[1].inflow_cfs, 5000); assert.equal(o[0].release_cfs, 1430);
  const f = inflowFlag(live, "2026-12-01");
  assert.equal(f.level, 2); assert.equal(f.now_cfs, 300); assert.match(f.text, /^Very high inflow around 12\/02 \(5,000 cfs/);
  assert.equal(inflowFlag({ ...live, inflowFcst: [] }, "2026-12-01").text, null);
  assert.deepEqual(dailyMean([[ms("2026-12-02T03:00:00Z"), 10], [ms("2026-12-02T07:00:00Z"), 20]]), [{ date: "2026-12-01", v: 10 }, { date: "2026-12-02", v: 20 }]); // lake time = UTC−6
});

test("fetch: one call per series, partial failures tolerated", async () => {
  const seen = [];
  const fake = async (u) => { const n = new URL(u).searchParams.get("name"); seen.push(n);
    if (n === SERIES.outflow) return { ok: false, status: 503 };
    return { ok: true, json: async () => ({ values: n === SERIES.temp ? [[ms("2026-12-01T12:00:00Z"), 55], [ms("2026-11-30T12:00:00Z"), null]] : [] }) }; };
  const r = await fetchCorpsLive(ms("2026-12-01T18:00:00Z"), fake);
  assert.equal(seen.length, 6); assert.deepEqual(r.temp, [{ date: "2026-12-01", v: 55 }]); assert.deepEqual(r.outflow, []);
  await assert.rejects(fetchCorpsLive(0, async () => ({ ok: false, status: 500 })));
});

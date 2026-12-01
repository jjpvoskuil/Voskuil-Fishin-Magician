import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applyOxygen, floorFromProfile, lureOxygenLimit, milesFromDam, oxygenOutlook, parseDamProfile, seasonFor, uplakeFloorFt } from "./oxygen.js";

const real = readFileSync(new URL("./fixtures/usace_nrr_2026-11-12.html", import.meta.url), "utf8");

test("parses the latest full dam profile from the real Corps page (tailwater row ignored)", () => {
  const p = parseDamProfile(real);
  assert.equal(p.observed_at, "2026-11-12T08:00:00");
  assert.equal(p.rows.length, 19);
  assert.deepEqual(p.rows[0], { depth_ft: 0, temp_f: 64.4, do_mg_l: 4.33 });
  assert.equal(p.rows[18].do_mg_l, 0.73);
});

test("oxygen floor: interpolated, 0 when surface low, null when fine to bottom", () => {
  const aug = [{ depth_ft: 10, do_mg_l: 8.14 }, { depth_ft: 15, do_mg_l: 0.69 }]; // Corps 2025-08-08 at the dam
  assert.equal(floorFromProfile([{ depth_ft: 0, do_mg_l: 8.4 }, ...aug]), 12.1);
  assert.equal(floorFromProfile(parseDamProfile(real).rows), 0);
  assert.equal(floorFromProfile(parseDamProfile(real).rows, 3), 38.2); // matches the Corps file analysis
  assert.equal(floorFromProfile([{ depth_ft: 0, do_mg_l: 9 }, { depth_ft: 40, do_mg_l: 7 }]), null);
});

test("seasonal table and up-lake scaling", () => {
  assert.equal(seasonFor("2027-07-04").floor_ft, 17.7);
  assert.equal(seasonFor("2027-01-10"), null);
  assert.equal(uplakeFloorFt(17.1, 0), 17.1);
  assert.equal(uplakeFloorFt(17.1, 10.4), 11.5);
  assert.equal(uplakeFloorFt(17.1, 30), 11.5);
  assert.ok(Math.abs(milesFromDam(37.350833, -86.081389) - 10.4) < 0.1); // Corps station NRR20005
});

test("outlook: fresh profile beats the typical year; stale falls back", () => {
  const p = parseDamProfile(real);
  const o = oxygenOutlook("2026-11-18", p);
  assert.equal(o.kind, "low"); assert.equal(o.source, "profile"); assert.match(o.detail, /about 38 ft/); assert.ok(o.warning);
  const stale = oxygenOutlook("2027-07-20", p);
  assert.equal(stale.source, "typical"); assert.equal(stale.headline, "~17 ft"); assert.equal(stale.warning, null);
  assert.equal(oxygenOutlook("2027-10-20", null).kind, "unsettled");
  assert.equal(oxygenOutlook("2027-02-01", null).kind, "ok");
  assert.equal(oxygenOutlook("2027-04-05", null).headline, "Not limited");
});

test("lure advice: deep baits demoted below the floor, notes, fish-depth caveat", async () => {
  const { LURE_PROFILES, recommend } = await import("./lures.js");
  const upLake = { lat: 37.350833, lon: -86.081389 }, dam = { lat: 37.2792, lon: -86.2469 };
  const oxUp = lureOxygenLimit("2027-07-20", null, upLake), oxDam = lureOxygenLimit("2027-07-20", null, dam);
  assert.equal(oxDam.limit_ft, 17); assert.equal(oxUp.limit_ft, 15); // Corps stations, late July: 10 mi up ≈ 0.84 × the dam
  const rec = recommend({ season: "summer_peak", water_temp_f: 84, segment_name: "Midday", pressure_trend_24h: 0, structure_type: "Main-lake point" });
  assert.ok(rec.first_choice.some((b) => b.key === "deep_diving_crankbait"));
  const r = applyOxygen(rec, oxUp, LURE_PROFILES, 25);
  assert.ok(!r.first_choice.some((b) => b.key === "deep_diving_crankbait")); // 15-25 ft runs at/below a 15 ft floor
  assert.equal(r.second_choice[r.second_choice.length - 1].key === "deep_diving_crankbait" || r.second_choice.some((b) => b.key === "deep_diving_crankbait"), true);
  assert.match(r.second_choice.find((b) => b.key === "deep_diving_crankbait").oxygen, /^⚠️ Runs 15–25 ft/);
  assert.match(r.rationale[0], /around 15 ft at this spot \(~10 mi up/);
  assert.match(r.rationale[1], /marking fish around 25 ft, below/);
  const d = applyOxygen(rec, oxDam, LURE_PROFILES, null);
  assert.ok(d.first_choice.some((b) => b.key === "deep_diving_crankbait")); // spans the 17 ft floor: kept, with a note
  assert.match(d.first_choice.find((b) => b.key === "deep_diving_crankbait").oxygen, /Keep it above ~17 ft/);
  assert.equal(applyOxygen(rec, lureOxygenLimit("2027-01-10"), LURE_PROFILES), rec); // winter: unchanged
  const turn = lureOxygenLimit("2026-11-18", parseDamProfile(real), dam);
  assert.equal(turn.kind, "low"); assert.equal(turn.limit_ft, 38);
});

test("Corps up-lake stations: floor ratio, clarity, temp at depth", async () => {
  const C = await import("./corpsclim.js");
  assert.equal(C.typicalFloor("2027-08-05", 0).floor_ft, 16.9);
  assert.equal(C.typicalFloor("2027-08-05", 10.4).floor_ft, 11.9);
  assert.equal(C.typicalFloor("2027-08-05", 6.8).floor_ft, 12.8);   // between 5.4 (13.1) and 10.4 (11.9)
  assert.equal(C.typicalFloor("2027-01-10", 5).floor_ft, null);                   // winter: no floor
  assert.equal(C.typicalFloor("2027-06-10", 10.4).floor_ft, 15.8);                // top station fine to its bottom in June → next station down
  assert.equal(C.typicalClarity("2027-09-05", 0).secchi_ft, 8.7);
  assert.equal(C.typicalClarity("2027-09-05", 10.4).secchi_ft, 2.3);
  assert.equal(C.typicalClarity("2027-01-10", 0).secchi_ft, null);
  assert.deepEqual([C.typicalClarity("2026-12-01", 6.8).secchi_ft, C.typicalClarity("2026-12-01", 6.8).nearest], [2.7, "early Nov"]); // nearest readings up to a month away
  assert.equal(C.typicalClarity("2027-09-05", 0).nearest, null);
  assert.equal(C.clarityWords(2.3), (await import("./onwater.js")).visibilityBand(2.3).label);
  assert.ok(C.typicalTempAt("2027-08-05", 0, 0) - C.typicalTempAt("2027-08-05", 0, 30) > 8); // layered in August
  assert.equal(uplakeFloorFt(17.1, 10.4), 11.5); // no date → old August pattern
});

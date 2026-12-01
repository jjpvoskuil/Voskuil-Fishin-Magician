import test from "node:test";
import assert from "node:assert/strict";
import { clarityColor, colorFamilies, colorText } from "./claritycolor.js";

test("color words from logged lure names", () => {
  assert.equal(colorText('Strike King - KVD Jerkbait - Sexy Shad, 3-1/2", 1/4 oz.'), "Sexy Shad");
  assert.equal(colorText('Megabass - Megabass Vision ONETEN - 4-1/3\'\' - Mat Shad'), "Mat Shad");
  assert.equal(colorText("Berkley - BERKLEY CHOPPO 120, BONE"), "BONE");
  assert.equal(colorText('Zoom - Zoom Salty Super Fluke - Smokin’ Shad- 5-1/4"'), "Smokin’ Shad");
  assert.equal(colorText("Z-Man - Z-Man The Original ChatterBait - 3/8 oz. - Shad/Blue Glimmer"), "Shad/Blue Glimmer");
  assert.equal(colorText("Berkley - Berkley PowerBait Power Worms - 7'' - 13 Pack - Red Shad"), "Red Shad");
  assert.equal(colorText("Strike King - Red Eyed Shad Tungsten 2 Tap Lipless Crankbait - x", "Chartreuse"), "Chartreuse");
  assert.equal(colorText("Aruku - Aruku Shad Silent 75 Nasty Shad"), ""); // can't tell the model from the color
  assert.deepEqual(colorFamilies("Chartreuse Sexy Shad"), ["Shad & white", "Chartreuse"]);
  assert.deepEqual(colorFamilies("Margarita Mutilator"), ["Other colors"]);
});

const row = (o) => ({ trip_date: o.d || "2026-09-05", owner: "a@x", session_id: o.s, spot_id: "A", lure_used: o.l, color_used: "", fish_caught: String(o.f || 0),
  conditions: { lure_start_time: "06:00:00", lure_end_time: o.b || "08:00:00", secchi_ft: o.v ?? null, field_sources: o.src ? { secchi_ft: o.src } : undefined, fish: [] } });
test("report: bands, families, Corps fill-in for missing/default visibility", () => {
  const spots = [{ spot_id: "A", lat: 37.2792, lon: -86.2469 }];
  const trips = [row({ s: "1", v: 5, l: "X - Y - White Pearl", f: 8 }), row({ s: "2", v: 2.5, l: "X - Y - Black/Blue", f: 1 }),
    row({ s: "3", v: 2.5, src: "default", l: "X - Y - White", f: 2 }), row({ s: "4", l: "X - Y - Chartreuse", f: 0, b: "06:10:00" })];
  const r = clarityColor(trips, spots);
  assert.equal(r.rows, 4); assert.equal(r.guessed, 2); assert.equal(r.ambiguous, 1); // #3, #4 → Corps (dam, early Sep 8.7 ft); short stints count 0.5 h (groupstats rule)
  assert.equal(r.byBand.find((b) => b.label === "4 ft +").fish, 10);
  const shad = r.families.find((x) => x.family === "Shad & white");
  assert.equal(shad.cells["4 ft +"].rate, 2.5); assert.equal(r.bestIn("4 ft +").family, "Shad & white");
  assert.equal(r.topColors["2–3 ft"][0].color, "Black/Blue");
});

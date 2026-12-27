# Session log

## 2026-11-10 — Step 0 + foundation of the web app
- Studied the Streamlit app (9 pages, no sign-in, CSV data on the `data` branch, 13 own + 80 Cabela's lure images,
  secrets GITHUB_TOKEN + ANTHROPIC_API_KEY, feeds Open-Meteo/USGS/USACE/Cabela's). Reported to John.
- Decisions: keep repo public (data moves to Supabase; purge private data from git at cutover); put tables in the
  Deercast Supabase project (fm_* tables); Google branding renamed "Voskuil Outdoors"; design direction A "Lakeside Pro";
  automatic light/dark; anglers John + Matthew (admins), Alex.
- Built `web/` scaffold: theme tokens, Google sign-in against `fm_users`, tab bar, More page with angler admin, menu with
  appearance + build stamp, demo backend, Pages workflow, app icon. `schema.sql` (fm_users) RLS-tested on local PG 16
  alongside Deercast's schema (12 checks pass). Checked light/dark on simulated iPhone.
- Next: John enables Pages, runs schema, adds the redirect URL; then port the scoring engine.
- Later the same day: John finished setup (Pages on, schema in the Deercast project after a first run landed in Vixen
  Vault by mistake — cleaned up with drops of the fm_* objects; redirect URL; Google branding renamed Voskuil Outdoors,
  app already In production). Sign-in works on his phone. Added outdoors.html + privacy.html for the Google branding.
- Engine port started: astro, weather, onwater/thermocline, scoring, calibration — 8 parity test groups pass
  (moon, solunar, 500 segment-score combos, 8 synthetic forecast weeks, calibration); real trip log also matches.
- Fixed (John asked): water-temperature band gaps (62.1–62.9 and 76.1–76.9 °F fell to "Extreme Thermal Load" and lost their score bonus) — in core/onwater.py (old app gets it too) and lib/onwater.js.
- Ported lure recommendations (700 synthetic situations + 150 with John's real tackle box/trips match) and the daily/weekly leaderboard + awards.
- Fixed (John asked): wind label gaps (3.5/9.5/16.5 mph showed "Heavy / Turbulent") in Python + JS; labels only, scores unchanged.
- Built the Today screen (score ring + why, best window + 6 segments with breakdowns, lake level, USACE oxygen, today/week awards + table). New tables fm_trips / fm_water_quality / fm_score_freeze with RLS (18 more checks pass). Edge Function fm-usace-wq written (John deploys it).
- USACE oxygen showed dashes: the Army Corps server omits its intermediate TLS certificate (and 403s python-requests' User-Agent), so the old Streamlit fetch had been failing since ~August too. Fixed in both the Edge Function and core/lake_water_quality.py; verified live from GitHub Actions (Oct 28 Dam Site: 0.56 mg/l DO, 6.4% sat).
- Built the 7-Day Forecast (week strip, day facts, segments with frozen past scores, per-segment lure picks, Lake setup). Added fm_lures + fm_spots tables (shared). Replaced the header menu with a sun/moon light/dark button (John's ask); appearance + sign-out moved to More.
- Keyboard safety (John's ask): inputs scroll into the visible area above the iPhone keyboard, sheets sit on top of it; tools/keyboard_check.py verifies all 7 current inputs (caught and fixed the More → Add angler boxes being covered).
- Season fix (John asked): November 50-60F was labeled Pre Spawn (+1.3) and June 72-75F Fall Feed Up. Fall now checked first: Fall Turnover 58-65F (no bonus), new Late Fall 50-58F (+0.6, own lure plan); June-early Sept 60-75F = Post-Spawn/Summer. In both apps; tests + fixtures updated.
- Built Spot Session with all six speed-ups (GPS spot, conditions one-liner with per-field source, quick-add suggestions, same lures as last time, two-tap fish + Undo, offline-safe saving). Uses the signed-in angler, no picker. Found and fixed three sync bugs in testing (edits reverting after save, canceled session reappearing, 12:00 AM start time).
- Drop shot: John spotted that drop-shot sessions were logged as wacky rig. Cause: the auto-tagger matched "straight worm" → wacky before drop shot, so both Roboworm FAT Straight Worms were mis-tagged on import. Fixed the tagger (Python + JS) and corrected the live data branch (43 trip rows, 2 tackle-box items). Added a "Rigged as" choice for soft plastics in Session.
- Ned Rig (John): new lure type `ned_rig` (profile, colors, verified video, tagger: "ned rig"/"finesse trd"/"ned head"; shaky head also matches "shakey head"), added to the Session "Rigged as" choices; the 3 Z-Man Finesse TRDs in the tackle box re-tagged ned_rig on the data branch (no trips used them).
- Built Trip History under More: live filters (Everyone/Just me, date chips, angler/time/location/lure), session cards with fish/biggest/lures, per-location legs, edit (conditions, lures, rig, fish) and delete for your own sessions. Session and History now share one offline-safe save queue.
- Fishing together (John): join another angler's open session to share spot + conditions; moves/condition changes by either follow on the other's phone within ~30 s; "Fish apart" unlinks. Watching (John): "On the water now" card on Today, fuller Watch view, and a summary line inside your own live session.
- Lure picks v2 (new app): ranked by your own similar-conditions catch history (weighted by water temp, time of year, recency, clarity, time of day, structure, spot, wind; shrunk toward your average), labeled Proven / Steady / Seasonal / Worth a try with reasons, plus "not producing" lures. On the real log for a Nov morning: ChatterBait and jerkbait Proven, drop shot Steady. Fixed: lure times logged seconds apart (counted as 30 min), fall temps logged ~74F vs 55F estimate (softer temp weight).
- Boat & electronics switch (More): stored = estimated water temp, no fish depth, rows marked electronics:false; backfilled the 5 trips since 2026-10-20 (boat stored) as unreliable temp/depth. Picks now default to everyone's catches (spot counts double) with a Just me switch. Corrected my earlier read: Oct 1-19 temps (70-74F) were real readings.
- Tackle Box built: lure types, photos, quantity -/+, per-lure catch stats, duplicate warning, Scan a lure (Edge Function fm-lure-scan with Claude vision), private photo bucket fm-lures (storage RLS tested locally). Cabela's live search confirmed impossible (CORS from browsers, 403 from servers) -> link-out search + saved picks. Lake Map reviewed with John (decisions in CLAUDE.md); noted: drop grass-specific lure suggestions (Nolin is rocky).
- Lake Map phase A: satellite + plain map, GPS dot, spots colored by catch heat with time-of-day / time-of-year / Just me filters and ranked hot spots, fish attractors, anglers on the water, fast pinning (Save where I am / press-and-hold), spot panel (stats, best lures/time, Fish here now, edit). Lidar check: KyFromAbove Phase 2 saw Nolin at ~495.8 ft -> real bottom above 496; below it John wants an estimate (no Quickdraw export).
- Scanner fix (11-11): claude-sonnet-5-5 rejects tool_choice "tool" (400) -> "auto" (as Vixen Vault does); errors now show only the readable message. John redeploys fm-lure-scan.
- 11-11 Lake Map phase B: lidar contours (measured above the ~496 ft lidar water line, estimated below with John's depth rule, deepest ~58 ft at summer pool) that follow today's USGS level, plus 70 'spots to try' (points, steep breaks, channel swings, flats by deep water). Built by a GitHub Action (build-contours.yml -> depth-build branch). John: the map looked empty because the new database has no data yet -> import next.
- 11-11 Data import step 1 done (John ran fishin_magician_import.sql: 377 trips, 17 spots, 95 lures, 2 water readings = Oct 28 live + Aug 6 imported). Step 2 in progress: John uploads the 26 lure photo jpgs to Storage fm-lures/lures/, then checks Tackle Box photos and the Lake Map with real data. Next: no-grass lure cleanup, Leaderboard, Reports, Punch list, backups, cutover.
- 11-11 No-grass cleanup done (grass wording → rock/wood/timber/flats; frog never suggested as a gap). Map: spot name labels removed (clutter), depth numbers on contour lines, a note when the lake level is missing. John's phone was on an old build (⭐/〰️ went live 7:45).
- 11-11 Data import step 2 done (26 lure photos in Storage; Tackle Box photos confirmed). New-version banner (version.json) replaces close-and-reopen. Leaderboard built (Stringer port, parity-tested) + custom boards (ask in words via fm-board-ask, or pick measure/ranking/filters; save to new fm_saved table). John to do: re-run schema.sql (adds fm_saved), create Edge Function fm-board-ask. Reports will follow the same stock + ask + save pattern. Icon options A–D shown (Voskuil Outdoors family look with Deercast); awaiting John's pick before Matt installs.
- 11-11 Reports built: parity port of core/reports.py (all 25 factors × 5 metrics + moon/pressure predictions), stock reports, Ask (fm-board-ask now also handles mode "report" — John must re-paste/redeploy it), custom builder, save to fm_saved, Excel export (Report + Trips sheets). New icons live in both apps (Deercast pushed too).
- 11-11 Punch list built: fm_punch (+ never-reused numbering), ✎ note button on every screen with automatic screen/build context, Tidy with Claude (fm-board-ask mode "punch"), Copy for Claude export; 97 old items import via punch_list_import.sql (next #99). John asked (queued after this app): fix Deercast shot recovery putting deer spots in the lake.
- 11-11 Backups live (deercast-data Mon/Thu job now also saves fm_* tables, lure photos, punch_list.md; make_restore.py round trip identical). Found the lure photos were never in Storage; uploaded the 26 from a new manual restore-photos job — confirmed by a backup run.
- 11-11 CUTOVER: Streamlit app replaced by a 'moved' page; nothing new in the old app since the morning import, so no re-import; old data branch archived to deercast-data; private data (+ a workflow with 3 spot coordinates) purged from all history and force-pushed (repo 35 MB → 7 MB); tests/build OK on the new history. Left for John: delete the data branch in GitHub (proxy blocks it here), revoke the Streamlit GitHub token, delete the Streamlit Cloud app. Next: Deercast shot recovery — keep probable spots out of the lake.
- 11-11 evening (after John's first real session): lure picker rows roomy with photos (rows were shrinking), Type + Color filter chips, trailer list in the same format; Session date no longer overlaps time of day on iPhone.
- 11-11 17:28 Cutover COMPLETE: John deleted the data branch, revoked the Streamlit token and deleted the Streamlit Cloud app. Open next: Deercast shot recovery lake edge; later home-screen icon is done (medallion). Punch list items now live in the app (✎) and in deercast-data/backups/fishin-magician/punch_list.md.

## 2026-11-12
- Missed USACE water-quality surveys (Aug 6–Oct 28) can't be recovered online (checked report page, Wayback, CWMS, USGS); contact for a request: Louisville District Water Quality Team. New twice-daily job in deercast-data logs every survey with the full depth profile, plus USGS tailwater daily temps since Aug 1 (104 days). Nov 12 survey: 64.4 °F top to 40 ft, DO 4.33 mg/l (turnover).

## 2026-11-14
- Pulled the punch list with an on-demand deercast-data backup (Matthew added #99–#103 today; John: keep holding #30).
- #102/#103 done: underspin + hard (glide) swimbait types; tackle box types soft plastics by bait style (worm,
  creature, fluke, paddle tail, TRD) and Session asks how it's rigged (rig = what the picks learn from). Tested the
  live retype SQL on a local copy of today's backup (31 items + 2 S-Waver trips; re-run = no-ops) and sent it to John.
- #101 done: spots to try ranked for the Hot-spots filter, numbered stars, reasons, top-5 list.
- #99 done: Reports → Forecast vs catch. Finding: on 2026's 55 days fished the forecast score has no real link to fish/hr.
- #100 investigated, not changed: deep contours are estimates capped at 480 ft off the modeled channel; real depth data
  needed (options sent to John).
- Python suite: 29 failures pre-existing (retired Streamlit pages + frog-gap tests), none new. JS: 53 pass.
- #100 option B (pre-dam 1953/54 USGS topo maps) built and tested in GitHub Actions: on a lidar holdout it was worse
  than the current estimate (6.7 vs 4.1 ft median error, worse at every depth) → not used; live map unchanged.
  Removed a rounded saved-spot coordinate I had put in tools/probe_topo.py + topo_bottom.py (still in git history).
- Evening (John): map default photo = USGS/NAIP summer (full pool), ☀️/❄️ switch to Esri; depth lines can be measured from summer pool 515 (switch), so all lidar lines 496–515 show from the full shoreline.

## 2026-11-15
- Tackle Box: "Total lures" summary card after all the type groups (lures, in stock, types, out + per-type table and
  total row; follows the search). Punch list: this session had no access to deercast-data or Supabase, so John was
  asked to paste "Copy for Claude".
- John pasted the punch list (open: #30 held, #99, #104, #105). #104 done: tap a Leaderboard row (Hot Lures or any
  custom board) for its stats (fish, weight, lbs/fish, fish/hr, fish/use, success rate, biggest, longest, dates).
  #105 done: More → My Stats (breakdowns by lure, type, color, spot, structure, time of day, month, water temp, wind,
  year; sortable; tap for the same stats). #99 had been built 11-14 (Reports → Forecast vs catch). JS: 58 pass.
- John: forecast score for the day vs fish/hr over all history → Reports → Forecast vs catch now re-scores every day
  fished with today's engine from archived Open-Meteo forecasts (untuned by default, tuned optional, saved scores
  still available), plus an "Over time" day-by-day chart next to the scatter, and a "Show all our history" shortcut.

## 2026-11-20
- John got 1966–2026 temp/DO depth profiles from the Army Corps. Analysis: summer oxygen floor ~17 ft at the dam
  (Jun–Aug), forms late May, deepens in Sept; fall turnover crash (surface < 5 mg/L) in 22 of 38 years, typical ~Oct 19;
  Aug floor ~11.5 ft 10 mi up-lake. Added lib/oxygen.js (+ tests with the real 11-12 Corps page) and an oxygen-floor
  line on Today; the live profile comes from the existing fm-usace-wq fetch. Demo now has a made-up full profile.
- Lure advice now uses the oxygen floor (John: "do the switch over on lure advice"): lib/oxygen.js lureOxygenLimit /
  applyOxygen / annotatePicks, wired into Forecast + Session (setup, Add a lure). Deep baits that run entirely below
  the floor at the spot are demoted with a ⚠️ note; e.g. July 10 mi up-lake: floor ~12 ft → deep crank 15–25 ft demoted.
  JS: 66 pass.
- Corps vs our catches (John 11-20): fish marked >2 ft above the Corps oxygen floor at the spot 2.9–3.2 fish/hr vs
  1.2–1.4 at/below; worst week = shallowest floor (Aug 17, ~9.5 ft, 0.8/hr); turnover 0.7–1.1 vs summer ~2.0; logged
  water temps avg 0.9 °F under the Corps surface. One season — confounded with cooling. Built Reports → Oxygen & catch.
- Built Where to fish + Fish depth reports (John: "1 and 2"), the Map's "Like today's lake" filter (default), and log-
  based target depth for lure plans when none is entered. Found the 8 ft cluster = the form's default; Lake setup fish
  depth now starts blank. 73 JS tests pass.

## 2026-12-01
- John got the Corps' full Nolin dataset. Built station climatology (up-lake O2 floor, temp by depth, Secchi, turbidity)
  → date-aware up-lake floor, Corps-typical clarity defaults, Today visibility line. Found the Corps' public CWMS feeds
  (daily dam water temp since 2018, inflow, releases, 7-day forecasts): app reads them live (water temp used when the
  lake is mixed), Today/Forecast show level forecast + releases + high-inflow warnings; deercast-data archives them
  daily (corps_daily.json). 78 JS tests pass. Survey/lab data isn't published — John requests it yearly.
- John 12-01: Lake setup visibility showed a grey 2.5 in December (no Corps Secchi within ±1 half-month). Lookup now reaches a month either side and says which ("early Nov"); with no data at all the box says "2.5 (no Corps data)" and a line explains it. Mid-Dec–Jan still has none.
- Built Reports → Clarity & color (John asked where it was — I had proposed it and not built it). Real log: catch rate rises with visibility; in 2–3 ft water chrome/metallic leads; one season, season-confounded.

## 2026-12-01 (evening) — Lake Data page
- John asked for a More page housing the raw Corps data + history charts. Built More → Lake Data (5 tabs, 14 charts,
  raw tables, Excel download); data files in web/public/lakedata (lazy-loaded), live CWMS top-up. 88 tests pass.

## 2026-12-27 — punch list #106/#108/#110/#111 + fish photos
- Closed in code: #108 fish/day + days-with-fish, #110 time-of-day picker at session start, #111 reselect lure from
  tackle box in History edit, #106 dry-lakebed tint at today's level (new bottom.png from the lidar workflow).
- New: fish photos on catches and in History edit (private bucket, fish/ folder). 91 tests pass.
- John/Matthew to mark #106/#108/#110/#111 Done in the Punch list (sandbox can't reach Supabase). #30 stays someday.
- web/tools/session_flow.py is stale since #103 (Roboworm now opens the rig sheet) — fix when next touched.
- Photo upload with no signal: immediate message when offline, 25 s give-up on weak signal, Try again / Skip photo; Save never blocked.
- #112 lure types plopper / twitch bait / flipping-pitching jig added (engine + app + scanner); retype SQL sent to John; fm-lure-scan needs redeploy.

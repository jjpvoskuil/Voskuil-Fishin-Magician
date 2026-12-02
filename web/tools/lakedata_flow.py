"""Screenshot More → Lake Data, every tab, light + dark (demo backend; Corps API blocked/mocked empty).
Needs `BASE=/Voskuil-Fishin-Magician/ npx vite preview --port 4173` running.
    python3 web/tools/lakedata_flow.py OUTDIR"""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
out = Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
TABS = ["Level & flow", "Oxygen", "Temperature", "Clarity", "Raw data"]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome")
    for theme in ("light", "dark"):
        ctx = b.new_context(**p.devices["iPhone 13"])
        ctx.route("**/cwms-data.usace.army.mil/**", lambda r: r.fulfill(json={"values": []}))
        ctx.route("**/fonts.googleapis.com/**", lambda r: r.abort())
        ctx.route("**/api.open-meteo.com/**", lambda r: r.abort())
        pg = ctx.new_page(); errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.on("console", lambda m: m.type == "error" and errs.append(m.text))
        pg.add_init_script(f"localStorage.setItem('fm.theme', JSON.stringify({{mode:'{theme}',until:null}}))")
        pg.goto("http://localhost:4173/Voskuil-Fishin-Magician/?demo"); pg.wait_for_timeout(800)
        pg.get_by_role("button", name="More", exact=True).last.click(); pg.wait_for_timeout(300)
        pg.get_by_role("button", name="Lake Data").first.click(); pg.wait_for_timeout(1500)
        for t in TABS:
            pg.get_by_role("button", name=t, exact=True).first.click(); pg.wait_for_timeout(500)
            el = pg.locator("#screen-lakedata"); h = el.evaluate("e => e.scrollHeight")
            pg.set_viewport_size({"width": 390, "height": max(844, h + 70)}); pg.wait_for_timeout(300)
            pg.screenshot(path=str(out / f"{t.split()[0].lower()}-{theme}.png"))
            if t == "Oxygen":  # tap a point on the first chart
                box = pg.locator(".ld-svg").first.bounding_box()
                pg.mouse.click(box["x"] + box["width"] * 0.78, box["y"] + box["height"] * 0.6); pg.wait_for_timeout(200)
                pg.screenshot(path=str(out / f"oxygen-tap-{theme}.png"), clip={"x": 0, "y": max(0, box["y"] - 120), "width": 390, "height": box["height"] + 140})
            pg.set_viewport_size({"width": 390, "height": 844})
        print(theme, "errors:", errs)
        ctx.close()
    b.close()

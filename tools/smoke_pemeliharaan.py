"""Uji asap halaman pemeliharaan (dist-pemeliharaan/): semua rute lama tertutup, interaksi utama jalan,
dan kode situs penuh tidak ikut terkirim. Supabase di-mock; tidak ada request ke produksi.

Pakai: npx vite build --outDir dist-pemeliharaan && python tools/smoke_pemeliharaan.py .
"""
import os, http.server, mimetypes, socketserver, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(sys.argv[1]) / "dist-pemeliharaan"
fails = []


def check(name, ok, detail=""):
    print(f"[{'OK ' if ok else 'GAGAL'}] {name} {detail}")
    if not ok:
        fails.append(name)


class SPA(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def do_GET(self):
        p = self.path.split("?")[0]
        f = root / p.lstrip("/")
        if p != "/" and f.is_file():
            data, ctype = f.read_bytes(), mimetypes.guess_type(str(f))[0] or "application/octet-stream"
        else:
            data, ctype = (root / "index.html").read_bytes(), "text/html"
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)


srv = socketserver.ThreadingTCPServer(("127.0.0.1", 0), SPA)
srv.daemon_threads = True
BASE = f"http://127.0.0.1:{srv.server_address[1]}"
threading.Thread(target=srv.serve_forever, daemon=True).start()

RUTE = ["/", "/login", "/register", "/karya", "/tim", "/info", "/kotak-surat", "/story", "/announcement",
        "/division/coding", "/studio", "/settings", "/profile/uji", "/gate", "/admin", "/admin/users", "/tidak-ada"]

js = "".join(f.read_text(errors="ignore") for f in (root / "assets").glob("*.js"))
check("kode situs penuh tidak ikut dibangun", "react-dom" not in js and "GoTrueClient" not in js)

with sync_playwright() as p:
    b = p.chromium.launch(channel=(os.environ.get("PW_CHANNEL", "msedge") or None), headless=True,
                          args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
    errs = []

    def halaman(**kw):
        ctx = b.new_context(**kw)
        ctx.route("**/*.supabase.co/**", lambda r: r.fulfill(status=200, content_type="application/json", body="[]",
                                                             headers={"access-control-allow-origin": "*"}))
        ctx.route("**/_vercel/**", lambda r: r.fulfill(status=200, content_type="application/javascript", body=""))
        pg = ctx.new_page()
        pg.on("pageerror", lambda e: errs.append(str(e)))
        return pg

    pg = halaman(viewport={"width": 800, "height": 600}, reduced_motion="reduce")
    buruk = []
    for r in RUTE:
        pg.goto(BASE + r, wait_until="domcontentloaded")
        pg.wait_for_selector("h1[aria-label='Dikunci dulu, buka 2027.'] i")
        if pg.is_visible("#dituju") != (r != "/"):
            buruk.append(r)
    check(f"{len(RUTE)} rute menampilkan halaman pemeliharaan dan menyebut halaman tujuan", not buruk, str(buruk))
    check("tautan koding benar", pg.get_attribute("#tombol-koding", "href") == "https://koding.ourcreativity.id")
    check("prefers-reduced-motion menyalakan hemat gerak", pg.get_attribute("#saklar", "aria-checked") == "true")

    pg.wait_for_selector("html.siap, html.tanpa-3d", timeout=30000)
    if pg.locator("html.siap").count():
        pg.click("#intip")
        check("tombol intip membuka brankas", pg.get_attribute("#intip", "aria-pressed") == "true")

    for i in range(1, 6):
        pg.locator(".laci h3 button").nth(i).click()
    check("laci membuka satu per satu", pg.locator(".laci.buka").count() == 1 and pg.is_visible("#laci-6"))

    for w in (360, 820, 1440):
        pg.set_viewport_size({"width": w, "height": 780})
        lebih = pg.evaluate("document.documentElement.scrollWidth - innerWidth")
        check(f"tanpa gulir samping di {w}px", lebih <= 0, str(lebih))

    # Tanpa JavaScript, pemberitahuan dan tautan tetap terbaca.
    pj = halaman(java_script_enabled=False)
    pj.goto(BASE + "/", wait_until="load")
    check("tanpa JavaScript tetap terbaca", "Dikunci dulu" in pj.inner_text("h1") and pj.is_visible("#laci-3 .teks"))
    check("tanpa pageerror", not errs, str(errs[:2]))
    b.close()

srv.shutdown()
print("\nHASIL:", "LOLOS" if not fails else "GAGAL: " + "; ".join(fails))
sys.exit(1 if fails else 0)

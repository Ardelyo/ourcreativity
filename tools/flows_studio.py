"""Uji alur Studio baru (Tulis, Kode, Kanvas, Unggah): draf otomatis, validasi, terbit, status moderasi, unggahan ke Storage,
dialog, keyboard, dan tampilan HP. Supabase di-mock (tools/supa_mock.py + tools/platform_mock.py).

Pakai: TEST_SUPABASE_REF=example python tools/flows_studio.py .   (butuh dist/ dari build dengan VITE_SUPABASE_URL=https://example.supabase.co)
"""
import json, os, re, sys
from playwright.sync_api import sync_playwright
from supa_mock import BASE, PNG, MEMBER_ID, PENDING_ID, check, srv, finish
from platform_mock import make

DRAFTS = "oc_studio_v3_drafts"
MP4 = b"\x00\x00\x00\x18ftypmp42\x00\x00\x00\x00mp42isom" + b"\x00" * 64


def open_studio(b, uid=MEMBER_ID, viewport=(1440, 900), pre=None):
    st, ctx, pg = make(b, uid=uid, viewport=viewport)
    pg.storage_posts = []
    def _ct(r):  # supabase-js mengirim multipart: tipe berkas ada di bagian badan, bukan header
        m = re.search(rb"Content-Type: ([\w/+.-]+)", r.post_data_buffer or b"")
        return m.group(1).decode() if m else r.headers.get("content-type", "")
    pg.on("request", lambda r: pg.storage_posts.append((r.url.split("/storage/v1/object/")[1], _ct(r))) if "/storage/v1/object/" in r.url and r.method in ("POST", "PUT") else None)
    for s in (pre or []):
        pg.add_init_script(s)
    pg.goto(BASE + "/studio", wait_until="load")
    pg.wait_for_selector("#studio-title", timeout=15000)
    pg.wait_for_timeout(400)
    return st, ctx, pg


def mode(pg, label, mobile=False):
    nav = pg.locator("nav[aria-label='Jenis karya']").nth(1 if mobile else 0)
    nav.get_by_role("button", name=re.compile(label)).first.click()
    pg.wait_for_timeout(500)


def page_errors(pg):
    return [e for e in pg.errors if "localStorage" not in e]  # init-script uji juga jalan di iframe tersandbox


def last_work(st, title):
    rows = [w for w in st["works"] if w.get("title") == title]
    return rows[-1] if rows else None


def finish_publish(pg):
    pg.get_by_role("button", name="Terbitkan", exact=True).first.click()
    pg.get_by_role("dialog", name="Terbitkan karya").wait_for(timeout=4000)
    pg.get_by_role("button", name="Terbitkan sekarang").click()
    pg.wait_for_selector("text=/Karyamu sudah (tayang|masuk antrean)/", timeout=20000)


with sync_playwright() as p:
    b = p.chromium.launch(channel=(os.environ.get("PW_CHANNEL", "msedge") or None), headless=True)

    # ============================================================ 1. AKSES
    st, ctx, pg = make(b)
    pg.goto(BASE + "/studio", wait_until="load")
    pg.wait_for_url("**/login", timeout=8000)
    check("akses: tamu diarahkan ke /login", pg.url.endswith("/login"), pg.url)
    ctx.close()

    # ============================================================ 2. TULIS, DRAF, VALIDASI, TERBIT
    st, ctx, pg = open_studio(b)
    check("studio: tanpa nav/footer situs, bilah mode ada", pg.locator("nav[aria-label='Jenis karya']").count() >= 1 and pg.locator("header a:has-text('Katalog')").count() == 1)
    check("studio: awalnya mode Tulis dan siap bukan karena kosong", "perlu dibenahi" in pg.inner_text("aside[aria-label='Detail karya']"))
    pg.get_by_role("button", name="Terbitkan", exact=True).first.click()
    pg.wait_for_timeout(400)
    check("validasi: judul kosong -> pesan, tanpa dialog terbit, tanpa insert", "judul" in pg.inner_text("[role=status]").lower() and pg.get_by_role("dialog").count() == 0 and not any(w.get("title") == "" for w in st["works"][-1:] if w.get("id", "").startswith("9999")))
    pg.fill("#studio-title", "Hujan di Atas Atap")
    pg.click(".ProseMirror"); pg.keyboard.type("Hujan turun pelan di atas atap seng. Aku mendengarkan sampai pagi.")
    pg.wait_for_timeout(2200)
    saved = pg.evaluate(f"JSON.parse(localStorage.getItem('{DRAFTS}') || '[]')")
    check("draf: tersimpan otomatis di localStorage", len(saved) == 1 and saved[0]["title"] == "Hujan di Atas Atap" and "atap seng" in saved[0]["content"], str(saved)[:120])
    check("draf: kesiapan jadi 'siap'", "siap" in pg.inner_text("aside[aria-label='Detail karya']").lower() and "Semua siap" in pg.inner_text("aside[aria-label='Detail karya']"))
    check("tulis: hitung kata muncul", re.search(r"\d+ kata", pg.inner_text("main")) is not None)

    # pindah tab tidak menghapus pekerjaan
    mode(pg, "Kode"); mode(pg, "Tulis")
    check("mode: pindah tab tidak menghilangkan tulisan", "atap seng" in pg.locator(".ProseMirror").inner_text())

    pg.wait_for_timeout(1800)  # tunggu simpan otomatis, kalau tidak peringatan "tinggalkan halaman" sengaja muncul
    pg.reload(wait_until="load"); pg.wait_for_selector(".ProseMirror", timeout=15000); pg.wait_for_timeout(500)
    check("draf: dimuat ulang setelah reload (judul dan isi)", pg.input_value("#studio-title") == "Hujan di Atas Atap" and "atap seng" in pg.locator(".ProseMirror").inner_text())

    finish_publish(pg)
    w = last_work(st, "Hujan di Atas Atap")
    check("terbit tulis: baris works benar (type, division, status, penulis, konten)", bool(w) and w["type"] == "text" and w["division"] == "writing" and w["status"] == "published" and w["author_id"] == MEMBER_ID and "atap seng" in (w.get("content") or ""), str(w)[:200])
    check("terbit tulis: tanpa unggahan ke Storage", not pg.storage_posts, str(pg.storage_posts))
    pg.get_by_role("button", name="Lihat karya").click()
    pg.wait_for_url(re.compile(r"/karya/[0-9a-f-]{36}"), timeout=8000)
    pg.wait_for_selector("article", timeout=8000)
    check("terbit tulis: halaman karya menampilkan tulisan", "atap seng" in pg.locator("article").inner_text())
    check("terbit tulis: draf dihapus setelah terbit", pg.evaluate(f"JSON.parse(localStorage.getItem('{DRAFTS}') || '[]').length") == 0)
    check("terbit tulis: tanpa dialog bawaan browser dan tanpa error", not pg.dialogs and not page_errors(pg), str(pg.dialogs) + str(page_errors(pg)[:1]))
    ctx.close()

    # ============================================================ 3. AKUN BARU -> MENUNGGU
    st, ctx, pg = open_studio(b, uid=PENDING_ID)
    check("moderasi: akun belum disetujui diberi tahu di panel", "ditinjau pengurus" in pg.inner_text("aside[aria-label='Detail karya']"))
    pg.fill("#studio-title", "Karya Baru Akun Baru")
    pg.click(".ProseMirror"); pg.keyboard.type("Ini tulisan pertamaku di komunitas ini ya.")
    finish_publish(pg)
    w = last_work(st, "Karya Baru Akun Baru")
    check("moderasi: karya akun baru berstatus pending", bool(w) and w["status"] == "pending", str(w and w["status"]))
    check("moderasi: dialog memberi tahu masuk antrean", "masuk antrean" in pg.inner_text("[role=dialog]"))
    pg.get_by_role("button", name="Lihat karya").click(); pg.wait_for_url(re.compile(r"/karya/"), timeout=8000); pg.wait_for_timeout(1200)
    check("moderasi: pemilik melihat spanduk Menunggu persetujuan", "Menunggu persetujuan" in pg.inner_text("body"))
    ctx.close()

    # ============================================================ 4. KODE
    st, ctx, pg = open_studio(b)
    pg.fill("#studio-title", "Tombol Ajaib")
    mode(pg, "Kode")
    pg.wait_for_selector("[data-testid=cm-host] .cm-content", timeout=15000)
    check("kode: pratinjau awal berjalan di iframe tersandbox", pg.locator("iframe[title='Pratinjau kode'][sandbox='allow-scripts']").count() == 1 and "Halo, dunia" in pg.frame_locator("iframe[title='Pratinjau kode']").locator("body").inner_text())
    pg.click("[data-testid=cm-host] .cm-content"); pg.keyboard.press("Control+a"); pg.keyboard.type("<h1>Dunia Baru</h1>")
    pg.wait_for_timeout(1000)
    check("kode: pratinjau ikut berubah saat mengetik", "Dunia Baru" in pg.frame_locator("iframe[title='Pratinjau kode']").locator("body").inner_text())
    pg.get_by_role("tab", name="style.css").click(); pg.wait_for_timeout(300)
    check("kode: pindah berkas menampilkan css", "background" in pg.locator("[data-testid=cm-host] .cm-content").inner_text())
    finish_publish(pg)
    w = last_work(st, "Tombol Ajaib")
    files = json.loads(w["content"]) if w and w.get("content") else []
    check("terbit kode: type code, edisi coding, JSON berkas memuat edit", bool(w) and w["type"] == "code" and w["division"] == "coding" and len(files) == 3 and "Dunia Baru" in files[0]["content"] and w["code_language"] == "html", str(w)[:160])
    ctx.close()

    # ============================================================ 5. KANVAS
    st, ctx, pg = open_studio(b)
    pg.fill("#studio-title", "Poster Uji")
    mode(pg, "Kanvas")
    pg.wait_for_selector("[data-testid=canvas-editor] canvas", timeout=20000); pg.wait_for_timeout(800)
    pg.get_by_role("button", name="Terbitkan", exact=True).first.click(); pg.wait_for_timeout(400)
    check("kanvas: kosong -> tidak bisa terbit, ada pesan", "kosong" in pg.inner_text("[role=status]").lower() and pg.get_by_role("dialog").count() == 0)
    pg.get_by_role("button", name="[ Poster ]").click(); pg.wait_for_timeout(900)
    check("kanvas: templat poster mengisi objek dan menyembunyikan pilihan templat", pg.get_by_role("button", name="[ Poster ]").count() == 0)
    saved = lambda: pg.evaluate(f"JSON.parse(localStorage.getItem('{DRAFTS}') || '[]')[0]")
    pg.wait_for_timeout(2000)
    d = saved()
    check("kanvas: draf menyimpan JSON halaman dengan objek", d and len(d["pages"]) == 1 and len(json.loads(d["pages"][0])["objects"]) >= 3, str(d)[:80] if d else "none")
    pg.get_by_role("button", name="Tambah halaman").click(); pg.wait_for_timeout(900)
    pg.get_by_role("button", name="Kotak").click(); pg.wait_for_timeout(600)
    pg.get_by_role("button", name="Halaman 1").click(); pg.wait_for_timeout(900)
    pg.get_by_role("button", name="Teks", exact=True).click(); pg.wait_for_timeout(600)
    check("kanvas: pilih objek memunculkan properti (warna isi, ukuran huruf)", pg.get_by_role("group", name="Warna isi").count() == 1 and pg.get_by_label("Ukuran huruf").count() == 1)
    pg.get_by_role("button", name="Urungkan").click(); pg.wait_for_timeout(500)
    pg.wait_for_timeout(1800)
    d = saved()
    check("kanvas: dua halaman tersimpan", d and len(d["pages"]) == 2 and d["pages"][1] != "", str([len(x) for x in d["pages"]]) if d else "none")
    finish_publish(pg)
    w = last_work(st, "Poster Uji")
    ups = [u for u in pg.storage_posts if "/kanvas/" in u[0]]
    check("terbit kanvas: dua gambar WebP diunggah ke folder pengguna", len(ups) == 2 and all(u[0].startswith(f"works/{MEMBER_ID}/kanvas/") and u[1].startswith("image/webp") for u in ups), str(ups))
    check("terbit kanvas: baris works (image, graphics, slides 2, image_url dari halaman 1)", bool(w) and w["type"] == "image" and w["division"] == "graphics" and isinstance(w.get("slides"), list) and len(w["slides"]) == 2 and w["image_url"] == w["slides"][0]["content"], str(w)[:200])
    check("kanvas: tanpa error halaman", not page_errors(pg), str(page_errors(pg)[:2]))
    ctx.close()

    # ============================================================ 6. UNGGAH
    st, ctx, pg = open_studio(b)
    pg.fill("#studio-title", "Foto Senja")
    mode(pg, "Unggah")
    pg.locator("input[type=file][aria-label='Berkas foto atau video']").set_input_files({"name": "x.svg", "mimeType": "image/svg+xml", "buffer": b"<svg xmlns='http://www.w3.org/2000/svg'/>"})
    pg.wait_for_timeout(400)
    check("unggah: SVG ditolak dengan pesan jelas (sesuai allowlist bucket)", "tidak didukung" in pg.inner_text("[role=status]") and pg.locator("img[alt='Pratinjau']").count() == 0)
    pg.locator("input[type=file][aria-label='Berkas foto atau video']").set_input_files({"name": "senja.png", "mimeType": "image/png", "buffer": PNG})
    pg.wait_for_selector("img[alt='Pratinjau']", timeout=4000)
    check("unggah: foto valid tampil sebagai pratinjau", True)
    finish_publish(pg)
    w = last_work(st, "Foto Senja")
    ups = [u for u in pg.storage_posts if "/foto/" in u[0]]
    check("terbit foto: WebP utama dan thumbnail diunggah, type image", len(ups) == 2 and all(u[0].startswith(f"works/{MEMBER_ID}/foto/") and u[1].startswith("image/webp") for u in ups) and bool(w) and w["type"] == "image" and w["thumbnail_url"] and w["image_url"], str(ups))
    ctx.close()

    st, ctx, pg = open_studio(b)
    pg.fill("#studio-title", "Klip Pendek")
    mode(pg, "Unggah")
    pg.locator("input[type=file][aria-label='Berkas foto atau video']").set_input_files({"name": "klip.mp4", "mimeType": "video/mp4", "buffer": MP4})
    pg.wait_for_selector("video[aria-label='Pratinjau video']", timeout=4000)
    pg.locator("select, [role=radio]", has_text="Video Editing").first.click()
    finish_publish(pg)
    w = last_work(st, "Klip Pendek")
    ups = [u for u in pg.storage_posts if "/video/" in u[0] and u[0].endswith(".mp4")]
    check("terbit video: berkas mp4 diunggah apa adanya, type video, image_url menunjuk berkas", len(ups) == 1 and ups[0][1].startswith("video/mp4") and bool(w) and w["type"] == "video" and w["image_url"].endswith(".mp4") and w["division"] == "video", str(ups) + str(w and w["image_url"]))
    ctx.close()

    st, ctx, pg = open_studio(b)
    pg.fill("#studio-title", "Tautan YouTube")
    mode(pg, "Unggah")
    pg.fill("#yt", "bukan tautan"); pg.wait_for_timeout(300)
    check("unggah: tautan tak dikenal memberi peringatan", "belum dikenali" in pg.inner_text("main"))
    pg.fill("#yt", "https://youtu.be/dQw4w9WgXcQ"); pg.wait_for_selector("iframe[title='Pratinjau YouTube']", timeout=3000)
    check("unggah: tautan YouTube tampil sebagai pratinjau nocookie", "youtube-nocookie.com/embed/dQw4w9WgXcQ" in pg.locator("iframe[title='Pratinjau YouTube']").get_attribute("src"))
    pg.locator("[role=radio]", has_text="Video Editing").first.click()
    finish_publish(pg)
    w = last_work(st, "Tautan YouTube")
    check("terbit YouTube: type video, content tautan, tanpa unggahan berkas", bool(w) and w["type"] == "video" and "youtu.be" in w["content"] and not pg.storage_posts and "ytimg.com" in w["image_url"], str(w)[:160])
    ctx.close()

    # ============================================================ 7. DRAF, DIALOG, KEYBOARD
    legacy = [{"id": "lama1", "title": "Draf Lama", "mode": "text", "content": "<p>isi lama yang lumayan panjang ya</p>", "division": "writing", "lastSaved": "2026-01-01T00:00:00.000Z"}]
    st, ctx, pg = open_studio(b, pre=[f"if(!localStorage.getItem('oc_studio_v2_drafts')) localStorage.setItem('oc_studio_v2_drafts', {json.dumps(json.dumps(legacy))})"])
    check("draf lama (v2): dimigrasi dan dibuka di Studio baru", pg.input_value("#studio-title") == "Draf Lama" and "isi lama" in pg.locator(".ProseMirror").inner_text())
    pg.get_by_role("button", name=re.compile(r"\[ Draf")).click()
    pg.get_by_role("dialog", name="Draf").wait_for(timeout=3000)
    check("dialog draf: terbuka, fokus di dalam dialog", pg.evaluate("document.querySelector('[role=dialog]').contains(document.activeElement)"))
    pg.keyboard.press("Escape"); pg.wait_for_timeout(400)
    check("dialog draf: Esc menutup dan fokus kembali ke tombol pemicu", pg.get_by_role("dialog").count() == 0 and "Draf" in (pg.evaluate("document.activeElement.textContent") or ""))
    pg.get_by_role("button", name=re.compile(r"\[ Draf")).click()
    pg.get_by_role("button", name="Draf baru").click(); pg.wait_for_timeout(500)
    check("draf baru: judul kosong, draf lama tetap tersimpan", pg.input_value("#studio-title") == "" and pg.evaluate(f"JSON.parse(localStorage.getItem('{DRAFTS}') || '[]').length") >= 1)
    pg.get_by_role("button", name=re.compile(r"\[ Draf")).click()
    pg.get_by_role("button", name="Hapus draf Draf Lama").click(); pg.wait_for_timeout(400)
    check("draf: hapus draf menghapusnya dari daftar", pg.get_by_role("button", name="Hapus draf Draf Lama").count() == 0)
    ctx.close()

    # galat server: draf aman, bisa coba lagi
    st, ctx, pg = open_studio(b)
    pg.route("**/storage/v1/object/**", lambda r: r.fulfill(status=400, content_type="application/json", headers={"access-control-allow-origin": "*"}, body=json.dumps({"statusCode": "415", "error": "invalid_mime_type", "message": "mime type not supported"})) if r.request.method in ("POST", "PUT") else r.fallback())
    pg.fill("#studio-title", "Gagal Unggah")
    mode(pg, "Unggah")
    pg.locator("input[type=file][aria-label='Berkas foto atau video']").set_input_files({"name": "a.png", "mimeType": "image/png", "buffer": PNG})
    pg.wait_for_selector("img[alt='Pratinjau']")
    pg.get_by_role("button", name="Terbitkan", exact=True).first.click()
    pg.get_by_role("button", name="Terbitkan sekarang").click()
    pg.wait_for_selector("[role=alert]", timeout=15000)
    check("galat: pesan jelas, draf aman, tidak ada baris works", "Format berkas ditolak" in pg.inner_text("[role=alert]") and last_work(st, "Gagal Unggah") is None and "Draf aman" in pg.inner_text("[role=dialog]"))
    pg.get_by_role("button", name="Kembali ke Studio").click()
    check("galat: kembali ke Studio dengan judul tetap ada", pg.input_value("#studio-title") == "Gagal Unggah")
    ctx.close()

    # ============================================================ 8. HP (390 px)
    st, ctx, pg = open_studio(b, viewport=(390, 844))
    over = pg.evaluate("document.documentElement.scrollWidth > window.innerWidth + 1")
    nav = pg.locator("nav[aria-label='Jenis karya']").nth(1)
    check("hp: bilah mode di bawah terlihat, tanpa rel samping, tanpa overflow horizontal", nav.is_visible() and not pg.locator("nav[aria-label='Jenis karya']").first.is_visible() and not over)
    pg.fill("#studio-title", "Karya HP")
    mode(pg, "Kode", mobile=True)
    pg.wait_for_selector("[data-testid=cm-host] .cm-content", timeout=15000)
    pg.get_by_role("tab", name="[ Hasil ]").click(); pg.wait_for_timeout(500)
    check("hp: tab Hasil menampilkan pratinjau, Kode tersembunyi", pg.locator("iframe[title='Pratinjau kode']").is_visible() and not pg.locator("[data-testid=cm-host]").is_visible())
    pg.get_by_role("button", name="Detail karya").click(); pg.get_by_role("dialog", name="Detail karya").wait_for(timeout=3000)
    box = pg.locator("[role=dialog][aria-label='Detail karya']").bounding_box()
    check("hp: Detail membuka lembar dari bawah selebar layar", box and box["width"] >= 388 and box["y"] > 100, str(box))
    pg.keyboard.press("Escape"); pg.wait_for_timeout(300)
    mode(pg, "Kanvas", mobile=True)
    pg.wait_for_selector("[data-testid=canvas-editor] canvas", timeout=20000); pg.wait_for_timeout(700)
    cb = pg.locator("[data-testid=canvas-editor] .upper-canvas").bounding_box()
    check("hp: kanvas muat di layar dan alat bisa digeser", cb and cb["x"] >= 0 and cb["x"] + cb["width"] <= 391 and not pg.evaluate("document.documentElement.scrollWidth > window.innerWidth + 1"), str(cb))
    for t in ("Tulis", "Unggah"):
        mode(pg, t, mobile=True)
        check(f"hp: mode {t} tanpa overflow", not pg.evaluate("document.documentElement.scrollWidth > window.innerWidth + 1"))
    check("hp: tanpa dialog bawaan dan tanpa error", not pg.dialogs and not page_errors(pg), str(page_errors(pg)[:2]))
    ctx.close()

    b.close()

srv.shutdown()
finish()

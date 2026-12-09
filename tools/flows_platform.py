"""Uji alur fase "Platform Katalog": halaman detail karya, laporan, hapus karya sendiri,
antrean moderasi Admin (admin dan moderator), serta navigasi HP. Supabase di-mock (tools/supa_mock.py) dengan aturan
yang sama dengan migrasi 20261209 (visibilitas karya, status ditentukan server).

Pakai: python tools/flows_platform.py .   (butuh dist/ dari vite build dengan VITE_SUPABASE_URL=https://dummy.supabase.co)
"""
import json, os, re, sys
from playwright.sync_api import sync_playwright
from supa_mock import BASE, PNG, MEMBER_ID, ADMIN_ID, PENDING_ID, check, calls, srv, finish
from platform_mock import MOD_ID, OTHER_ID, YT, W, WID, make, seed, rest_hook

with sync_playwright() as p:
    b = p.chromium.launch(channel=(os.environ.get("PW_CHANNEL", "msedge") or None), headless=True)

    # ============================================================ 1. DETAIL KARYA: SETIAP TIPE
    st, ctx, pg = make(b)
    pg.goto(f"{BASE}/karya/{WID(1)}", wait_until="load")
    pg.wait_for_selector("h1:has-text('Puisi Hujan')", timeout=8000)
    check("detail tulisan: isi terbaca penuh", "Halo dunia" in pg.locator("article").inner_text())
    check("detail tulisan: skrip dan onerror disanitasi", pg.evaluate("window.__xss === undefined") and pg.locator("article script").count() == 0 and pg.locator("article img[onerror]").count() == 0)
    check("detail: judul dokumen memuat judul karya", "Puisi Hujan" in pg.title(), pg.title())
    check("detail: tanpa pageerror", not pg.errors, str(pg.errors[:1]))
    ctx.close()

    st, ctx, pg = make(b)
    pg.goto(f"{BASE}/karya/{WID(2)}", wait_until="load")
    pg.wait_for_selector("iframe", timeout=8000)
    sb = pg.locator("iframe").first.get_attribute("sandbox") or ""
    check("detail kode: iframe tersandbox allow-scripts TANPA allow-same-origin", sb.strip() == "allow-scripts", repr(sb))
    pg.get_by_role("button", name="[ Kode ]").click()
    try:
        pg.locator("iframe").wait_for(state="detached", timeout=5000)
        gone = True
    except Exception:
        gone = False
    check("detail kode: tombol Kode menampilkan sumber", gone and pg.get_by_role("button", name="[ Kode ]").get_attribute("aria-pressed") == "true")
    ctx.close()

    st, ctx, pg = make(b)
    pg.goto(f"{BASE}/karya/{WID(3)}", wait_until="load")
    pg.wait_for_selector("iframe", timeout=8000)
    check("detail video: YouTube lewat youtube-nocookie", f"youtube-nocookie.com/embed/{YT}" in (pg.locator("iframe").first.get_attribute("src") or ""))
    ctx.close()

    st, ctx, pg = make(b)
    pg.goto(f"{BASE}/karya/{WID(4)}", wait_until="load")
    pg.wait_for_selector("text=1 / 3", timeout=8000)
    pg.get_by_role("button", name=re.compile("Berikutnya")).click()
    check("detail gambar: carousel berpindah slide", pg.locator("text=2 / 3").count() == 1)
    ctx.close()

    st, ctx, pg = make(b)
    pg.goto(f"{BASE}/karya/{WID(8)}", wait_until="load")
    pg.wait_for_selector("h1:has-text('Impor Instagram')", timeout=8000)
    body = pg.inner_text("body")
    check("detail kurasi: kredit ke Instagram dan sumber asli, tanpa tombol hapus/laporan pemilik", "Post di Instagram" in body and "Hak cipta tetap milik kreatornya" in body and "Hapus karya" not in body)
    ctx.close()

    # ============================================================ 2. VISIBILITAS
    st, ctx, pg = make(b)  # anonim
    pg.goto(f"{BASE}/karya/{WID(6)}", wait_until="load")
    pg.wait_for_selector("text=Karya tidak ditemukan", timeout=8000)
    check("visibilitas: karya pending tidak bisa dibuka anonim", True)
    pg.goto(f"{BASE}/karya/{WID(99)}", wait_until="load")
    pg.wait_for_selector("text=Karya tidak ditemukan", timeout=8000)
    check("visibilitas: id acak -> halaman 'tidak ditemukan' tanpa crash", not pg.errors, str(pg.errors[:1]))
    ctx.close()

    st, ctx, pg = make(b, uid=PENDING_ID)
    pg.goto(f"{BASE}/karya/{WID(6)}", wait_until="load")
    pg.wait_for_selector("h1:has-text('Masih Menunggu')", timeout=8000)
    check("visibilitas: pemilik melihat karyanya yang pending dengan spanduk status", "Menunggu persetujuan" in pg.inner_text("body"))
    pg.goto(f"{BASE}/karya/{WID(7)}", wait_until="load")
    pg.wait_for_selector("h1:has-text('Sudah Ditolak')", timeout=8000)
    check("visibilitas: pemilik melihat alasan penolakan", "Gambar buram" in pg.inner_text("body"))
    ctx.close()

    st, ctx, pg = make(b, uid=OTHER_ID)
    pg.goto(f"{BASE}/karya/{WID(6)}", wait_until="load")
    pg.wait_for_selector("text=Karya tidak ditemukan", timeout=8000)
    check("visibilitas: anggota lain tidak melihat karya pending orang", True)
    ctx.close()

    # ============================================================ 3. LAPORAN
    st, ctx, pg = make(b, uid=OTHER_ID)
    pg.goto(f"{BASE}/karya/{WID(1)}", wait_until="load")
    pg.wait_for_selector("h1:has-text('Puisi Hujan')", timeout=8000)
    pg.get_by_role("button", name="Laporkan", exact=True).click()
    pg.get_by_role("dialog", name="Laporkan karya").wait_for(timeout=4000)
    pg.select_option("select", "hak_cipta")
    pg.fill("textarea", "Ini karya saya")
    pg.get_by_role("button", name="Kirim laporan").click()
    pg.wait_for_selector("text=Terima kasih", timeout=4000)
    r = st["reports"]
    check("laporan: terkirim dengan alasan dan keterangan", len(r) == 1 and r[0]["reason"] == "hak_cipta" and r[0]["detail"] == "Ini karya saya" and r[0]["work_id"] == WID(1), str(r))
    pg.keyboard.press("Escape")
    pg.get_by_role("button", name="Laporkan", exact=True).click()
    pg.get_by_role("button", name="Kirim laporan").click()
    pg.wait_for_selector("text=sudah pernah melaporkan", timeout=4000)
    check("laporan: laporan ganda ditolak dengan pesan ramah", len(st["reports"]) == 1)
    ctx.close()

    st, ctx, pg = make(b)
    pg.goto(f"{BASE}/karya/{WID(1)}", wait_until="load")
    pg.wait_for_selector("h1:has-text('Puisi Hujan')", timeout=8000)
    check("laporan: anonim diarahkan masuk, bukan membuka dialog", pg.locator("text=Masuk untuk melaporkan").count() == 1)
    ctx.close()

    # ============================================================ 4. HAPUS KARYA SENDIRI
    st, ctx, pg = make(b, uid=MEMBER_ID)
    pg.goto(f"{BASE}/karya/{WID(1)}", wait_until="load")
    pg.wait_for_selector("h1:has-text('Puisi Hujan')", timeout=8000)
    check("hapus: pemilik melihat tombol hapus, bukan laporkan", pg.get_by_role("button", name="Hapus karya").count() == 1 and pg.get_by_role("button", name="Laporkan", exact=True).count() == 0)
    pg.get_by_role("button", name="Hapus karya").click()
    pg.get_by_role("alertdialog").wait_for(timeout=3000)
    pg.get_by_role("button", name="Batal").click()
    check("hapus: Batal tidak menghapus", not st.get("deletes"))
    pg.get_by_role("button", name="Hapus karya").click()
    pg.get_by_role("button", name="Ya, hapus").click()
    pg.wait_for_timeout(1500)
    check("hapus: DELETE terkirim untuk karya itu dan state berubah", st.get("deletes") == [{"id": WID(1), "uid": MEMBER_ID, "ok": True}] and not any(w["id"] == WID(1) for w in st["works"]), str(st.get("deletes")))
    check("hapus: tanpa dialog bawaan browser (confirm/alert)", not pg.dialogs, str(pg.dialogs))
    ctx.close()

    # ============================================================ 6. ADMIN: ANTREAN MODERASI
    st, ctx, pg = make(b, uid=ADMIN_ID)
    pg.goto(f"{BASE}/admin/content", wait_until="load")
    pg.wait_for_selector("h1:has-text('Moderasi Konten')", timeout=8000)
    pg.wait_for_selector("h3:has-text('Masih Menunggu')", timeout=8000)
    check("admin: tab Menunggu hanya berisi karya pending", pg.locator("h3:has-text('Masih Menunggu')").count() == 1 and pg.locator("h3:has-text('Puisi Hujan')").count() == 0)
    pg.get_by_role("button", name="Setujui").first.click()
    pg.wait_for_timeout(1200)
    check("admin: Setujui mengirim PATCH status=published", st.get("patches") and st["patches"][-1]["patch"].get("status") == "published" and st["patches"][-1]["ids"] == [WID(6)], str(st.get("patches")))
    pg.get_by_role("tab", name=re.compile("Semua karya")).click()
    pg.wait_for_selector("h3:has-text('Sudah Ditolak')", timeout=5000)
    pg.get_by_role("button", name="Tolak").first.click()
    pg.get_by_role("dialog", name="Tolak karya").wait_for(timeout=3000)
    pg.fill("textarea", "Tidak sesuai aturan")
    pg.get_by_role("dialog").get_by_role("button", name="Tolak karya").click()
    pg.wait_for_timeout(1200)
    last = st["patches"][-1]
    check("admin: Tolak mengirim status=rejected beserta catatan", last["patch"] == {"status": "rejected", "moderation_note": "Tidak sesuai aturan"}, str(last))
    pg.get_by_role("button", name=re.compile("^Hapus ")).first.click()
    pg.get_by_role("dialog", name="Hapus karya").wait_for(timeout=3000)
    check("admin: hapus memakai dialog sendiri berbahasa Indonesia, bukan confirm()", not pg.dialogs and "Hapus permanen" in pg.inner_text("body"))
    pg.get_by_role("button", name="Batal").click()
    check("admin: tanpa pageerror", not pg.errors, str(pg.errors[:1]))
    ctx.close()

    # laporan di antrean
    st, ctx, pg = make(b, uid=ADMIN_ID)
    st["reports"].append({"id": "rrrrrrrr-0000-4000-8000-000000000001", "work_id": WID(5), "reporter_id": OTHER_ID, "reason": "plagiat", "detail": "Mirip karya X", "status": "open", "created_at": "2026-12-08T00:00:00Z"})
    pg.goto(f"{BASE}/admin/content", wait_until="load")
    pg.get_by_role("tab", name=re.compile("Laporan")).click()
    pg.wait_for_selector("text=Mirip karya X", timeout=5000)
    check("admin: tab Laporan menampilkan alasan dan keterangan pelapor", "plagiat" in pg.inner_text("body").lower())
    pg.get_by_role("button", name="Abaikan").click()
    pg.wait_for_timeout(1000)
    check("admin: Abaikan menutup laporan", st["report_patches"][-1]["patch"]["status"] == "dismissed")
    ctx.close()

    # ============================================================ 7. MODERATOR: HANYA ANTREAN
    st, ctx, pg = make(b, uid=MOD_ID)
    pg.goto(f"{BASE}/admin", wait_until="load")
    pg.wait_for_selector("h1:has-text('Moderasi Konten')", timeout=8000)
    check("moderator: /admin dialihkan ke antrean konten", pg.url.endswith("/admin/content"), pg.url)
    check("moderator: tidak melihat menu Pengguna/Pengaturan dan tombol hapus", pg.locator("nav >> text=Pengguna").count() == 0 and pg.get_by_role("button", name=re.compile("^Hapus ")).count() == 0)
    pg.goto(f"{BASE}/admin/users", wait_until="load")
    pg.wait_for_timeout(2000)
    check("moderator: /admin/users ditolak (dialihkan ke beranda)", pg.url.rstrip("/") == BASE, pg.url)
    ctx.close()

    st, ctx, pg = make(b, uid=MEMBER_ID)
    pg.goto(f"{BASE}/admin/content", wait_until="load")
    pg.wait_for_timeout(2000)
    check("anggota biasa: /admin/content ditolak", pg.url.rstrip("/") == BASE, pg.url)
    ctx.close()

    # ============================================================ 8. NAVIGASI HP DAN GABUNG
    st, ctx, pg = make(b, uid=MEMBER_ID, viewport=(390, 844))
    pg.goto(BASE + "/gabung", wait_until="load")
    pg.wait_for_selector("text=Buat akun platform", timeout=8000)
    pg.get_by_role("button", name=re.compile("Menu")).click()
    check("HP: menu anggota memuat tautan Unggah karya", pg.get_by_role("link", name="Unggah karya").count() == 1)
    check("HP: tanpa luapan horizontal di /gabung", pg.evaluate("document.documentElement.scrollWidth <= window.innerWidth"))
    ctx.close()

    st, ctx, pg = make(b, viewport=(390, 844))
    pg.goto(f"{BASE}/karya/{WID(1)}", wait_until="load")
    pg.wait_for_selector("h1:has-text('Puisi Hujan')", timeout=8000)
    check("HP: detail karya tanpa luapan horizontal", pg.evaluate("document.documentElement.scrollWidth <= window.innerWidth"))
    ctx.close()

    # ============================================================ 9. LOGIN DAN DAFTAR BERTEMA KATALOG
    st, ctx, pg = make(b, viewport=(390, 844))
    pg.goto(BASE + "/login", wait_until="load")
    pg.wait_for_selector("h1", timeout=8000)
    check("login: memakai shell Katalog (nav modern, bukan nav gelap lama)", pg.locator("header.oc-nav").count() == 1 and pg.evaluate("getComputedStyle(document.body.firstElementChild).backgroundColor") != "rgb(3, 3, 3)")
    check("login: tanpa luapan horizontal di HP", pg.evaluate("document.documentElement.scrollWidth <= window.innerWidth"))
    check("login: kolom email/password punya label terhubung", pg.get_by_label("Email").count() == 1 and pg.get_by_label("Password").count() == 1)
    ctx.close()

    st, ctx, pg = make(b)
    pg.goto(BASE + "/register", wait_until="load")
    pg.fill("#reg-username", "Rina Besar")
    pg.fill("#reg-email", "rina@example.invalid")
    pg.fill("#reg-password", "rahasia1")
    pg.get_by_role("button", name="Buat akun").click()
    pg.wait_for_selector("[role=alert]", timeout=4000)
    check("daftar: username tidak valid ditolak di klien dengan pesan jelas, tanpa memanggil server",
          "huruf kecil" in pg.inner_text("[role=alert]") and not calls(st, "POST", "/auth/v1/signup"))
    pg.fill("#reg-username", "rina_01")
    pg.get_by_role("button", name="Buat akun").click()
    pg.wait_for_selector("[role=alert]", timeout=4000)
    check("daftar: tanpa persetujuan Aturan Komunitas, akun tidak dibuat", "Aturan Komunitas" in pg.inner_text("[role=alert]") and not calls(st, "POST", "/auth/v1/signup"))
    with pg.expect_popup() as pop:
        pg.get_by_role("link", name="Aturan Komunitas").click()
    pop.value.wait_for_load_state()
    check("daftar: tautan Aturan membuka halaman /aturan di tab baru", pop.value.url.endswith("/aturan"), pop.value.url)
    pop.value.close()
    pg.get_by_label(re.compile("setuju dengan")).check()
    pg.get_by_role("button", name="Buat akun").click()
    pg.wait_for_timeout(1500)
    sign = calls(st, "POST", "/auth/v1/signup")
    meta = json.loads(sign[0]["body"]).get("data", {}) if sign else {}
    check("daftar: signup terkirim dengan username dan email yang dirapikan", bool(sign) and meta.get("username") == "rina_01", str(sign[:1]))
    check("daftar: tanpa panggilan ke ui-avatars.com, persetujuan tercatat di metadata", "avatar_url" not in meta and bool(meta.get("terms_accepted_at")), str(meta))
    check("daftar: tanpa alert() bawaan browser", not pg.dialogs, str(pg.dialogs))
    ctx.close()

    # ============================================================ 9b. HALAMAN ATURAN
    st, ctx, pg = make(b)
    pg.goto(BASE + "/aturan", wait_until="load")
    pg.wait_for_selector("h1", timeout=8000)
    txt = pg.inner_text("main")
    check("aturan: halaman memuat tujuh bagian, memakai shell Katalog, tanpa error", all(k in txt for k in ("Karyamu tetap milikmu", "Peninjauan oleh pengurus", "Data yang kami simpan", "Karya kurasi dari Instagram")) and not pg.errors, str(pg.errors[:1]))
    check("aturan: footer situs menaut ke /aturan", pg.locator("footer a[href='/aturan']").count() >= 1)
    ctx.close()

    # ============================================================ 10. PROFIL / PORTOFOLIO
    st, ctx, pg = make(b)  # pengunjung anonim membuka profil pending_uji (punya karya menunggu + ditolak, tidak ada yang terbit)
    pg.goto(f"{BASE}/profile/member_uji", wait_until="load")
    pg.wait_for_selector("h1:has-text('@member_uji')", timeout=8000)
    pg.wait_for_selector("a[aria-label^='Buka karya']", timeout=8000)
    names = pg.locator("a[aria-label^='Buka karya']").evaluate_all("els => els.map(e => e.getAttribute('aria-label'))")
    check("profil: pengunjung hanya melihat karya terbit milik anggota itu", all("Masih Menunggu" not in n and "Sudah Ditolak" not in n and "Punya Orang Lain" not in n for n in names) and len(names) >= 4, str(names))
    check("profil: tanpa tombol Edit/Unggah untuk pengunjung", pg.get_by_role("button", name="Edit").count() == 0 and pg.get_by_role("link", name="Unggah karya").count() == 0)
    check("profil: tanpa pageerror", not pg.errors, str(pg.errors[:1]))
    pg.get_by_role("link", name=re.compile("Buka karya Puisi Hujan")).click()
    pg.wait_for_selector("h1:has-text('Puisi Hujan')", timeout=8000)
    check("profil: klik karya membuka halaman detailnya", "/karya/" in pg.url, pg.url)
    ctx.close()

    st, ctx, pg = make(b, uid=PENDING_ID)
    pg.goto(f"{BASE}/profile/pending_uji", wait_until="load")
    pg.wait_for_selector("h1:has-text('@pending_uji')", timeout=8000)
    pg.wait_for_selector("a[aria-label='Buka karya Masih Menunggu']", timeout=8000)
    body = pg.inner_text("body")
    check("profil: pemilik melihat karya menunggu dan ditolak dengan lencana status", "Menunggu" in body and "Ditolak" in body and pg.locator("a[aria-label='Buka karya Sudah Ditolak']").count() == 1)
    check("profil: pemilik melihat spanduk karya belum tampil di Katalog", "belum tampil di Katalog" in body)
    pg.get_by_role("button", name="Edit").first.click()
    pg.get_by_role("dialog", name="Edit karya").wait_for(timeout=3000)
    opts = pg.locator("dialog, [role=dialog] select option").evaluate_all("els => els.map(e => e.value)")
    check("profil: dialog edit memakai id divisi yang sama dengan Katalog (bukan web-design/graphic)", "graphics" in opts and "coding" in opts and "web-design" not in opts and "graphic" not in opts, str(opts))
    ctx.close()

    st, ctx, pg = make(b)
    pg.goto(f"{BASE}/profile/tidak_ada", wait_until="load")
    pg.wait_for_selector("text=Profil tidak ditemukan", timeout=8000)
    check("profil: username tak dikenal -> halaman 'tidak ditemukan' tanpa crash", not pg.errors, str(pg.errors[:1]))
    ctx.close()

    b.close()

srv.shutdown()
finish()

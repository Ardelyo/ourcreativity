"""Uji alur fase "Platform Katalog": halaman detail karya, laporan, hapus karya sendiri, status moderasi di Studio,
antrean moderasi Admin (admin dan moderator), serta navigasi HP. Supabase di-mock (tools/supa_mock.py) dengan aturan
yang sama dengan migrasi 20261209 (visibilitas karya, status ditentukan server).

Pakai: python tools/flows_platform.py .   (butuh dist/ dari vite build dengan VITE_SUPABASE_URL=https://dummy.supabase.co)
"""
import json, os, re, sys
from urllib.parse import unquote
from playwright.sync_api import sync_playwright
from supa_mock import BASE, PNG, MEMBER_ID, ADMIN_ID, PENDING_ID, check, new_state, new_page, calls, srv, finish, json_resp, CORS

MOD_ID = "44444444-4444-4444-8444-444444444444"
OTHER_ID = "55555555-5555-4555-8555-555555555555"
YT = "dQw4w9WgXcQ"


def W(i, **kw):
    base = {"id": f"aaaaaaaa-0000-4000-8000-{i:012d}", "title": f"Karya {i}", "author": "member_uji", "author_id": MEMBER_ID,
            "division": "graphics", "type": "image", "image_url": "/img.png", "thumbnail_url": None, "link": None, "tags": ["uji"],
            "created_at": "2026-12-01T00:00:00Z", "description": None, "content": None, "code_language": None, "embed_url": None,
            "slides": None, "status": "published", "moderation_note": None}
    base.update(kw)
    return base


def seed(st):
    st["profiles"][MOD_ID] = {"id": MOD_ID, "username": "mod_uji", "avatar_url": "", "is_approved": True, "role": "moderator", "bio": "", "website": "", "updated_at": "2026-01-04T00:00:00Z"}
    st["works"] = [
        W(1, title="Puisi Hujan", type="text", image_url=None, content='<p>Halo dunia</p><script>window.__xss=1</script><img src=x onerror="window.__xss=2">'),
        W(2, title="Animasi Partikel", type="code", image_url=None, code_language="html", content="<h1>hai</h1>"),
        W(3, title="Video Youtube", type="video", image_url=None, content=f"https://www.youtube.com/watch?v={YT}"),
        W(4, title="Tiga Slide", type="image", slides=[{"content": "/a.png"}, {"content": "/b.png"}, {"content": "/c.png"}]),
        W(5, title="Punya Orang Lain", author="orang_lain", author_id=OTHER_ID),
        W(6, title="Masih Menunggu", author_id=PENDING_ID, author="pending_uji", status="pending"),
        W(7, title="Sudah Ditolak", author_id=PENDING_ID, author="pending_uji", status="rejected", moderation_note="Gambar buram"),
        W(8, title="Impor Instagram", author="oc.fotografi", author_id=None, tags=["katalog-ig"], link="https://www.instagram.com/p/abc/"),
    ]
    st["reports"] = []


def visible(st, uid, row):
    role = st["profiles"].get(uid, {}).get("role") if uid else None
    return row["status"] == "published" or (uid and row["author_id"] == uid) or role in ("admin", "moderator")


def eq(q, key):
    v = (q.get(key) or [""])[0]
    return v[3:] if v.startswith("eq.") else None


def rest_hook(c):
    st, table, method, q, uid, route, req = c["state"], c["table"], c["method"], c["q"], c["uid"], c["route"], c["req"]
    role = st["profiles"].get(uid, {}).get("role") if uid else None
    body = json.loads(c["body"]) if c["body"] and c["body"].strip().startswith(("{", "[")) else None
    accept = req.headers.get("accept", "")

    def respond(rows, status=200, total=None):
        n = len(rows) if total is None else total
        if "application/vnd.pgrst.object" in accept:
            return json_resp(route, 200, rows[0]) if rows else json_resp(route, 406, {"code": "PGRST116", "message": "no rows"})
        return json_resp(route, status, rows, {"content-range": f"0-{max(len(rows) - 1, 0)}/{n}"})

    if table == "works":
        rows = [r for r in st["works"] if visible(st, uid, r)]
        if "status" in q and (q["status"][0].startswith("eq.")):
            rows = [r for r in rows if r["status"] == q["status"][0][3:]]
        wid = eq(q, "id")
        if wid:
            rows = [r for r in rows if r["id"] == wid]
        aid = eq(q, "author_id")
        if aid:
            rows = [r for r in rows if r["author_id"] == aid]
        if method == "HEAD":
            return route.fulfill(status=200, headers=dict(CORS, **{"content-range": f"*/{len(rows)}"})) or True
        if method == "GET":
            lim = int((q.get("limit") or ["1000"])[0]); off = int((q.get("offset") or ["0"])[0])
            return respond(rows[off:off + lim], total=len(rows)) or True
        if method == "PATCH":
            patch = body or {}
            ids = eq(q, "id")
            in_ids = re.findall(r"[0-9a-f-]{36}", unquote((q.get("id") or [""])[0])) if (q.get("id") or [""])[0].startswith("in.") else ([ids] if ids else [])
            done = []
            for r in st["works"]:
                if r["id"] in in_ids and (role in ("admin", "moderator") or r["author_id"] == uid):
                    r.update({k: v for k, v in patch.items() if k in ("status", "moderation_note", "title")})
                    done.append(r)
            st.setdefault("patches", []).append({"ids": in_ids, "patch": patch, "uid": uid})
            route.fulfill(status=204, headers=CORS)
            return True
        if method == "DELETE":
            wid = eq(q, "id")
            allowed = [r for r in st["works"] if r["id"] == wid and (role == "admin" or r["author_id"] == uid)]
            for r in allowed:
                st["works"].remove(r)
            st.setdefault("deletes", []).append({"id": wid, "uid": uid, "ok": bool(allowed)})
            route.fulfill(status=204, headers=CORS)
            return True
        return False  # POST: perilaku bawaan supa_mock (trigger status)

    if table.startswith("work_reports") or table == "work_reports":
        if method == "POST":
            if not uid:
                json_resp(route, 401, {"message": "no"}); return True
            if any(r["work_id"] == body["work_id"] and r["reporter_id"] == uid for r in st["reports"]):
                json_resp(route, 409, {"code": "23505", "message": "duplicate key value violates unique constraint"}); return True
            st["reports"].append({"id": f"rrrrrrrr-0000-4000-8000-{len(st['reports']) + 1:012d}", "reporter_id": uid, "status": "open", "created_at": "2026-12-09T00:00:00Z", **body})
            route.fulfill(status=201, headers=CORS, content_type="application/json", body="")
            return True
        if role not in ("admin", "moderator"):
            return respond([]) or True
        rows = [r for r in st["reports"] if r["status"] == (eq(q, "status") or r["status"])]
        if method == "HEAD":
            route.fulfill(status=200, headers=dict(CORS, **{"content-range": f"*/{len(rows)}"})); return True
        if method == "GET":
            out = [dict(r, works=next(({k: w[k] for k in ("id", "title", "author", "status")} for w in st["works"] if w["id"] == r["work_id"]), None)) for r in rows]
            return respond(out) or True
        if method == "PATCH":
            rid = eq(q, "id")
            for r in st["reports"]:
                if r["id"] == rid:
                    r.update(body)
            st.setdefault("report_patches", []).append({"id": rid, "patch": body})
            route.fulfill(status=204, headers=CORS); return True
    return False


def make(b, uid=None, viewport=(1440, 900)):
    st = new_state()
    seed(st)
    ctx, pg = new_page(b, st, seed_user=uid, viewport=viewport, rest_hook=rest_hook)
    pg.route("**/youtube-nocookie.com/**", lambda r: r.fulfill(status=200, content_type="text/html", body="<p>yt</p>"))
    pg.route("**/img.png", lambda r: r.fulfill(status=200, content_type="image/png", body=PNG))
    for n in ("a", "b", "c"):
        pg.route(f"**/{n}.png", lambda r: r.fulfill(status=200, content_type="image/png", body=PNG))
    return st, ctx, pg


WID = lambda i: f"aaaaaaaa-0000-4000-8000-{i:012d}"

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

    # ============================================================ 5. STUDIO: STATUS SETELAH PUBLIKASI
    DRAFT = [{"id": "d1", "title": "Karya Uji", "mode": "image", "content": "", "division": "graphics", "lastSaved": "2026-01-01T00:00:00.000Z"}]

    def publish(uid):
        st_, ctx_, pg_ = make(b, uid=uid)
        pg_.add_init_script(f"localStorage.setItem('oc_studio_v2_drafts', {json.dumps(json.dumps(DRAFT))})")
        pg_.goto(BASE + "/studio", wait_until="load")
        pg_.wait_for_selector("button[title='Pengaturan']", timeout=10000)
        pg_.locator("button[title='Pengaturan']").dispatch_event("click")
        pg_.wait_for_selector("text=Detail Draft", timeout=5000)
        pg_.locator("input[type=file][accept='image/*']").last.set_input_files({"name": "karya.png", "mimeType": "image/png", "buffer": PNG})
        pg_.get_by_role("button", name=re.compile("Publikasikan Proyek")).click()
        pg_.wait_for_timeout(6500)
        return st_, ctx_, pg_

    st, ctx, pg = publish(MEMBER_ID)
    created = [w for w in st["works"] if w["title"] == "Karya Uji"]
    check("studio: anggota disetujui -> karya terbit dan kembali ke /karya", len(created) == 1 and created[0]["status"] == "published" and pg.url.endswith("/karya"), f"{created and created[0]['status']} {pg.url}")
    ctx.close()

    st, ctx, pg = publish(PENDING_ID)
    created = [w for w in st["works"] if w["title"] == "Karya Uji"]
    check("studio: akun baru -> karya menunggu, dibawa ke halaman karyanya", len(created) == 1 and created[0]["status"] == "pending" and f"/karya/{created[0]['id']}" in pg.url, f"{created and created[0]['status']} {pg.url}")
    pg.wait_for_timeout(800)
    check("studio: halaman karya menunjukkan spanduk Menunggu persetujuan", "Menunggu persetujuan" in pg.inner_text("body"))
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
    pg.wait_for_timeout(1500)
    sign = calls(st, "POST", "/auth/v1/signup")
    check("daftar: signup terkirim dengan username dan email yang dirapikan", bool(sign) and json.loads(sign[0]["body"]).get("data", {}).get("username") == "rina_01", str(sign[:1]))
    check("daftar: tanpa alert() bawaan browser", not pg.dialogs, str(pg.dialogs))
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

"""Uji alur login, guard admin, aksi admin, unggah avatar dan publikasi Studio terhadap build (dist/).

Supabase di-mock dengan state; tidak ada request ke layanan produksi. Mock Storage menegakkan aturan
yang SAMA dengan policy produksi (supabase/migrations/20261128*.sql), jadi jika kode mengunggah ke path
yang akan ditolak RLS, tes ini gagal (kontrol negatif membuktikannya).

Pakai: python flows_ui.py <path_ke_repo>   (butuh `dist/` hasil vite build dengan
VITE_SUPABASE_URL=https://dummy.supabase.co dan VITE_SUPABASE_ANON_KEY=dummy)
"""
import json, os, re, sys
from playwright.sync_api import sync_playwright
from supa_mock import (BASE, REF, PNG, MEMBER_ID, ADMIN_ID, PENDING_ID, check, fails, new_state, new_page, calls, srv, finish)

with sync_playwright() as p:
    b = p.chromium.launch(channel=(os.environ.get("PW_CHANNEL", "msedge") or None), headless=True)

    # ============================================================ 1. LOGIN
    st = new_state()
    ctx, pg = new_page(b, st)
    pg.goto(BASE + "/login", wait_until="load")
    pg.fill("input[type=email]", "uji@example.invalid")
    pg.fill("input[type=password]", "rahasia-uji")
    pg.click("button[type=submit]")
    pg.wait_for_timeout(2500)
    tok = calls(st, "POST", "/auth/v1/token")
    body = json.loads(tok[0]["body"]) if tok else {}
    check("login: kredensial dikirim ke endpoint auth", bool(tok) and body.get("email") == "uji@example.invalid" and body.get("password") == "rahasia-uji")
    check("login: berhasil -> pindah ke beranda", pg.url.rstrip("/") == BASE, pg.url)
    check("login: sesi tersimpan", pg.evaluate(f"!!localStorage.getItem('sb-{REF}-auth-token')"))
    check("login: profil diambil setelah masuk", bool(calls(st, "GET", "/rest/v1/profiles")))
    check("login: tanpa pageerror", not pg.errors, str(pg.errors[:1]))
    ctx.close()

    st = new_state()
    st["login_ok"] = False
    ctx, pg = new_page(b, st)
    pg.goto(BASE + "/login", wait_until="load")
    pg.fill("input[type=email]", "uji@example.invalid")
    pg.fill("input[type=password]", "salah")
    pg.click("button[type=submit]")
    pg.wait_for_timeout(1500)
    check("login gagal: pesan galat tampil, tetap di /login",
          "Email atau password salah" in pg.inner_text("body") and pg.url.endswith("/login"), pg.url)
    check("login gagal: tidak ada sesi tersimpan", not pg.evaluate(f"!!localStorage.getItem('sb-{REF}-auth-token')"))
    ctx.close()

    # ============================================================ 2. GUARD ADMIN
    st = new_state()
    ctx, pg = new_page(b, st)
    pg.goto(BASE + "/admin", wait_until="load")
    pg.wait_for_timeout(2000)
    check("admin: tanpa login dialihkan ke beranda", pg.url.rstrip("/") == BASE, pg.url)
    ctx.close()

    st = new_state()
    ctx, pg = new_page(b, st, seed_user=MEMBER_ID)
    pg.goto(BASE + "/admin/users", wait_until="load")
    pg.wait_for_timeout(2500)
    check("admin: member biasa dialihkan ke beranda", pg.url.rstrip("/") == BASE, pg.url)
    check("admin: member biasa tidak melihat panel pengguna", "Manajemen Pengguna" not in pg.inner_text("body"))
    ctx.close()

    # ============================================================ 3. AKSI ADMIN
    st = new_state()
    ctx, pg = new_page(b, st, seed_user=ADMIN_ID)
    pg.goto(BASE + "/admin/users", wait_until="load")
    pg.wait_for_selector("text=Manajemen Pengguna", timeout=8000)
    pg.wait_for_selector("text=pending_uji", timeout=8000)
    check("admin: panel pengguna tampil untuk admin", pg.url.endswith("/admin/users"), pg.url)
    check("admin: daftar pengguna dari server tampil", all(n in pg.inner_text("body") for n in ("member_uji", "admin_uji", "pending_uji")))
    row = pg.locator("tr", has_text="pending_uji")
    row.locator("button[title='Setujui']").click(force=True)
    pg.wait_for_timeout(1500)
    patch = [c for c in calls(st, "PATCH", "/rest/v1/profiles") if f"eq.{PENDING_ID}" in c["q"].get("id", [""])[0]]
    check("admin: Setujui mengirim PATCH is_approved=true hanya untuk user itu",
          len(patch) == 1 and json.loads(patch[0]["body"]) == {"is_approved": True}, str([c["body"] for c in patch]))
    check("admin: state server berubah", st["profiles"][PENDING_ID]["is_approved"] is True)
    row = pg.locator("tr", has_text="member_uji")
    row.locator("button[title='Jadikan Admin']").click(force=True)
    pg.wait_for_timeout(1200)
    patch = [c for c in calls(st, "PATCH", "/rest/v1/profiles") if f"eq.{MEMBER_ID}" in c["q"].get("id", [""])[0]]
    check("admin: Jadikan Admin mengirim PATCH role=admin", len(patch) == 1 and json.loads(patch[0]["body"]) == {"role": "admin"})
    check("admin: tanpa pageerror", not pg.errors, str(pg.errors[:1]))
    ctx.close()

    # ============================================================ 4. UNGGAH AVATAR (Settings)
    st = new_state()
    ctx, pg = new_page(b, st, seed_user=MEMBER_ID)
    pg.goto(BASE + "/settings", wait_until="load")
    pg.wait_for_selector("input[type=file]", state="attached", timeout=8000)
    pg.locator("input[type=file]").set_input_files({"name": "a.png", "mimeType": "image/png", "buffer": PNG})
    pg.fill("textarea", "bio dari tes")
    pg.get_by_role("button", name=re.compile("Simpan Perubahan")).click()
    pg.wait_for_timeout(2500)
    up = [c for c in calls(st, "POST", "/storage/v1/object/avatars/")]
    check("avatar: diunggah ke avatars/<user_id>-<ts>.png",
          len(up) == 1 and re.fullmatch(rf"/storage/v1/object/avatars/{MEMBER_ID}-\d+\.png", up[0]["path"]) is not None,
          str([c["path"] for c in up]))
    ups = [c for c in calls(st, "POST", "/rest/v1/profiles")]
    pl = json.loads(ups[0]["body"]) if ups else {}
    if isinstance(pl, list):
        pl = pl[0]
    check("avatar: profil disimpan tanpa role/is_approved (aman terhadap trigger anti-eskalasi)",
          bool(ups) and "role" not in pl and "is_approved" not in pl and pl.get("id") == MEMBER_ID and pl.get("bio") == "bio dari tes", str(sorted(pl)))
    check("avatar: URL publik avatars tersimpan di profil", f"{REF}.supabase.co/storage/v1/object/public/avatars/" in pl.get("avatar_url", ""), pl.get("avatar_url", ""))
    check("avatar: notifikasi berhasil tampil", "Profil berhasil diperbarui" in pg.inner_text("body"))
    check("avatar: tanpa pageerror", not pg.errors, str(pg.errors[:1]))
    ctx.close()

    # ============================================================ 5. PUBLIKASI STUDIO (mode Unggah foto)
    # Studio baru mengunggah ke works/<uid>/..., yang diizinkan policy lama (20261128) maupun baru (20261128b).
    def publish(policy):
        st_ = new_state(policy)
        ctx_, pg_ = new_page(b, st_, seed_user=MEMBER_ID)
        pg_.goto(BASE + "/studio", wait_until="load")
        pg_.wait_for_selector("#studio-title", timeout=10000)
        pg_.fill("#studio-title", "Karya Uji")
        pg_.locator("nav[aria-label='Jenis karya']").first.get_by_role("button", name="Unggah").click()
        pg_.locator("input[type=file][aria-label='Berkas foto atau video']").set_input_files({"name": "karya.png", "mimeType": "image/png", "buffer": PNG})
        pg_.wait_for_selector("img[alt='Pratinjau']", timeout=5000)
        pg_.get_by_role("button", name="Terbitkan", exact=True).first.click()
        pg_.get_by_role("button", name="Terbitkan sekarang").click()
        pg_.wait_for_selector("text=/Karyamu sudah|Belum berhasil/", timeout=20000)
        return st_, ctx_, pg_

    for policy in ("current", "old"):
        st, ctx, pg = publish(policy)
        ups = [c["path"] for c in calls(st, "POST", "/storage/v1/object/works/")]
        works = calls(st, "POST", "/rest/v1/works")
        wb = json.loads(works[0]["body"])[0] if works else {}
        check(f"studio ({policy}): foto dan thumbnail diunggah ke works/<uid>/foto/*.webp", len(ups) == 2 and all(re.fullmatch(rf"/storage/v1/object/works/{MEMBER_ID}/foto/\d+_\w+(_t)?\.webp", u) for u in ups), str(ups))
        check(f"studio ({policy}): karya disimpan dengan author_id = user login, type=image",
              bool(works) and wb.get("author_id") == MEMBER_ID and wb.get("type") == "image" and wb.get("title") == "Karya Uji", str({k: wb.get(k) for k in ("author_id", "type", "title")}))
        check(f"studio ({policy}): image_url mengarah ke works/<uid>", f"/storage/v1/object/public/works/{MEMBER_ID}/foto/" in (wb.get("image_url") or ""), str(wb.get("image_url")))
        check(f"studio ({policy}): tanpa dialog bawaan dan tanpa pageerror", not pg.dialogs and not [e for e in pg.errors if "localStorage" not in e], str(pg.dialogs) + str(pg.errors[:1]))
        ctx.close()

    # ============================================================ 6. EDITOR STUDIO TIDAK CRASH (mode teks bawaan)
    # Regresi nyata: editor Tiptap yang di-destroy setelah effect disambung ulang membuat seluruh /studio crash.
    st = new_state()
    ctx, pg = new_page(b, st, seed_user=MEMBER_ID)
    pg.goto(BASE + "/studio", wait_until="load")
    pg.wait_for_timeout(3500)
    check("studio: halaman tidak crash (tanpa ErrorBoundary)", "Terjadi Kesalahan" not in pg.inner_text("body"), pg.inner_text("body")[:120].replace("\n", " "))
    check("studio: editor teks tampil", pg.locator(".ProseMirror").count() == 1)
    if pg.locator(".ProseMirror").count():
        pg.locator(".ProseMirror").first.click()
        pg.keyboard.type("halo dunia")
        pg.wait_for_timeout(400)
        check("studio: editor bisa diketik", "halo dunia" in pg.locator(".ProseMirror").first.inner_text())
    check("studio: tanpa pageerror", not pg.errors, str(pg.errors[:1]))
    ctx.close()

    # ============================================================ 7. ADMIN: REFRESH LANGSUNG DI /admin TIDAK MELEMPAR ADMIN KELUAR
    # Regresi nyata: loading dimatikan sebelum profil (role) selesai diambil; AdminGuard mengalihkan admin sah.
    st = new_state()
    ctx, pg = new_page(b, st, seed_user=ADMIN_ID)
    pg.goto(BASE + "/admin", wait_until="load")
    pg.wait_for_timeout(2500)
    check("admin: refresh langsung di /admin tetap di /admin", pg.url.rstrip("/").endswith("/admin"), pg.url)
    ctx.close()

    b.close()

srv.shutdown()
finish()

"""Mock Supabase + server SPA bersama untuk uji alur Playwright (tools/flows_*.py).

Tidak ada request ke layanan produksi. Mock Storage menegakkan aturan yang SAMA dengan policy produksi.
Uji per area memperluas mock lewat `rest_hook(ctx)` tanpa mengubah berkas ini:
    def hook(c):  # c: dict(route, req, method, table, q, body, uid, state)
        if c["table"] == "works" and c["method"] == "GET": ...; return True   # sudah ditangani
        return False                                                           # lanjut ke perilaku bawaan
    ctx, pg = new_page(b, st, seed_user=MEMBER_ID, rest_hook=hook)
"""
import base64, http.server, json, mimetypes, os, re, socketserver, struct, sys, threading, time, zlib
from pathlib import Path
from urllib.parse import parse_qs, urlparse

root = Path(sys.argv[1] if len(sys.argv) > 1 else ".") / os.environ.get("OC_DIST", "dist")
REF = os.environ.get("TEST_SUPABASE_REF", "dummy")
fails = []


def check(name, ok, detail=""):
    print(f"[{'OK ' if ok else 'GAGAL'}] {name} {detail}")
    if not ok:
        fails.append(name)


def finish():
    print("\nHASIL:", "LOLOS" if not fails else "GAGAL: " + "; ".join(fails))
    sys.exit(1 if fails else 0)


# ------------------------------------------------------------------ server statis (SPA)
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


# ------------------------------------------------------------------ data uji
def b64u(b):
    return base64.urlsafe_b64encode(b).rstrip(b"=").decode()


def jwt(uid, role="authenticated"):
    h = b64u(json.dumps({"alg": "HS256", "typ": "JWT"}).encode())
    p = b64u(json.dumps({"sub": uid, "role": role, "exp": int(time.time()) + 3600, "aud": "authenticated"}).encode())
    return f"{h}.{p}.{b64u(b'sig')}"


def make_png(w=64, h=64):
    raw = b"".join(b"\x00" + bytes([200, 60, 90]) * w for _ in range(h))
    def chunk(t, d):
        c = struct.pack(">I", len(d)) + t + d
        return c + struct.pack(">I", zlib.crc32(t + d) & 0xFFFFFFFF)
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b""))


PNG = make_png()
MEMBER_ID = "11111111-1111-4111-8111-111111111111"
ADMIN_ID = "22222222-2222-4222-8222-222222222222"
PENDING_ID = "33333333-3333-4333-8333-333333333333"


def new_state(policy="current"):
    return {
        "login_ok": True,
        "login_as": MEMBER_ID,
        "policy": policy,  # "current" = produksi sekarang, "old" = versi pertama 20261128 (regresi)
        "profiles": {
            MEMBER_ID: {"id": MEMBER_ID, "username": "member_uji", "avatar_url": "", "is_approved": True, "role": "member", "bio": "", "website": "", "updated_at": "2026-01-01T00:00:00Z"},
            ADMIN_ID: {"id": ADMIN_ID, "username": "admin_uji", "avatar_url": "", "is_approved": True, "role": "admin", "bio": "", "website": "", "updated_at": "2026-01-02T00:00:00Z"},
            PENDING_ID: {"id": PENDING_ID, "username": "pending_uji", "avatar_url": "", "is_approved": False, "role": "member", "bio": "", "website": "", "updated_at": "2026-01-03T00:00:00Z"},
        },
        "calls": [],
    }


def storage_allowed(state, bucket, path, uid):
    """Cermin policy storage produksi (20261128 + 20261128b)."""
    if not uid:
        return False  # anon tidak boleh upload
    parts = path.split("/")
    folder1 = parts[0] if len(parts) > 1 else None
    if bucket == "works":
        allowed = {uid} if state["policy"] == "old" else {uid, "images", "videos"}
        return folder1 is None or folder1 in allowed
    if bucket == "avatars":
        return path.startswith(uid + "-")
    return False


CORS = {"access-control-allow-origin": "*", "access-control-allow-headers": "*",
        "access-control-allow-methods": "*", "access-control-expose-headers": "content-range"}


def json_resp(route, status, body, extra=None):
    h = dict(CORS)
    h.update(extra or {})
    route.fulfill(status=status, content_type="application/json", body=json.dumps(body), headers=h)


def supa_handler(state, rest_hook=None):
    def handler(route):
        req = route.request
        u = urlparse(req.url)
        path, q, method = u.path, parse_qs(u.query), req.method
        if method == "OPTIONS":
            return route.fulfill(status=204, headers=CORS)
        try:
            body = req.post_data or ""
        except UnicodeDecodeError:  # unggahan file = badan biner
            body = ""
        auth =req.headers.get("authorization", "")
        m = re.search(r"Bearer\s+[^.]+\.([^.]+)\.", auth)
        uid = None
        if m:
            try:
                claims = json.loads(base64.urlsafe_b64decode(m.group(1) + "=" * (-len(m.group(1)) % 4)))
                uid = claims.get("sub")
            except Exception:
                uid = None
        state["calls"].append({"method": method, "path": path, "q": q, "body": body, "uid": uid})

        # ---- auth
        if path == "/auth/v1/token" and method == "POST":
            if not state["login_ok"]:
                return json_resp(route, 400, {"code": 400, "error_code": "invalid_credentials", "msg": "Invalid login credentials"})
            uid_ = state["login_as"]
            user = {"id": uid_, "aud": "authenticated", "role": "authenticated", "email": "uji@example.invalid", "app_metadata": {}, "user_metadata": {}, "created_at": "2026-01-01T00:00:00Z"}
            return json_resp(route, 200, {"access_token": jwt(uid_), "token_type": "bearer", "expires_in": 3600,
                                         "expires_at": int(time.time()) + 3600, "refresh_token": "r", "user": user})
        if path == "/auth/v1/user":
            return json_resp(route, 200, {"id": uid or MEMBER_ID, "aud": "authenticated", "email": "uji@example.invalid", "app_metadata": {}, "user_metadata": {}, "created_at": "2026-01-01T00:00:00Z"})
        if path == "/auth/v1/signup" and method == "POST":
            return json_resp(route, 200, {"id": "66666666-6666-4666-8666-666666666666", "aud": "authenticated", "email": "uji@example.invalid", "app_metadata": {}, "user_metadata": {}, "created_at": "2026-01-01T00:00:00Z"})
        if path == "/auth/v1/logout":
            return route.fulfill(status=204, headers=CORS)

        # ---- storage
        if path.startswith("/storage/v1/object/public/"):
            return route.fulfill(status=200, content_type="image/png", body=PNG, headers=CORS)
        if path.startswith("/storage/v1/object/") and method in ("POST", "PUT"):
            rest = path[len("/storage/v1/object/"):]
            bucket, _, objpath = rest.partition("/")
            if not storage_allowed(state, bucket, objpath, uid):
                return json_resp(route, 403, {"statusCode": "403", "error": "Unauthorized", "message": "new row violates row-level security policy"})
            return json_resp(route, 200, {"Key": rest, "Id": "obj"})

        # ---- rest
        if path.startswith("/rest/v1/"):
            table = path[len("/rest/v1/"):]
            if rest_hook and rest_hook({"route": route, "req": req, "method": method, "table": table, "q": q, "body": body, "uid": uid, "state": state}):
                return
            if table == "profiles":
                idq = (q.get("id") or [""])[0]
                target = idq[3:] if idq.startswith("eq.") else None
                if method == "GET":
                    rows = list(state["profiles"].values())
                    uname = (q.get("username") or [""])[0]
                    if uname.startswith("eq."):
                        rows = [r for r in rows if r.get("username") == uname[3:]]
                    if target:
                        rows = [r for r in rows if r["id"] == target]
                    if "eq.false" in (q.get("is_approved") or []):
                        rows = [r for r in rows if not r["is_approved"]]
                    if "eq.admin" in (q.get("role") or []):
                        rows = [r for r in rows if r["role"] == "admin"]
                    if "application/vnd.pgrst.object" in req.headers.get("accept", ""):
                        if not rows:
                            return json_resp(route, 406, {"code": "PGRST116", "message": "no rows"})
                        return json_resp(route, 200, rows[0])
                    return json_resp(route, 200, rows, {"content-range": f"0-{max(len(rows)-1,0)}/{len(rows)}"})
                if method == "PATCH" and target:
                    state["profiles"][target].update(json.loads(body or "{}"))
                    return route.fulfill(status=204, headers=CORS)
                if method == "POST":  # upsert dari Settings
                    data = json.loads(body or "{}")
                    if isinstance(data, list):
                        data = data[0]
                    state["profiles"].setdefault(data["id"], {}).update(data)
                    return route.fulfill(status=204, headers=CORS)
            if table == "works" and method == "POST":
                payload = json.loads(body or "[]")
                payload = payload if isinstance(payload, list) else [payload]
                approved = bool(state["profiles"].get(uid, {}).get("is_approved"))
                rows = []
                for i, r in enumerate(payload):
                    # cermin trigger enforce_work_status: status ditentukan server, bukan klien
                    row = dict(r, id=f"99999999-0000-4000-8000-{len(state.setdefault('works', [])) + i + 1:012d}", status="published" if approved else "pending")
                    state["works"].append(row)
                    rows.append(row)
                wants = "representation" in req.headers.get("prefer", "")
                if not wants:
                    return route.fulfill(status=201, headers=CORS, content_type="application/json", body="")
                single = "application/vnd.pgrst.object" in req.headers.get("accept", "")
                return json_resp(route, 201, rows[0] if single else rows)
            if method == "POST":
                return route.fulfill(status=201, headers=CORS, content_type="application/json", body="[]")
            return json_resp(route, 200, [], {"content-range": "0-0/0"})

        return json_resp(route, 200, [])
    return handler


def new_page(b, state, seed_user=None, viewport=(1440, 900), rest_hook=None):
    ctx = b.new_context(viewport={"width": viewport[0], "height": viewport[1]})
    if seed_user:
        sess = {"access_token": jwt(seed_user), "token_type": "bearer", "expires_in": 3600,
                "expires_at": int(time.time()) + 3600, "refresh_token": "r",
                "user": {"id": seed_user, "aud": "authenticated", "role": "authenticated", "email": "uji@example.invalid",
                         "app_metadata": {}, "user_metadata": {}, "created_at": "2026-01-01T00:00:00Z"}}
        ctx.add_init_script(f"localStorage.setItem('sb-{REF}-auth-token', {json.dumps(json.dumps(sess))})")
    pg = ctx.new_page()
    pg.errors, pg.dialogs = [], []
    pg.on("pageerror", lambda e: pg.errors.append(str(e)))

    def on_dialog(d):
        pg.dialogs.append(d.message)
        d.dismiss()
    pg.on("dialog", on_dialog)
    pg.route("**/*.supabase.co/**", supa_handler(state, rest_hook))
    pg.route("https://api.github.com/**", lambda r: r.abort())
    pg.route("https://fonts.googleapis.com/**", lambda r: r.fulfill(status=200, content_type="text/css", body=""))
    pg.route("https://fonts.gstatic.com/**", lambda r: r.abort())
    pg.route("https://*.vercel-scripts.com/**", lambda r: r.abort())
    pg.route("https://cdn.jsdelivr.net/**", lambda r: r.abort())
    pg.route("**/_vercel/**", lambda r: r.fulfill(status=200, content_type="application/javascript", body=""))
    return ctx, pg


def calls(state, method=None, prefix=None):
    return [c for c in state["calls"] if (method is None or c["method"] == method) and (prefix is None or c["path"].startswith(prefix))]



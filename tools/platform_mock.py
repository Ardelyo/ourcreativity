"""Data uji dan mock Supabase untuk alur platform (dipakai tools/flows_platform.py dan tools/flows_studio.py)."""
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

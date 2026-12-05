"""End-to-end API smoke test covering all three roles and permission boundaries.

Usage:
    python scripts/smoke_test.py [BASE_URL] [SUPER_ADMIN_EMAIL] [SUPER_ADMIN_PASSWORD]

BASE_URL includes the /genai-dev/itask prefix. Defaults: http://localhost:8000/genai-dev/itask, then SUPER_ADMIN_EMAIL / SUPER_ADMIN_PASSWORD from the environment
(there is no built-in password: pass it as an argument or set SUPER_ADMIN_PASSWORD).
Creates throw-away teams/users/tasks with a random suffix, then cleans them up.
Uses only the Python standard library.
"""
import json
import os
import sys
import uuid
import urllib.error
import urllib.request
from datetime import date, timedelta

BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8000/genai-dev/itask").rstrip("/")
SUPER_ADMIN_EMAIL = sys.argv[2] if len(sys.argv) > 2 else os.environ.get("SUPER_ADMIN_EMAIL", "admin@itask.com")
SUPER_ADMIN_PASSWORD = sys.argv[3] if len(sys.argv) > 3 else os.environ.get("SUPER_ADMIN_PASSWORD")
if not SUPER_ADMIN_PASSWORD:
    sys.exit("Admin password required: pass it as the 3rd argument or set SUPER_ADMIN_PASSWORD.")
SUFFIX = uuid.uuid4().hex[:6]

passed = failed = 0


def call(method, path, token=None, body=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(BASE + path, data=data, method=method)
    req.add_header("Content-Type", "application/json")
    if token:
        req.add_header("Authorization", f"Bearer {token}")
    try:
        with urllib.request.urlopen(req) as r:
            raw = r.read()
            return r.status, (json.loads(raw) if raw else None)
    except urllib.error.HTTPError as e:
        raw = e.read()
        return e.code, (json.loads(raw) if raw else None)


def check(name, cond, info=""):
    global passed, failed
    if cond:
        passed += 1
        print(f"  PASS  {name}")
    else:
        failed += 1
        print(f"  FAIL  {name}  {info}")


def login(email, password):
    s, b = call("POST", "/api/auth/login", body={"email": email, "password": password})
    return s, (b or {}).get("access_token")


today = date.today()
pw = "Passw0rd!x"

print("== Auth ==")
s, admin = login(SUPER_ADMIN_EMAIL, SUPER_ADMIN_PASSWORD)
check("admin login", s == 200 and admin, s)
s, _ = login(SUPER_ADMIN_EMAIL, "wrong-password")
check("wrong password -> 401", s == 401, s)
s, _ = call("GET", "/api/tasks")
check("no token -> 401", s == 401, s)
s, _ = call("GET", "/api/tasks", token="garbage.token.value")
check("bad token -> 401", s == 401, s)

print("== Admin: teams & users ==")
s, b = call("POST", "/api/users", admin, {"name": "Lead A", "email": f"lead.a.{SUFFIX}@t.io",
            "password": pw, "role": "lead", "team_name": f"Alpha {SUFFIX}"})
check("create lead A with new team", s == 201, b)
lead_a = b
team_a = b["team_id"]
s, b = call("POST", "/api/users", admin, {"name": "Member A", "email": f"mem.a.{SUFFIX}@t.io",
            "password": pw, "role": "member", "team_id": team_a})
check("create member A in existing team", s == 201, b)
mem_a = b
s, b = call("POST", "/api/teams", admin, {"name": f"Beta {SUFFIX}"})
check("create team B", s == 201, b)
team_b = b["id"]
s, b = call("POST", "/api/users", admin, {"name": "Lead B", "email": f"lead.b.{SUFFIX}@t.io",
            "password": pw, "role": "lead", "team_id": team_b})
lead_b = b
s, b = call("POST", "/api/users", admin, {"name": "Member B", "email": f"mem.b.{SUFFIX}@t.io",
            "password": pw, "role": "member", "team_id": team_b})
mem_b = b
s, b = call("POST", "/api/users", admin, {"name": "Dup", "email": f"mem.b.{SUFFIX}@t.io",
            "password": pw, "role": "member", "team_id": team_b})
check("duplicate email -> 409", s == 409, s)
s, b = call("POST", "/api/users", admin, {"name": "NoTeam", "email": f"x.{SUFFIX}@t.io",
            "password": pw, "role": "member"})
check("member without team -> 422", s == 422, s)
s, b = call("POST", "/api/users", admin, {"name": "Short", "email": f"y.{SUFFIX}@t.io",
            "password": "123", "role": "member", "team_id": team_b})
check("short password -> 422", s == 422, s)
s, b = call("GET", "/api/users/stats", admin)
check("admin stats", s == 200 and b["total_teams"] >= 2, b)
s, b = call("PUT", f"/api/users/{mem_b['id']}", admin, {"name": "Member B Renamed"})
check("admin edits user", s == 200 and b["name"] == "Member B Renamed", b)
s, b = call("DELETE", f"/api/teams/{team_b}", admin)
check("delete team with users -> 409", s == 409, s)

_, la = login(lead_a["email"], pw)
_, ma = login(mem_a["email"], pw)
_, lb = login(lead_b["email"], pw)
_, mb = login(mem_b["email"], pw)

print("== Lead ==")
task_body = {"title": "Write docs", "assigned_to": mem_a["id"], "assigned_date": str(today),
             "due_date": str(today + timedelta(days=3)), "status": "in_progress", "remarks": "draft"}
s, b = call("POST", "/api/tasks", la, task_body)
check("lead A creates task for own member", s == 201 and b["assigner"]["id"] == lead_a["id"], b)
task_a = b["id"]
s, b = call("POST", "/api/tasks", la, {**task_body, "title": "Past-dated thing",
            "assigned_date": str(today - timedelta(days=10)), "due_date": str(today - timedelta(days=1)),
            "status": "not_started"})
check("lead A creates past-dated task", s == 201, b)
s, b = call("POST", "/api/tasks", la, {**task_body, "assigned_to": mem_b["id"]})
check("lead A assigns to other team's member -> 400", s == 400, s)
s, b = call("POST", "/api/tasks", la, {**task_body, "due_date": str(today - timedelta(days=5))})
check("due before assigned -> 422", s == 422, b)
s, b = call("PUT", f"/api/tasks/{task_a}", la, {**task_body, "status": "completed", "remarks": "done"})
check("lead A edits own team task", s == 200 and b["status"] == "completed", b)
s, b = call("GET", "/api/tasks?search=docs&status=completed&sort_by=due_date&order=asc", la)
check("search + filter + sort", s == 200 and len(b) == 1, b)
s, b = call("GET", "/api/tasks/stats", la)
check("lead stats", s == 200 and b["total"] == 2 and b["completed"] == 1 and b["not_started"] == 1 and b["in_progress"] == 0 and b["on_hold"] == 0, b)
s, b = call("GET", "/api/users", la)
check("lead sees only own team users", s == 200 and {u["team_id"] for u in b} == {team_a}, b)

print("== Cross-team isolation ==")
s, _ = call("GET", f"/api/tasks/{task_a}", lb)
check("lead B cannot read team A task -> 404", s == 404, s)
s, _ = call("PUT", f"/api/tasks/{task_a}", lb, {**task_body, "assigned_to": mem_b["id"]})
check("lead B cannot edit team A task -> 404", s == 404, s)
s, _ = call("DELETE", f"/api/tasks/{task_a}", lb)
check("lead B cannot delete team A task -> 404", s == 404, s)
s, b = call("GET", "/api/tasks", mb)
check("member B sees no team A tasks", s == 200 and all(t["team_id"] == team_b for t in b), b)

print("== Member (read-only) ==")
s, b = call("GET", "/api/tasks", ma)
check("member A lists team tasks", s == 200 and len(b) == 2, b)
s, _ = call("POST", "/api/tasks", ma, task_body)
check("member create -> 403", s == 403, s)
s, _ = call("PUT", f"/api/tasks/{task_a}", ma, task_body)
check("member edit -> 403", s == 403, s)
s, _ = call("DELETE", f"/api/tasks/{task_a}", ma)
check("member delete -> 403", s == 403, s)
s, b = call("PATCH", f"/api/tasks/{task_a}/progress", ma, {"status": "on_hold", "remarks": "blocked"})
check("member updates status/remarks of own team task", s == 200 and b["status"] == "on_hold" and b["remarks"] == "blocked", b)
s, b = call("PATCH", f"/api/tasks/{task_a}/progress", ma, {"status": "on_hold", "title": "hacked", "assigned_to": mem_b["id"]})
check("member progress update ignores other fields", s == 200 and b["title"] == "Write docs" and b["assigned_to"] == mem_a["id"], b)
s, _ = call("PATCH", f"/api/tasks/{task_a}/progress", mb, {"status": "completed"})
check("member of other team cannot update -> 404", s == 404, s)
s, _ = call("PATCH", f"/api/tasks/{task_a}/progress", admin, {"status": "completed"})
check("admin progress update -> 403", s == 403, s)
s, b = call("GET", "/api/users", ma)
check("member lists only own team users", s == 200 and {u["team_id"] for u in b} == {team_a}, b)
s, _ = call("GET", "/api/users/stats", ma)
check("member admin stats -> 403", s == 403, s)
s, _ = call("PUT", f"/api/users/{mem_a['id']}", ma, {"role": "admin"})
check("member self-promote -> 403", s == 403, s)

print("== My Space notes ==")
s, b = call("GET", "/api/me/notes", ma)
check("new user has empty notes", s == 200 and b["content"] == "" and b["updated_at"] is None, b)
s, b = call("PUT", "/api/me/notes", ma, {"content": "remember: standup 10am"})
check("member saves notes", s == 200 and b["content"] == "remember: standup 10am", b)
s, b = call("GET", "/api/me/notes", la)
check("notes are private per user", s == 200 and b["content"] == "", b)
s, b = call("PUT", "/api/me/notes", la, {"content": "x" * 20001})
check("notes too long -> 422", s == 422, s)
s, b = call("GET", "/api/me/notes")
check("notes without token -> 401", s == 401, s)
s, b = call("GET", f"/api/tasks?assigned_to={mem_a['id']}", ma)
check("my tasks filter (assigned_to=me)", s == 200 and b and all(t["assigned_to"] == mem_a["id"] for t in b), b)

print("== Lead / admin boundaries ==")
s, _ = call("POST", "/api/users", la, {"name": "X", "email": f"z.{SUFFIX}@t.io", "password": pw,
            "role": "member", "team_id": team_a})
check("lead create user -> 403", s == 403, s)
s, _ = call("POST", "/api/teams", la, {"name": "Hack"})
check("lead create team -> 403", s == 403, s)
s, _ = call("POST", "/api/tasks", admin, task_body)
check("admin create task -> 403 (leads only)", s == 403, s)
s, b = call("GET", "/api/tasks", admin)
check("admin sees tasks across teams", s == 200 and any(t["id"] == task_a for t in b), s)

print("== Password change logs out other sessions ==")
pw2 = "N3wPassw0rd!y"
_, mb_other = login(mem_b["email"], pw)                     # a second session (e.g. another device)
s, b = call("PUT", "/api/me/password", mb, {"current_password": pw, "new_password": pw2})
check("change own password -> 204", s == 204, s)
s, _ = call("GET", "/api/tasks", mb_other)
check("other session's token rejected -> 401", s == 401, s)
s, _ = call("GET", "/api/tasks", mb)
check("the changing session's own token rejected too -> 401", s == 401, s)
s, _ = login(mem_b["email"], pw)
check("old password no longer logs in -> 401", s == 401, s)
s, mb_new = login(mem_b["email"], pw2)
check("new password logs in", s == 200 and mb_new, s)
s, _ = call("PUT", f"/api/users/{mem_b['id']}", admin, {"password": pw})   # admin resets it back
check("admin resets member password", s == 200, s)
s, _ = call("GET", "/api/tasks", mb_new)
check("admin reset logs the member out -> 401", s == 401, s)
s, mb = login(mem_b["email"], pw)
check("member logs in with the reset password", s == 200 and mb, s)

print("== Deactivation ==")
s, _ = call("PUT", f"/api/users/{mem_a['id']}", admin, {"is_active": False})
s, _ = login(mem_a["email"], pw)
check("deactivated user cannot log in -> 403", s == 403, s)
s, _ = call("GET", "/api/tasks", ma)
check("deactivated user's old token rejected -> 401", s == 401, s)

print("== Cleanup ==")
s, _ = call("DELETE", f"/api/tasks/{task_a}", la)
check("lead A deletes task", s == 204, s)
for u in (mem_a, lead_a, mem_b, lead_b):
    call("DELETE", f"/api/users/{u['id']}", admin)
for t in (team_a, team_b):
    s, _ = call("DELETE", f"/api/teams/{t}", admin)
    check(f"delete empty team {t}", s == 204, s)

print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)

"""Local Phase C application. Launch with the CPython used to build the wheel."""
import hashlib
import io
import json
import os
import re
import secrets
import sysconfig
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from threading import Event, Lock, Thread
from uuid import UUID

from authlib.integrations.flask_client import OAuth
from authlib.integrations.base_client.errors import OAuthError
from flask import Flask, abort, g, jsonify, redirect, request, send_file, send_from_directory, session
from requests.exceptions import RequestException
from joserfc.errors import JoseError
from filelock import FileLock
from werkzeug.exceptions import HTTPException
from werkzeug.serving import WSGIRequestHandler, make_server

from py2wheel.config import WHEEL_PYTHON_MIN, module_name
from py2wheel.build.library_sets import CORE_LIBRARY_SET, ModuleDependencyConflict, check_runtime_name, library_set
from py2wheel.build.wheel import WINDOWS_PLATFORM, cross_python_library
from supabase_account import SourceRevisionConflict, SupabaseAccount
from workspace import DAY, JobConflict, RunnerBusy, Workspace

ASSETS = Path(__file__).resolve().parent / "dist"
TARGET = f"CPython {WHEEL_PYTHON_MIN}+ (GIL) · {sysconfig.get_platform()} · abi3"
SOURCE_LANGUAGES = ("python", "rust")
PROVIDERS = {
    "google": dict(server_metadata_url="https://accounts.google.com/.well-known/openid-configuration",
                   client_kwargs={"scope": "openid profile", "code_challenge_method": "S256", "default_timeout": 15}),
    "github": dict(authorize_url="https://github.com/login/oauth/authorize",
                   access_token_url="https://github.com/login/oauth/access_token",
                   api_base_url="https://api.github.com/",
                   client_kwargs={"scope": "read:user", "code_challenge_method": "S256",
                                  "token_endpoint_auth_method": "client_secret_post", "default_timeout": 15}),
}


def create_app(store, port, public_host=None):
    app = Flask(__name__, static_folder=None)
    app.config.update(SECRET_KEY=store.secret, MAX_CONTENT_LENGTH=256 * 1024,
                      SESSION_COOKIE_NAME=f"py2wheel_{port}", SESSION_COOKIE_HTTPONLY=True,
                      SESSION_COOKIE_SECURE=bool(public_host),
                      SESSION_COOKIE_SAMESITE="Lax", SESSION_REFRESH_EACH_REQUEST=False,
                      PERMANENT_SESSION_LIFETIME=30 * DAY)
    oauth = OAuth(app)
    supabase = SupabaseAccount.from_env(PROVIDERS)
    if public_host and (not supabase or supabase.providers != ("github",)):
        raise ValueError("Public builds require Supabase GitHub sign-in")
    token_lock = Lock()
    for provider, config in PROVIDERS.items():
        prefix = "PY2WHEEL_" + provider.upper()
        client = os.getenv(prefix + "_CLIENT_ID")
        secret = os.getenv(prefix + "_CLIENT_SECRET")
        if client and secret:
            oauth.register(provider, client_id=client, client_secret=secret, **config)

    def new_session(db, account=None, label=None):
        session.clear()
        session.permanent = True
        sid = secrets.token_hex(32)
        session["sid"] = sid
        db.execute("INSERT INTO sessions VALUES (?,?,?,?)", (sid, account, label, time.time() + 30 * DAY))
        return sid

    @app.before_request
    def local_session():
        if public_host:
            if request.host != public_host or request.headers.get("X-Forwarded-Proto") != "https":
                abort(403)
            origin = f"https://{public_host}"
        else:
            if request.host not in {f"localhost:{port}", f"127.0.0.1:{port}"}:
                abort(403)
            origin = request.host_url.rstrip("/")
        g.origin = origin
        if request.method not in ("GET", "HEAD", "OPTIONS"):
            if request.headers.get("Origin") not in (None, origin) or not request.is_json:
                abort(403)
        if request.path.startswith("/assets/"):
            return
        with store.db() as db:
            row = db.execute("SELECT * FROM sessions WHERE id=? AND expires>?",
                             (session.get("sid"), time.time())).fetchone()
        if supabase and row and row["account"] and request.path != "/api/logout":
            with token_lock:
                with store.db() as db:
                    auth_session = db.execute("SELECT * FROM supabase_sessions WHERE sid=?", (row["id"],)).fetchone()
                if auth_session and auth_session["expires"] <= time.time() + 30:
                    try:
                        identity, label, access, refresh, expires = supabase.tokens(
                            "refresh_token", refresh_token=auth_session["refresh_token"])
                        if identity != row["account"]:
                            raise ValueError("Supabase session identity changed")
                        with store.db() as db:
                            db.execute("""UPDATE supabase_sessions SET access_token=?, refresh_token=?, expires=?
                                          WHERE sid=?""", (access, refresh, expires, row["id"]))
                            db.execute("UPDATE sessions SET label=? WHERE id=?", (label, row["id"]))
                            row = db.execute("SELECT * FROM sessions WHERE id=?", (row["id"],)).fetchone()
                        g.supabase_access_token = access
                    except RequestException as exc:
                        if exc.response is None or exc.response.status_code not in (400, 401, 403):
                            abort(503)
                        auth_session = None
                    except (ValueError, KeyError, TypeError):
                        abort(503)
                if not auth_session:
                    with store.db() as db:
                        db.execute("DELETE FROM sessions WHERE id=?", (row["id"],))
                        row = None
                elif not hasattr(g, "supabase_access_token"):
                    g.supabase_access_token = auth_session["access_token"]
        with store.db() as db:
            g.account = row["account"] if row else None
            g.label = row["label"] if row else None
            sid = row["id"] if row else new_session(db)
            g.owner = g.account or ("guest:" + sid)
            g.draft_scope = hashlib.sha256(sid.encode()).hexdigest() if supabase else None
        if supabase and request.endpoint in {"submit", "history", "revision", "logout"} and (
                request.method not in ("GET", "HEAD", "OPTIONS")
                and request.headers.get("X-Py2wheel-Draft-Scope") != g.draft_scope):
            return jsonify(error="session_changed"), 409

    @app.after_request
    def private(response):
        response.headers.update({"Cache-Control": "no-store", "Referrer-Policy": "no-referrer",
                                 "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY"})
        return response

    @app.errorhandler(HTTPException)
    def http_error(exc):
        return jsonify(error=exc.name), exc.code

    @app.errorhandler(ModuleDependencyConflict)
    def module_dependency_conflict(_exc):
        return jsonify(error="module_dependency_conflict"), 400

    @app.get("/")
    def index():
        return send_from_directory(ASSETS, "index.html")

    @app.get("/assets/<name>")
    def asset(name):
        return send_from_directory(ASSETS / "assets", name)

    @app.get("/api/target")
    def target():
        return jsonify(target=store.target, languages=SOURCE_LANGUAGES,
                       runner="Linux / Docker" if cross_python_library() else None)

    @app.get("/api/account")
    def account():
        if supabase:
            return jsonify(user=g.label, providers=supabase.providers, draftScope=g.draft_scope)
        return jsonify(user=g.label, providers=[p for p in PROVIDERS if oauth.create_client(p)])

    @app.get("/auth/<provider>")
    def login(provider):
        if supabase:
            if provider not in supabase.providers or g.account:
                abort(404)
            verifier = secrets.token_urlsafe(48)
            session["supabase_pkce"] = [provider, verifier, time.time()]
            return redirect(supabase.authorize_url(provider, f"{g.origin}/auth/{provider}/callback", verifier))
        if provider not in PROVIDERS or not (client := oauth.create_client(provider)):
            abort(404)
        try:
            return client.authorize_redirect(request.host_url + f"auth/{provider}/callback")
        except (OAuthError, RequestException):
            return redirect("/?login=failed")

    @app.get("/auth/<provider>/callback")
    def callback(provider):
        if supabase:
            pending = session.pop("supabase_pkce", None)
            code = request.args.get("code")
            if (g.account or not pending or pending[0] != provider or provider not in supabase.providers
                    or time.time() - pending[2] > 600 or not code):
                return redirect("/?login=failed")
            try:
                owner, label, access, refresh, expires = supabase.tokens(
                    "pkce", auth_code=code, code_verifier=pending[1])
            except (RequestException, ValueError, KeyError, TypeError):
                return redirect("/?login=failed")
            with store.db() as db:
                db.execute("DELETE FROM sessions WHERE id=?", (session["sid"],))
                sid = new_session(db, owner, label)
                db.execute("INSERT INTO supabase_sessions VALUES (?,?,?,?)", (sid, access, refresh, expires))
            return redirect("/")
        if provider not in PROVIDERS or not (client := oauth.create_client(provider)):
            abort(404)
        try:
            token = client.authorize_access_token()
            if provider == "google":
                profile = token["userinfo"]
                subject, label = profile["sub"], profile.get("name")
            else:
                response = client.get("user", token=token, timeout=15)
                response.raise_for_status()
                profile = response.json()
                subject, label = profile["id"], profile["login"]
            if not subject:
                raise ValueError("Missing identity")
        except (OAuthError, JoseError, RequestException, ValueError, KeyError):
            return redirect("/?login=failed")
        owner = f"{provider}:{subject}"
        with store.db() as db:
            if not g.account:
                db.execute("UPDATE jobs SET owner=? WHERE owner=?", (owner, g.owner))
            db.execute("DELETE FROM sessions WHERE id=?", (session["sid"],))
            new_session(db, owner, str(label or provider))
        return redirect("/")

    @app.post("/api/logout")
    def logout():
        with token_lock, store.db() as db:
            auth_session = db.execute("SELECT access_token FROM supabase_sessions WHERE sid=?",
                                      (session["sid"],)).fetchone() if supabase else None
            db.execute("DELETE FROM sessions WHERE id=?", (session["sid"],))
            new_session(db)
        if auth_session:
            try:
                supabase.logout(auth_session["access_token"])
            except RequestException:
                pass
        return jsonify(ok=True)

    def valid_text(value):
        if not isinstance(value, str):
            return False
        try:
            value.encode("utf-8")
        except UnicodeEncodeError:
            return False
        return True

    def draft():
        data = request.get_json()
        if not isinstance(data, dict) or not all(valid_text(data.get(k)) for k in ("id", "module", "source")):
            abort(400)
        if not re.fullmatch("[a-f0-9]{32}", data["id"]) or not data["source"].strip():
            abort(400)
        if data.setdefault("language", "python") not in SOURCE_LANGUAGES:
            abort(400)
        try:
            library_set(data.setdefault("librarySet", CORE_LIBRARY_SET), data["language"])
        except ValueError:
            abort(400, description="Invalid library set for source language")
        try:
            module_name(data["module"])
        except ValueError:
            abort(400)
        check_runtime_name(data["module"], data["librarySet"])
        return data

    def save_source(data):
        model_name = data.get("modelName", "")
        if not valid_text(model_name) or "\x00" in model_name or "\x00" in data["source"]:
            return jsonify(error="invalid_source"), 400
        model_name = model_name.strip() or data["module"]
        if not g.get("supabase_access_token"):
            return jsonify(error="sign_in_required"), 401
        try:
            supabase.save_source(g.supabase_access_token, g.account, data["id"], model_name,
                                 data["module"], data["language"], data["source"], data["librarySet"])
        except SourceRevisionConflict:
            return jsonify(error="source_conflict"), 409
        except (RequestException, ValueError):
            return jsonify(error="source_save_failed"), 503
        return None

    @app.post("/api/jobs")
    def submit():
        data = draft()
        if supabase and (error := save_source(data)):
            return error
        def reserve():
            try:
                allowed = supabase.reserve_build(g.supabase_access_token, data["id"])
            except (RequestException, ValueError):
                abort(503)
            if not allowed:
                abort(429)

        try:
            return jsonify(store.submit(data["id"], g.owner, data["module"], data["source"], data["language"],
                                        data["librarySet"], reserve if supabase else None)), 202
        except RunnerBusy:
            if supabase:
                return jsonify(error="runner_busy_source_saved"), 409
            abort(409)
        except JobConflict:
            return jsonify(error="source_conflict"), 409
        except RuntimeError:
            abort(409)

    @app.get("/api/jobs/<key>")
    @app.get("/api/jobs/<key>/wheel")
    def job(key):
        download = request.path.endswith("/wheel")
        columns = "data,artifact" if download else "data"
        with store.db() as db:
            row = db.execute(f"SELECT {columns} FROM jobs WHERE id=? AND owner=? AND expires>?",
                             (key, g.owner, time.time())).fetchone()
        if not row:
            abort(404)
        meta = json.loads(row["data"])
        meta.setdefault("language", "python")
        meta.setdefault("librarySet", CORE_LIBRARY_SET)
        if not download:
            return jsonify(meta)
        if row["artifact"] is None:
            abort(404)
        return send_file(io.BytesIO(row["artifact"]), download_name=meta["filename"], as_attachment=True)

    @app.route("/api/history", methods=["GET", "POST"])
    def history():
        if not g.account:
            abort(401)
        if supabase:
            if request.method == "POST":
                data = draft()
                if error := save_source(data):
                    return error
                return jsonify(id=data["id"]), 201
            language = request.args.get("language", "python")
            offset = request.args.get("offset", "0")
            if language not in (*SOURCE_LANGUAGES, "all") or not re.fullmatch(r"[0-9]{1,9}", offset):
                abort(400)
            try:
                rows = supabase.list_sources(g.supabase_access_token, g.account,
                                             None if language == "all" else language, int(offset), 50)
                return jsonify([dict(id=UUID(row["submission_id"]).hex, createdAt=row["created_at"],
                                     name=row["module_name"], modelName=row["model_name"],
                                     language=row["language"], librarySet=row["library_set"]) for row in rows])
            except (RequestException, ValueError, KeyError, TypeError):
                abort(503)
        with store.db() as db:
            if request.method == "GET":
                rows = db.execute("""SELECT id,created,name,file,
                                      COALESCE(json_extract(metadata,'$.librarySet'),?) AS librarySet,
                                      COALESCE(json_extract(metadata,'$.language'),'python') AS language
                                    FROM revisions WHERE owner=? ORDER BY created DESC""",
                                  (CORE_LIBRARY_SET, g.account)).fetchall()
                return jsonify([dict(r) for r in rows])
            data = draft()
            filename = data.get("file")
            if not valid_text(filename) or not 0 < len(filename) <= 255:
                abort(400)
            job_id = data.get("jobId", "")
            if not isinstance(job_id, str):
                abort(400)
            metadata = {"target": store.target, "versions": store.versions, "language": data["language"],
                        "librarySet": data["librarySet"]}
            built = db.execute("SELECT data FROM jobs WHERE id=? AND owner=? AND source=? AND expires>?",
                               (job_id, g.owner, data["source"], time.time())).fetchone()
            if built:
                job_data = json.loads(built["data"])
                if (job_data["module"] == data["module"] and job_data.get("language", "python") == data["language"]
                        and job_data.get("librarySet", CORE_LIBRARY_SET) == data["librarySet"]):
                    metadata.update(job_data)
            db.execute("INSERT OR IGNORE INTO revisions VALUES (?,?,?,?,?,?,?)",
                       (data["id"], g.account, time.time(), data["module"], filename, data["source"], json.dumps(metadata)))
            existing = db.execute("""SELECT source,name,file,COALESCE(json_extract(metadata,'$.language'),'python'),
                                            COALESCE(json_extract(metadata,'$.librarySet'),?)
                                     FROM revisions WHERE id=? AND owner=?""",
                                  (CORE_LIBRARY_SET, data["id"], g.account)).fetchone()
            if not existing or tuple(existing) != (data["source"], data["module"], filename,
                                                   data["language"], data["librarySet"]):
                abort(409)
        return jsonify(id=data["id"]), 201

    @app.route("/api/history/<key>", methods=["GET", "DELETE"])
    def revision(key):
        if not g.account:
            abort(401)
        if supabase:
            if not re.fullmatch("[a-f0-9]{32}", key):
                abort(404)
            try:
                if request.method == "DELETE":
                    if not supabase.delete_source(g.supabase_access_token, g.account, key):
                        abort(404)
                    return jsonify(ok=True)
                row = supabase.get_source(g.supabase_access_token, g.account, key,
                                          "model_name,module_name,language,source_code,library_set")
                if row is None:
                    abort(404)
                suffix = "rs" if row["language"] == "rust" else "py"
                return jsonify(source=row["source_code"], name=row["module_name"], language=row["language"],
                               modelName=row["model_name"], file=f"{row['module_name']}.{suffix}",
                               librarySet=row["library_set"])
            except (RequestException, ValueError, KeyError, TypeError):
                abort(503)
        with store.db() as db:
            row = db.execute("SELECT * FROM revisions WHERE id=? AND owner=?", (key, g.account)).fetchone()
            if not row:
                abort(404)
            if request.method == "DELETE":
                db.execute("DELETE FROM revisions WHERE id=? AND owner=?", (key, g.account))
                return jsonify(ok=True)
            metadata = json.loads(row["metadata"])
            language = metadata.setdefault("language", "python")
            return jsonify(source=row["source"], name=row["name"], file=row["file"], language=language,
                           librarySet=metadata.get("librarySet", CORE_LIBRARY_SET), metadata=metadata)
    return app


class PrivateLog(WSGIRequestHandler):
    def log_request(self, code="-", size="-"):
        # OAuth callback query strings contain one-time authorization codes.
        self.log("info", "%s %s %s", self.command, self.path.split("?")[0], code)


def main():
    if not (ASSETS / "index.html").is_file():
        raise SystemExit("Build the UI first with npm --prefix web run build")
    root = Path(os.getenv("PY2WHEEL_DATA_DIR") or Path(os.getenv("LOCALAPPDATA", Path.home())) / "Py2Wheel")
    root.mkdir(parents=True, exist_ok=True)
    public_host = os.getenv("PY2WHEEL_PUBLIC_HOST")
    port = int(os.getenv("PY2WHEEL_PORT", "8766"))
    with FileLock(root / "runner.lock", timeout=0), ThreadPoolExecutor(max_workers=1) as pool:
        target = f"CPython {WHEEL_PYTHON_MIN}+ (GIL) · {WINDOWS_PLATFORM} · abi3" if cross_python_library() else TARGET
        store = Workspace(root, pool, target)
        stop = Event()

        def housekeeping():
            while not stop.wait(30):
                store.cleanup()

        bind = "0.0.0.0" if public_host else "127.0.0.1"
        server = make_server(bind, port, create_app(store, port, public_host),
                             threaded=True, request_handler=PrivateLog)
        worker = Thread(target=housekeeping, daemon=True)
        worker.start()
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
        finally:
            stop.set()
            worker.join()
            server.server_close()


if __name__ == "__main__":
    main()

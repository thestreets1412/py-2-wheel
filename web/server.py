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
from threading import Event, Thread

from authlib.integrations.flask_client import OAuth
from authlib.integrations.base_client.errors import OAuthError
from flask import Flask, Response, abort, g, jsonify, redirect, request, send_file, send_from_directory, session
from requests.exceptions import RequestException
from joserfc.errors import JoseError
from filelock import FileLock
from werkzeug.exceptions import HTTPException
from werkzeug.serving import WSGIRequestHandler, make_server

from py2wheel.config import WHEEL_PYTHON_MIN, module_name
from py2wheel.build.wheel import WINDOWS_PLATFORM, cross_python_library
from workspace import DAY, Workspace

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


def create_app(store, port, public_host=None, password_hash=None):
    if public_host and not re.fullmatch(r"[a-f0-9]{64}", password_hash or ""):
        raise ValueError("HTTPS access requires PY2WHEEL_ACCESS_HASH")
    app = Flask(__name__, static_folder=None)
    app.config.update(SECRET_KEY=store.secret, MAX_CONTENT_LENGTH=256 * 1024,
                      SESSION_COOKIE_NAME=f"py2wheel_{port}", SESSION_COOKIE_HTTPONLY=True,
                      SESSION_COOKIE_SECURE=bool(public_host),
                      SESSION_COOKIE_SAMESITE="Lax", SESSION_REFRESH_EACH_REQUEST=False,
                      PERMANENT_SESSION_LIFETIME=30 * DAY)
    oauth = OAuth(app)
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
            auth = request.authorization
            password = (auth.password or "") if auth and auth.type == "basic" else ""
            supplied = hashlib.sha256(password.encode("utf-8")).hexdigest()
            if not (auth and auth.username == "wheel" and secrets.compare_digest(supplied, password_hash)):
                return Response("Sign in to rustpy2wheel", 401,
                                {"WWW-Authenticate": 'Basic realm="rustpy2wheel"'})
            origin = f"https://{public_host}"
        else:
            if request.host not in {f"localhost:{port}", f"127.0.0.1:{port}"}:
                abort(403)
            origin = request.host_url.rstrip("/")
        if request.method not in ("GET", "HEAD", "OPTIONS"):
            if request.headers.get("Origin") not in (None, origin) or not request.is_json:
                abort(403)
        if request.path.startswith("/assets/"):
            return
        with store.db() as db:
            row = db.execute("SELECT * FROM sessions WHERE id=? AND expires>?",
                             (session.get("sid"), time.time())).fetchone()
            g.account = row["account"] if row else None
            g.label = row["label"] if row else None
            sid = row["id"] if row else new_session(db)
            g.owner = g.account or ("guest:" + sid)

    @app.after_request
    def private(response):
        response.headers.update({"Cache-Control": "no-store", "Referrer-Policy": "no-referrer",
                                 "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY"})
        return response

    @app.errorhandler(HTTPException)
    def http_error(exc):
        return jsonify(error=exc.name), exc.code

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
        return jsonify(user=g.label, providers=[p for p in PROVIDERS if oauth.create_client(p)])

    @app.get("/auth/<provider>")
    def login(provider):
        if provider not in PROVIDERS or not (client := oauth.create_client(provider)):
            abort(404)
        try:
            return client.authorize_redirect(request.host_url + f"auth/{provider}/callback")
        except (OAuthError, RequestException):
            return redirect("/?login=failed")

    @app.get("/auth/<provider>/callback")
    def callback(provider):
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
        with store.db() as db:
            db.execute("DELETE FROM sessions WHERE id=?", (session["sid"],))
            new_session(db)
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
            module_name(data["module"])
        except ValueError:
            abort(400)
        return data

    @app.post("/api/jobs")
    def submit():
        data = draft()
        try:
            return jsonify(store.submit(data["id"], g.owner, data["module"], data["source"], data["language"])), 202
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
        if not download:
            return jsonify(meta)
        if row["artifact"] is None:
            abort(404)
        return send_file(io.BytesIO(row["artifact"]), download_name=meta["filename"], as_attachment=True)

    @app.route("/api/history", methods=["GET", "POST"])
    def history():
        if not g.account:
            abort(401)
        with store.db() as db:
            if request.method == "GET":
                rows = db.execute("""SELECT id,created,name,file,
                                      COALESCE(json_extract(metadata,'$.language'),'python') AS language
                                    FROM revisions WHERE owner=? ORDER BY created DESC""",
                                  (g.account,)).fetchall()
                return jsonify([dict(r) for r in rows])
            data = draft()
            filename = data.get("file")
            if not valid_text(filename) or not 0 < len(filename) <= 255:
                abort(400)
            job_id = data.get("jobId", "")
            if not isinstance(job_id, str):
                abort(400)
            metadata = {"target": store.target, "versions": store.versions, "language": data["language"]}
            built = db.execute("SELECT data FROM jobs WHERE id=? AND owner=? AND source=? AND expires>?",
                               (job_id, g.owner, data["source"], time.time())).fetchone()
            if built:
                job_data = json.loads(built["data"])
                if job_data["module"] == data["module"] and job_data.get("language", "python") == data["language"]:
                    metadata.update(job_data)
            db.execute("INSERT OR IGNORE INTO revisions VALUES (?,?,?,?,?,?,?)",
                       (data["id"], g.account, time.time(), data["module"], filename, data["source"], json.dumps(metadata)))
            existing = db.execute("""SELECT source,name,file,COALESCE(json_extract(metadata,'$.language'),'python')
                                     FROM revisions WHERE id=? AND owner=?""",
                                  (data["id"], g.account)).fetchone()
            if not existing or tuple(existing) != (data["source"], data["module"], filename, data["language"]):
                abort(409)
        return jsonify(id=data["id"]), 201

    @app.route("/api/history/<key>", methods=["GET", "DELETE"])
    def revision(key):
        if not g.account:
            abort(401)
        with store.db() as db:
            row = db.execute("SELECT * FROM revisions WHERE id=? AND owner=?", (key, g.account)).fetchone()
            if not row:
                abort(404)
            if request.method == "DELETE":
                db.execute("DELETE FROM revisions WHERE id=? AND owner=?", (key, g.account))
                return jsonify(ok=True)
            metadata = json.loads(row["metadata"])
            language = metadata.setdefault("language", "python")
            return jsonify(source=row["source"], name=row["name"], file=row["file"], language=language, metadata=metadata)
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
    password_hash = os.environ.pop("PY2WHEEL_ACCESS_HASH", None)
    port = int(os.getenv("PY2WHEEL_PORT", "8766"))
    with FileLock(root / "runner.lock", timeout=0), ThreadPoolExecutor(max_workers=1) as pool:
        target = f"CPython {WHEEL_PYTHON_MIN}+ (GIL) · {WINDOWS_PLATFORM} · abi3" if cross_python_library() else TARGET
        store = Workspace(root, pool, target)
        stop = Event()

        def housekeeping():
            while not stop.wait(30):
                store.cleanup()

        bind = "0.0.0.0" if public_host else "127.0.0.1"
        server = make_server(bind, port, create_app(store, port, public_host, password_hash),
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

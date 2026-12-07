"""Local SQLite storage; each operation owns its connection and transaction."""
import hashlib
import json
import os
import secrets
import sqlite3
import subprocess
import time
from contextlib import contextmanager
from functools import partial
from importlib.metadata import version
from tempfile import TemporaryDirectory
from pathlib import Path

from py2wheel.build.wheel import CROSS_IMAGE, build
from py2wheel.build.library_sets import CORE_LIBRARY_SET, library_set
from py2wheel.build.rust import build_rust
from py2wheel.build.sandbox import WorkerUnavailable
from py2wheel.benchmark import sample
from py2wheel.compiler import analyze
from py2wheel.config import MATURIN_VERSION, PYO3_VERSION
from py2wheel.diagnostics import CompileError

DAY = 86400


class GuestLimit(Exception):
    """This browser or network already used its guest build."""


class RunnerBusy(RuntimeError):
    """The build runner already has active work."""


class JobConflict(RuntimeError):
    """The submission ID cannot be used for this build request."""


def usage_example(module, name):
    lines = [f"import {name} as native", ""]
    def arguments(signature):
        return ", ".join(f"{param}={sample(typ, 3)!r}" for param, typ in signature.params)

    for function in module.functions:
        signature = function.signature
        call = f"native.{signature.name}({arguments(signature)})"
        lines.append(call if signature.result.value == "None" else f"print({call})")
    for cls in module.classes:
        owner = f"native.{cls.name}"
        lines.append(f"instance = {owner}({arguments(cls.constructor.signature)})")
        for method in cls.methods:
            sig = method.function.signature
            receiver = "instance" if method.kind == "instance" else owner
            call = f"{receiver}.{sig.name}({arguments(sig)})"
            lines.append(call if sig.result.value == "None" else f"print({call})")
    return "\n".join(lines)


class Workspace:
    def __init__(self, root, pool, target):
        self.path = root / "workspace.sqlite3"
        self.pool = pool
        self.target = target
        self.versions = {"py2wheel": version("py2wheel"), "pyo3": PYO3_VERSION, "maturin": MATURIN_VERSION}
        rustc = ["rustc", "--version"]
        if os.getenv("PY2WHEEL_DOCKER_PYTHON_LIBS"):
            rustc = ["docker", "run", "--rm", "--platform", "linux/amd64", "--entrypoint", "rustc",
                     CROSS_IMAGE, "--version"]
        try:
            self.versions["rustc"] = subprocess.check_output(
                rustc, text=True, timeout=10
            ).strip()
        except (OSError, subprocess.SubprocessError):
            self.versions["rustc"] = "unavailable"
        with self.db() as db:
            db.executescript("""
                CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);
                CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY, account TEXT, label TEXT, expires REAL NOT NULL);
                CREATE TABLE IF NOT EXISTS supabase_sessions(
                    sid TEXT PRIMARY KEY REFERENCES sessions(id) ON DELETE CASCADE,
                    access_token TEXT NOT NULL, refresh_token TEXT NOT NULL, expires REAL NOT NULL);
                CREATE TABLE IF NOT EXISTS guest_claims(digest TEXT PRIMARY KEY);
                CREATE TABLE IF NOT EXISTS terms_acceptances(
                    subject TEXT NOT NULL, version TEXT NOT NULL, accepted_at INTEGER NOT NULL,
                    guest INTEGER NOT NULL CHECK (guest IN (0, 1)), PRIMARY KEY (subject, version));
                CREATE INDEX IF NOT EXISTS guest_terms_expiration ON terms_acceptances(accepted_at) WHERE guest = 1;
                CREATE TABLE IF NOT EXISTS jobs(
                    id TEXT PRIMARY KEY, owner TEXT NOT NULL, source TEXT, source_until REAL NOT NULL,
                    expires REAL NOT NULL, data TEXT NOT NULL, artifact BLOB);
                CREATE TABLE IF NOT EXISTS revisions(
                    id TEXT PRIMARY KEY, owner TEXT NOT NULL, created REAL NOT NULL, name TEXT NOT NULL,
                    file TEXT NOT NULL, source TEXT NOT NULL, metadata TEXT NOT NULL);
                CREATE INDEX IF NOT EXISTS by_owner ON revisions(owner, created);
            """)
            db.execute("INSERT OR IGNORE INTO settings VALUES ('secret',?)", (secrets.token_hex(32),))
            self.secret = db.execute("SELECT value FROM settings WHERE key='secret'").fetchone()[0]
            db.execute("""UPDATE jobs SET data=json_set(data,'$.status','failed','$.error','Runner restarted')
                          WHERE json_extract(data,'$.status') IN ('queued','checking','building')""")
        self.cleanup()

    @contextmanager
    def db(self):
        conn = sqlite3.connect(self.path, timeout=15)
        conn.row_factory = sqlite3.Row
        try:
            conn.execute("PRAGMA secure_delete=ON")
            conn.execute("PRAGMA foreign_keys=ON")
            with conn:
                yield conn
        finally:
            conn.close()

    def cleanup(self):
        now = time.time()
        with self.db() as db:
            db.execute("DELETE FROM jobs WHERE expires<=?", (now,))
            db.execute("UPDATE jobs SET source=NULL WHERE source_until<=? AND source IS NOT NULL", (now,))
            db.execute("DELETE FROM sessions WHERE expires<=?", (now,))
            db.execute("DELETE FROM terms_acceptances WHERE guest=1 AND accepted_at<=?", (now - 30 * DAY,))

    def terms_acceptance(self, subject, version, *, record_guest=None):
        now = int(time.time())
        cutoff = now - 30 * DAY
        with self.db() as db:
            if record_guest is not None:
                db.execute("""INSERT INTO terms_acceptances (subject,version,accepted_at,guest)
                              VALUES (?,?,?,?) ON CONFLICT (subject,version) DO UPDATE
                              SET accepted_at=excluded.accepted_at WHERE guest=1 AND accepted_at<=?""",
                           (subject, version, now, record_guest, cutoff))
            row = db.execute("""SELECT accepted_at FROM terms_acceptances WHERE subject=? AND version=?
                                AND (guest=0 OR accepted_at>?)""", (subject, version, cutoff)).fetchone()
            return row["accepted_at"] if row else None

    def submit(self, key, owner, name, source, language="python", library_set_id=CORE_LIBRARY_SET, reserve=None, *, wheel_version="0.1.0", guest_keys=()):
        library_set(library_set_id, language)
        now = time.time()
        job = dict(id=key, module=name, language=language, status="queued", expires=now + DAY,
                   target=self.target, versions=self.versions, wheelVersion=wheel_version, librarySet=library_set_id)
        with self.db() as db:
            db.execute("BEGIN IMMEDIATE")
            old = db.execute("SELECT owner,data,source FROM jobs WHERE id=?", (key,)).fetchone()
            if old:
                previous = json.loads(old["data"])
                previous.setdefault("language", "python")
                previous.setdefault("librarySet", CORE_LIBRARY_SET)
                if (old["owner"] == owner and old["source"] == source and previous["module"] == name
                        and previous["language"] == language and previous["librarySet"] == library_set_id
                        and previous.get("wheelVersion", "0.1.0") == wheel_version and previous["expires"] > now):
                    return previous
                raise JobConflict("Job ID unavailable")
            if db.execute("SELECT 1 FROM jobs WHERE json_extract(data,'$.status') IN ('queued','checking','building')").fetchone():
                raise RunnerBusy("Runner busy")
            if guest_keys:
                try:
                    db.executemany("INSERT INTO guest_claims VALUES (?)", [(key,) for key in guest_keys])
                except sqlite3.IntegrityError as exc:
                    raise GuestLimit from exc
            if reserve is not None:
                reserve()
            db.execute("INSERT INTO jobs VALUES (?,?,?,?,?,?,NULL)", (key, owner, source, now + DAY, now + DAY, json.dumps(job)))
        try:
            self.pool.submit(self.compile, job.copy(), source)
        except RuntimeError:
            self.update(job, status="failed", error="Runner unavailable")
            raise
        return job

    def update(self, job, artifact=None, **changes):
        job.update(changes)
        with self.db() as db:
            db.execute("UPDATE jobs SET data=?,artifact=?,expires=? WHERE id=?",
                       (json.dumps(job), artifact, job["expires"], job["id"]))

    def compile(self, job, source):
        try:
            self.update(job, status="checking")
            name = job["module"]
            if job.get("language", "python") == "rust":
                builder = partial(build_rust, library_set_id=job.get("librarySet", CORE_LIBRARY_SET))
                build_input, usage = source, f"import {name} as native"
            else:
                module = analyze(source, "source.py")
                builder, build_input, usage = build, module, usage_example(module, name)
            self.update(job, status="building", stage="cargo")
            def finished(log):
                if log.exit_code == 0:
                    self.update(job, stage="export" if log.stage == "maturin build" else "package")

            with TemporaryDirectory(prefix="py2wheel-output-") as directory:
                wheel = builder(build_input, name, Path(directory), finished, version=job.get("wheelVersion", "0.1.0"))
                artifact = wheel.read_bytes()
                self.update(job, artifact, status="ready", filename=wheel.name,
                            sha256=hashlib.sha256(artifact).hexdigest(), expires=time.time() + DAY,
                            usage=usage)
        except CompileError as exc:
            self.update(job, status="failed", error=exc.message, line=exc.line, column=exc.column)
        except WorkerUnavailable:
            self.update(job, status="failed", errorCode="worker_unavailable",
                        error="Could not connect to the build runner.")
        except Exception as exc:
            self.update(job, status="failed", error=str(exc))

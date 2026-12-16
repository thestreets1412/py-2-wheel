"""Run with python -m pytest web/test_phase_c.py (web and test extras)."""

import base64
import hashlib
import json
import subprocess
import time
from unittest.mock import Mock
from urllib.parse import parse_qs, urlsplit
from uuid import uuid4

import pytest
import server
from joserfc import jwt
from joserfc.jwk import RSAKey
from requests import Response, Session
from workspace import DAY, Workspace

BASE = "http://localhost:8766"
SOURCE = "def square(x: int) -> int:\n    return x * x"
ACTIVE_TERMS_VERSION = "v1"
DRAFT_TERMS_VERSION = "draft-1"


def body():
    return {
        "id": uuid4().hex,
        "module": "math_native",
        "file": "math.py",
        "source": SOURCE,
        "termsVersion": server.TERMS_VERSION,
    }


TERMS_API = "/api/terms/acceptance"


def accept_terms(client, **kwargs):
    result = client.post(TERMS_API, json={"version": server.TERMS_VERSION}, **kwargs)
    assert result.status_code == 200, result.json
    assert result.json["version"] == server.TERMS_VERSION and isinstance(
        result.json["acceptedAt"], int
    )
    return result.json


@pytest.fixture
def site(tmp_path, monkeypatch):
    monkeypatch.setattr(server, "TERMS_VERSION", ACTIVE_TERMS_VERSION)
    for name in ("GOOGLE", "GITHUB"):
        monkeypatch.setenv(f"PY2WHEEL_{name}_CLIENT_ID", name)
        monkeypatch.setenv(f"PY2WHEEL_{name}_CLIENT_SECRET", "fixture-secret")
    pool = Mock()
    ws = Workspace(tmp_path, pool, server.TARGET)
    app = server.create_app(ws, 8766)
    app.config.update(TESTING=True, SERVER_NAME="localhost:8766")
    return ws, app, pool


def sign_in(client, provider, monkeypatch, subject):
    """Exercise Authlib state, PKCE, Google ID token checks and profile mapping offline."""
    issuer = "https://accounts.google.com"
    key = RSAKey.generate_key(2048, parameters={"kid": "fixture"})
    authorization = {}

    def exchange(_session, request, **kwargs):
        url = request.url
        if url.endswith("openid-configuration"):
            value = {
                "issuer": issuer,
                "authorization_endpoint": issuer + "/authorize",
                "token_endpoint": issuer + "/token",
                "jwks_uri": issuer + "/keys",
                "id_token_signing_alg_values_supported": ["RS256"],
            }
        elif url.endswith("/keys"):
            value = {"keys": [key.as_dict(private=False)]}
        elif url.endswith(("/access_token", "/token")):
            verifier = parse_qs(request.body)["code_verifier"][0]
            challenge = (
                base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest())
                .decode()
                .rstrip("=")
            )
            assert authorization["code_challenge"] == [challenge]
            value = {"access_token": "fixture", "token_type": "Bearer"}
            if provider == "google":
                now = int(time.time())
                value["id_token"] = jwt.encode(
                    {"alg": "RS256", "kid": "fixture"},
                    {
                        "sub": subject,
                        "name": "Tester",
                        "iss": issuer,
                        "aud": "GOOGLE",
                        "iat": now,
                        "exp": now + 600,
                        "nonce": authorization["nonce"][0],
                    },
                    key,
                )
        elif url == "https://api.github.com/user":
            assert request.headers["Authorization"].lower() == "bearer fixture"
            value = {"id": int(subject), "login": "tester"}
        else:
            raise AssertionError(url)
        result = Response()
        result.status_code = 200
        result._content = json.dumps(value).encode()
        result.headers["Content-Type"] = "application/json"
        result.url = url
        return result

    with monkeypatch.context() as env:
        env.setattr(Session, "send", exchange)
        start = client.get("/auth/" + provider)
        authorization.update(parse_qs(urlsplit(start.location).query))
        assert authorization["redirect_uri"] == [BASE + f"/auth/{provider}/callback"]
        end = client.get(
            f"/auth/{provider}/callback",
            query_string={"state": authorization["state"][0], "code": "fixture"},
        )
        assert end.location == "/"
        assert client.get("/api/account").json["user"]


def test_supabase_account_pkce_refresh_and_switch(site, monkeypatch):
    from supabase_account import SupabaseAccount

    store, _, _ = site
    monkeypatch.setenv("SUPABASE_URL", "https://project.supabase.co")
    monkeypatch.setenv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test")
    monkeypatch.setenv("SUPABASE_AUTH_PROVIDERS", "github")
    subjects = [str(uuid4()), str(uuid4())]
    exchanges = []
    logout = Mock()
    monkeypatch.setattr(SupabaseAccount, "logout", logout)

    def exchange(_self, grant, **data):
        exchanges.append((grant, data))
        index = int(data["auth_code"]) if grant == "pkce" else 0
        if grant == "refresh_token":
            assert data["refresh_token"] == "refresh-0"
        return (
            subjects[index],
            f"Account {index}",
            "access",
            f"refresh-{index}",
            time.time() + 3600,
        )

    monkeypatch.setattr(SupabaseAccount, "tokens", exchange)
    app = server.create_app(store, 8766)
    app.config.update(TESTING=True, SERVER_NAME="localhost:8766")
    client = app.test_client()

    def login(index):
        start = client.get("/auth/github")
        params = parse_qs(urlsplit(start.location).query)
        assert params["redirect_to"] == [BASE + "/auth/github/callback"]
        assert params["code_challenge_method"] == ["s256"]
        done = client.get(f"/auth/github/callback?code={index}")
        assert done.location == "/"
        verifier = exchanges[-1][1]["code_verifier"]
        digest = hashlib.sha256(verifier.encode()).digest()
        assert params["code_challenge"] == [
            base64.urlsafe_b64encode(digest).decode().rstrip("=")
        ]
        return client.get("/api/account").json

    assert client.get("/auth/google").status_code == 404
    assert client.get("/auth/github/callback?code=0").location == "/?login=failed"
    assert exchanges == []
    a = login(0)
    assert a["user"] == "Account 0"
    headers = {"X-Py2wheel-Draft-Scope": a["draftScope"]}
    accepted = accept_terms(client, headers=headers)
    assert not store.pool.submit.called
    with store.db() as db:
        assert (
            db.execute(
                "SELECT account FROM sessions WHERE account IS NOT NULL"
            ).fetchone()[0]
            == subjects[0]
        )
        db.execute("UPDATE supabase_sessions SET expires=0")
    assert client.get("/api/account").json == a
    assert exchanges[-1][0] == "refresh_token"
    assert (
        client.post(
            "/api/logout", json={}, headers={**headers, "Origin": "https://wrong.test"}
        ).status_code
        == 403
    )
    assert client.post("/api/logout", json={}, headers=headers).status_code == 200
    logout.assert_called_once()
    with store.db() as db:
        assert db.execute("SELECT count(*) FROM supabase_sessions").fetchone()[0] == 0
    b = login(1)
    assert b["user"] == "Account 1"
    assert b["draftScope"] != a["draftScope"]
    stale = client.post("/api/jobs", json=body(), headers=headers)
    assert stale.status_code == 409 and stale.json["error"] == "session_changed"
    stale_acceptance = client.post(
        TERMS_API, json={"version": server.TERMS_VERSION}, headers=headers
    )
    assert (
        stale_acceptance.status_code == 409
        and stale_acceptance.json["error"] == "session_changed"
    )
    assert client.get(TERMS_API).json["acceptedAt"] is None
    assert (
        client.post(
            "/api/logout", json={}, headers={"X-Py2wheel-Draft-Scope": b["draftScope"]}
        ).status_code
        == 200
    )
    login(0)
    assert client.get(TERMS_API).json == accepted


def test_supabase_callback_uses_trusted_railway_https(site, monkeypatch):
    store, _, _ = site
    monkeypatch.setattr(server, "TERMS_VERSION", "v1")
    monkeypatch.setenv("SUPABASE_URL", "https://project.supabase.co")
    monkeypatch.setenv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test")
    monkeypatch.delenv("SUPABASE_AUTH_PROVIDERS", raising=False)
    host = "app.up.railway.app"
    app = server.create_app(store, 8766, host)
    client = app.test_client()
    base = "https://" + host
    headers = {"X-Forwarded-Proto": "https"}
    account = client.get("/api/account", base_url=base, headers=headers)
    assert account.status_code == 200 and account.json["user"] is None
    response = client.get("/auth/github", base_url=base, headers=headers)
    assert parse_qs(urlsplit(response.location).query)["redirect_to"] == [
        base + "/auth/github/callback"
    ]
    assert "Secure" in response.headers["Set-Cookie"]


@pytest.mark.parametrize("worker_image", [None, "configured-worker"])
def test_public_guest_can_only_download_sample_wheel(site, monkeypatch, worker_image):
    store, _, pool = site
    monkeypatch.setattr(server, "TERMS_VERSION", "v1")
    monkeypatch.setenv("SUPABASE_URL", "https://project.supabase.co")
    monkeypatch.setenv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test")
    monkeypatch.setenv("SUPABASE_AUTH_PROVIDERS", "github")
    monkeypatch.setenv("RAILWAY_VOLUME_MOUNT_PATH", str(store.path.parent))
    if worker_image:
        monkeypatch.setenv("PY2WHEEL_SANDBOX_IMAGE", worker_image)
    else:
        monkeypatch.delenv("PY2WHEEL_SANDBOX_IMAGE", raising=False)
    monkeypatch.setattr(
        server, "ASSETS", server.Path(server.__file__).with_name("public")
    )
    host = "app.up.railway.app"
    client = server.create_app(store, 8766, host).test_client()
    headers = {"X-Forwarded-Proto": "https"}
    public_request = {"base_url": "https://" + host, "headers": headers}
    for module, version in (
        ("csv_preflight", "0.1.1"),
        ("csv_category_totals", "0.1.0"),
    ):
        filename = f"{module}-{version}-cp310-abi3-win_amd64.whl"
        path = "/sample-wheels/" + filename
        first = client.get(path, **public_request)
        second = client.get(path, **public_request)
        assert first.status_code == second.status_code == 200
        assert first.data == second.data and first.data.startswith(b"PK")
        assert filename in first.headers["Content-Disposition"]
        assert "Set-Cookie" not in first.headers and "Set-Cookie" not in second.headers
    assert client.get("/sample-wheels/missing.whl", **public_request).status_code == 404

    target = client.get("/api/target", **public_request).json
    assert target["guestBuildAvailable"] is False
    account = client.get("/api/account", **public_request).json
    assert account["guestDownloadOnly"] is True and account["user"] is None
    headers["X-Py2wheel-Draft-Scope"] = account["draftScope"]
    accept_terms(client, **public_request)
    source = (
        server.Path(server.__file__).parents[1]
        / "examples/rust2wheel/csv_category_totals.rs"
    )
    sample = dict(
        body(),
        language="rust",
        source=source.read_text(encoding="utf-8"),
        librarySet="csv-v1",
    )
    for payload in (sample, sample, body()):
        denied = client.post("/api/jobs", json=payload, **public_request)
        assert denied.status_code == 401 and denied.json == {
            "error": "sign_in_required"
        }
    with store.db() as db:
        assert db.execute("SELECT count(*) FROM jobs").fetchone()[0] == 0
        assert db.execute("SELECT count(*) FROM guest_claims").fetchone()[0] == 0
    pool.submit.assert_not_called()


@pytest.mark.parametrize(
    ("asset_name", "download_name"),
    [
        ("inventory_sample-Ab-CD_e0.csv", "inventory_sample.csv"),
        ("check_csv-Ab-CD_e0.py", "check_csv.py"),
        ("csv_preflight-Ab-CD_e0.rs", "csv_preflight.rs"),
        ("index-Ab-CD_e0.js", None),
        ("check_csv-Ab-CD_e0.js", None),
    ],
)
def test_asset_download_uses_stable_names_for_sample_companions(
    site, tmp_path, monkeypatch, asset_name, download_name
):
    _, app, _ = site
    assets = tmp_path / "assets"
    assets.mkdir()
    (assets / asset_name).write_bytes(b"sample contents")
    monkeypatch.setattr(server, "ASSETS", tmp_path)

    response = app.test_client().get(f"/assets/{asset_name}")
    assert response.status_code == 200 and response.data == b"sample contents"
    assert response.headers.get("Set-Cookie") is None
    disposition = (
        f"attachment; filename={download_name}"
        if download_name
        else f"inline; filename={asset_name}"
    )
    assert response.headers["Content-Disposition"] == disposition


def test_public_terms_draft_does_not_require_or_record_acceptance(site, monkeypatch):
    store, _, _ = site
    monkeypatch.setattr(server, "TERMS_VERSION", "draft-test")
    monkeypatch.setenv("SUPABASE_URL", "https://project.supabase.co")
    monkeypatch.setenv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test")
    monkeypatch.setenv("SUPABASE_AUTH_PROVIDERS", "github")
    monkeypatch.setenv("RAILWAY_VOLUME_MOUNT_PATH", str(store.path.parent))
    host = "app.up.railway.app"
    client = server.create_app(store, 8766, host).test_client()
    headers = {"X-Forwarded-Proto": "https", "X-Real-IP": "203.0.113.10"}
    public_request = {"base_url": "https://" + host, "headers": headers}
    client.get("/api/account", **public_request)
    with client.session_transaction(base_url="https://" + host) as session:
        sid = session["sid"]
    with store.db() as db:
        db.execute(
            "INSERT OR REPLACE INTO sessions VALUES (?,?,?,?)",
            (sid, "member", "Member", time.time() + DAY),
        )
        db.execute(
            "INSERT INTO supabase_sessions VALUES (?,?,?,?)",
            (sid, "access", "refresh", time.time() + DAY),
        )
    monkeypatch.setattr(server.SupabaseAccount, "save_source", Mock())
    monkeypatch.setattr(
        server.SupabaseAccount, "reserve_build", Mock(return_value=True)
    )
    account = client.get("/api/account", **public_request)
    assert account.json["user"] == "Member"
    headers["X-Py2wheel-Draft-Scope"] = account.json["draftScope"]
    assert client.get(TERMS_API, **public_request).json == {
        "version": "draft-test",
        "acceptedAt": None,
        "required": False,
    }
    assert client.post(
        TERMS_API, json={"version": "draft-test"}, **public_request
    ).json == {
        "error": "terms_not_active",
    }
    sample = "def count_defects(scores: list[float], threshold: float) -> int:\n    count: int = 0\n    for score in scores:\n        if score >= threshold:\n            count += 1\n    return count"
    build = dict(body(), source=sample)
    del build["termsVersion"]
    assert client.post("/api/jobs", json=build, **public_request).status_code == 202
    with store.db() as db:
        assert db.execute("SELECT count(*) FROM terms_acceptances").fetchone()[0] == 0


def test_local_terms_draft_is_readable_and_builds_without_acceptance(site, monkeypatch):
    store, app, pool = site
    monkeypatch.setattr(server, "TERMS_VERSION", DRAFT_TERMS_VERSION)
    monkeypatch.setattr(server, "ASSETS", server.Path(server.__file__).resolve().parent)
    client = app.test_client()

    for suffix, draft_notice in (("", "Draft for review"), ("th/", "ร่างสำหรับตรวจทาน")):
        page = client.get(f"/terms/{suffix}", follow_redirects=True)
        assert page.status_code == 200
        assert page.request.path == f"/terms/{DRAFT_TERMS_VERSION}/{suffix}"
        assert draft_notice in page.get_data(as_text=True)

    status = client.get(TERMS_API)
    assert status.status_code == 200
    assert status.json == {
        "version": DRAFT_TERMS_VERSION,
        "acceptedAt": None,
        "required": False,
    }
    acceptance = client.post(TERMS_API, json={"version": DRAFT_TERMS_VERSION})
    assert acceptance.status_code == 409 and acceptance.json == {
        "error": "terms_not_active"
    }
    build = body()
    del build["termsVersion"]
    assert client.post("/api/jobs", json=build).status_code == 202
    pool.submit.assert_called_once()
    with store.db() as db:
        assert db.execute("SELECT count(*) FROM terms_acceptances").fetchone()[0] == 0


def test_source_saved_before_build_with_safe_retries(site, monkeypatch):
    import supabase_account
    from requests import ConnectionError

    store, _, pool = site
    monkeypatch.setenv("SUPABASE_URL", "https://project.supabase.co")
    monkeypatch.setenv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test")
    monkeypatch.delenv("SUPABASE_AUTH_PROVIDERS", raising=False)
    owner = str(uuid4())
    monkeypatch.setattr(
        supabase_account.SupabaseAccount,
        "tokens",
        lambda *_args, **_kwargs: (
            owner,
            "Tester",
            "user-token",
            "refresh-token",
            time.time() + 3600,
        ),
    )
    rows = {}
    reserve = Mock(return_value=True)
    monkeypatch.setattr(supabase_account.SupabaseAccount, "reserve_build", reserve)
    disconnect_after_insert = True

    def response(status, value):
        result = Response()
        result.status_code = status
        result._content = json.dumps(value).encode()
        return result

    def post(url, *, headers, json, **kwargs):
        nonlocal disconnect_after_insert
        assert url == "https://project.supabase.co/rest/v1/source_revisions"
        assert headers == {
            "apikey": "sb_publishable_test",
            "Authorization": "Bearer user-token",
        }
        assert json["owner_id"] == owner
        key = json["submission_id"]
        if key in rows:
            return response(409, {"code": "23505"})
        rows[key] = json
        if disconnect_after_insert:
            disconnect_after_insert = False
            raise ConnectionError()
        return response(201, None)

    def get(url, *, headers, params, **kwargs):
        assert url.endswith("/rest/v1/source_revisions")
        assert headers["Authorization"] == "Bearer user-token"
        assert params["owner_id"] == f"eq.{owner}"
        row = rows[params["submission_id"].removeprefix("eq.")]
        return response(
            200, [{field: row[field] for field in params["select"].split(",")}]
        )

    monkeypatch.setattr(
        supabase_account.requests,
        "request",
        lambda method, url, **kwargs: {"GET": get, "POST": post}[method](url, **kwargs),
    )
    app = server.create_app(store, 8766)
    app.config.update(TESTING=True, SERVER_NAME="localhost:8766")
    client = app.test_client()

    def send(data):
        scope = client.get("/api/account").json["draftScope"]
        return client.post(
            "/api/jobs", json=data, headers={"X-Py2wheel-Draft-Scope": scope}
        )

    first = dict(body(), modelName="ตรวจตำหนิ รุ่น 2", source="def broken(")
    assert send(dict(first, wheelVersion="bad version")).status_code == 400
    assert not rows
    client.get("/auth/github")
    assert client.get("/auth/github/callback?code=test").location == "/"
    assert send(dict(first, module="bad module")).status_code == 400
    collision = send(
        dict(first, module="numpy", language="rust", librarySet="numpy-v1")
    )
    assert (
        collision.status_code == 400
        and collision.json["error"] == "module_dependency_conflict"
    )
    assert send(first).json["error"] == "terms_required"
    assert not rows
    assert not reserve.called and not pool.submit.called
    accept_terms(
        client,
        headers={
            "X-Py2wheel-Draft-Scope": client.get("/api/account").json["draftScope"]
        },
    )
    assert not rows and not reserve.called
    assert send(first).json["error"] == "source_save_failed"
    assert len(rows) == 1 and pool.submit.call_count == 0
    accepted = send(first)
    assert accepted.status_code == 202
    assert send(first).status_code == 202
    assert send(dict(first, modelName="Changed")).json["error"] == "source_conflict"
    assert len(rows) == 1 and pool.submit.call_count == 1

    second = dict(
        body(), language="rust", source="fn example() -> i32 { 1 }", modelName=" "
    )
    assert send(dict(first, librarySet="rayon-v1")).status_code == 400
    assert send(dict(first, librarySet="numpy-v1")).status_code == 400
    assert send(dict(first, librarySet="csv-v1")).status_code == 400
    assert send(dict(second, librarySet=["rayon-v1"])).status_code == 400
    assert send(second).json["error"] == "runner_busy_source_saved"
    assert len(rows) == 2 and pool.submit.call_count == 1
    saved_first, saved_second = rows.values()
    assert saved_first["model_name"] == first["modelName"]
    assert saved_first["source_code"] == first["source"]
    assert saved_second["model_name"] == second["module"]
    assert saved_second["language"] == "rust"
    assert saved_second["library_set"] == "core-v1"
    assert send(dict(second, librarySet="rayon-v1")).json["error"] == "source_conflict"

    store.compile(accepted.json, first["source"])
    assert client.get("/api/jobs/" + first["id"]).json["status"] == "failed"
    assert len(rows) == 2
    assert reserve.call_count == 1
    reserve.return_value = False
    assert send(second).status_code == 429
    assert pool.submit.call_count == 1
    reserve.return_value = True
    assert send(second).status_code == 202
    assert pool.submit.call_count == 2 and len(rows) == 2


@pytest.mark.parametrize("library_set", ["rayon-v1", "numpy-v1", "csv-v1"])
def test_supabase_history_lists_metadata_and_isolates_reads_and_deletes(
    site, monkeypatch, library_set
):
    import supabase_account

    store, _, pool = site
    monkeypatch.setenv("SUPABASE_URL", "https://project.supabase.co")
    monkeypatch.setenv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test")
    monkeypatch.delenv("SUPABASE_AUTH_PROVIDERS", raising=False)
    owners = {"a": str(uuid4()), "b": str(uuid4())}
    monkeypatch.setattr(
        supabase_account.SupabaseAccount,
        "tokens",
        lambda _, grant, auth_code, **kwargs: (
            owners[auth_code],
            auth_code,
            auth_code,
            "refresh",
            time.time() + 3600,
        ),
    )
    rows = {}

    def request(method, url, *, headers, params=None, **kwargs):
        assert url.endswith("/rest/v1/source_revisions")
        owner = owners[headers["Authorization"].split(" ")[1]]
        result = Response()
        result.status_code, data = 200, []
        if method == "POST":
            revision = kwargs["json"]
            assert revision["owner_id"] == owner
            rows[owner, revision["submission_id"]] = {
                **revision,
                "created_at": "2026-12-04T05:30:00Z",
            }
            result.status_code = 201
        else:
            assert params is not None
            assert params["owner_id"] == f"eq.{owner}"
            if "submission_id" in params:
                key = (owner, params["submission_id"].removeprefix("eq."))
                row = rows.pop(key, None) if method == "DELETE" else rows.get(key)
                if method == "DELETE":
                    assert headers["Prefer"] == "return=representation"
                matching = [row] if row else []
            else:
                assert params["order"] == "created_at.desc,submission_id.desc"
                assert "source_code" not in params["select"]
                assert params["offset"] == 0 and params["limit"] == 50
                matching = [
                    row
                    for row in rows.values()
                    if row["owner_id"] == owner
                    and (
                        "language" not in params
                        or f"eq.{row['language']}" == params["language"]
                    )
                ]
            data = [
                {field: row[field] for field in params["select"].split(",")}
                for row in matching
            ]
        result._content = json.dumps(data).encode()
        return result

    monkeypatch.setattr(supabase_account.requests, "request", request)
    app = server.create_app(store, 8766)
    app.config.update(TESTING=True, SERVER_NAME="localhost:8766")

    def login(code):
        client = app.test_client()
        assert client.get("/api/history").status_code == 401
        client.get("/auth/github")
        assert client.get(f"/auth/github/callback?code={code}").location == "/"
        return client, {
            "X-Py2wheel-Draft-Scope": client.get("/api/account").json["draftScope"]
        }

    a, a_headers = login("a")
    b, b_headers = login("b")
    source = "fn answer() -> i32 { 42 }\n"
    revision = dict(
        body(),
        modelName="โมเดลตัวอย่าง",
        language="rust",
        source=source,
        librarySet=library_set,
        wheelVersion="2.0rc1",
    )
    assert a.post("/api/history", json=revision, headers=a_headers).status_code == 201
    assert pool.submit.call_count == 0
    assert a.get("/api/history?language=python").json == []
    listing = "/api/history?language=rust"
    assert a.get(listing).json == [
        {
            "id": revision["id"],
            "name": "math_native",
            "modelName": "โมเดลตัวอย่าง",
            "language": "rust",
            "librarySet": library_set,
            "wheelVersion": "2.0rc1",
            "createdAt": "2026-12-04T05:30:00Z",
        }
    ]
    second_session, _ = login("a")
    assert second_session.get("/api/history?language=all").json == a.get(listing).json
    assert b.get("/api/history?language=all").json == []
    path = "/api/history/" + revision["id"]
    assert a.get(path).json == {
        "file": "math_native.rs",
        "name": "math_native",
        "modelName": "โมเดลตัวอย่าง",
        "source": source,
        "language": "rust",
        "librarySet": library_set,
        "wheelVersion": "2.0rc1",
    }
    assert b.get(listing).json == []
    assert b.get(path).status_code == 404
    assert b.delete(path, json={}, headers=b_headers).status_code == 404
    assert a.delete(path, json={}, headers=a_headers).json == {"ok": True}
    assert a.get(path).status_code == 404


def test_private_build_history_restart_and_expiry(site, tmp_path, monkeypatch):
    store, app, pool = site
    a, b = app.test_client(), app.test_client()
    accept_terms(a)
    accept_terms(b)
    build = body()
    submitted = a.post("/api/jobs", json=build)
    assert submitted.status_code == 202
    assert a.post("/api/jobs", json=build).status_code == 202
    assert b.post("/api/jobs", json=body()).status_code == 409
    assert pool.submit.call_count == 1
    job = submitted.json
    store.update(job, b"fixture wheel", status="ready", filename="fixture.whl")
    url = "/api/jobs/" + job["id"]
    assert b.get(url + "/wheel").status_code == 404
    assert a.post("/api/history", json=build).status_code == 401

    sign_in(a, "google", monkeypatch, "123")
    sign_in(b, "github", monkeypatch, "123")
    accept_terms(a)
    assert a.get(url + "/wheel").data == b"fixture wheel"
    assert b.get(url).status_code == 404
    assert b.get(url + "/wheel").status_code == 404
    rev = dict(body(), jobId=job["id"])
    assert a.post("/api/history", json=rev).status_code == 201
    assert a.post("/api/history", json=rev).status_code == 201
    revision = "/api/history/" + rev["id"]
    assert len(a.get("/api/history").json) == 1
    assert b.get("/api/history").json == []
    assert b.get(revision).status_code == 404
    assert b.delete(revision, json={}).status_code == 404
    assert b.post("/api/history", json=rev).status_code == 409

    cookie = a.get_cookie("py2wheel_8766").value
    restarted = Workspace(tmp_path, pool, server.TARGET)
    app2 = server.create_app(restarted, 8766)
    app2.config.update(TESTING=True, SERVER_NAME="localhost:8766")
    a = app2.test_client()
    a.set_cookie("py2wheel_8766", cookie)
    assert a.get(url + "/wheel").data == b"fixture wheel"
    assert a.get(revision).json["metadata"]["status"] == "ready"
    now = time.time()
    with monkeypatch.context() as env:
        env.setattr(time, "time", lambda: now + DAY + 2)
        assert a.get(url + "/wheel").status_code == 404
        restarted.cleanup()
        with restarted.db() as db:
            assert db.execute("SELECT count(*) FROM jobs").fetchone()[0] == 0
        saved = a.get(revision).json
        assert saved["source"] == SOURCE
        assert (
            a.post("/api/jobs", json=dict(body(), source=saved["source"])).status_code
            == 202
        )
    assert a.delete(revision, json={}).status_code == 200
    assert a.get(revision).status_code == 404
    assert a.post("/api/logout", json={}).status_code == 200
    a.set_cookie("py2wheel_8766", cookie)
    assert a.get("/api/history").status_code == 401


def test_interrupted_build_and_oauth_state(site, tmp_path):
    _ws, app, pool = site
    c = app.test_client()
    assert (
        c.get("/auth/github/callback?state=invalid&code=unused").location
        == "/?login=failed"
    )
    accept_terms(c)
    job = c.post("/api/jobs", json=body()).json
    Workspace(tmp_path, pool, server.TARGET)
    assert c.get("/api/jobs/" + job["id"]).json["status"] == "failed"
    assert c.post("/api/jobs", json=body()).status_code == 429


def test_isolated_worker_connection_failure_is_reported_without_local_build(
    site, monkeypatch
):
    store, app, _ = site
    client = app.test_client()
    accept_terms(client)
    monkeypatch.setenv("PY2WHEEL_SANDBOX_IMAGE", "private-worker")

    def docker_offline(command, **kwargs):
        assert command[:2] == ["docker", "run"]
        return subprocess.CompletedProcess(
            command, 1, b"", b"cannot connect to tcp://private-worker:2376"
        )

    monkeypatch.setattr(subprocess, "run", docker_offline)
    request = dict(
        body(), language="rust", source="#[pyfunction]\nfn square(x:i64)->i64 { x*x }"
    )
    accepted = client.post("/api/jobs", json=request)
    assert accepted.status_code == 202
    store.compile(accepted.json, request["source"])

    url = "/api/jobs/" + request["id"]
    job = client.get(url).json
    assert (job["status"], job["errorCode"]) == ("failed", "worker_unavailable")
    assert "private-worker" not in job["error"]
    assert client.get(url + "/wheel").status_code == 404


def test_terms_are_versioned_idempotent_and_checked_before_guest_quota(
    site, monkeypatch
):
    store, app, pool = site
    client = app.test_client()
    old_version = server.TERMS_VERSION
    initial = client.get(TERMS_API)
    assert initial.json == {"version": old_version, "acceptedAt": None}
    rejected = client.post("/api/jobs", json=body())
    assert rejected.status_code == 409 and rejected.json["error"] == "terms_required"
    assert client.post(TERMS_API, json={"version": "unknown"}).status_code == 409
    assert (
        client.post(
            TERMS_API,
            json={"version": old_version},
            headers={"Origin": "https://wrong.test"},
        ).status_code
        == 403
    )

    first = accept_terms(client)
    now = time.time()
    monkeypatch.setattr(time, "time", lambda: now + 2)
    assert accept_terms(client) == first
    assert client.get(TERMS_API).json == first
    assert app.test_client().get(TERMS_API).json["acceptedAt"] is None

    next_version = "v2"
    monkeypatch.setattr(server, "TERMS_VERSION", next_version)
    assert client.get(TERMS_API).json == {"version": next_version, "acceptedAt": None}
    assert (
        client.post("/api/jobs", json=dict(body(), termsVersion=old_version)).json[
            "error"
        ]
        == "terms_required"
    )
    assert client.post("/api/jobs", json=body()).json["error"] == "terms_required"
    second = accept_terms(client)
    assert second["acceptedAt"] > first["acceptedAt"]
    assert (
        client.post(
            "/api/jobs", json=dict(body(), termsVersion=old_version)
        ).status_code
        == 409
    )
    with store.db() as db:
        assert db.execute("SELECT count(*) FROM guest_claims").fetchone()[0] == 0
        assert {
            tuple(row)
            for row in db.execute("SELECT version,accepted_at FROM terms_acceptances")
        } == {
            (old_version, first["acceptedAt"]),
            (next_version, second["acceptedAt"]),
        }
    assert not pool.submit.called
    assert client.post("/api/jobs", json=body()).status_code == 202
    assert pool.submit.call_count == 1


def test_expired_guest_acceptance_requires_a_fresh_confirmation_before_housekeeping(
    site,
):
    store, _, _ = site
    for subject, guest in (("guest-session", True), ("member-account", False)):
        store.terms_acceptance(subject, "v1", record_guest=guest)
    expired = int(time.time()) - 30 * DAY
    with store.db() as db:
        db.execute("UPDATE terms_acceptances SET accepted_at=?", (expired,))
    assert store.terms_acceptance("guest-session", "v1") is None
    assert store.terms_acceptance("member-account", "v1") == expired
    renewed = store.terms_acceptance("guest-session", "v1", record_guest=True)
    store.cleanup()
    assert (
        renewed > expired and store.terms_acceptance("guest-session", "v1") == renewed
    )


def test_local_editor_cannot_confirm_for_a_newly_signed_in_account(site, monkeypatch):
    _, app, pool = site
    client = app.test_client()
    guest_scope = client.get("/api/account").json["sessionScope"]
    sign_in(client, "github", monkeypatch, "42")
    headers = {"X-Py2wheel-Draft-Scope": guest_scope}
    assert client.get(TERMS_API, headers=headers).json["error"] == "session_changed"
    result = client.post(
        TERMS_API, json={"version": server.TERMS_VERSION}, headers=headers
    )
    assert result.status_code == 409 and result.json["error"] == "session_changed"
    assert client.get(TERMS_API).json["acceptedAt"] is None
    account_scope = client.get("/api/account").json["sessionScope"]
    accept_terms(client, headers={"X-Py2wheel-Draft-Scope": account_scope})
    assert (
        client.post("/api/jobs", json=body(), headers=headers).json["error"]
        == "session_changed"
    )
    assert not pool.submit.called


def test_missing_current_terms_translation_prevents_runner_startup(
    tmp_path, monkeypatch
):
    monkeypatch.setattr(server, "ASSETS", tmp_path)
    folder = tmp_path / "terms" / server.TERMS_VERSION
    folder.mkdir(parents=True)
    (tmp_path / "index.html").write_text("workspace")
    (folder / "index.html").write_text("English terms")
    with pytest.raises(SystemExit, match="Build the UI"):
        server.main()


def test_invalid_draft_fields_are_reported_to_client(site, monkeypatch):
    _store, app, pool = site
    client = app.test_client()
    assert (
        client.post("/api/jobs", json=dict(body(), source="\ud800")).status_code == 400
    )
    assert not pool.submit.called
    sign_in(client, "github", monkeypatch, "42")
    for path in ("/api/history", "/api/jobs"):
        for fields, error in (
            ({"module": "class"}, {"error": "Bad Request"}),
            ({"wheelVersion": "bad"}, {"error": "invalid_version"}),
        ):
            rejected = client.post(path, json=dict(body(), **fields))
            assert rejected.status_code == 400 and rejected.json == error
    assert not pool.submit.called
    for fields in ({"file": "\ud800"}, {"jobId": []}):
        assert (
            client.post("/api/history", json=dict(body(), **fields)).status_code == 400
        )
    assert client.get("/api/history").json == []


def test_source_language_and_legacy_rows(site, monkeypatch):
    store, app, pool = site
    client = app.test_client()
    same = body()
    assert client.get("/api/target").json["languages"] == ["python", "rust"]
    for invalid in (None, [], "Ruby"):
        assert (
            client.post("/api/jobs", json=dict(same, language=invalid)).status_code
            == 400
        )
    assert not pool.submit.called
    accept_terms(client)
    job = client.post("/api/jobs", json=same).json
    assert job["language"] == "python"
    job_url = "/api/jobs/" + job["id"]
    with store.db() as db:
        db.execute(
            "UPDATE jobs SET data=json_remove(data,'$.language','$.librarySet') WHERE id=?",
            (job["id"],),
        )
    assert client.get(job_url).json["language"] == "python"
    assert client.get(job_url).json["librarySet"] == "core-v1"
    assert (
        client.post("/api/jobs", json=dict(same, language="python")).json["id"]
        == job["id"]
    )
    assert client.post("/api/jobs", json=dict(same, language="rust")).status_code == 409
    assert pool.submit.call_count == 1
    store.update(job, status="ready")
    sign_in(client, "github", monkeypatch, "123")
    accept_terms(client)
    rust = dict(body(), language="rust", file="source.rs")
    submitted = client.post("/api/jobs", json=rust)
    assert submitted.status_code == 202 and submitted.json["language"] == "rust"
    conflict = client.post("/api/jobs", json=dict(rust, librarySet="rayon-v1"))
    assert conflict.status_code == 409 and conflict.json["error"] == "source_conflict"

    revision = dict(body(), jobId=rust["id"])
    assert client.post("/api/history", json=revision).status_code == 201
    url = "/api/history/" + revision["id"]
    assert "status" not in client.get(url).json["metadata"]
    assert (
        client.post("/api/history", json=dict(revision, language="rust")).status_code
        == 409
    )
    with store.db() as db:
        db.execute(
            "UPDATE revisions SET metadata=json_remove(metadata,'$.language','$.librarySet')"
        )
    assert client.get(url).json["language"] == "python"
    assert client.get(url).json["librarySet"] == "core-v1"
    assert client.get("/api/history").json[0]["language"] == "python"
    revision = dict(rust, id=uuid4().hex, jobId=rust["id"])
    assert client.post("/api/history", json=revision).status_code == 201
    assert (
        client.get("/api/history/" + revision["id"]).json["metadata"]["language"]
        == "rust"
    )

"""Run with python -m pytest web/test_phase_c.py (web and test extras)."""
import base64
import hashlib
import json
import time
from unittest.mock import Mock
from urllib.parse import parse_qs, urlsplit
from uuid import uuid4

import pytest
from joserfc import jwt
from joserfc.jwk import RSAKey
from requests import Response, Session

import server
from workspace import DAY, Workspace

BASE = "http://localhost:8766"
SOURCE = "def square(x: int) -> int:\n    return x * x"


def body():
    return dict(id=uuid4().hex, module="math_native", file="math.py", source=SOURCE)


@pytest.fixture
def site(tmp_path, monkeypatch):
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
            value = dict(issuer=issuer, authorization_endpoint=issuer+"/authorize",
                         token_endpoint=issuer+"/token", jwks_uri=issuer+"/keys",
                         id_token_signing_alg_values_supported=["RS256"])
        elif url.endswith("/keys"):
            value = {"keys": [key.as_dict(private=False)]}
        elif url.endswith(("/access_token", "/token")):
            verifier = parse_qs(request.body)["code_verifier"][0]
            challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).decode().rstrip("=")
            assert authorization["code_challenge"] == [challenge]
            value = dict(access_token="fixture", token_type="Bearer")
            if provider == "google":
                now = int(time.time())
                value["id_token"] = jwt.encode({"alg":"RS256","kid":"fixture"},
                    dict(sub=subject, name="Tester", iss=issuer, aud="GOOGLE", iat=now,
                         exp=now+600, nonce=authorization["nonce"][0]), key)
        elif url == "https://api.github.com/user":
            assert request.headers["Authorization"].lower() == "bearer fixture"
            value = dict(id=int(subject), login="tester")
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
        start = client.get("/auth/"+provider)
        authorization.update(parse_qs(urlsplit(start.location).query))
        assert authorization["redirect_uri"] == [BASE+f"/auth/{provider}/callback"]
        end = client.get(f"/auth/{provider}/callback", query_string=dict(state=authorization["state"][0], code="fixture"))
        assert end.location == "/"
        assert client.get("/api/account").json["user"]


def test_private_build_history_restart_and_expiry(site, tmp_path, monkeypatch):
    store, app, pool = site
    a, b = app.test_client(), app.test_client()
    build = body()
    submitted = a.post("/api/jobs", json=build)
    assert submitted.status_code == 202
    assert a.post("/api/jobs", json=build).status_code == 202
    assert b.post("/api/jobs", json=body()).status_code == 409
    assert pool.submit.call_count == 1
    job = submitted.json
    store.update(job, b"fixture wheel", status="ready", filename="fixture.whl")
    url = "/api/jobs/"+job["id"]
    assert b.get(url+"/wheel").status_code == 404
    assert a.post("/api/history", json=build).status_code == 401

    sign_in(a, "google", monkeypatch, "123")
    sign_in(b, "github", monkeypatch, "123")
    assert a.get(url+"/wheel").data == b"fixture wheel"
    assert b.get(url).status_code == 404
    assert b.get(url+"/wheel").status_code == 404
    rev = dict(body(), jobId=job["id"])
    assert a.post("/api/history", json=rev).status_code == 201
    assert a.post("/api/history", json=rev).status_code == 201
    revision = "/api/history/"+rev["id"]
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
    assert a.get(url+"/wheel").data == b"fixture wheel"
    assert a.get(revision).json["metadata"]["status"] == "ready"
    now = time.time()
    with monkeypatch.context() as env:
        env.setattr(time, "time", lambda: now + DAY + 2)
        assert a.get(url+"/wheel").status_code == 404
        restarted.cleanup()
        with restarted.db() as db:
            assert db.execute("SELECT count(*) FROM jobs").fetchone()[0] == 0
        saved = a.get(revision).json
        assert saved["source"] == SOURCE
        assert a.post("/api/jobs", json=dict(body(), source=saved["source"])).status_code == 202
    assert a.delete(revision, json={}).status_code == 200
    assert a.get(revision).status_code == 404
    assert a.post("/api/logout", json={}).status_code == 200
    a.set_cookie("py2wheel_8766", cookie)
    assert a.get("/api/history").status_code == 401


def test_interrupted_build_and_oauth_state(site, tmp_path):
    ws, app, pool = site
    c = app.test_client()
    assert c.get("/auth/github/callback?state=invalid&code=unused").location == "/?login=failed"
    job = c.post("/api/jobs", json=body()).json
    Workspace(tmp_path, pool, server.TARGET)
    assert c.get("/api/jobs/"+job["id"]).json["status"] == "failed"
    assert c.post("/api/jobs", json=body()).status_code == 202


def test_invalid_draft_fields_are_reported_to_client(site, monkeypatch):
    store, app, pool = site
    client = app.test_client()
    assert client.post("/api/jobs", json=dict(body(), source="\ud800")).status_code == 400
    assert not pool.submit.called
    sign_in(client, "github", monkeypatch, "42")
    for fields in ({"file": "\ud800"}, {"jobId": []}):
        assert client.post("/api/history", json=dict(body(), **fields)).status_code == 400
    assert client.get("/api/history").json == []


def test_source_language_and_legacy_rows(site, monkeypatch):
    store, app, pool = site
    client = app.test_client()
    same = body()
    assert client.get("/api/target").json["languages"] == ["python", "rust"]
    for invalid in (None, [], "Ruby"):
        assert client.post("/api/jobs", json=dict(same, language=invalid)).status_code == 400
    assert not pool.submit.called
    job = client.post("/api/jobs", json=same).json
    assert job["language"] == "python"
    job_url = "/api/jobs/" + job["id"]
    with store.db() as db:
        db.execute("UPDATE jobs SET data=json_remove(data,'$.language') WHERE id=?", (job["id"],))
    assert client.get(job_url).json["language"] == "python"
    assert client.post("/api/jobs", json=dict(same, language="python")).json["id"] == job["id"]
    assert client.post("/api/jobs", json=dict(same, language="rust")).status_code == 409
    assert pool.submit.call_count == 1
    store.update(job, status="ready")
    rust = dict(body(), language="rust", file="source.rs")
    submitted = client.post("/api/jobs", json=rust)
    assert submitted.status_code == 202 and submitted.json["language"] == "rust"

    sign_in(client, "github", monkeypatch, "123")
    revision = dict(body(), jobId=rust["id"])
    assert client.post("/api/history", json=revision).status_code == 201
    url = "/api/history/" + revision["id"]
    assert "status" not in client.get(url).json["metadata"]
    assert client.post("/api/history", json=dict(revision, language="rust")).status_code == 409
    with store.db() as db:
        db.execute("UPDATE revisions SET metadata=json_remove(metadata,'$.language')")
    assert client.get(url).json["language"] == "python"
    assert client.get("/api/history").json[0]["language"] == "python"
    revision = dict(rust, id=uuid4().hex, jobId=rust["id"])
    assert client.post("/api/history", json=revision).status_code == 201
    assert client.get("/api/history/" + revision["id"]).json["metadata"]["language"] == "rust"

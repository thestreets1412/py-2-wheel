"""Exercise the guest Rust build API, diagnostics, and downloaded extension."""
import hashlib
import os
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import subprocess
import sys
from threading import Thread
import time
from uuid import uuid4
from wsgiref.simple_server import make_server

import requests

from server import TARGET, create_app
from workspace import Workspace


def submit_and_wait(client, url, source):
    data = dict(id=uuid4().hex, language="rust", module="math_native", source=source)
    response = client.post(url, json=data, timeout=10)
    assert response.status_code == 202
    job_url = url + "/" + data["id"]
    deadline = time.monotonic() + 300
    while time.monotonic() < deadline:
        response = client.get(job_url, timeout=10)
        response.raise_for_status()
        job = response.json()
        assert job["language"] == "rust"
        if job["status"] in ("ready", "failed"):
            return job_url, job
        time.sleep(0.5)
    raise AssertionError("Rust build timed out")


def test_rust_guest_download_and_source_coordinates(tmp_path):
    with ThreadPoolExecutor(max_workers=1) as pool, make_server("127.0.0.1", 0, None) as http:
        http.set_app(create_app(Workspace(tmp_path, pool, TARGET), http.server_port))
        jobs = f"http://127.0.0.1:{http.server_port}/api/jobs"
        thread = Thread(target=http.serve_forever)
        thread.start()
        try:
            with requests.Session() as client:
                client.trust_env = False
                bad_line = '\t/* ทดสอบ 🦀 */ "wrong"'
                source = "#[pyfunction]\r\nfn broken() -> i64 {\r\n" + bad_line + "\r\n}"
                url, failed = submit_and_wait(client, jobs, source)
                assert failed["status"] == "failed" and "mismatched types" in failed["error"], failed
                assert (failed["line"], failed["column"]) == (3, bad_line.index('"') + 1)
                assert client.get(url + "/wheel", timeout=10).status_code == 404

                samples = Path(__file__).resolve().parents[1] / "examples/rust2wheel"
                source = "\n".join((samples / file).read_text(encoding="utf8") for file in ("add.rs", "inspector.rs"))
                url, ready = submit_and_wait(client, jobs, source)
                assert ready["status"] == "ready", ready
                response = client.get(url + "/wheel", timeout=10)
                response.raise_for_status()
                assert hashlib.sha256(response.content).hexdigest() == ready["sha256"]
                assert "-cp310-abi3-" in ready["filename"]
                wheel = tmp_path / ready["filename"]
                wheel.write_bytes(response.content)
                with requests.Session() as stranger:
                    stranger.trust_env = False
                    assert stranger.get(url + "/wheel", timeout=10).status_code == 404
        finally:
            http.shutdown()
            thread.join()

    others = filter(None, os.getenv("PY2WHEEL_TEST_PYTHONS", "").split(os.pathsep))
    for index, runtime in enumerate([sys.executable, *others]):
        target = tmp_path / f"installed-{index}"
        subprocess.run([runtime, "-I", "-m", "pip", "--isolated", "install", "--no-index", "--no-deps",
                        "--target", str(target), str(wheel)], check=True)
        subprocess.run([runtime, "-I", "-S", "-c",
                        "import sys, inspect; sys.path.insert(0, sys.argv[1]); from math_native import add, Inspector; "
                        "assert inspect.isbuiltin(add) and add(2, 3) == 5; "
                        "a, b = Inspector.from_percent(80.0), Inspector(0.5); a.set_threshold(0.9); "
                        "assert Inspector.valid_score(0.8) and not a.is_defect(0.8) and b.is_defect(0.8)",
                        str(target)], check=True)

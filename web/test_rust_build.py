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
from zipfile import ZipFile

import requests
import pytest

import server
from server import TARGET, create_app
from workspace import Workspace

SAMPLES = Path(__file__).resolve().parents[1] / "examples/rust2wheel"


@pytest.fixture
def active_terms_version(monkeypatch):
    version = "v1"
    monkeypatch.setattr(server, "TERMS_VERSION", version)
    return version

@pytest.mark.skipif(sys.platform != "win32", reason="The public sample wheel targets Windows x64")
def test_public_csv_preflight_wheel(tmp_path):
    filename = "csv_preflight-0.1.1-cp310-abi3-win_amd64.whl"
    wheel = Path(__file__).parent / "public/sample-wheels" / filename
    subprocess.run([sys.executable, "-m", "venv", str(tmp_path / "venv")], check=True, timeout=120)
    python = str(tmp_path / "venv/Scripts/python.exe")
    subprocess.run([python, "-I", "-m", "pip", "--isolated", "install", "--no-index", "--no-deps", str(wheel)],
                   check=True, timeout=60)

    def check_csv(csv_path, *flags):
        return subprocess.run([python, "-I", str(SAMPLES / "check_csv.py"), str(csv_path), *flags],
                              capture_output=True, text=True, timeout=15)

    demo = check_csv(SAMPLES / "inventory_sample.csv")
    assert demo.returncode == 1, demo.stderr
    assert demo.stdout.splitlines() == [
        "Record 3: sku needs a value",
        "Record 4: sku duplicates record 2",
        "Record 5: name needs a value",
        "Record 6: column count differs from the header",
        "4 issue(s) found.",
    ]
    orders = tmp_path / "orders.csv"
    orders.write_bytes('\ufefforder_id,customer_name\r\n001,"A,\r\nInc."\r\n1, B\r\n'.encode("utf-8"))
    clean = check_csv(orders, "--required", "customer_name", "--unique", "order_id")
    assert clean.returncode == 0 and "No issues found" in clean.stdout, clean.stderr
    unknown = check_csv(orders, "--required", "sku")
    assert unknown.returncode == 2 and "Missing column: sku" in unknown.stderr
    orders.write_text("order_id,order_id\n001,1\n", encoding="utf-8")
    duplicate_headers = check_csv(orders, "--unique", "order_id")
    assert duplicate_headers.returncode == 2 and "distinct column names" in duplicate_headers.stderr
    for malformed in ('a,"unfinished\nb,b', 'a,"b"tail', 'a,b"c'):
        orders.write_text("id,name\n" + malformed, encoding="utf-8")
        rejected = check_csv(orders, "--required", "name")
        assert rejected.returncode == 2 and "CSV quoting" in rejected.stderr, rejected.stdout
    orders.write_bytes('id,name\r\n01,"Line ""one"",\r\nline two"\r\n'.encode("utf-8-sig"))
    assert check_csv(orders, "--required", "name").returncode == 0


CSV_CHECKS = r"""
from collections import defaultdict
from csv import DictReader
from io import StringIO
from pathlib import Path
from math_native import totals_by_category

text = Path(sys.argv[2]).read_text(encoding="utf-8")
expected = defaultdict(int)
for row in DictReader(StringIO(text)):
    expected[row["category"]] += int(row["amount"])
assert expected == {'Hardware, parts': 100, 'Support "Priority"': 75, 'ทีม\nทดสอบ': 42}
assert totals_by_category(text) == dict(expected)
assert list(totals_by_category(text)) == sorted(expected)
assert totals_by_category("category,amount\r\nParts,12\r\n") == {"Parts": 12}
assert totals_by_category("category,amount\n") == {}
for invalid, error in (
    ("item,amount\nParts,1\n", ValueError),
    ("category,amount\nParts\n", ValueError),
    ("category,amount\nParts,1.5\n", ValueError),
    ("category,amount\n,2\n", ValueError),
    ("category,amount\nParts,9223372036854775807\nParts,1\n", OverflowError),
):
    try:
        totals_by_category(invalid)
    except error:
        pass
    else:
        raise AssertionError(f"Expected {error.__name__} for {invalid!r}")
"""


def submit_and_wait(client, url, source, terms_version, library_set=None):
    data = dict(id=uuid4().hex, language="rust", module="math_native", source=source, termsVersion=terms_version)
    data["wheelVersion"] = "2.3.0rc1"
    if library_set is not None:
        data["librarySet"] = library_set
    response = client.post(url, json=data, timeout=10)
    assert response.status_code == 202
    job_url = url + "/" + data["id"]
    deadline = time.monotonic() + 300
    while time.monotonic() < deadline:
        response = client.get(job_url, timeout=10)
        response.raise_for_status()
        job = response.json()
        assert job["language"] == "rust"
        assert job["librarySet"] == (library_set or "core-v1")
        if job["status"] in ("ready", "failed"):
            return job_url, job
        time.sleep(0.5)
    raise AssertionError("Rust build timed out")


@pytest.mark.skipif(
    sys.platform != "win32" or not os.getenv("PY2WHEEL_SANDBOX_IMAGE"),
    reason="Requires Windows x64 and a seeded Docker worker selected by PY2WHEEL_SANDBOX_IMAGE",
)
def test_isolated_worker_builds_custom_rust_after_compile_error(tmp_path, active_terms_version):
    broken = '#[pyfunction]\nfn multiply(a: i64, b: i64) -> i64 {\n    "wrong type"\n}'
    source = "#[pyfunction]\nfn multiply(a: i64, b: i64) -> i64 {\n    a * b\n}"
    base_url = "http://127.0.0.1:8766"
    filename = "worker_multiply-0.1.0-cp310-abi3-win_amd64.whl"
    with ThreadPoolExecutor(max_workers=1) as pool:
        app = create_app(Workspace(tmp_path, pool, TARGET), 8766)
        app.config["TESTING"] = True
        # Separate local test clients each have one trial, but share the build queue.
        for address, code in [("127.0.0.1", broken), ("127.0.0.2", source)]:
            client = app.test_client()
            request = dict(base_url=base_url, environ_overrides={"REMOTE_ADDR": address})
            accepted = client.post("/api/terms/acceptance", json={"version": active_terms_version}, **request)
            assert accepted.status_code == 200
            submitted = client.post("/api/jobs", json={
                "id": uuid4().hex,
                "module": "worker_multiply",
                "language": "rust",
                "source": code,
                "librarySet": "core-v1",
                "termsVersion": active_terms_version,
            }, **request)
            assert submitted.status_code == 202, submitted.json
            assert submitted.json["librarySet"] == "core-v1"
            job_url = "/api/jobs/" + submitted.json["id"]
            pool.submit(lambda: None).result(timeout=520)
            job = client.get(job_url, **request).json
            download = client.get(job_url + "/wheel", **request)
            if code == broken:
                assert job["status"] == "failed" and "mismatched types" in job["error"], job
                assert (job["line"], job["column"]) == (3, 5)
                assert download.status_code == 404
            else:
                assert job["status"] == "ready" and job["filename"] == filename, job
                assert download.status_code == 200
                assert hashlib.sha256(download.data).hexdigest() == job["sha256"]
                wheel = tmp_path / filename
                wheel.write_bytes(download.data)

    environment = tmp_path / "venv"
    subprocess.run([sys.executable, "-m", "venv", str(environment)], check=True, timeout=120)
    python = environment / "Scripts" / "python.exe"
    subprocess.run([str(python), "-I", "-m", "pip", "--isolated", "install", "--no-index",
                    "--no-deps", str(wheel)], check=True, timeout=60)
    subprocess.run([str(python), "-I", "-c",
                    "from worker_multiply import multiply; assert multiply(6, 7) == 42; print(multiply(6, 7))"],
                   check=True, timeout=15)


@pytest.mark.parametrize("library_set", ["diagnostic", None, "rayon-v1", "numpy-v1", "csv-v1"])
def test_rust_guest_download_and_source_coordinates(tmp_path, library_set, active_terms_version):
    with ThreadPoolExecutor(max_workers=1) as pool, make_server("127.0.0.1", 0, None) as http:
        http.set_app(create_app(Workspace(tmp_path, pool, TARGET), http.server_port))
        base = f"http://127.0.0.1:{http.server_port}"
        jobs = base + "/api/jobs"
        thread = Thread(target=http.serve_forever)
        thread.start()
        try:
            with requests.Session() as client:
                client.trust_env = False
                acceptance = client.post(base + "/api/terms/acceptance", json={"version": active_terms_version}, timeout=10)
                assert acceptance.status_code == 200 and acceptance.json()["acceptedAt"] is not None
                if library_set == "diagnostic":
                    bad_line = '\t/* ทดสอบ 🦀 */ "wrong"'
                    source = "#[pyfunction]\r\nfn broken() -> i64 {\r\n" + bad_line + "\r\n}"
                    url, failed = submit_and_wait(client, jobs, source, active_terms_version)
                    assert failed["status"] == "failed" and "mismatched types" in failed["error"], failed
                    assert (failed["line"], failed["column"]) == (3, bad_line.index('"') + 1)
                    assert client.get(url + "/wheel", timeout=10).status_code == 404
                    return

                extra = {"rayon-v1": "rayon_count_lines.rs", "numpy-v1": "numpy_array_sum.rs",
                         "csv-v1": "csv_category_totals.rs"}.get(library_set)
                sources = ("add.rs", "inspector.rs", extra) if extra else ("add.rs", "inspector.rs")
                source = "\n".join((SAMPLES / file).read_text(encoding="utf8") for file in sources)
                url, ready = submit_and_wait(client, jobs, source, active_terms_version, library_set)
                assert ready["status"] == "ready", ready
                response = client.get(url + "/wheel", timeout=10)
                response.raise_for_status()
                assert hashlib.sha256(response.content).hexdigest() == ready["sha256"]
                assert "-2.3.0rc1-cp310-abi3-" in ready["filename"]
                wheel = tmp_path / ready["filename"]
                wheel.write_bytes(response.content)
                with requests.Session() as stranger:
                    stranger.trust_env = False
                    assert stranger.get(url + "/wheel", timeout=10).status_code == 404
        finally:
            http.shutdown()
            thread.join()

    pip_options = ["--no-deps"]
    with ZipFile(wheel) as archive:
        metadata = archive.read(next(name for name in archive.namelist() if name.endswith(".dist-info/METADATA")))
    if library_set != "numpy-v1":
        assert not any(line.startswith(b"Requires-Dist:") for line in metadata.splitlines())
    else:
        requirement = next(line for line in metadata.splitlines() if line.startswith(b"Requires-Dist: numpy"))
        assert b">=2.2.6" in requirement and b"<3" in requirement
        wheelhouse = os.getenv("PY2WHEEL_TEST_NUMPY_WHEELHOUSE")
        if not wheelhouse:
            pytest.skip("Set PY2WHEEL_TEST_NUMPY_WHEELHOUSE to exercise offline NumPy installation")
        pip_options = ["--find-links", wheelhouse]

    others = filter(None, os.getenv("PY2WHEEL_TEST_PYTHONS", "").split(os.pathsep))
    for index, runtime in enumerate([sys.executable, *others]):
        target = tmp_path / f"installed-{index}"
        subprocess.run([runtime, "-I", "-m", "pip", "--isolated", "install", "--no-index", *pip_options,
                        "--target", str(target), str(wheel)], check=True)
        checks = {
            "rayon-v1": "from math_native import count_matching_lines; "
                        "assert count_matching_lines('ok\\nerror\\nerror', 'error') == 2",
            "numpy-v1": "import numpy as np; from math_native import sum_array; a = np.arange(6, dtype=np.float64); "
                        "assert sum_array(a) == float(a.sum()) == 15.0; "
                        "assert sum_array(a[::2]) == float(a[::2].sum()) == 6.0; "
                        "assert sum_array(a[::-1]) == float(a[::-1].sum()) == 15.0",
            "csv-v1": CSV_CHECKS,
        }
        subprocess.run([runtime, "-I", "-S", "-c",
                        "import sys, inspect; sys.path.insert(0, sys.argv[1]); from math_native import add, Inspector; "
                        "assert inspect.isbuiltin(add) and add(2, 3) == 5; "
                        "a, b = Inspector.from_percent(80.0), Inspector(0.5); a.set_threshold(0.9); "
                        "assert Inspector.valid_score(0.8) and not a.is_defect(0.8) and b.is_defect(0.8); "
                        + checks.get(library_set, ""),
                        str(target), str(SAMPLES / "category_amounts.csv")], check=True)

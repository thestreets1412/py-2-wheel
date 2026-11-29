"""Exercise the real Cargo/Maturin pipeline and an isolated offline install."""
import os
from pathlib import Path
import subprocess
import venv
import zipfile

from py2wheel.compiler import build_wheel

ROOT = Path(__file__).resolve().parents[2]


def test_offline_native_wheel(tmp_path, monkeypatch):
    shared_target = tmp_path / "shared-target"
    monkeypatch.setenv("CARGO_TARGET_DIR", str(shared_target))
    reference = ROOT / "tests/fixtures/kernels.py"
    source = tmp_path / "trusted.py"
    # The module docstring of the second source is omitted when joining modules.
    source.write_text(reference.read_text() + "\n" + (ROOT / "examples/inspection.py").read_text().split("\n", 1)[1])
    logs = []
    wheel = build_wheel(source, "native_test", tmp_path / "dist", report=logs.append)
    assert not shared_target.exists()
    assert [(event.stage, event.exit_code) for event in logs] == [("cargo check", 0), ("maturin build", 0)]
    with zipfile.ZipFile(wheel) as archive:
        assert "native_test/__init__.pyi" in archive.namelist()
        assert any(path.endswith((".pyd", ".so")) for path in archive.namelist())

    runtime = tmp_path / "runtime"
    venv.EnvBuilder(with_pip=True).create(runtime)
    python = runtime / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
    env = dict(os.environ, PATH=str(python.parent), PIP_CONFIG_FILE=os.devnull)
    for command in [
        ["-m", "pip", "--isolated", "install", "--no-index", "--find-links", str(wheel.parent), "native-test"],
        [str(Path(__file__).with_name("verify_installed.py")), str(reference)],
    ]:
        result = subprocess.run([str(python), "-I", *command], env=env, cwd=tmp_path, capture_output=True, text=True)
        assert result.returncode == 0, result.stdout + result.stderr

"""Exercise the real Cargo/Maturin pipeline and an isolated offline install."""
import os
from pathlib import Path
import subprocess
import sys
import zipfile

from py2wheel.compiler import build_wheel

ROOT = Path(__file__).resolve().parents[2]


def test_offline_native_wheel(tmp_path, monkeypatch):
    shared_target = tmp_path / "shared-target"
    monkeypatch.setenv("CARGO_TARGET_DIR", str(shared_target))
    reference = ROOT / "tests/fixtures/kernels.py"
    source = tmp_path / "trusted.py"
    # The module docstring of the second source is omitted when joining modules.
    source.write_text("\n".join([
        reference.read_text(),
        (ROOT / "examples/inspection.py").read_text().split("\n", 1)[1],
        (ROOT / "examples/inspector.py").read_text(),
    ]))
    logs = []
    wheel = build_wheel(source, "native_test", tmp_path / "dist", report=logs.append)
    assert not shared_target.exists()
    assert [(event.stage, event.exit_code) for event in logs] == [("cargo check", 0), ("maturin build", 0)]
    with zipfile.ZipFile(wheel) as archive:
        assert wheel.name.split("-")[-3:-1] == ["cp310", "abi3"]
        metadata = next(path for path in archive.namelist() if path.endswith(".dist-info/WHEEL"))
        assert b"Tag: cp310-abi3-" in archive.read(metadata)
        stub = archive.read("native_test/__init__.pyi").decode().replace("\r\n", "\n")
        assert "class Inspector:" in stub and "threshold: float" in stub
        assert '@classmethod\n    def from_percent(cls, percent: float) -> "Inspector"' in stub
        assert "@staticmethod\n    def valid_score(score: float) -> bool" in stub
        assert any(path.endswith((".pyd", ".so")) for path in archive.namelist())

    # Reuse the identical artifact across all requested target interpreters.
    others = os.getenv("PY2WHEEL_TEST_PYTHONS", "").split(os.pathsep)
    for index, interpreter in enumerate([sys.executable, *filter(None, others)]):
        verify_runtime(interpreter, tmp_path / f"runtime-{index}", wheel, reference)


def verify_runtime(interpreter, runtime, wheel, reference):
    subprocess.run([interpreter, "-I", "-m", "venv", str(runtime)], check=True)
    python = runtime / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
    env = dict(os.environ, PATH=str(python.parent), PIP_CONFIG_FILE=os.devnull)
    for command in [
        ["-m", "pip", "--isolated", "install", "--no-index", str(wheel)],
        [str(Path(__file__).with_name("verify_installed.py")), str(reference)],
    ]:
        result = subprocess.run([str(python), "-I", *command], env=env, cwd=runtime, capture_output=True, text=True)
        assert result.returncode == 0, f"{interpreter}\n{result.stdout}{result.stderr}"

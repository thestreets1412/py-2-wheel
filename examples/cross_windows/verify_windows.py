"""Install a cross-built wheel bundle offline and test it on Windows x64."""
import hashlib
from importlib import import_module
from importlib.machinery import ExtensionFileLoader
from pathlib import Path
import platform
import subprocess
import sys
import sysconfig
from tempfile import TemporaryDirectory
import venv


MODULES = ("add_smoke", "inspect_py", "inspect_rs")


def check_installed():
    assert sys.platform == "win32" and sysconfig.get_platform() == "win-amd64"
    assert not sysconfig.get_config_var("Py_GIL_DISABLED")
    for name in MODULES:
        ext = import_module(f"{name}.{name}")
        assert isinstance(ext.__loader__, ExtensionFileLoader)
        binary = Path(ext.__file__).resolve()
        assert binary.suffix == ".pyd"
        assert binary.is_relative_to(Path(sysconfig.get_path("platlib")).resolve())
    add_smoke, inspect_py, inspect_rs = map(import_module, MODULES)
    assert add_smoke.add(2, 3) == inspect_rs.add(2, 3) == 5
    assert inspect_py.count_defects([0.1, 0.85, 0.9], 0.8) == 2
    for cls in (inspect_py.Inspector, inspect_rs.Inspector):
        strict = cls.from_percent(80.0)
        relaxed = cls(0.5)
        assert type(strict) is cls and (strict.threshold, relaxed.threshold) == (0.8, 0.5)
        assert cls.valid_score(0.0) and cls.valid_score(1.0) and not cls.valid_score(1.1)
        assert not strict.is_defect(0.7) and relaxed.is_defect(0.7)
        assert strict.set_threshold(0.6) is None
        assert strict.is_defect(0.7) and relaxed.threshold == 0.5
        relaxed.threshold = 0.95
        assert strict.threshold == 0.6 and not relaxed.is_defect(0.7)
    print(f"PASS CPython {platform.python_version()} {sysconfig.get_platform()}")


def verify(bundle):
    expected = {name: digest for digest, name in (
        line.split() for line in (bundle / "SHA256SUMS").read_text().splitlines()
    )}
    wheels = [bundle / f"{name}-0.1.0-cp310-abi3-win_amd64.whl" for name in MODULES]
    for wheel in wheels:
        if hashlib.sha256(wheel.read_bytes()).hexdigest() != expected[wheel.name]:
            raise ValueError(f"SHA-256 mismatch for {wheel.name}")
    with TemporaryDirectory(prefix="rp2w-verify-") as temp:
        venv.EnvBuilder(with_pip=True).create(temp)
        python = str(Path(temp) / "Scripts/python.exe")
        subprocess.run([python, "-I", "-m", "pip", "--isolated", "install",
                        "--no-index", "--no-deps", "--disable-pip-version-check",
                        *map(str, wheels)], cwd=temp, check=True)
        subprocess.run([python, "-I", str(Path(__file__).resolve()), "--installed"], cwd=temp, check=True)


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("usage: python verify_windows.py WHEEL_DIRECTORY")
    if sys.argv[1] == "--installed":
        check_installed()
    else:
        verify(Path(sys.argv[1]).resolve())

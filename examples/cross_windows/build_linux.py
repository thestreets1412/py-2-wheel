"""Cross-build the project's Python and Rust samples inside a Linux x86_64 runner."""
from pathlib import Path
import argparse
import os
import platform
import shutil
import subprocess
from tempfile import TemporaryDirectory

from py2wheel.build.project import write_crate, write_project
from py2wheel.config import MATURIN_VERSION
from py2wheel.frontend.checker import analyze


EXAMPLES = Path(__file__).resolve().parents[1]
TARGET = "x86_64-pc-windows-msvc"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, required=True)
    out = parser.parse_args().out.resolve()
    if platform.system() != "Linux":
        parser.error("run this experiment on Linux")
    out.mkdir(parents=True, exist_ok=True)
    maturin = subprocess.check_output(["maturin", "--version"], text=True).strip()
    if maturin != f"maturin {MATURIN_VERSION}":
        parser.error(f"expected maturin {MATURIN_VERSION}, found {maturin}")
    print(platform.platform(), maturin, flush=True)
    subprocess.run(["rustc", "-vV"], check=True)
    add = (EXAMPLES / "rust2wheel/add.rs").read_text()
    inspector = (EXAMPLES / "rust2wheel/inspector.rs").read_text()
    python = "\n".join((EXAMPLES / name).read_text() for name in ("inspection.py", "inspector.py"))
    with TemporaryDirectory() as tmp:
        wheels = Path(tmp) / "wheels"
        wheels.mkdir()
        for name, source in (("add_smoke", add), ("inspect_rs", add + "\n" + inspector), ("inspect_py", python)):
            crate = Path(tmp) / name
            crate.mkdir()
            if name == "inspect_py":
                write_project(crate, analyze(source), name)
            else:
                code = f'#[pyo3::pymodule(name = "{name}")]\nmod extension {{\nuse pyo3::prelude::*;\n'
                write_crate(crate, name, code + source + "\n}\n")
            command = ["maturin", "build", "--release", "--locked", "--target", TARGET, "--out", str(wheels)]
            print(name, *command, flush=True)
            subprocess.run(command, cwd=crate, env=dict(os.environ, CARGO_TARGET_DIR=tmp + "/target"), check=True)
            wheel = wheels / f"{name}-0.1.0-cp310-abi3-win_amd64.whl"
            if not wheel.is_file():
                raise RuntimeError(f"expected {wheel.name}")
        for wheel in wheels.glob("*.whl"):
            shutil.copyfile(wheel, out / wheel.name)


if __name__ == "__main__":
    main()

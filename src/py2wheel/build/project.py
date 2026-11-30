from pathlib import Path

from ..backend.rust import generate
from ..config import MATURIN_VERSION, PYO3_VERSION, WHEEL_PYTHON_MIN, module_name
from ..ir.nodes import Module


def manifest(name: str) -> str:
    module_name(name)
    return f"""[package]
name = "py2wheel-generated"
version = "0.1.0"
edition = "2021"
publish = false

[lib]
name = "{name}"
crate-type = ["cdylib"]

[dependencies]
pyo3 = {{ version = "={PYO3_VERSION}", features = ["extension-module", "abi3-py{WHEEL_PYTHON_MIN.replace(".", "")}"] }}

[workspace]
"""


def write_project(root: Path, module: Module, name: str) -> None:
    """Populate a private staging directory."""
    code = generate(module, name)
    (root / "src").mkdir()
    (root / "src/lib.rs").write_text(code, encoding="utf8")
    (root / "Cargo.toml").write_text(manifest(name), encoding="utf8")
    (root / "Cargo.lock").write_bytes(Path(__file__).with_name("Cargo.lock").read_bytes())
    (root / "pyproject.toml").write_text(f"""[build-system]
requires = ["maturin=={MATURIN_VERSION}"]
build-backend = "maturin"

[project]
name = "{name}"
version = "0.1.0"
requires-python = ">={WHEEL_PYTHON_MIN}"

[tool.maturin]
bindings = "pyo3"
""", encoding="utf8")
    lines = []
    for fn in module.functions:
        sig = fn.signature
        args = ", ".join(f"{key}: {typ.value}" for key, typ in sig.params)
        lines.append(f"def {sig.name}({args}) -> {sig.result.value}: ...")
    (root / f"{name}.pyi").write_text("\n".join(lines) + "\n", encoding="utf8")

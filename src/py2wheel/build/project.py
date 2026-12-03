from pathlib import Path

from ..backend.rust import generate
from ..config import MATURIN_VERSION, PYO3_VERSION, WHEEL_PYTHON_MIN, module_name
from ..ir.nodes import Module, Signature
from ..ir.types import Type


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


def write_crate(root: Path, name: str, code: str) -> None:
    cargo_manifest = manifest(name)
    (root / "src").mkdir()
    (root / "src/lib.rs").write_text(code, encoding="utf8", newline="\n")
    (root / "Cargo.toml").write_text(cargo_manifest, encoding="utf8")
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


def write_project(root: Path, module: Module, name: str) -> None:
    """Populate a private staging directory for the typed Python frontend."""
    write_crate(root, name, generate(module, name))
    def stub(sig: Signature, receiver: str = "", owner: str = "") -> str:
        defaults = sig.default_values
        params = []
        for n, t in sig.params:
            param = f"{n}: {t.value}"
            if n in defaults:
                value = defaults[n].value
                default = repr(value)
                if isinstance(value, float) and value in (float("inf"), float("-inf")):
                    default = "..."
                param += f" = {default}"
            params.append(param)
        if receiver:
            params.insert(0, receiver)
        result = f'"{owner}"' if sig.result == Type.SELF else sig.result.value
        return f"def {sig.name}({', '.join(params)}) -> {result}: ..."

    lines = []
    for fn in module.functions:
        lines.append(stub(fn.signature))
    for cls in module.classes:
        lines.append(f"class {cls.name}:")
        lines.extend(f"    {n}: {t.value}" for n, t in cls.fields)
        lines.append("    " + stub(cls.constructor.signature, "self"))
        for method in cls.methods:
            if method.kind in ("class", "static"):
                lines.append(f"    @{method.kind}method")
            receiver = {"class": "cls", "static": "", "instance": "self"}[method.kind]
            lines.append("    " + stub(method.function.signature, receiver, cls.name))
    (root / f"{name}.pyi").write_text("\n".join(lines) + "\n", encoding="utf8")

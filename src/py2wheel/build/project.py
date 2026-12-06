import json
from pathlib import Path

from packaging.version import Version

from ..backend.rust import generate
from ..config import MATURIN_VERSION, WHEEL_PYTHON_MIN, module_name
from ..ir.nodes import Module, Signature
from ..ir.types import Type
from .library_sets import CORE_LIBRARY_SET, check_runtime_name, library_set


def wheel_version(value: str) -> str:
    if not isinstance(value, str) or not 1 <= len(value) <= 64:
        raise ValueError("Invalid wheel version")
    normalized = str(Version(value))
    if len(normalized) > 64:
        raise ValueError("Invalid wheel version")
    return normalized


def manifest(name: str, library_set_id: str = CORE_LIBRARY_SET) -> str:
    module_name(name)
    check_runtime_name(name, library_set_id)
    dependencies = "\n".join(library_set(library_set_id).cargo_dependencies)
    return f"""[package]
name = "py2wheel-generated"
version = "0.1.0"
edition = "2021"
publish = false

[lib]
name = "{name}"
crate-type = ["cdylib"]

[dependencies]
{dependencies}

[workspace]
"""


def write_crate(root: Path, name: str, code: str, library_set_id: str = CORE_LIBRARY_SET, *, version: str = "0.1.0") -> None:
    version = wheel_version(version)
    selected = library_set(library_set_id)
    cargo_manifest = manifest(name, library_set_id)
    (root / "src").mkdir()
    (root / "src/lib.rs").write_text(code, encoding="utf8", newline="\n")
    (root / "Cargo.toml").write_text(cargo_manifest, encoding="utf8")
    (root / "Cargo.lock").write_bytes(Path(__file__).with_name(selected.lockfile).read_bytes())
    python_dependencies = ""
    if selected.python_dependencies:
        python_dependencies = f"dependencies = {json.dumps(selected.python_dependencies)}\n"
    (root / "pyproject.toml").write_text(f"""[build-system]
requires = ["maturin=={MATURIN_VERSION}"]
build-backend = "maturin"

[project]
name = "{name}"
version = "{version}"
requires-python = ">={WHEEL_PYTHON_MIN}"
{python_dependencies}
[tool.maturin]
bindings = "pyo3"
""", encoding="utf8")


def write_project(root: Path, module: Module, name: str, *, version: str = "0.1.0") -> None:
    """Populate a private staging directory for the typed Python frontend."""
    write_crate(root, name, generate(module, name), version=version)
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

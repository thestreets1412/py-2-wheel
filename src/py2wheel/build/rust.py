"""Build trusted, single-file PyO3 functions with the project's locked dependencies."""
import json
import os
import re
from collections.abc import Callable
from pathlib import Path
from tempfile import TemporaryDirectory

from ..config import module_name
from ..diagnostics import CompileError
from .library_sets import CORE_LIBRARY_SET
from .project import write_crate
from .wheel import BuildError, BuildLog, cross_python_library, package_wheel, run


def source_diagnostic(log: BuildLog, source: str, prefix: str) -> CompileError | None:
    # rustc reports byte offsets into the generated file. The editor uses one-based
    # Unicode character coordinates in the submitted source, including literal tabs.
    start = len(prefix.encode("utf8"))
    encoded = source.encode("utf8")
    for record in log.stdout.splitlines():
        try:
            event = json.loads(record)
        except json.JSONDecodeError:
            # Cargo can forward plain text from the toolchain alongside its messages.
            continue
        if not isinstance(event, dict):
            continue
        if event.get("reason") != "compiler-message":
            continue
        message = event["message"]
        if message["level"] != "error":
            continue
        for span in message["spans"]:
            if not span["is_primary"] or span["file_name"].replace("\\", "/") != "src/lib.rs":
                continue
            offset = span["byte_start"] - start
            if offset < 0:
                continue
            # Unclosed delimiters may point at the generated closing brace after EOF.
            before = encoded[:offset].decode("utf8")
            line = before.count("\n") + 1
            column = len(before.rsplit("\n", 1)[-1]) + 1
            detail = message["message"]
            if span.get("label") and span["label"] != detail:
                detail += ": " + span["label"]
            return CompileError("source.rs", line, column, detail)
    return None


def cross_diagnostic(log: BuildLog, source: str, prefix: str) -> CompileError | None:
    # Maturin renders Cargo's diagnostic text. Ignore errors outside submitted code.
    for match in re.finditer(r"^error(?:\[\w+\])?: (.+)\n\s*--> (?:/crate/)?src/lib\.rs:(\d+):(\d+)",
                             log.stderr + "\n" + log.stdout, re.MULTILINE):
        message, line, column = match.groups()
        line = int(line) - prefix.count("\n")
        if 1 <= line <= source.count("\n") + 1:
            return CompileError("source.rs", line, int(column), message)
    return None


def build_rust(source: str, name: str, output: Path, report: Callable[[BuildLog], None] | None = None,
               *, library_set_id: str = CORE_LIBRARY_SET, version: str = "0.1.0") -> Path:
    module_name(name)
    source = source.replace("\r\n", "\n").replace("\r", "\n")
    prefix = f'#[pyo3::pymodule(name = "{name}")]\nmod extension {{\nuse pyo3::prelude::*;\n'
    with TemporaryDirectory(prefix="rust2wheel-") as temp:
        root = Path(temp)
        write_crate(root, name, prefix + source + "\n}\n", library_set_id, version=version)
        if cross_python_library() is not None or os.getenv("PY2WHEEL_SANDBOX_IMAGE"):
            try:
                return package_wheel(root, name, output, report)
            except BuildError as exc:
                diagnostic = cross_diagnostic(exc.log, source, prefix)
                if diagnostic:
                    raise diagnostic from exc
                raise
        try:
            run("cargo build", ["cargo", "build", "--release", "--locked", "--message-format=json"], root, report)
        except BuildError as exc:
            diagnostic = source_diagnostic(exc.log, source, prefix)
            if diagnostic:
                raise diagnostic from exc
            raise
        return package_wheel(root, name, output, report)

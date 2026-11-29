"""Public compiler API. All operations except benchmarking are static."""
import tokenize
from collections.abc import Callable
from pathlib import Path
from tempfile import TemporaryDirectory

from .build.project import write_project
from .build.wheel import BuildLog, build
from .config import module_name
from .frontend.checker import analyze
from .ir.nodes import Module


def read_source(path: Path | str) -> tuple[Path, str]:
    source = Path(path).resolve(strict=True)
    if not source.is_file() or source.suffix.lower() != ".py":
        raise ValueError("expected a Python source file (.py)")
    with tokenize.open(source) as stream:
        return source, stream.read()


def check(path: Path | str) -> Module:
    source, text = read_source(path)
    return analyze(text, str(source))


def transpile(path: Path | str, module: str, output: Path | str) -> Path:
    name = module_name(module)
    ir = check(path)
    parent = Path(output).resolve()
    parent.mkdir(parents=True, exist_ok=True)
    dest = parent / name
    if dest.exists() or dest.is_symlink():
        raise FileExistsError(f"project already exists: {dest}")
    with TemporaryDirectory(prefix=".py2wheel-", dir=parent) as temp:
        project = Path(temp) / "crate"
        project.mkdir()
        write_project(project, ir, name)
        project.rename(dest)
    return dest


def build_wheel(path: Path | str, module: str, output: Path | str,
                report: Callable[[BuildLog], None] | None = None) -> Path:
    name = module_name(module)
    return build(check(path), name, Path(output), report)

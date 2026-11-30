import os
import shutil
import subprocess
import sys
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path
from tempfile import TemporaryDirectory

from ..config import WHEEL_PYTHON_MIN, module_name
from ..ir.nodes import Module
from .project import write_project


@dataclass(frozen=True)
class BuildLog:
    stage: str
    command: tuple[str, ...]
    exit_code: int
    stdout: str
    stderr: str


class BuildError(RuntimeError):
    def __init__(self, log: BuildLog):
        self.log = log
        super().__init__(f"{log.stage} exited {log.exit_code}\n{log.stderr or log.stdout}")


def run(stage: str, command: list[str], cwd: Path, report: Callable[[BuildLog], None] | None) -> None:
    # Maturin stages the extension under target/maturin after Cargo releases its lock.
    env = dict(os.environ, PYO3_PYTHON=sys.executable, CARGO_TARGET_DIR=str(cwd / "target"))
    try:
        process = subprocess.run(command, cwd=cwd, env=env, capture_output=True, text=True,
                                 encoding="utf8", errors="replace", check=False)
        event = BuildLog(stage, tuple(command), process.returncode, process.stdout, process.stderr)
    except OSError as exc:
        event = BuildLog(stage, tuple(command), 127, "", str(exc))
    if report:
        report(event)
    if event.exit_code:
        raise BuildError(event)


def build(module: Module, name: str, output: Path, report: Callable[[BuildLog], None] | None = None) -> Path:
    module_name(name)
    output = output.resolve()
    output.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(prefix="py2wheel-") as temp:
        root = Path(temp)
        write_project(root, module, name)
        run("cargo check", ["cargo", "check", "--locked"], root, report)
        run("maturin build", [sys.executable, "-I", "-m", "maturin", "build", "--locked", "--release",
                              "--interpreter", sys.executable, "--out", "wheels"], root, report)
        wheels = list((root / "wheels").glob("*.whl"))
        if len(wheels) != 1:
            raise RuntimeError(f"expected one wheel from Maturin, found {len(wheels)}")
        expected_tag = "cp" + WHEEL_PYTHON_MIN.replace(".", "") + "-abi3"
        _, python_tag, abi_tag, _ = wheels[0].stem.rsplit("-", 3)
        if f"{python_tag}-{abi_tag}" != expected_tag:
            raise RuntimeError(
                f"expected a {expected_tag} wheel, got {wheels[0].name}. "
                "Use a standard GIL-enabled CPython build host."
            )
        dest = output / wheels[0].name
        # Stage on the destination volume so the final rename is atomic.
        with TemporaryDirectory(prefix=".py2wheel-", dir=output) as staging:
            artifact = Path(staging) / dest.name
            shutil.copyfile(wheels[0], artifact)
            os.replace(artifact, dest)
    return dest

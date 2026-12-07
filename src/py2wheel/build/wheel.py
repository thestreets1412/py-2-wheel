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
from .sandbox import WorkerUnavailable, build_in_sandbox

WINDOWS_TARGET = "x86_64-pc-windows-msvc"
WINDOWS_PLATFORM = "win_amd64"
CROSS_IMAGE = "rustpy2wheel-cross:local"


def cross_python_library() -> Path | None:
    directory = os.getenv("PY2WHEEL_DOCKER_PYTHON_LIBS") or os.getenv("PY2WHEEL_LINUX_PYTHON_LIBS")
    return Path(directory).resolve() if directory else None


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
    if os.getenv("PY2WHEEL_LINUX_PYTHON_LIBS"):
        env.pop("PYO3_PYTHON", None)
        env.update(PYO3_CROSS_LIB_DIR=os.environ["PY2WHEEL_LINUX_PYTHON_LIBS"],
                   PYO3_CROSS_PYTHON_VERSION=WHEEL_PYTHON_MIN)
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


def build(module: Module, name: str, output: Path, report: Callable[[BuildLog], None] | None = None, *, version: str = "0.1.0") -> Path:
    module_name(name)
    with TemporaryDirectory(prefix="py2wheel-") as temp:
        root = Path(temp)
        write_project(root, module, name, version=version)
        if cross_python_library() is None and not os.getenv("PY2WHEEL_SANDBOX_IMAGE"):
            run("cargo check", ["cargo", "check", "--locked"], root, report)
        return package_wheel(root, name, output, report)


def cross_command(root: Path, libraries: Path) -> list[str]:
    if not (libraries / "python3.lib").is_file():
        raise ValueError(f"Windows Python import library missing: {libraries / 'python3.lib'}")
    return [
        "docker", "run", "--rm", "--platform", "linux/amd64", "--entrypoint", "maturin",
        "--mount", f"type=bind,source={root},target=/crate",
        "--mount", f"type=bind,source={libraries},target=/python-libs,readonly",
        "--mount", "type=volume,source=rp2w-xwin-cache,target=/root/.cache/cargo-xwin",
        "--mount", "type=volume,source=rp2w-cross-registry,target=/root/.cargo/registry",
        "--workdir", "/crate", "--env", "PYO3_CROSS_LIB_DIR=/python-libs",
        "--env", f"PYO3_CROSS_PYTHON_VERSION={WHEEL_PYTHON_MIN}", CROSS_IMAGE,
        "build", "--locked", "--release", "--target", WINDOWS_TARGET, "--out", "wheels",
    ]


def package_wheel(root: Path, name: str, output: Path, report: Callable[[BuildLog], None] | None) -> Path:
    """Package a prepared crate, validate its ABI, and publish the artifact atomically."""
    output = output.resolve()
    output.mkdir(parents=True, exist_ok=True)
    libraries = cross_python_library()
    if os.getenv("PY2WHEEL_SANDBOX_IMAGE"):
        try:
            build_in_sandbox(root)
        except WorkerUnavailable:
            raise
        except RuntimeError as exc:
            event = BuildLog("maturin build", ("docker", "run"), 1, "", str(exc))
            if report:
                report(event)
            raise BuildError(event) from exc
        command = None
    elif libraries is None:
        command = [sys.executable, "-I", "-m", "maturin", "build", "--locked", "--release",
                   "--interpreter", sys.executable, "--out", "wheels"]
    elif os.getenv("PY2WHEEL_DOCKER_PYTHON_LIBS"):
        command = cross_command(root, libraries)
    else:
        command = ["maturin", "build", "--locked", "--release", "--target", WINDOWS_TARGET, "--out", "wheels"]
    if command is not None:
        run("maturin build", command, root, report)
    wheels = list((root / "wheels").glob("*.whl"))
    if len(wheels) != 1:
        raise RuntimeError(f"expected one wheel from Maturin, found {len(wheels)}")
    expected_tag = "cp" + WHEEL_PYTHON_MIN.replace(".", "") + "-abi3"
    _, python_tag, abi_tag, platform_tag = wheels[0].stem.rsplit("-", 3)
    if f"{python_tag}-{abi_tag}" != expected_tag:
        raise RuntimeError(
            f"expected a {expected_tag} wheel, got {wheels[0].name}. "
            "Use a standard GIL-enabled CPython build host."
        )
    if libraries is not None and platform_tag != WINDOWS_PLATFORM:
        raise RuntimeError(f"expected a {WINDOWS_PLATFORM} wheel, got {wheels[0].name}")
    dest = output / wheels[0].name
    # Stage on the destination volume so the final rename is atomic.
    with TemporaryDirectory(prefix=".py2wheel-", dir=output) as staging:
        artifact = Path(staging) / dest.name
        shutil.copyfile(wheels[0], artifact)
        os.replace(artifact, dest)
    return dest

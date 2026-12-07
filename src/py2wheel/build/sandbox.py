"""Run a generated crate on a private Docker engine with no web files or credentials."""
import json
import os
import re
import subprocess
from pathlib import Path
from uuid import uuid4


class WorkerUnavailable(RuntimeError):
    """Docker could not start an isolated worker."""


_WORKER_STARTED = b"py2wheel: worker started\n"

# Only the server-generated manifest, lock, source and optional stub enter the worker.
_WORKER = """
import json, os, subprocess, sys
from pathlib import Path
sys.stderr.buffer.write(%r)
sys.stderr.buffer.flush()
os.chdir('/tmp')
crate = Path('/tmp/crate')
(crate / 'src').mkdir(parents=True)
for name, contents in json.load(sys.stdin).items():
    (crate / name).write_text(contents, encoding='utf8')
cache = Path('/tmp/cache/cargo-xwin')
cache.mkdir(parents=True)
for item in (Path('/seed/xwin/windows-msvc-sysroot'), Path('/seed/xwin/xwin')):
    (cache / item.name).symlink_to(item, target_is_directory=item.is_dir())
os.environ.update(XDG_CACHE_HOME='/tmp/cache', CARGO_HOME='/tmp/cargo', CARGO_NET_OFFLINE='true')
Path('/tmp/cargo').mkdir()
Path('/tmp/cargo/registry').symlink_to('/seed/registry', target_is_directory=True)
run = subprocess.run(['maturin','build','--offline','--locked','--release','--target',
                      'x86_64-pc-windows-msvc','--out','wheels'], cwd=crate, capture_output=True)
if run.returncode:
    sys.stderr.buffer.write((run.stderr or run.stdout)[-16384:])
    sys.exit(1)
wheel, = (crate / 'wheels').glob('*.whl')
if wheel.stat().st_size > 32 * 1024 * 1024:
    sys.exit('Wheel exceeds 32 MiB')
sys.stdout.buffer.write(wheel.name.encode('ascii') + b'\\n' + wheel.read_bytes())
""" % _WORKER_STARTED


def build_in_sandbox(root: Path) -> None:
    image = os.environ["PY2WHEEL_SANDBOX_IMAGE"]
    name = "py2wheel-" + uuid4().hex
    files = [root / f for f in ("Cargo.toml", "Cargo.lock", "pyproject.toml", "src/lib.rs")]
    files.extend(root.glob("*.pyi"))
    payload = {p.relative_to(root).as_posix(): p.read_text(encoding="utf8") for p in files}
    command = [
        "docker", "run", "--rm", "-i", "--pull=never", "--platform=linux/amd64", "--name", name,
        "--network=none", "--read-only", "--cap-drop=ALL", "--security-opt=no-new-privileges",
        "--pids-limit=128", "--memory=2g", "--memory-swap=2g", "--cpus=2", "--log-driver=none",
        "--tmpfs", "/tmp:rw,exec,nosuid,nodev,size=1g", "--ulimit", "nofile=1024:1024",
        "--mount", "type=volume,source=rp2w-xwin-cache,target=/seed/xwin,readonly",
        "--mount", "type=volume,source=rp2w-cross-registry,target=/seed/registry,readonly",
        "--env", "PYO3_CROSS_LIB_DIR=/opt/python-libs", "--env", "PYO3_CROSS_PYTHON_VERSION=3.10",
        "--entrypoint", "timeout", image, "--kill-after=5", "470", "python", "-I", "-c", _WORKER,
    ]
    try:
        done = subprocess.run(command, input=json.dumps(payload).encode(), capture_output=True, timeout=480)
    except OSError as exc:
        raise WorkerUnavailable("Could not start Docker for the build worker") from exc
    except subprocess.TimeoutExpired:
        subprocess.run(["docker", "rm", "-f", name], capture_output=True, timeout=20)
        raise RuntimeError("Build exceeded the 8-minute limit") from None
    if done.returncode:
        # A Docker connection failure can have the same exit code as a compiler failure.
        docker_error, started, worker_error = done.stderr.partition(_WORKER_STARTED)
        if not started:
            raise WorkerUnavailable(docker_error[-16384:].decode("utf8", "replace")
                                    or "Docker could not start the build worker")
        raise RuntimeError(worker_error[-16384:].decode("utf8", "replace") or "Isolated build failed")
    filename, separator, data = done.stdout.partition(b"\n")
    filename = filename.decode("ascii")
    if not separator or not re.fullmatch(r"[a-z0-9_]+-[A-Za-z0-9.!+]+-cp310-abi3-win_amd64\.whl", filename):
        raise RuntimeError("Unexpected worker output")
    directory = root / "wheels"
    directory.mkdir()
    (directory / filename).write_bytes(data)

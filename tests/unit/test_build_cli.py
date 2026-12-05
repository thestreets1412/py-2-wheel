import sys

import pytest

from py2wheel.build import wheel
from py2wheel.build.wheel import BuildError, run
from py2wheel.cli import main
from py2wheel.build.project import write_crate


def test_numpy_extension_cannot_replace_its_runtime_dependency(tmp_path):
    with pytest.raises(ValueError, match="numpy"):
        write_crate(tmp_path, "numpy", "", "numpy-v1")
    assert not list(tmp_path.iterdir())


def test_explicit_null_is_not_an_argument_array(capsys):
    with pytest.raises(SystemExit) as exc:
        main(["benchmark", "example.py", "--native", "example_native", "--args", "null"])
    assert exc.value.code == 2
    assert "JSON array" in capsys.readouterr().err


def test_commands(tmp_path, capsys):
    assert main(["init", "--output", str(tmp_path)]) == 0
    src = tmp_path / "inspection.py"
    assert main(["check", str(src)]) == 0
    assert main(["transpile", str(src), "--output", str(tmp_path)]) == 0
    crate = tmp_path / "inspection_native"
    for artifact in ("src/lib.rs", "Cargo.toml", "Cargo.lock", "pyproject.toml", "inspection_native.pyi"):
        assert (crate / artifact).is_file()
    assert main(["init", "--output", str(tmp_path)]) == 1
    assert main(["transpile", str(src), "--output", str(tmp_path)]) == 1
    assert main(["benchmark", str(src), "--native", "anything"]) == 1
    assert "--trust-source" in capsys.readouterr().err


def test_input_is_static(tmp_path):
    path = tmp_path / "bad.py"
    marker = tmp_path / "executed"
    path.write_text(f"open({str(marker)!r}, 'w').close()")
    assert main(["build", str(path), "--output", str(tmp_path / "out")]) == 1
    assert not marker.exists()
    assert not (tmp_path / "out").exists()


def test_tool_failure_preserves_streams(tmp_path):
    logs = []
    with pytest.raises(BuildError) as exc:
        run("example", [sys.executable, "-c", "import sys; print('out'); sys.exit('err')"], tmp_path, logs.append)
    assert logs == [exc.value.log]
    assert logs[0].exit_code == 1
    assert logs[0].stdout.strip() == "out"
    assert logs[0].stderr.strip() == "err"


@pytest.mark.parametrize("platform", ["win_amd64", "manylinux_2_17_x86_64"])
def test_docker_build_requires_windows_wheel(tmp_path, monkeypatch, platform):
    libraries = tmp_path / "libs"
    libraries.mkdir()
    (libraries / "python3.lib").touch()
    monkeypatch.setenv("PY2WHEEL_DOCKER_PYTHON_LIBS", str(libraries))
    filename = f"sample-0.1.0-cp310-abi3-{platform}.whl"

    def fake_run(stage, command, cwd, report):
        assert stage == "maturin build"
        assert command[:2] == ["docker", "run"]
        assert command[command.index("--target") + 1] == "x86_64-pc-windows-msvc"
        assert "--interpreter" not in command
        (cwd / "wheels").mkdir()
        (cwd / "wheels" / filename).touch()

    monkeypatch.setattr(wheel, "run", fake_run)
    out = tmp_path / "out"
    if platform == "win_amd64":
        assert wheel.package_wheel(tmp_path, "sample", out, None).name == filename
    else:
        with pytest.raises(RuntimeError, match="expected a win_amd64 wheel"):
            wheel.package_wheel(tmp_path, "sample", out, None)
        assert not (out / filename).exists()

import sys

import pytest

from py2wheel.build.wheel import BuildError, run
from py2wheel.cli import main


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

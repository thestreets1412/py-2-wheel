import math
import operator
import os
import py_compile
import sys
from types import SimpleNamespace

import pytest

from py2wheel.benchmark import benchmark, equivalent


def test_benchmark_uses_current_source(tmp_path, monkeypatch):
    source = tmp_path / "example.py"
    old = "def magnitude(x: int) -> int:\n    return abs(x) + 1\n"
    source.write_text(old)
    stamp = source.stat()
    py_compile.compile(str(source), invalidation_mode=py_compile.PycInvalidationMode.TIMESTAMP)
    source.write_text(old.replace("+ 1", "+ 0"))
    os.utime(source, ns=(stamp.st_atime_ns, stamp.st_mtime_ns))
    monkeypatch.setitem(sys.modules, "example_native", SimpleNamespace(magnitude=abs))
    rows = benchmark(source, "example_native", trust_source=True, number=1, repeats=1)
    assert rows[0]["list_size"] is None


def test_float_comparison():
    assert equivalent([math.nan, -0.0], [math.nan, -0.0])
    assert not equivalent(-0.0, 0.0)
    assert not equivalent(True, 1)


def test_benchmark_keeps_mutable_arguments_separate(tmp_path, monkeypatch):
    source = tmp_path / "example.py"
    source.write_text("""def pop_value(row: dict[str, int], key: str) -> int:
    value = row[key]
    row[key] = 0
    return value
""")
    # getitem returns the current value but omits the overwrite.
    monkeypatch.setitem(sys.modules, "example_native",
                        SimpleNamespace(pop_value=operator.getitem))
    with pytest.raises(ValueError, match="reference and native results differ"):
        benchmark(source, "example_native", trust_source=True, arguments=[{"x": 2}, "x"])


def test_probe_excludes_work(tmp_path):
    source = tmp_path / "example.py"
    source.write_text("""def f(x: int) -> int:
    return x * 2
def probe(x: int) -> None:
    x += 1
    return None
""")
    with pytest.raises(ValueError, match="probe body"):
        benchmark(source, "example_native", trust_source=True, probe="probe")

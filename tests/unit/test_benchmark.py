import math

import pytest

from py2wheel.benchmark import benchmark, equivalent


def test_float_comparison():
    assert equivalent([math.nan, -0.0], [math.nan, -0.0])
    assert not equivalent(-0.0, 0.0)
    assert not equivalent(True, 1)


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

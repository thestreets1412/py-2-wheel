import pytest
from py2wheel.frontend.checker import analyze
from py2wheel.backend.rust import generate


def test_emit():
    module = analyze("def twice(x: int) -> int:\n return x * 2")
    code = generate(module, "parts")
    assert "checked_mul" in code
    assert "rt::input_int(r#x)?" in code
    assert '#[pyfunction(name = "twice")]' in code
    assert "wrap_pyfunction!(wrap_twice, m)" in code
    assert code == generate(module, "parts")


@pytest.mark.parametrize("name", ["../file", "a-b", "aux", "class", "a\nb", 'a"', "parts_"])
def test_names(name):
    with pytest.raises(ValueError):
        generate(analyze("def f() -> None:\n return"), name)

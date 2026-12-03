import pytest
from py2wheel.diagnostics import CompileError
from py2wheel.compiler import analyze
from py2wheel.frontend.parser import Parser
from py2wheel.ir.types import Type


def test_signature():
    table = Parser("part.py").parse('"""Example"""\ndef inspect(x: list[bool]) -> None:\n    return')
    assert table["inspect"][0].params == (("x", Type.BOOLS),)


@pytest.mark.parametrize("source,line", [
    ("import os", 1), ("def f(x):\n return x", 1),
    ("def f(x: complex) -> int:\n return 1", 1),
    ("def f() -> int:\n return 1\ndef f() -> int:\n return 2", 3),
    ("def broken(.", 1), ("def f(x: int=True) -> int:\n return x", 1),
    ("def ｉｆ() -> int:\n return 1", 1),
])
def test_reject(source, line):
    with pytest.raises(CompileError) as error:
        Parser("part.py").parse(source)
    assert error.value.line == line


def test_diagnostic_column_counts_characters_after_unicode():
    line = '    return "ไทย🐍" + missing'
    with pytest.raises(CompileError) as error:
        analyze("def f() -> str:\r\n" + line)
    assert (error.value.line, error.value.column) == (2, line.index("missing") + 1)

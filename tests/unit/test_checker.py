import pytest

from py2wheel.diagnostics import CompileError
from py2wheel.frontend.checker import analyze
from py2wheel.ir.nodes import If
from py2wheel.ir.types import Type


def test_flow_and_forward_call():
    module = analyze("""def f(b: bool) -> int:
    if b:
        return 0
    else:
        v = g(-9223372036854775808)
    return v
def g(x: int) -> int:
    return x
""")
    f = module.functions[0]
    assert isinstance(f.body[0], If)
    assert f.locals == (("b", Type.BOOL), ("v", Type.INT))
    assert f.body[0].no[0].value.args[0].value == -(2**63)


@pytest.mark.parametrize("body,diagnostic", [
    ("if b:\n  x = 2\n return x", "may be unassigned"),
    ("for x in range(2):\n  y = x\n return y", "may be unassigned"),
    ("if b:\n  return 1", "without returning"),
    ("x = 1\n x = False\n return x", "expected int"),
    ("return f(b)", "recursive calls"),
    ("return 9223372036854775808", "outside i64"),
    ("a: list[int] = []\n a[0] = 1\n return 1", "local name"),
    ("return abs(b)", "unsupported call"),
    ("break", "unsupported statement"),
    ("return b and True", "expected int"),
    ("return 1\n return 2", "unreachable"),
])
def test_reject(body, diagnostic):
    with pytest.raises(CompileError, match=diagnostic):
        analyze("def f(b: bool) -> int:\n " + body)


def test_local_and_module_names_take_precedence_over_builtins():
    module = analyze("""\
def range(n: int) -> list[int]:
    return [n]

def run() -> int:
    result = 0
    for value in range(3):
        result += value
    range_value = result
    return range_value

def local(run: int) -> int:
    return run
""")
    loop = module.functions[1].body[1]
    assert (loop.expression.kind, loop.expression.value) == ("call", "range")


@pytest.mark.parametrize("body,message", [
    ("x = len(xs)\n len = 1\n return x", "local 'len' may be unassigned"),
    ("len = 1\n return len(xs)", "calling local variable 'len'"),
    ("for n in range(3):\n  return n\n range = 1\n return 0", "local 'range' may be unassigned"),
    ("for i, n in enumerate(xs):\n  return n\n enumerate = 1\n return 0", "local 'enumerate' may be unassigned"),
    ("return missing(xs)", "unknown function 'missing'"),
    ("print(xs, end='')\n return 0", "keyword arguments are unsupported"),
    ("xs.append('x')\n return 0", "expected int, got str"),
])
def test_call_diagnostic_uses_python_scope(body, message):
    with pytest.raises(CompileError) as error:
        analyze("def run(xs: list[int]) -> int:\n " + body)
    assert message in str(error.value)


@pytest.mark.parametrize("body,message", [
    ('return row.get("x")', "explicit int default"),
    ('return row.get("x", "0")', "expected int, got str"),
    ('return row[1]', "expected str, got int"),
    ('row["x"] = True\n return 0', "expected int, got bool"),
    ('return len({"x": True})', "expected int, got bool"),
    ('return len(" x ".strip(" "))', "str.strip() currently takes no arguments"),
    ('a, b = (1,)\n return 0', "one local name per fixed tuple element"),
    ('return (1, "x")[2]', "in-range integer literal"),
])
def test_collection_diagnostics(body, message):
    with pytest.raises(CompileError) as error:
        analyze("def run(row: dict[str, int]) -> int:\n " + body)
    assert message in str(error.value)


def test_negative_tuple_index_retains_element_type():
    module = analyze('def run() -> str:\n    return (1, "x")[-1]')
    assert module.functions[0].body[0].value.type == Type.STR


@pytest.mark.parametrize("source,message", [
    ("def f(x: int) -> int:\n return x\n\ndef g() -> int:\n return f()", "missing argument 'x'"),
    ("def f(x: int) -> int:\n return x\n\ndef g() -> int:\n return f(1, x=2)", "multiple values"),
    ("def f(x: int) -> int:\n return x\n\ndef g() -> int:\n return f(other=1)", "unexpected keyword"),
    ("from math import factorial\n\ndef g() -> int:\n return 1", "allowlisted imports"),
    ("import math\n\ndef g(math: int) -> float:\n return math.sqrt(4)", "unsupported for this receiver"),
    ("def g() -> int:\n try:\n  return 1\n finally:\n  pass", "without else or finally"),
    ("def g() -> int:\n return n\n x = [n for n in [1]]", "'n' is undefined"),
])
def test_phase4_diagnostics(source, message):
    with pytest.raises(CompileError) as error:
        analyze(source)
    assert message in str(error.value)

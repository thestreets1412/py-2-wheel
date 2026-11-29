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

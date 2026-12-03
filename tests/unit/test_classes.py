import pytest

from py2wheel.diagnostics import CompileError
from py2wheel.frontend.checker import analyze
from py2wheel.ir.types import Type


def test_class_with_forward_calls_and_definite_fields():
    module = analyze("""class Counter:
    def __init__(self, active: bool) -> None:
        if active:
            self.value: int = 1
        else:
            self.value = 0

    def advance(self) -> int:
        self.add(twice(self.value))
        return self.value

    def add(self, step: int) -> None:
        self.value += step

def twice(value: int) -> int:
    return value * 2
""")
    assert module.classes[0].fields == (("value", Type.INT),)
    assert [method.function.signature.name for method in module.classes[0].methods] == ["advance", "add"]


@pytest.mark.parametrize("source,line,reason", [
    ("class C(Base):\n pass", 1, "inheritance"),
    ("@dataclass\nclass C:\n pass", 2, "decorators"),
    ("class C:\n @property\n def x(self) -> int:\n  return 1", 2, "decorators"),
    ("class C:\n def read(x) -> int:\n  return 0", 2, "self"),
    ("class C:\n @classmethod\n def make(self) -> int:\n  return 0", 3, "cls"),
    ("class C:\n def __init__(self, flag: bool) -> None:\n  if flag:\n   self.x = 1",
     2, "may be uninitialized"),
    ("class C:\n def __init__(self, flag: bool) -> None:\n  if flag:\n   return\n  self.x = 1",
     4, "may be uninitialized"),
    ("class C:\n def __init__(self) -> None:\n  self.x = self.x", 3, "undefined"),
    ("class C:\n def __init__(self) -> None:\n  self.x = 0\n def edit(self) -> None:\n  self.x = True",
     5, "expected int"),
    ("class C:\n def edit(self) -> None:\n  self.x = 0", 3, "initialized in __init__"),
    ("class C:\n def __init__(self) -> None:\n  self.run = 1\n def run(self) -> None:\n  pass",
     3, "conflicts"),
    ("class C:\n def __init__(self) -> None:\n  self.x = [1]", 3, "instance fields"),
    ('class C:\n @classmethod\n def make(cls) -> "C":\n  return cls(1)', 4, "positional arguments"),
    ('class C:\n @classmethod\n def make(cls) -> "C":\n  return 1', 4, "return cls"),
    ("class C:\n def again(self) -> int:\n  return self.again()", 2, "recursive"),
])
def test_class_diagnostics(source, line, reason):
    with pytest.raises(CompileError, match=reason) as error:
        analyze(source, "model.py")
    assert (error.value.path, error.value.line) == ("model.py", line)


def test_decorator_resolves_module_names_at_class_definition():
    cls = """\
class Model:
    @staticmethod
    def read() -> int:
        return 1
"""
    function = "def staticmethod(x: int) -> int:\n    return x\n"
    assert analyze(cls + function).classes[0].methods[0].kind == "static"
    with pytest.raises(CompileError, match="must refer to the built-in decorator"):
        analyze(function + cls)

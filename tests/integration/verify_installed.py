"""Invoked with isolated CPython after offline installation by test_wheel."""
import importlib.machinery
import importlib.util
import inspect
import math
from pathlib import Path
import random
import shutil
import struct
import sys

import native_test as native


def trusted_fixture(path):
    spec = importlib.util.spec_from_file_location(path.stem, path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def outcome(fn, args):
    try:
        value = fn(*args)
    except Exception as exc:
        return type(exc), None
    if isinstance(value, float):
        return float, "nan" if math.isnan(value) else struct.pack(">d", value)
    return type(value), value


def compare(name, *args):
    actual = outcome(getattr(native, name), args)
    expected = outcome(getattr(reference, name), args)
    assert actual == expected, (name, args, actual, expected)


def raises(kind, fn, *args):
    try:
        fn(*args)
    except kind:
        return
    raise AssertionError((kind, fn, args))


assert shutil.which("cargo") is None and shutil.which("rustc") is None
assert importlib.util.find_spec("maturin") is None
extension = sys.modules[native.count_defects.__module__]
assert isinstance(extension.__loader__, importlib.machinery.ExtensionFileLoader)
assert inspect.isbuiltin(native.count_defects)
assert native.count_defects(scores=[0.1, 0.85, 0.9, 0.2, 0.95], threshold=0.8) == 3
assert native.batch_band([], 0.8) == 0
assert native.batch_band([1.0] * 8, 0.8) == 2

reference = trusted_fixture(Path(sys.argv[1]))
def exercise_inspector(cls):
    strict = cls.from_percent(percent=80.0)
    relaxed = cls(threshold=0.5)
    assert type(strict) is cls
    assert cls.valid_score(1.0) and not relaxed.valid_score(1.1)
    assert not strict.is_defect(0.7) and relaxed.is_defect(score=0.7)
    assert strict.set_threshold(0.6) is None and strict.is_defect(0.7)
    relaxed.threshold = 0.9
    assert strict.threshold == 0.6 and not relaxed.is_defect(0.7)


assert inspect.ismethoddescriptor(native.Inspector.is_defect)
for cls in (native.Inspector, trusted_fixture(Path(__file__).resolve().parents[2] / "examples/inspector.py").Inspector):
    exercise_inspector(cls)
raises(TypeError, native.Inspector, "invalid")
raises(TypeError, setattr, native.Inspector(0.5), "threshold", "invalid")

rng = random.Random(42)
lo, hi = -(2**63), 2**63 - 1
bounds = [lo, lo + 1, -2**53 - 1, -7, -1, 0, 1, 3, 2**53 + 1, hi]
pairs = [(a, b) for a in bounds for b in bounds]
pairs += [(rng.randint(lo, hi), rng.randint(lo, hi)) for _ in range(1000)]
for a, b in pairs:
    if (a, b) != (lo, -1):
        compare("quotient", a, b)
    compare("remainder", a, b)
    compare("fraction", a, b)

for a in [0.0, -0.0, 0.25, -1e308, 1e-320, math.nan, math.inf, -math.inf]:
    for b in [0.0, -0.0, 2.5, math.nan, math.inf]:
        for name in ["float_div", "arithmetic", "smallest", "largest_pair"]:
            compare(name, a, b)
        compare("largest", [a, b])
        compare("smallest_list", [a, b])
for name in ["largest", "smallest_list"]:
    compare(name, [])

for _ in range(100):
    a, b = rng.randint(-10, 10), rng.randint(-10, 10)
    compare("scan", a, b, rng.randint(-4, 4))
    compare("while_sum", a)
    compare("count_ranges", a)
    compare("integer_ops", a, b)
    compare("negative", a)
    compare("lazy", a, b, rng.choice([False, True]))
    compare("last", a, [b, a])
    xs = [rng.random() for _ in range(abs(a))]
    compare("indexed", xs, b)
    compare("reverse_signs", xs)
    compare("aggregate", [a, b], [True, False])
for args in [(hi-2, hi, 3), (lo+2, lo, -3), (0, 0, 0)]:
    compare("scan", *args)
for idx in (lo, -4, -3, -1, 0, 2, 3, hi):
    compare("indexed", [1.0, 2.0, 3.0], idx)
compare("last", 10, [])
compare("nothing", None)
compare("make_list", -1)
compare("make_flags")
assert native.lazy(lo, -1, False)
a, b = [1], [2]
assert native.forwarded(a, b) is b and native.choose(a, b, False) is a
assert a == [1] and b == [2]
assert native.make_flags() is not native.make_flags()
for fn, args in [(native.quotient, (lo, -1)), (native.negative, (lo,)),
                 (native.integer_ops, (hi, -1)), (native.integer_ops, (hi, hi)),
                 (native.integer_ops, (hi, 0)), (native.aggregate, ([hi, 1], [])),
                 (native.fraction, (hi+1, 1)), (native.last, (1, [lo-1]))]:
    raises(OverflowError, fn, *args)
for fn, args in [(native.fraction, (True, 1)), (native.indexed, ((1.0,), 0)),
                 (native.indexed, ([1], 0)), (native.lazy, (1, 2, 0)),
                 (native.nothing, (0,))]:
    raises(TypeError, fn, *args)
assert native.first(f_first=23) == 23
print(extension.__file__)

for name in ("", "ไทย", "🐍", 'quote"\\\x00'):
    compare("greet", name)
    compare("text_size", name)
    compare("ordered", name, "abc")
raises(TypeError, native.greet, 42)

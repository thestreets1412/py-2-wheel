"""Measure an explicitly trusted reference and its installed native counterpart."""
import importlib
import inspect
import math
from copy import deepcopy
from pathlib import Path
from statistics import median
from timeit import repeat
from typing import Any

from .compiler import analyze, read_source
from .config import module_name
from .ir.nodes import Return
from .ir.types import ELEMENT, SET_ELEMENT, TupleType, Type, ValueType


def equivalent(a: Any, b: Any) -> bool:
    if type(a) != type(b):
        return False
    if isinstance(a, float):
        return (math.isnan(a) and math.isnan(b)) or (
            a == b and (a != 0.0 or math.copysign(1.0, a) == math.copysign(1.0, b))
        )
    if isinstance(a, (list, tuple)):
        return len(a) == len(b) and all(equivalent(x, y) for x, y in zip(a, b))
    if isinstance(a, dict):
        return list(a) == list(b) and all(equivalent(a[key], b[key]) for key in a)
    return a == b


def sample(typ: ValueType, size: int) -> Any:
    if typ in ELEMENT:
        element = ELEMENT[typ]
        return [{Type.INT: i % 10, Type.FLOAT: (i % 10) / 10, Type.BOOL: bool(i % 2), Type.STR: str(i % 10)}[element]
                for i in range(size)]
    if typ == Type.STR_INT_DICT:
        return {"example": 3}
    if typ in SET_ELEMENT:
        return {sample(SET_ELEMENT[typ], size)}
    if isinstance(typ, TupleType):
        return tuple(sample(item, size) for item in typ.items)
    return {Type.INT: 3, Type.FLOAT: 0.8, Type.BOOL: True, Type.STR: "example",
            Type.BYTES: b"example", Type.NONE: None}[typ]


def benchmark(path: Path, native: str, *, trust_source: bool = False, function: str | None = None,
              arguments: list[Any] | None = None, probe: str | None = None, number: int = 100,
              repeats: int = 5) -> list[dict[str, Any]]:
    if not trust_source:
        raise ValueError("benchmark executes the source and imports the installed module; pass --trust-source to allow it")
    if number < 1 or repeats < 1:
        raise ValueError("number and repeats must be positive")
    source, text = read_source(path)
    functions = {fn.signature.name: fn for fn in analyze(text, str(source)).functions}
    if not functions:
        raise ValueError("benchmark requires a module-level function")
    name = function or next(iter(functions))
    if name not in functions:
        raise ValueError(f"unknown function {name!r}")
    sig = functions[name].signature
    if probe:
        candidate = functions.get(probe)
        if candidate is None or candidate.signature.result != Type.NONE:
            raise ValueError("conversion probe must return None")
        if [t for _, t in candidate.signature.params] != [t for _, t in sig.params]:
            raise ValueError("conversion probe must have matching parameter types")
        if any(not isinstance(stmt, Return) or stmt.value.kind != "literal" for stmt in candidate.body):
            raise ValueError("conversion probe body must be empty or just return None")
    compiled = importlib.import_module(module_name(native))
    fast = getattr(compiled, name)
    baseline = getattr(compiled, probe) if probe else None
    if not inspect.isbuiltin(fast) or (probe and not inspect.isbuiltin(baseline)):
        raise ValueError("expected installed native built-in functions")
    # Execute the exact source snapshot that passed analysis and the trust gate.
    namespace: dict[str, Any] = {"__name__": "_py2wheel_reference", "__file__": str(source)}
    exec(compile(text, str(source), "exec", dont_inherit=True), namespace)
    slow = namespace[name]
    if arguments is None:
        has_lists = any(t in ELEMENT for _, t in sig.params)
        sizes = (8, 8192) if has_lists else (1,)
        cases = [(n if has_lists else None, [sample(t, n) for _, t in sig.params]) for n in sizes]
    elif isinstance(arguments, list):
        cases = [(None, arguments)]
    else:
        raise ValueError("--args must be a JSON array of positional arguments")
    results = []
    mutable = any(t in ELEMENT or t in SET_ELEMENT or t == Type.STR_INT_DICT for _, t in sig.params)
    for size, args in cases:
        slow_args = deepcopy(args) if mutable else args
        fast_args = deepcopy(args) if mutable else args
        if not equivalent(slow(*slow_args), fast(*fast_args)) or (mutable and not equivalent(slow_args, fast_args)):
            raise ValueError(f"reference and native results differ for {name}")
        measurements = {}
        for label, fn in (("python_ns", slow), ("native_ns", fast), ("probe_ns", baseline)):
            if fn is not None:
                timed_args = args

                def reset():
                    nonlocal timed_args
                    if mutable:
                        timed_args = deepcopy(args)

                timings = repeat(lambda: fn(*timed_args), setup=reset, repeat=repeats, number=number)
                measurements[label] = round(median(timings) * 1e9 / number, 1)
        results.append(dict(function=name, list_size=size, calls_per_repeat=number,
                            repeats=repeats, **measurements))
    return results

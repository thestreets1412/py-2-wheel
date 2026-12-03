"""Measure trusted language fixtures through the local Windows wheel pipeline."""
import argparse
import json
import os
from pathlib import Path
import platform
import re
import subprocess
import sys
from tempfile import TemporaryDirectory

from py2wheel.build.project import manifest
from py2wheel.build.rust import build_rust
from py2wheel.build.wheel import BuildError, build, cross_python_library
from py2wheel.config import PYO3_VERSION
from py2wheel.diagnostics import CompileError
from py2wheel.frontend.checker import analyze

EXAMPLES = Path(__file__).resolve().parents[2] / "examples"
PYTHON_COUNT_ROWS = (EXAMPLES / "count_rows.py").read_text(encoding="utf8")
RUST_COUNT_ROWS = (EXAMPLES / "rust2wheel/count_rows.rs").read_text(encoding="utf8")
PHASE3_SOURCE = (Path(__file__).resolve().parents[1] / "fixtures/phase3.py").read_text(encoding="utf8")
PHASE4_SOURCE = (Path(__file__).resolve().parents[1] / "fixtures/phase4.py").read_text(encoding="utf8")
COUNT_ROWS_CHECK = PYTHON_COUNT_ROWS.replace("def count_rows(", "def reference(") + """
for rows in ([], ["", "  "], [" ข ", "ก", "ข", "", "\\x1cก\\x1f", "\\u2003", "\\u200b"]):
    result = run(rows)
    assert type(result) is dict and list(result.items()) == list(reference(rows).items())
"""


# Each rejected example is valid CPython source. The diagnostic substring records
# the first barrier so a change in coverage can be reviewed when the suite is rerun.
PYTHON_CASES = {
    "sum_list": ("def run(xs: list[int]) -> int:\n    return sum(xs)", None, "assert run([2, -1, 4]) == 5"),
    "soft_names": (
        """\
def run(match: int, type: int) -> int:
    _ = match + type
    return _

class Record:
    def __init__(self, type: int) -> None:
        self.type = type
        self.crate = 1

    def match(self, case: int) -> int:
        return self.type + self.crate + case
""",
        None,
        """\
assert run(match=2, type=3) == 5
from baseline_soft_names import Record
record = Record(type=2)
assert record.type == 2 and record.crate == 1
record.type = 4
record.crate = 3
assert record.match(case=2) == 9
""",
    ),
    "shadow_builtin": (
        """\
def run(len: int) -> int:
    return len + size([1, 2])

def size(values: list[int]) -> int:
    return len(values)
""",
        None, "assert run(len=3) == 5",
    ),
    "python_count_rows": (
        PYTHON_COUNT_ROWS.replace("def count_rows(", "def run(") + """
def echo(rows: list[str]) -> list[str]:
    return rows

def last(rows: list[str]) -> str:
    if rows:
        return rows[-1]
    return ""

def strings() -> list[str]:
    return ["ก", "ข"]

def update(a: dict[str, int], b: dict[str, int]) -> dict[str, int]:
    if not a:
        a["x"] = 1
    a["x"] = b["x"] + len(a)
    return b

def read(row: dict[str, int], key: str) -> int:
    return row[key]

def duplicate_keys() -> dict[str, int]:
    return {"b": 1, "a": 2, "b": 3}

def while_dict(row: dict[str, int]) -> int:
    while row:
        return len(row)
    return 0
""",
        None,
        COUNT_ROWS_CHECK + """
from baseline_python_count_rows import echo, last, strings, update, read, duplicate_keys, while_dict
rows = ["ก", "ข"]
assert echo(rows) is rows and last(rows) == "ข" and last([]) == ""
assert strings() == rows and strings() is not rows
mapping = {}
assert update(mapping, mapping) is mapping and mapping == {"x": 2}
assert while_dict({}) == 0 and while_dict(mapping) == 1
assert list(duplicate_keys().items()) == [("b", 3), ("a", 2)]
try:
    read(mapping, "missing")
except KeyError as error:
    assert error.args == ("missing",)
else:
    raise AssertionError("expected KeyError")
for fn, args in ((read, ({"x": True}, "x")), (echo, ([1],))):
    try:
        fn(*args)
    except TypeError:
        pass
    else:
        raise AssertionError("expected TypeError")
""",
    ),
    "statements_and_builtins": (
        PHASE3_SOURCE,
        None,
        f"reference = {{}}\nexec({PHASE3_SOURCE!r}, reference)\n" + """\
from contextlib import redirect_stdout
from io import StringIO
from baseline_statements_and_builtins import chained, live, conversions, slices, write_value
def capture(fn, text, values):
    output = StringIO()
    with redirect_stdout(output):
        result = fn(text, values)
    return result, values, output.getvalue()

for text, values in (("ข ก", [2, 3, 8]), ("  ", []), ("ก", []), ("ก ข", [0])):
    expected = capture(reference["run"], text, values.copy())
    assert capture(run, text, values.copy()) == expected
assert capture(run, "ข ก", [2, 3, 8]) == (("ข,ก", 10, True), [2, 3, 8, 10], "ข,ก None\\n")
events = []
assert not chained(events, 2) and events == []
assert chained(events, 0) and events == [2]
items = [1]
assert live(items) is items and items == [1, 2, 3]
assert conversions("3", (4, "")) == (3, 3.0, "4", False)
assert slices("ก🥝ข", 1) == "ข🥝ก"
for call, params, error in (
    (slices, ("abc", 0), ValueError),
    (conversions, ("bad", (4, "")), ValueError),
    (conversions, ("3", (True, "")), TypeError),
    (conversions, ("9223372036854775808", (4, "")), OverflowError),
):
    try:
        call(*params)
    except error:
        pass
    else:
        raise AssertionError("expected " + error.__name__)
write_value(items, items)
assert items == [1, 2, 3, 3]
""",
    ),
    "functions_and_modules": (
        PHASE4_SOURCE, None,
        f"reference = {{}}\nexec({PHASE4_SOURCE!r}, reference)\n" + """\
from baseline_functions_and_modules import (
    parse, clamp, keyword_order, uniques, frequencies, echo, utf8, fail, area, byte_total, decorate, marker, Formatter
)
rows = [" ", "9", "-4", "oops", "999999999999999999999999", "144"]
assert run(rows) == [3, -1, -1, -1, 10]
bounded = rows[:4] + rows[5:]
assert run(bounded, cap=4) == reference["run"](bounded, cap=4)
assert clamp(high=2, value=9) == 2
assert parse("bad", fallback=7) == 7
trace = []
assert keyword_order(trace) == 5 and trace == [5, 8]
assert uniques([-1, 1, 1, 3], -7) == {1, 3, -7}
assert frequencies(["ก", "", "ab", "ก"]) == {"ก": 1, "ab": 2}
assert echo() == b"cba" and echo(data=b"xyz") == b"zyx"
assert utf8("ก".encode()) == "ก".encode() and utf8(bytes([255])) == b"bad"
assert byte_total(b"aa") == 99 and byte_total(b"") == byte_total(bytes([255])) == 0
assert decorate("ก") == ">ก" and decorate(prefix=":", word="ก") == ":ก"
assert marker() and marker(None)
assert Formatter().default_suffix("ก") == ">ก!"
assert Formatter(prefix=":").render(suffix=".", value="ก") == ":ก."
assert area(2.0) == reference["area"](2.0)
for call, args, error in ((fail, (), ValueError), (echo, (None,), TypeError), (run, (rows, None), TypeError)):
    try:
        call(*args)
    except error:
        pass
    else:
        raise AssertionError("expected " + error.__name__)
""",
    ),
}

RUST_COUNTS = """\
use std::collections::{HashMap, HashSet};

#[pyfunction]
fn run(rows: Vec<String>) -> (HashMap<String, usize>, usize) {
    let mut r#type = HashMap::new();
    let mut seen = HashSet::new();
    for (i, row) in rows.iter().enumerate() {
        match row.trim() {
            "" => continue,
            key => {
                *r#type.entry(key.to_owned()).or_insert(0) += 1;
                seen.insert(i);
            }
        }
    }
    (r#type, seen.len())
}
"""
COUNTS_CHECK = """
assert run([]) == ({}, 0)
assert run([" \u0e01 ", "", "\u0e02", "\u0e01", "  "]) == ({"\u0e01": 2, "\u0e02": 1}, 3)
"""


def command(args, **kwargs):
    result = subprocess.run(args, capture_output=True, encoding="utf8", errors="replace",
                            timeout=180, **kwargs)
    if result.returncode:
        raise RuntimeError(f"exit {result.returncode}: {result.stderr or result.stdout}")
    return result.stdout.strip()


def measure(language, name, source, expected_rejection, check, runtime, root):
    module = f"baseline_{name}"
    result = dict(language=language, case=name, source_check="skipped", wheel_build="skipped",
                  install="skipped", call="skipped")
    stages = []
    stage = "source_check"
    try:
        if language == "python":
            compile(source, name + ".py", "exec")
            result["cpython_syntax"] = "pass"
            ir = analyze(source, name + ".py")
            result["source_check"] = "pass"
            if expected_rejection:
                # No runtime oracle is defined for cases expected to stop here.
                result["matches_baseline"] = False
                return result
            stage = "wheel_build"
            wheel = build(ir, module, root, report=stages.append)
        else:
            wheel = build_rust(source, module, root, report=stages.append)
            result["source_check"] = "pass"
        result["wheel_build"] = "pass"
        result["wheel"] = wheel.name

        # A separate target directory and isolated interpreter exclude installed
        # project modules and dependencies from the wheel invocation.
        target = root / f"installed-{name}"
        env = dict(os.environ, PATH=str(Path(runtime).parent), PIP_CONFIG_FILE=os.devnull)
        stage = "install"
        command([runtime, "-I", "-m", "pip", "--isolated", "install", "--no-index",
                 "--no-deps", "--target", str(target), str(wheel)], env=env)
        result["install"] = "pass"
        stage = "call"
        probe = (
            "import inspect, sys\n"
            "sys.path.insert(0, sys.argv[1])\n"
            f"from {module} import run\n"
            "assert inspect.isbuiltin(run)\n" + check
        )
        command([runtime, "-I", "-S", "-X", "utf8", "-c", probe, str(target)], env=env, cwd=root)
        result["call"] = "pass"
        result["matches_baseline"] = expected_rejection is None
    except (CompileError, BuildError, RuntimeError, SyntaxError, OSError, subprocess.TimeoutExpired) as exc:
        if language == "rust" and stages:
            if stages[0].stage == "cargo build" and stages[0].exit_code == 0:
                result["source_check"] = "pass"
                if result["wheel_build"] == "skipped":
                    stage = "wheel_build"
            elif isinstance(exc, BuildError):
                stage = "wheel_build"
        result[stage] = "expected rejection" if (
            stage == "source_check" and isinstance(exc, CompileError)
            and expected_rejection and expected_rejection in str(exc)
        ) else "fail"
        result["diagnostic"] = str(exc)
        result["matches_baseline"] = result[stage] == "expected rejection"
    finally:
        result["build_steps"] = [[log.stage, log.exit_code] for log in stages]
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--runtime", type=Path, default=Path(sys.executable),
                        help="GIL-enabled Windows x64 CPython executable for install and call")
    args = parser.parse_args()
    if sys.platform != "win32" or platform.machine().lower() not in {"amd64", "x86_64"} or cross_python_library():
        parser.error("this baseline requires a native Windows x64 build host")
    runtime = str(args.runtime.resolve(strict=True))
    environment = {
        "platform": platform.platform(),
        "parser": platform.python_version(),
        "runtime": command([runtime, "--version"]),
        "rustc": command(["rustc", "--version"]),
        "cargo": command(["cargo", "--version"]),
        "maturin": command([sys.executable, "-I", "-m", "maturin", "--version"]),
        "rust_edition": re.search(r'^edition = "([^"]+)"', manifest("baseline"), re.M)[1],
        "pyo3": PYO3_VERSION,
    }
    with TemporaryDirectory(prefix="py2wheel-coverage-") as directory:
        root = Path(directory)
        results = [measure("python", name, *case, runtime, root) for name, case in PYTHON_CASES.items()]
        results.append(measure("rust", "counts", RUST_COUNTS, None, COUNTS_CHECK, runtime, root))
        rust = RUST_COUNT_ROWS.replace("fn count_rows", "fn run")
        results.append(measure("rust", "rust_count_rows", rust, None, COUNT_ROWS_CHECK, runtime, root))
        results.append(measure("rust", "raw_keyword_required",
                               "#[pyfunction]\nfn run() { let type = 1; }",
                               "expected identifier", "", runtime, root))
    print(json.dumps({"environment": environment, "results": results}, indent=2))
    return 0 if all(result["matches_baseline"] for result in results) else 1


if __name__ == "__main__":
    raise SystemExit(main())

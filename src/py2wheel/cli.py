"""CLI entry point."""
import argparse
import json
import sys
from dataclasses import asdict
from pathlib import Path
from typing import Any

from .benchmark import benchmark
from .build.wheel import BuildLog
from .compiler import build_wheel, check, transpile

FEATURES = """Types: int (checked i64), float (f64), bool, str (UTF-8), bytes, None,
list[int|float|bool|str], dict[str, int], set[int|str], fixed tuples of scalars.
Classes: scalar instance fields, typed constructors, instance, class and static methods.
Statements: assignment, initialized annotations, augmented assignment, tuple unpacking,
return, if/elif/else, for, while, break, continue, pass, standalone calls, raise and try/except.
Expressions: same-type numeric + - * /, integer // %, string concatenation, unary +/-,
bool and/or, scalar comparisons including chains, membership, indexing,
list, str and bytes slicing, list/set/dict comprehensions with one generator.
Calls: positional or keyword arguments and scalar literal defaults for compiled functions.
Methods: list.append, set.add/discard, str.strip/split/join/encode, bytes.decode and dict.get.
Built-ins: range, enumerate, zip (in for loops), len, abs, min/max, sum, any/all, sorted,
int/float/str/bool conversions, bytes, set, and positional print.
Imports: selected functions and constants from math."""

STARTER = """def count_defects(scores: list[float], threshold: float) -> int:
    count: int = 0
    for score in scores:
        if score >= threshold:
            count += 1
    return count
"""


def positional_arguments(value: str) -> list[Any]:
    arguments = json.loads(value)
    if not isinstance(arguments, list):
        raise argparse.ArgumentTypeError("--args expects a JSON array of positional arguments")
    return arguments


def parser() -> argparse.ArgumentParser:
    cli = argparse.ArgumentParser(prog="py2wheel", description="Compile typed Python functions into native Rust wheels.")
    cmds = cli.add_subparsers(dest="command", required=True)
    init = cmds.add_parser("init", help="create a starter inspection.py")
    init.add_argument("--output", type=Path, default=Path("."), help="starter directory")
    cmds.add_parser("features", help="show the supported Python subset")
    for name, help_text in (("check", "validate a Python module"), ("transpile", "generate a Cargo project"),
                            ("build", "build a release wheel"), ("benchmark", "time trusted Python and native functions")):
        sub = cmds.add_parser(name, help=help_text)
        sub.add_argument("source", type=Path, help="typed .py source")
        if name in {"transpile", "build"}:
            sub.add_argument("--module", help="extension name (default: <stem>_native)")
            sub.add_argument("--output", type=Path, default=Path("dist" if name == "build" else "build"))
        if name == "benchmark":
            sub.add_argument("--native", required=True, help="installed native module")
            sub.add_argument("--trust-source", action="store_true", help="allow execution of this trusted reference and native module")
            sub.add_argument("--function", help="function to measure (default: first definition)")
            sub.add_argument("--args", type=positional_arguments, help="JSON array of positional arguments")
            sub.add_argument("--probe", help="same-signature no-op function for conversion and call cost")
            sub.add_argument("--number", type=int, default=100, help="calls per timing sample")
            sub.add_argument("--repeats", type=int, default=5, help="number of timing samples")
    return cli


def main(argv: list[str] | None = None) -> int:
    args = parser().parse_args(argv)
    try:
        if args.command == "features":
            print(FEATURES)
        elif args.command == "init":
            args.output.mkdir(parents=True, exist_ok=True)
            path = args.output / "inspection.py"
            with path.open("x", encoding="utf8") as stream:
                stream.write(STARTER)
            print(path.resolve())
        elif args.command == "check":
            module = check(args.source)
            print(f"{len(module.functions)} function(s), {len(module.classes)} class(es) checked")
        elif args.command == "benchmark":
            rows = benchmark(args.source, args.native, trust_source=args.trust_source, function=args.function,
                             arguments=args.args, probe=args.probe, number=args.number, repeats=args.repeats)
            print(json.dumps(rows, indent=2))
        else:
            name = args.module if args.module is not None else args.source.stem + "_native"
            if args.command == "build":
                def report(log: BuildLog) -> None:
                    print(json.dumps(asdict(log)), file=sys.stderr, flush=True)
                print(build_wheel(args.source, name, args.output, report))
            else:
                print(transpile(args.source, name, args.output))
        return 0
    except (ValueError, OSError, RuntimeError, SyntaxError, ImportError, AttributeError, TypeError, ArithmeticError, IndexError) as exc:
        print(f"py2wheel: {exc}", file=sys.stderr)
        return 1

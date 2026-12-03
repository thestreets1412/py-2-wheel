# Supported syntax and semantics

| Annotation | Native representation | Boundary contract |
| --- | --- | --- |
| int | i64 | Exact Python int in −2⁶³ through 2⁶³−1 |
| float | f64 | Exact Python float, including NaN, infinities and signed zero |
| bool | bool | Exact Python bool |
| str | String (UTF-8) | Exact Python str containing Unicode scalar values |
| bytes | Py<PyBytes> | Exact bytes object |
| None | () | Python None |
| list[int], list[float], list[bool], list[str] | Py<PyList> | Exact built-in list with exact element types |
| dict[str, int] | Py<PyDict> | Exact built-in dict with exact str keys and checked i64 values |
| set[int], set[str] | Py<PySet> | Exact built-in set with exact element types |
| Fixed tuple, e.g. tuple[int, str] | Py<PyTuple> | Exact tuple of the specified length with exact scalar element types |

A single module can export typed functions and classes together. Module functions are synchronous and undecorated. Native exports and calls to compiled functions and methods accept positional and keyword arguments. Trailing parameters can have default scalar literals of their annotated type, including `None` and `bytes`. Actual arguments are evaluated in source order before binding to parameters. Calls can refer to later definitions. Positional-only, keyword-only and variadic parameters, unpacked call arguments, recursion, mutable module state and dynamic dispatch are outside this subset.

Identifiers are ASCII. Python keywords and names starting with two underscores are restricted, with `__init__` supported as a constructor. Python soft keywords such as `match`, `case` and `type` can be identifiers. A local or parameter can shadow a module function or a built-in such as `len`. An assignment anywhere in the function makes that name local, including before the assignment runs. Direct calls resolve local names before module definitions and built-ins. Compiled code rejects calls through local variables. Supported type annotations use the compiler's fixed type names.

Python exports preserve parameter, method and field names that happen to be Rust keywords, such as `type` and `match`. Binding parameters must begin with a lowercase letter or underscore and cannot be a lone underscore, `self`, `super` or `crate`. A lone underscore works as a local variable. Extension names use up to 64 lowercase ASCII letters, digits and underscores, starting with a letter and ending with a letter or digit. Python keywords, Windows device names and reserved Cargo output names are rejected.

## Classes and methods

The [Inspector example](../examples/inspector.py) exports the same Python API as the [single-file PyO3 example](../examples/rust2wheel/inspector.rs).

- A typed constructor starts with `def __init__(self, ...) -> None`. Omitting it gives the class a zero-argument constructor. Initialize each field on `self` before reading it and on every path that returns from the constructor.
- Instance fields support `int`, `float`, `bool`, `str` and `None`. Each instance owns its values. Python callers can read and write these fields, and writes use the same type checks as method parameters.
- Instance methods can update fields, call other instance methods on `self` and call module functions. The constructor can call module functions during initialization. Method parameters and results also support the collection types in the table above.
- A `@classmethod` starts with `cls`. A factory uses the quoted class name as its return annotation and returns `cls(...)`. A `@staticmethod` accepts ordinary typed parameters. Leave `self` and `cls` unannotated.
- Classes currently support one fixed set of scalar fields. Inheritance, properties, dataclasses, class attributes, arbitrary object-valued parameters and multi-file packages are outside this Python subset.

## Statements and scope

Plain or annotated single-name assignment needs an initializer. A local keeps its inferred or annotated type for the whole function. Flat tuple unpacking assigns scalar values to local names. Augmented assignment accepts the same arithmetic as binary expressions and must preserve that type. Conditions accept bool, str, bytes, list, tuple, set and dict. Empty strings and collections are false. Supported control flow includes return, if/elif/else, while, for, break, continue and pass. Supported calls can also stand alone as statements. Loop else clauses and unreachable statements are rejected.

A branch-local name can be used after a branch when every continuing path initializes it. A loop may run zero times, so a new loop variable cannot be read after the loop until assigned on every path. An existing variable retains its last assigned value. Analysis is conservative even for constant conditions. Only functions returning None may fall through. Lists can be rebound inside a loop while iteration continues over the original list.

List, set and dict comprehensions support one synchronous generator with a local name target and optional `if` filters. A comprehension has its own target scope and does not change an outer variable of the same name. Supported iterables are the same as for loops.

## Modules and exceptions

- At module scope, `import math` and `from math import …` accept aliases. The allowlist contains `sqrt`, `log` (one or two arguments), `log10`, `sin`, `cos`, `ceil`, `floor`, `isfinite`, `isnan` and `isinf`. Functions take positional int or float arguments. Constants include `pi`, `e`, `tau`, `inf` and `nan`. The wheel calls CPython's math module for these operations.
- `raise ValueError("message")` and other supported built-in exception types take at most one string message. `try/except` accepts individual exception types, tuples of types and a final bare handler. A bare `raise` inside a handler propagates the caught error. Supported catch types include `Exception`, `ArithmeticError`, `ValueError`, `TypeError`, `ZeroDivisionError`, `OverflowError`, `IndexError`, `KeyError`, `RuntimeError`, `UnicodeError` and its encode/decode subtypes. A handler may return or fall through. Handler aliases, `raise from`, `try/else`, `finally`, and jumps to an outer loop from a protected try body are outside this subset. Python traceback frames and implicit exception chaining are outside the contract.
- Integers keep the signed 64-bit contract for results, including `int(text)` and the return values of `math.ceil` and `math.floor`. In-range operations can be compared with CPython directly. Arithmetic overflow and out-of-range conversion raise `OverflowError` even when CPython's arbitrary-precision `int` would succeed.

## Operators and built-ins

Scalar strings support parameters, returns, literals, concatenation with + or +=, comparisons, `len` by Unicode code points, and `str.strip()` with no arguments. The zero-argument form follows Python whitespace semantics. Lone surrogates are outside the UTF-8 contract.

- Matching numeric operands support +, -, *, / and unary +/-. Integer operands also support // and %. Integer true division rounds the exact ratio to nearest binary64, ties to even. Negative floor division rounds toward negative infinity. The modulo result takes the sign of the divisor.
- Arithmetic overflow on any integer operation, including negation, abs and intermediate sum, raises OverflowError. Out-of-range literals fail compilation. Out-of-range input integers raise OverflowError during conversion. Integer remainder of −2⁶³ modulo −1 is zero. Its floor quotient exceeds the domain.
- Floating operations use ordinary binary64 without fast-math. Dividing by either sign of zero raises ZeroDivisionError even with a floating numerator. Mixing int and float, float floor division, float modulo, exponents and bitwise operators are unsupported.
- Scalar comparisons support all six operators for matching numeric types and strings, and equality/inequality for bool and None. Chained comparisons reuse the middle operand and stop after the first false comparison. `in` and `not in` support matching list elements, tuple scalars, string substrings and string keys in dicts. Boolean `and`/`or` accept bool operands and short-circuit from left to right. `not` uses the same truth testing as conditions. Numeric truthiness is available through `bool(value)`.
- Homogeneous list literals support scalar elements. Empty literals require a known list type from an annotation, an existing variable, a return type or a user function parameter. Negative indexing counts from the end. Invalid indices raise IndexError.
- `range` accepts one to three int arguments in for loops. Step zero raises ValueError. Endpoints can span the full signed domain. Iteration stops when the next step would leave it. `enumerate(xs[, start])` and `zip(xs, ...)` work directly in loops over lists, sets, strings or bytes, with positional arguments. `zip` stops at the shortest input.
- `len` accepts a list, tuple, dict, set, string or bytes. abs accepts a number. min and max accept a list or two matching numbers. An empty list raises ValueError. Ties and unordered comparisons preserve the first encountered candidate, including NaNs and signed zero.
- sum supports integer and boolean lists and yields int, including zero for an empty list. Floating summation varies across Python versions and has no MVP lowering.
- `any`, `all` and `sorted` accept one list or string. `sorted` returns a new list. `int` and `float` accept zero arguments or one scalar. `str` and `bool` accept zero arguments or one supported value. Integer results keep the signed 64-bit limit. `print` accepts positional arguments and writes to Python's stdout.
- List and string slicing accept optional integer start, stop and step. String indexing and slicing use Unicode code points. Tuple indexing accepts a statically in-range integer literal. Tuple unpacking is flat and requires one name per element.
- `str.split([separator[, maxsplit]])` returns `list[str]` and `separator` can be a string or `None`. `str.join(list[str])` returns a string. `list.append(item)` requires an item of the list's element type and returns None.
- `bytes` supports literals, indexing to int, slicing, iteration as ints and membership by int or bytes. `bytes()` accepts zero arguments or one length, list of byte values, or bytes object. `str.encode()` and `bytes.decode()` use strict UTF-8.
- Sets support literals, filtered comprehensions, iteration, membership, `add` and `discard`. An empty `set()` needs a known `set[int]` or `set[str]` type. A set can also be constructed from a supported iterable of int or str elements. Set order follows Python's iteration behavior.

## Collection ownership

At a Python entry point, Py2Wheel validates the entire list and retains the underlying Python list. Local assignment, compiled calls and Python callers share the same list object. `append` is visible through every reference, including during iteration. List literals, slices and sorting create new lists. The supported observable contract for scalar values is their type and value. Scalar object identity, list item assignment, list comparison, subclass hooks and concurrent mutation of arguments are outside this subset.

Dict literals (including `{}`), `d[key]`, `d[key] = value` and `d.get(key, int_default)` support string keys and int values. Missing keys in subscripts raise `KeyError`. Key insertion order and object identity follow Python dict semantics. Assigning through one reference updates the same dict seen through other references and by Python callers. Dict arguments are validated at entry. Dict iteration, unpacking and augmented item assignment are outside this subset.

Sets are validated at entry and share the Python set object across references in the same manner as lists and dictionaries.

The [Python row-count example](../examples/count_rows.py) and [Rust/PyO3 row-count example](../examples/rust2wheel/count_rows.rs) export the same `count_rows(rows)` API. They discard blank rows and return counts in first-seen order.

Unsupported syntax and type errors are reported with a filename, line and column. The compiler never interprets the supplied function body.

# Supported syntax and semantics

| Annotation | Native representation | Boundary contract |
| --- | --- | --- |
| int | i64 | Exact Python int in −2⁶³ through 2⁶³−1 |
| float | f64 | Exact Python float, including NaN, infinities and signed zero |
| bool | bool | Exact Python bool |
| str | String (UTF-8) | Exact Python str containing Unicode scalar values |
| None | () | Python None |
| list[int], list[float], list[bool] | Rc<Vec<T>> | Exact built-in list with exact element types |

A single module can export typed functions and classes together. Module functions are synchronous and undecorated. Native exports accept positional and keyword arguments from Python. Calls within compiled code use positional arguments and may refer to later definitions. Static checking rejects recursion, imports, global variables, dynamic dispatch, comprehensions, slices and default arguments.

Identifiers are ASCII. Built-ins, type names and names starting with two underscores are reserved. Local names cannot shadow a module function. Binding parameters must begin with a lowercase letter or underscore and cannot be a lone underscore, self, super or crate. Extension names use up to 64 lowercase ASCII letters, digits and underscores, starting with a letter and ending with a letter or digit. Python keywords, Windows device names and reserved Cargo output names are rejected.

## Classes and methods

The [Inspector example](../examples/inspector.py) exports the same Python API as the [single-file PyO3 example](../examples/rust2wheel/inspector.rs).

- A typed constructor starts with `def __init__(self, ...) -> None`. Omitting it gives the class a zero-argument constructor. Initialize each field on `self` before reading it and on every path that returns from the constructor.
- Instance fields support `int`, `float`, `bool`, `str` and `None`. Each instance owns its values. Python callers can read and write these fields, and writes use the same type checks as method parameters.
- Instance methods can update fields, call other instance methods on `self` and call module functions. The constructor can call module functions during initialization. Method parameters and results also support the list types in the table above.
- A `@classmethod` starts with `cls`. A factory uses the quoted class name as its return annotation and returns `cls(...)`. A `@staticmethod` accepts ordinary typed parameters. Leave `self` and `cls` unannotated.
- Classes currently support one fixed set of scalar fields. Inheritance, properties, dataclasses, class attributes, arbitrary object-valued parameters and multi-file packages are outside this Python subset.

## Statements and scope

Plain or annotated single-name assignment needs an initializer. A local keeps its inferred or annotated type for the whole function. Augmented assignment accepts the same arithmetic as binary expressions and must preserve that type. Conditions require bool. Supported control flow includes return, if/elif/else, while, for with a list or range, break and continue. Methods can use `pass` and call an instance method as a standalone statement. Other expression statements, loop else clauses and unreachable statements are rejected. Use a bare return or return None for an empty action.

A branch-local name can be used after a branch when every continuing path initializes it. A loop may run zero times, so a new loop variable cannot be read after the loop until assigned on every path. An existing variable retains its last assigned value. Analysis is conservative even for constant conditions. Only functions returning None may fall through. Lists can be rebound inside a loop while iteration continues over the original list.

## Operators and built-ins

Scalar strings support parameters, returns, literals, concatenation with + or +=, comparisons, and len by Unicode code points. Lone surrogates are outside the UTF-8 contract. The supported collection types are listed above.

- Matching numeric operands support +, -, *, / and unary +/-. Integer operands also support // and %. Integer true division rounds the exact ratio to nearest binary64, ties to even. Negative floor division rounds toward negative infinity. The modulo result takes the sign of the divisor.
- Arithmetic overflow on any integer operation, including negation, abs and intermediate sum, raises OverflowError. Out-of-range literals fail compilation. Out-of-range input integers raise OverflowError during conversion. Integer remainder of −2⁶³ modulo −1 is zero. Its floor quotient exceeds the domain.
- Floating operations use ordinary binary64 without fast-math. Dividing by either sign of zero raises ZeroDivisionError even with a floating numerator. Mixing int and float, float floor division, float modulo, exponents and bitwise operators are unsupported.
- Single scalar comparisons support all six numeric comparisons and equality/inequality for bool and None. Boolean and/or short-circuit from left to right, and not accepts a bool. Numeric truthiness and chained comparisons are unsupported.
- Homogeneous list literals support scalar elements. Empty literals require a known list type from an annotation, an existing variable, a return type or a user function parameter. Negative indexing counts from the end. Invalid indices raise IndexError.
- range accepts one to three int arguments in for loops. Step zero raises ValueError. Endpoints can span the full signed domain. Iteration stops when the next step would leave it.
- len accepts a list or a scalar string. abs accepts a number. min and max accept a list or two matching numbers. An empty list raises ValueError. Ties and unordered comparisons preserve the first encountered candidate, including NaNs and signed zero.
- sum supports integer and boolean lists and yields int, including zero for an empty list. Floating summation varies across Python versions and has no MVP lowering.

## Collection ownership

At a Python entry point, Py2Wheel validates the entire list and copies its scalar values into native memory. Compiled calls use reference-counted read-only lists. Local assignment shares the native list. Returning an input list, even through another function, returns the original Python list object. A newly constructed list becomes a fresh Python list. The supported observable contract for scalar values is their type and value. Scalar object identity, item mutation, list comparison, subclass hooks and concurrent mutation of arguments are outside this subset.

Unsupported syntax and type errors are reported with a filename, line and column. The compiler never interprets the supplied function body.

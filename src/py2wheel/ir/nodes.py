"""Immutable, AST-independent interface between analysis and code generation."""
from __future__ import annotations

from dataclasses import dataclass

from .types import Type


@dataclass(frozen=True)
class Signature:
    name: str
    params: tuple[tuple[str, Type], ...]
    result: Type


@dataclass(frozen=True)
class Expr:
    kind: str
    type: Type
    value: str | int | float | bool | None = None
    args: tuple[Expr, ...] = ()


@dataclass(frozen=True)
class Assign:
    name: str
    value: Expr


@dataclass(frozen=True)
class SetField:
    name: str
    value: Expr


@dataclass(frozen=True)
class Return:
    value: Expr


@dataclass(frozen=True)
class If:
    condition: Expr
    yes: tuple[Statement, ...]
    no: tuple[Statement, ...]


@dataclass(frozen=True)
class Loop:
    target: str | None  # None denotes a while loop
    expression: Expr
    body: tuple[Statement, ...]


@dataclass(frozen=True)
class Jump:
    kind: str


@dataclass(frozen=True)
class Pass:
    pass


Statement = Assign | SetField | Return | If | Loop | Jump | Expr | Pass


@dataclass(frozen=True)
class Function:
    signature: Signature
    locals: tuple[tuple[str, Type], ...]
    body: tuple[Statement, ...]
    falls_through: bool


@dataclass(frozen=True)
class Method:
    kind: str
    function: Function


@dataclass(frozen=True)
class NativeClass:
    name: str
    fields: tuple[tuple[str, Type], ...]
    constructor: Function
    methods: tuple[Method, ...]


@dataclass(frozen=True)
class Module:
    functions: tuple[Function, ...]
    classes: tuple[NativeClass, ...] = ()

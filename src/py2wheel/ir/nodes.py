"""Immutable, AST-independent interface between analysis and code generation."""
from __future__ import annotations

from dataclasses import dataclass

from .types import ValueType


@dataclass(frozen=True)
class Signature:
    name: str
    params: tuple[tuple[str, ValueType], ...]
    result: ValueType
    defaults: tuple[Expr, ...] = ()

    @property
    def default_values(self) -> dict[str, Expr]:
        names = [name for name, _ in self.params]
        return dict(zip(names[len(names) - len(self.defaults):], self.defaults))


@dataclass(frozen=True)
class Expr:
    kind: str
    type: ValueType
    value: str | int | float | bool | bytes | tuple[str, ...] | Comprehension | None = None
    args: tuple[Expr, ...] = ()
    order: tuple[int, ...] = ()


@dataclass(frozen=True)
class Comprehension:
    target: str
    item_type: ValueType
    iterable: Expr
    filters: tuple[Expr, ...]


@dataclass(frozen=True)
class Assign:
    name: str
    value: Expr


@dataclass(frozen=True)
class SetField:
    name: str
    value: Expr


@dataclass(frozen=True)
class SetItem:
    receiver: Expr
    key: Expr
    value: Expr


@dataclass(frozen=True)
class Unpack:
    names: tuple[str, ...]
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
    target: str | tuple[str, ...] | None  # None denotes a while loop
    expression: Expr
    body: tuple[Statement, ...]
    scoped: bool = False


@dataclass(frozen=True)
class Raise:
    exception: str | None
    message: Expr | None = None


@dataclass(frozen=True)
class Handler:
    exceptions: tuple[str, ...]
    body: tuple[Statement, ...]


@dataclass(frozen=True)
class Try:
    body: tuple[Statement, ...]
    handlers: tuple[Handler, ...]
    body_falls_through: bool
    falls_through: bool


@dataclass(frozen=True)
class Jump:
    kind: str


@dataclass(frozen=True)
class Pass:
    pass


Statement = Assign | SetField | SetItem | Unpack | Return | If | Loop | Jump | Expr | Pass | Raise | Try


@dataclass(frozen=True)
class Function:
    signature: Signature
    locals: tuple[tuple[str, ValueType], ...]
    body: tuple[Statement, ...]
    falls_through: bool


@dataclass(frozen=True)
class Method:
    kind: str
    function: Function


@dataclass(frozen=True)
class NativeClass:
    name: str
    fields: tuple[tuple[str, ValueType], ...]
    constructor: Function
    methods: tuple[Method, ...]


@dataclass(frozen=True)
class Module:
    functions: tuple[Function, ...]
    classes: tuple[NativeClass, ...] = ()

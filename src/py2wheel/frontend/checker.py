"""Resolve names, check types and lower control flow to typed IR."""
from __future__ import annotations

import ast
import builtins
from graphlib import CycleError, TopologicalSorter

from .parser import BUILTINS, ITERATOR_BUILTINS, MATH_ARITY, MATH_CONSTANTS, Parser, body_without_docstring
from ..ir.nodes import (Assign, Comprehension, Expr, Function, Handler, If, Jump, Loop, Method,
                        Module, NativeClass, Pass, Raise, Return, SetField, SetItem, Signature, Statement, Try, Unpack)
from ..ir.types import ELEMENT, ITERABLE_ELEMENT, LIST_OF, SCALARS, SET_ELEMENT, SET_OF, TupleType, Type, ValueType

BINARY = {ast.Add: "+", ast.Sub: "-", ast.Mult: "*", ast.Div: "/", ast.FloorDiv: "//", ast.Mod: "%"}
COMPARE = {ast.Eq: "==", ast.NotEq: "!=", ast.Lt: "<", ast.LtE: "<=", ast.Gt: ">", ast.GtE: ">="}
MEMBERSHIP = {ast.In: "in", ast.NotIn: "not in"}
NUMERIC = {Type.INT, Type.FLOAT}
CONVERSIONS = {"int": Type.INT, "float": Type.FLOAT, "str": Type.STR, "bool": Type.BOOL}
EXCEPTIONS = {"Exception", "ArithmeticError", "ValueError", "TypeError", "ZeroDivisionError",
              "OverflowError", "IndexError", "KeyError", "RuntimeError", "UnicodeError",
              "UnicodeDecodeError", "UnicodeEncodeError"}
CONTAINERS = ELEMENT.keys() | SET_ELEMENT.keys() | {Type.STR, Type.BYTES, Type.STR_INT_DICT}


def local_bindings(nodes):
    """Collect names bound anywhere in a supported function body."""
    for node in nodes:
        if isinstance(node, ast.Assign):
            targets = node.targets
        elif isinstance(node, (ast.AnnAssign, ast.AugAssign, ast.For)):
            targets = (node.target,)
        else:
            targets = ()
        for target in targets:
            names = target.elts if isinstance(target, (ast.Tuple, ast.List)) else (target,)
            yield from (name.id for name in names if isinstance(name, ast.Name))
        if isinstance(node, (ast.If, ast.For, ast.While)):
            yield from local_bindings(node.body)
            yield from local_bindings(node.orelse)
        if isinstance(node, ast.Try):
            yield from local_bindings(node.body)
            for handler in node.handlers:
                yield from local_bindings(handler.body)


class Checker:
    def __init__(self, parser: Parser, signatures: dict[str, Signature], signature: Signature):
        self.parser = parser
        self.error = parser.error
        self.signatures = signatures
        self.signature = signature
        self.locals: dict[str, ValueType] = {}
        self.local_names: set[str] = set()
        self.calls: set[str] = set()
        self.protected_depths: list[int] = []
        self.in_handler = False

    def function(self, node: ast.FunctionDef) -> Function:
        for param, typ in self.signature.params:
            self.bind(node, param, typ)
        body, flow = self.function_body(node)
        if flow is not None and self.signature.result != Type.NONE:
            self.error(node, "function can finish without returning a value")
        return Function(self.signature, tuple(self.locals.items()), body, flow is not None)

    def function_body(self, node):
        nodes = body_without_docstring(node.body)
        self.local_names = set(self.locals) | set(local_bindings(nodes))
        return self.block(nodes, set(self.locals), 0)

    def bind(self, node: ast.AST, name: str, typ: ValueType) -> None:
        self.parser.identifier(name, node)
        if self.locals.setdefault(name, typ) != typ:
            self.error(node, f"variable '{name}' changes type")

    def expect(self, node: ast.AST, actual: ValueType, expected: ValueType) -> None:
        if actual != expected:
            self.error(node, f"expected {expected.value}, got {actual.value}")

    def expr(self, node: ast.expr, assigned: set[str], hint: ValueType | None = None) -> Expr:
        value = self.expression(node, assigned, hint)
        if hint is not None:
            self.expect(node, value.type, hint)
        return value

    def binary(self, node: ast.AST, op: ast.operator, left: Expr, right: Expr) -> Expr:
        symbol = BINARY.get(type(op))
        if symbol == "+" and left.type == right.type == Type.STR:
            return Expr("binary", Type.STR, symbol, (left, right))
        if not symbol or left.type not in NUMERIC or left.type != right.type:
            self.error(node, "arithmetic requires a supported operator and matching numeric types")
        if left.type == Type.FLOAT and symbol in {"//", "%"}:
            self.error(node, "floor division and modulo require integers")
        return Expr("binary", Type.FLOAT if symbol == "/" else left.type, symbol, (left, right))

    def truth(self, node: ast.expr, assigned: set[str]) -> Expr:
        value = self.expr(node, assigned)
        if value.type in CONTAINERS or isinstance(value.type, TupleType):
            return Expr("truth", Type.BOOL, args=(value,))
        self.expect(node, value.type, Type.BOOL)
        return value

    def data_method(self, node: ast.Call, assigned: set[str]) -> Expr:
        method = node.func.attr
        if self.math_member(node.func):
            return self.math_call(node, method, assigned)
        receiver = self.expr(node.func.value, assigned)
        if receiver.type == Type.STR and method == "strip":
            if node.args or node.keywords:
                self.error(node, "str.strip() currently takes no arguments")
            return Expr("strip", Type.STR, args=(receiver,))
        if receiver.type == Type.STR_INT_DICT and method == "get":
            if len(node.args) != 2 or node.keywords:
                self.error(node, "dict.get requires a string key and an explicit int default")
            key = self.expr(node.args[0], assigned, Type.STR)
            default = self.expr(node.args[1], assigned, Type.INT)
            return Expr("dict_get", Type.INT, args=(receiver, key, default))
        if receiver.type in ELEMENT and method == "append":
            if len(node.args) != 1 or node.keywords:
                self.error(node, "list.append requires one positional element")
            item = self.expr(node.args[0], assigned, ELEMENT[receiver.type])
            return Expr("python_method", Type.NONE, method, (receiver, item))
        if receiver.type in SET_ELEMENT and method in {"add", "discard"}:
            if len(node.args) != 1 or node.keywords:
                self.error(node, f"set.{method} requires one positional element")
            item = self.expr(node.args[0], assigned, SET_ELEMENT[receiver.type])
            return Expr("python_method", Type.NONE, method, (receiver, item))
        if (receiver.type, method) in {(Type.STR, "encode"), (Type.BYTES, "decode")}:
            if node.args or node.keywords:
                self.error(node, f"{method}() currently supports the default UTF-8 encoding only")
            return Expr("python_method", Type.BYTES if method == "encode" else Type.STR, method, (receiver,))
        if receiver.type == Type.STR and method in {"split", "join"}:
            if node.keywords or (method == "join" and len(node.args) != 1) or len(node.args) > 2:
                self.error(node, "expected str.split([separator[, maxsplit]]) or str.join(list[str])")
            types = (Type.STRS,) if method == "join" else (None, Type.INT)
            args = tuple(self.expr(arg, assigned, typ) for arg, typ in zip(node.args, types))
            if method == "split" and args and args[0].type not in {Type.STR, Type.NONE}:
                self.error(node.args[0], "str.split separator must be str or None")
            return Expr("python_method", Type.STR if method == "join" else Type.STRS, method, (receiver, *args))
        self.error(node.func, f"method call '.{method}(...)' is unsupported for this receiver")

    def math_member(self, node):
        return (isinstance(node, ast.Attribute) and isinstance(node.value, ast.Name)
                and node.value.id not in self.local_names and node.value.id in self.parser.math_imports
                and self.parser.math_imports[node.value.id] is None)

    def math_call(self, node, name, assigned):
        if len(node.args) not in MATH_ARITY.get(name, ()) or node.keywords:
            self.error(node, f"unsupported call to math.{name}")
        args = tuple(self.expr(arg, assigned) for arg in node.args)
        if any(arg.type not in NUMERIC for arg in args):
            self.error(node, "math arguments must be int or float")
        typ = (Type.BOOL if name in {"isfinite", "isnan", "isinf"} else
               Type.INT if name in {"ceil", "floor"} else Type.FLOAT)
        return Expr("math_call", typ, name, args)

    def compare(self, node: ast.Compare, assigned: set[str]) -> Expr:
        parts = tuple(self.expr(part, assigned) for part in (node.left, *node.comparators))
        ops = []
        for op, left, right in zip(node.ops, parts, parts[1:]):
            if type(op) in MEMBERSHIP:
                expected = (ELEMENT | SET_ELEMENT).get(right.type)
                if right.type in {Type.STR, Type.STR_INT_DICT}:
                    expected = Type.STR
                if expected is not None:
                    self.expect(node, left.type, expected)
                elif not ((isinstance(right.type, TupleType) and left.type in SCALARS)
                          or (right.type == Type.BYTES and left.type in {Type.INT, Type.BYTES})):
                    self.error(node, "membership requires a supported container and element")
                ops.append(MEMBERSHIP[type(op)])
            else:
                self.expect(node, right.type, left.type)
                symbol = COMPARE.get(type(op))
                if not symbol or (
                    left.type not in NUMERIC | {Type.STR, Type.BYTES}
                    and not (left.type in {Type.BOOL, Type.NONE} and symbol in {"==", "!="})
                ):
                    self.error(node, "unsupported comparison type or operator")
                ops.append(symbol)
        return Expr("compare", Type.BOOL, tuple(ops), parts)

    def expression(self, node: ast.expr, assigned: set[str], hint: ValueType | None) -> Expr:
        if isinstance(node, ast.Constant):
            return self.parser.literal(node, node.value)
        if self.math_member(node) and node.attr in MATH_CONSTANTS:
            return Expr("math_constant", Type.FLOAT, node.attr)
        if isinstance(node, ast.Name):
            if node.id not in self.local_names and self.parser.math_imports.get(node.id) in MATH_CONSTANTS:
                return Expr("math_constant", Type.FLOAT, self.parser.math_imports[node.id])
            if node.id not in assigned:
                if node.id in self.local_names:
                    self.error(node, f"local '{node.id}' may be unassigned")
                self.error(node, f"'{node.id}' is undefined as a value")
            return Expr("variable", self.locals[node.id], node.id)
        if isinstance(node, (ast.List, ast.Set)):
            elements, collections, kind = (ELEMENT, LIST_OF, "list") if isinstance(node, ast.List) else (
                SET_ELEMENT, SET_OF, "set")
            element = elements.get(hint)
            items = []
            for item in node.elts:
                value = self.expr(item, assigned, element)
                element = value.type
                items.append(value)
            if element not in collections:
                self.error(node, f"{kind} literal needs a supported element type (annotate empty collections)")
            return Expr(kind, collections[element], args=tuple(items))
        if isinstance(node, (ast.ListComp, ast.SetComp, ast.DictComp)):
            return self.comprehension(node, assigned, hint)
        if isinstance(node, ast.Tuple):
            items = tuple(self.expr(item, assigned) for item in node.elts)
            if any(item.type not in SCALARS for item in items):
                self.error(node, "tuples require scalar elements")
            return Expr("tuple", TupleType(tuple(item.type for item in items)), args=items)
        if isinstance(node, ast.Dict):
            items = []
            for key, value in zip(node.keys, node.values):
                if key is None:
                    self.error(value, "dict unpacking is unsupported")
                items.extend((self.expr(key, assigned, Type.STR), self.expr(value, assigned, Type.INT)))
            return Expr("dict", Type.STR_INT_DICT, args=tuple(items))
        if isinstance(node, ast.Subscript):
            seq = self.expr(node.value, assigned)
            if isinstance(node.slice, ast.Slice):
                if seq.type not in ELEMENT and seq.type not in {Type.STR, Type.BYTES}:
                    self.error(node, "slicing requires a list, str or bytes")
                limits = tuple(self.expr(part, assigned, Type.INT) if part else Expr("literal", Type.NONE)
                               for part in (node.slice.lower, node.slice.upper, node.slice.step))
                return Expr("slice", seq.type, args=(seq, *limits))
            if seq.type == Type.STR_INT_DICT:
                return Expr("dict_index", Type.INT, args=(seq, self.expr(node.slice, assigned, Type.STR)))
            index = self.expr(node.slice, assigned, Type.INT)
            if isinstance(seq.type, TupleType):
                offset = index.value if index.kind == "literal" else None
                if index.kind == "unary" and index.args[0].kind == "literal":
                    offset = -index.args[0].value if index.value == "-" else index.args[0].value
                if offset is None or not -len(seq.type.items) <= offset < len(seq.type.items):
                    self.error(node.slice, "tuple indexing requires an in-range integer literal")
                item = seq.type.items[offset]
            elif seq.type == Type.STR:
                item = Type.STR
            elif seq.type == Type.BYTES:
                item = Type.INT
            elif seq.type in ELEMENT:
                item = ELEMENT[seq.type]
            else:
                self.error(node, "indexing requires a list, tuple, str or dict[str, int]")
            return Expr("index", item, args=(seq, index))
        if isinstance(node, ast.BinOp):
            return self.binary(node, node.op, self.expr(node.left, assigned), self.expr(node.right, assigned))
        if isinstance(node, ast.UnaryOp):
            if isinstance(node.op, ast.Not):
                return Expr("unary", Type.BOOL, "not", (self.truth(node.operand, assigned),))
            if isinstance(node.op, ast.USub) and isinstance(node.operand, ast.Constant):
                if type(node.operand.value) is int and node.operand.value == 2**63:
                    return Expr("literal", Type.INT, -(2**63))
            item = self.expr(node.operand, assigned)
            op = {ast.USub: "-", ast.UAdd: "+"}.get(type(node.op))
            if not op or item.type not in NUMERIC:
                self.error(node, "unsupported unary operation")
            return Expr("unary", item.type, op, (item,))
        if isinstance(node, ast.BoolOp):
            args = tuple(self.expr(x, assigned, Type.BOOL) for x in node.values)
            return Expr("boolean", Type.BOOL, "and" if isinstance(node.op, ast.And) else "or", args)
        if isinstance(node, ast.Compare):
            return self.compare(node, assigned)
        if isinstance(node, ast.Call):
            if isinstance(node.func, ast.Attribute):
                return self.data_method(node, assigned)
            if isinstance(node.func, ast.Name):
                if (node.func.id == "set" and not node.args and not node.keywords and hint in SET_ELEMENT
                        and self.is_builtin("set")):
                    return Expr("set", hint)
                return self.call(node, assigned)
            self.error(node.func, "expected a direct call to a supported function")
        self.error(node, f"unsupported expression {type(node).__name__}")

    def call(self, node: ast.Call, assigned: set[str]) -> Expr:
        name = node.func.id
        if name in self.local_names:
            if name not in assigned:
                self.error(node.func, f"local '{name}' may be unassigned")
            self.error(node.func, f"calling local variable '{name}' is unsupported")
        if name in self.parser.classes:
            self.error(node.func, f"constructing '{name}' inside compiled code is unsupported")
        if name in self.parser.math_imports:
            return self.math_call(node, self.parser.math_imports[name], assigned)
        if name not in self.signatures and name not in BUILTINS:
            if hasattr(builtins, name):
                self.error(node.func, f"built-in '{name}' is unsupported inside compiled functions")
            self.error(node.func, f"unknown function '{name}'")
        if name in self.signatures:
            target = self.signatures[name]
            self.calls.add(name)
            return self.bound_call(node, assigned, target, "call")
        if node.keywords:
            self.error(node.keywords[0], "keyword arguments are unsupported for this built-in")
        if name in ITERATOR_BUILTINS:
            self.error(node.func, f"built-in '{name}' is supported only as a for-loop iterable")
        args = tuple(self.expr(arg, assigned) for arg in node.args)
        types = [arg.type for arg in args]
        if name == "len" and len(types) == 1 and (
            types[0] in CONTAINERS or isinstance(types[0], TupleType)
        ):
            result = Type.INT
        elif name == "sum" and types in ([Type.INTS], [Type.BOOLS]):
            result = Type.INT
        elif name == "abs" and len(types) == 1 and types[0] in NUMERIC:
            result = types[0]
        elif name in {"min", "max"} and len(types) == 1 and types[0] in ELEMENT:
            result = ELEMENT[types[0]]
        elif name in {"min", "max"} and len(types) == 2 and types[0] == types[1] and types[0] in NUMERIC:
            result = types[0]
        elif name in CONVERSIONS and len(types) <= 1 and (
            name in {"bool", "str"} or all(t in SCALARS for t in types)
        ):
            return Expr("python_builtin", CONVERSIONS[name], name, args)
        elif name in {"any", "all", "sorted"} and len(types) == 1 and (
            types[0] in ELEMENT or types[0] == Type.STR
        ):
            result = Type.BOOL if name != "sorted" else Type.STRS if types[0] == Type.STR else types[0]
            return Expr("python_builtin", result, name, args)
        elif name == "print":
            return Expr("python_builtin", Type.NONE, name, args)
        elif name == "bytes" and (not types or (len(types) == 1 and types[0] in {Type.INT, Type.INTS, Type.BYTES})):
            return Expr("python_builtin", Type.BYTES, name, args)
        elif name == "set" and len(types) == 1 and ITERABLE_ELEMENT.get(types[0]) in SET_OF:
            return Expr("python_builtin", SET_OF[ITERABLE_ELEMENT[types[0]]], name, args)
        else:
            self.error(node, f"unsupported call or argument types for '{name}'")
        return Expr("builtin", result, name, args)

    def is_builtin(self, name):
        return all(name not in namespace for namespace in
                   (self.local_names, self.signatures, self.parser.classes, self.parser.math_imports))

    def bound_call(self, node, assigned, signature, kind):
        params = dict(signature.params)
        names = tuple(params)
        if len(node.args) > len(names):
            self.error(node, f"too many positional arguments for '{signature.name}'")
        supplied = {}
        for name, arg in zip(names, node.args):
            supplied[name] = self.expr(arg, assigned, params[name])
        for keyword in node.keywords:
            name = keyword.arg
            if name not in params:
                self.error(keyword, f"unexpected keyword for '{signature.name}': {name or '**'}")
            if name in supplied:
                self.error(keyword, f"multiple values for parameter '{name}'")
            supplied[name] = self.expr(keyword.value, assigned, params[name])
        defaults = signature.default_values
        for name in names:
            if name not in supplied:
                if name not in defaults:
                    self.error(node, f"missing argument '{name}' for '{signature.name}'")
                supplied[name] = defaults[name]
        positions = {name: i for i, name in enumerate(supplied)}
        order = tuple(positions[name] for name in names)
        return Expr(kind, signature.result, signature.name, tuple(supplied.values()),
                    order if order != tuple(range(len(names))) else ())

    def comprehension(self, node, assigned, hint):
        if len(node.generators) != 1:
            self.error(node, "comprehensions currently support one generator")
        generator = node.generators[0]
        if generator.is_async or not isinstance(generator.target, ast.Name):
            self.error(generator.iter, "comprehensions require one synchronous local loop variable")
        iterable, item_type = self.iterable(generator.iter, assigned)
        name = generator.target.id
        outer_locals, outer_names = self.locals, self.local_names
        self.locals, self.local_names = outer_locals.copy(), outer_names | {name}
        self.locals.pop(name, None)
        try:
            self.bind(generator.target, name, item_type)
            inner = assigned | {name}
            filters = tuple(self.truth(test, inner) for test in generator.ifs)
            if isinstance(node, ast.DictComp):
                args = (self.expr(node.key, inner, Type.STR), self.expr(node.value, inner, Type.INT))
                typ = Type.STR_INT_DICT
            else:
                elements, collections = (ELEMENT, LIST_OF) if isinstance(node, ast.ListComp) else (SET_ELEMENT, SET_OF)
                item = self.expr(node.elt, inner, elements.get(hint))
                if item.type not in collections:
                    self.error(node.elt, "unsupported comprehension element type")
                typ, args = collections[item.type], (item,)
            return Expr("comprehension", typ, Comprehension(name, item_type, iterable, filters), args)
        finally:
            self.locals, self.local_names = outer_locals, outer_names

    def unpack(self, target, typ, assigned):
        if (not isinstance(typ, TupleType) or len(target.elts) != len(typ.items)
                or any(not isinstance(item, ast.Name) for item in target.elts)):
            self.error(target, "unpacking requires one local name per fixed tuple element")
        for item, item_type in zip(target.elts, typ.items):
            self.bind(item, item.id, item_type)
        names = tuple(item.id for item in target.elts)
        assigned.update(names)
        return names

    def iterable(self, node, assigned):
        if (isinstance(node, ast.Call) and isinstance(node.func, ast.Name)
                and node.func.id in ITERATOR_BUILTINS and self.is_builtin(node.func.id)):
            name = node.func.id
            arity = len(node.args)
            if name == "range":
                if node.keywords or not 1 <= arity <= 3:
                    self.error(node, "range expects one to three positional integers")
                return Expr("range", Type.RANGE, args=tuple(self.expr(x, assigned, Type.INT) for x in node.args)), Type.INT
            if node.keywords or (name == "enumerate" and arity not in {1, 2}) or (name == "zip" and not arity):
                self.error(node, "expected enumerate(iterable[, start]) or zip(iterable, ...)")
            args = tuple(self.expr(arg, assigned) for arg in node.args)
            sequences = args[:1] if name == "enumerate" else args
            items = tuple(ITERABLE_ELEMENT.get(arg.type) for arg in sequences)
            if None in items:
                self.error(node, "enumerate and zip require list, set, str or bytes iterables")
            if name == "enumerate":
                if arity == 2:
                    self.expect(node.args[1], args[1].type, Type.INT)
                items = (Type.INT, *items)
            result = TupleType(items)
            return Expr("iterator", result, name, args), result
        seq = self.expr(node, assigned)
        if seq.type in ITERABLE_ELEMENT:
            return seq, ITERABLE_ELEMENT[seq.type]
        self.error(node, "for expects a list, set, str, bytes, range, enumerate or zip")

    def exception_name(self, node):
        if not isinstance(node, ast.Name) or node.id not in EXCEPTIONS or not self.is_builtin(node.id):
            self.error(node, "expected an unshadowed built-in exception type")
        return node.id

    def try_statement(self, node, assigned, depth):
        if node.orelse or node.finalbody:
            self.error(node, "try currently supports except handlers without else or finally")
        self.protected_depths.append(depth)
        try:
            body, normal = self.block(node.body, assigned, depth)
        finally:
            self.protected_depths.pop()
        handlers = []
        exits = [normal] if normal is not None else []
        for index, handler in enumerate(node.handlers):
            if handler.name or (handler.type is None and index != len(node.handlers) - 1):
                self.error(handler, "except aliases are unsupported and a bare except must be last")
            types = handler.type.elts if isinstance(handler.type, ast.Tuple) else (handler.type,)
            names = tuple(self.exception_name(typ) for typ in types if typ is not None)
            if not types:
                self.error(handler, "except requires a nonempty tuple of exception types")
            previous, self.in_handler = self.in_handler, True
            try:
                actions, flow = self.block(handler.body, assigned, depth)
            finally:
                self.in_handler = previous
            handlers.append(Handler(names, actions))
            if flow is not None:
                exits.append(flow)
        return Try(body, tuple(handlers), normal is not None, bool(exits)), set.intersection(*exits) if exits else None

    def block(self, nodes: list[ast.stmt], assigned: set[str], depth: int) -> tuple[tuple[Statement, ...], set[str] | None]:
        flow: set[str] | None = assigned.copy()
        statements = []
        for node in nodes:
            if flow is None:
                self.error(node, "unreachable statement")
            statement, flow = self.statement(node, flow, depth)
            statements.append(statement)
        return tuple(statements), flow

    def statement(self, node: ast.stmt, assigned: set[str], depth: int) -> tuple[Statement, set[str] | None]:
        if isinstance(node, ast.Pass):
            return Pass(), assigned
        if isinstance(node, (ast.Assign, ast.AnnAssign, ast.AugAssign)):
            if isinstance(node, ast.Assign) and (len(node.targets) != 1 or node.type_comment):
                self.error(node, "expected one plain assignment target")
            target = node.targets[0] if isinstance(node, ast.Assign) else node.target
            if isinstance(target, (ast.Tuple, ast.List)) and isinstance(node, ast.Assign):
                value = self.expr(node.value, assigned)
                after = assigned.copy()
                return Unpack(self.unpack(target, value.type, after), value), after
            if isinstance(target, ast.Subscript):
                receiver = self.expr(target.value, assigned)
                if receiver.type == Type.STR_INT_DICT and isinstance(node, ast.Assign):
                    value = self.expr(node.value, assigned, Type.INT)
                    key = self.expr(target.slice, assigned, Type.STR)
                    return SetItem(receiver, key, value), assigned
                self.error(target, "expected a local name or a plain dict item assignment")
            if not isinstance(target, ast.Name) or node.value is None:
                self.error(node, "expected a local name and an initializer")
            hint = self.parser.annotation(node.annotation, node) if isinstance(node, ast.AnnAssign) else self.locals.get(target.id)
            if isinstance(node, ast.AugAssign):
                left = self.expr(target, assigned)
                value = self.binary(node, node.op, left, self.expr(node.value, assigned))
            else:
                value = self.expr(node.value, assigned, hint)
            self.bind(target, target.id, value.type)
            return Assign(target.id, value), assigned | {target.id}
        if isinstance(node, ast.Return):
            result = self.expr(node.value, assigned, self.signature.result) if node.value else Expr("literal", Type.NONE)
            self.expect(node, result.type, self.signature.result)
            return Return(result), None
        if isinstance(node, ast.If):
            condition = self.truth(node.test, assigned)
            yes, after_yes = self.block(node.body, assigned, depth)
            no, after_no = self.block(node.orelse, assigned, depth)
            exits = [path for path in (after_yes, after_no) if path is not None]
            return If(condition, yes, no), set.intersection(*exits) if exits else None
        if isinstance(node, (ast.For, ast.While)):
            if node.orelse:
                self.error(node, "loop else clauses are unsupported")
            target = None
            inside = assigned.copy()
            if isinstance(node, ast.While):
                expr = self.truth(node.test, assigned)
            else:
                expr, typ = self.iterable(node.iter, assigned)
                if node.type_comment:
                    self.error(node, "loop type comments are unsupported")
                if isinstance(node.target, ast.Name):
                    target = node.target.id
                    self.bind(node.target, target, typ)
                    inside.add(target)
                elif isinstance(node.target, (ast.Tuple, ast.List)):
                    target = self.unpack(node.target, typ, inside)
                else:
                    self.error(node.target, "expected a local name or flat tuple unpacking")
            body, _ = self.block(node.body, inside, depth + 1)
            return Loop(target, expr, body), assigned
        if isinstance(node, (ast.Break, ast.Continue)) and depth:
            if self.protected_depths and depth <= self.protected_depths[-1]:
                self.error(node, "break and continue cannot leave a protected try body")
            return Jump("break" if isinstance(node, ast.Break) else "continue"), None
        if isinstance(node, ast.Expr) and isinstance(node.value, ast.Call):
            return self.expr(node.value, assigned), assigned
        if isinstance(node, ast.Try):
            return self.try_statement(node, assigned, depth)
        if isinstance(node, ast.Raise):
            exc = node.exc
            if node.cause:
                self.error(node, "raise from is unsupported")
            if exc is None:
                if not self.in_handler:
                    self.error(node, "bare raise requires an except handler")
                return Raise(None), None
            if isinstance(exc, ast.Call) and (len(exc.args) > 1 or exc.keywords):
                self.error(exc, "raise accepts at most one positional string message")
            name = self.exception_name(exc.func if isinstance(exc, ast.Call) else exc)
            if name in {"UnicodeDecodeError", "UnicodeEncodeError"}:
                self.error(exc, "this exception requires a structured constructor")
            message = self.expr(exc.args[0], assigned, Type.STR) if isinstance(exc, ast.Call) and exc.args else None
            return Raise(name, message), None
        self.error(node, f"unsupported statement {type(node).__name__} in this context")


class MethodChecker(Checker):
    def __init__(self, parser, signatures, signature, kind, fields, methods, constructor):
        super().__init__(parser, signatures, signature)
        self.kind = kind
        self.fields = fields
        self.methods = methods
        self.constructor = constructor
        self.exits = []

    def bind(self, node, name, typ):
        if (name == "self" and self.kind in ("instance", "constructor")) or (name == "cls" and self.kind == "class"):
            self.error(node, f"cannot rebind receiver '{name}'")
        super().bind(node, name, typ)

    def is_field(self, node):
        return (self.kind in ("instance", "constructor") and isinstance(node, ast.Attribute)
                and isinstance(node.value, ast.Name) and node.value.id == "self")

    def expression(self, node, assigned, hint):
        if self.is_field(node):
            if node.attr not in self.fields or (self.kind == "constructor" and "." + node.attr not in assigned):
                self.error(node, f"field '{node.attr}' is undefined or may be uninitialized")
            return Expr("field", self.fields[node.attr], node.attr)
        if isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and (
            (self.kind == "class" and node.func.id == "cls") or
            (self.kind in ("instance", "constructor") and node.func.id == "self")
        ):
            self.error(node, "use return cls(...) in a class factory")
        if isinstance(node, ast.Call) and self.is_field(node.func):
            method = self.methods.get(node.func.attr)
            if self.kind == "constructor" or not method or method[0] != "instance":
                self.error(node, "expected an instance method called from an initialized instance")
            sig = method[1]
            self.calls.add("." + sig.name)
            return self.bound_call(node, assigned, sig, "method_call")
        return super().expression(node, assigned, hint)

    def statement(self, node, assigned, depth):
        if isinstance(node, ast.Pass):
            return Pass(), assigned
        if isinstance(node, ast.Return) and self.signature.result == Type.SELF:
            call = node.value
            if not isinstance(call, ast.Call) or not isinstance(call.func, ast.Name) or call.func.id != "cls":
                self.error(node, "class factory must return cls(...)")
            arguments = self.bound_call(call, assigned, self.constructor, "construct")
            return Return(Expr("construct", Type.SELF, args=arguments.args, order=arguments.order)), None
        if isinstance(node, ast.Return) and self.kind == "constructor":
            self.exits.append((node, assigned))
        if isinstance(node, ast.Expr) and isinstance(node.value, ast.Call) and self.is_field(node.value.func):
            return self.expr(node.value, assigned), assigned
        target = None
        if isinstance(node, ast.Assign) and len(node.targets) == 1 and not node.type_comment:
            target = node.targets[0]
        elif isinstance(node, (ast.AugAssign, ast.AnnAssign)):
            target = node.target
        if not self.is_field(target):
            return super().statement(node, assigned, depth)
        name = target.attr
        self.parser.identifier(name, target)
        if name in self.methods:
            self.error(target, f"field '{name}' conflicts with a method")
        expected = self.fields.get(name)
        if expected is None and self.kind != "constructor":
            self.error(target, f"field '{name}' must be initialized in __init__")
        if isinstance(node, ast.AnnAssign):
            annotation = self.parser.annotation(node.annotation, target)
            if expected is not None:
                self.expect(target, annotation, expected)
            expected = annotation
        if node.value is None:
            self.error(target, "expected a field initializer")
        if isinstance(node, ast.AugAssign):
            value = self.binary(node, node.op, self.expr(target, assigned), self.expr(node.value, assigned))
        else:
            value = self.expr(node.value, assigned, expected)
        if expected is not None:
            self.expect(node.value, value.type, expected)
        if value.type not in (Type.INT, Type.FLOAT, Type.STR, Type.BOOL, Type.NONE):
            self.error(target, "instance fields require int, float, bool, str or None")
        self.fields[name] = value.type
        return SetField(name, value), assigned | {"." + name}


def check_class(parser, signatures, node, earlier_names):
    methods = {}
    for item in body_without_docstring(node.body):
        if isinstance(item, ast.Pass):
            continue
        if not isinstance(item, ast.FunctionDef):
            parser.error(item, "expected a method definition in the class body")
        kind = "constructor" if item.name == "__init__" else "instance"
        if kind != "constructor":
            parser.identifier(item.name, item)
        if item.decorator_list:
            decorators = item.decorator_list
            if (kind == "constructor" or len(decorators) != 1 or not isinstance(decorators[0], ast.Name)
                    or decorators[0].id not in ("classmethod", "staticmethod")):
                parser.error(decorators[0], "supported method decorators are @classmethod and @staticmethod")
            if decorators[0].id in methods or decorators[0].id in earlier_names:
                parser.error(decorators[0], "method decorators must refer to the built-in decorator")
            kind = "class" if decorators[0].id == "classmethod" else "static"
        if item.name in methods:
            parser.error(item, f"duplicate method '{item.name}'")
        methods[item.name] = kind, parser.signature(item, kind, node.name), item

    fields = {}
    init = methods.pop("__init__", None)
    init_sig = init[1] if init else Signature("__init__", (), Type.NONE)
    constructor = Function(init_sig, (), (), True)
    if init:
        checker = MethodChecker(parser, signatures, init_sig, "constructor", fields, methods, init_sig)
        for param, typ in init_sig.params:
            checker.bind(init[2], param, typ)
        body, flow = checker.function_body(init[2])
        if flow is not None:
            checker.exits.append((init[2], flow))
        for exit_node, assigned in checker.exits:
            for field in fields:
                if "." + field not in assigned:
                    parser.error(exit_node, f"field '{field}' may be uninitialized when __init__ returns")
        constructor = Function(init_sig, tuple(checker.locals.items()), body, flow is not None)
    checked = []
    graph = TopologicalSorter()
    for name, (kind, sig, item) in methods.items():
        checker = MethodChecker(parser, signatures, sig, kind, fields, methods, init_sig)
        checked.append(Method(kind, checker.function(item)))
        graph.add(name, *(callee[1:] for callee in checker.calls if callee.startswith(".")))
    try:
        graph.prepare()
    except CycleError as exc:
        parser.error(methods[exc.args[1][0]][2], "recursive method calls are unsupported")
    return NativeClass(node.name, tuple(fields.items()), constructor, tuple(checked))


def analyze(source: str, path: str = "<input>") -> Module:
    parser = Parser(path)
    table = parser.parse(source)
    signatures = {name: sig for name, (sig, _) in table.items()}
    functions = []
    graph = TopologicalSorter()
    for name, (sig, node) in table.items():
        checker = Checker(parser, signatures, sig)
        functions.append(checker.function(node))
        graph.add(name, *checker.calls)
    try:
        graph.prepare()
    except CycleError as exc:
        parser.error(table[exc.args[1][0]][1], "recursive calls are unsupported")
    definitions = {name: node.lineno for name, (_, node) in table.items()}
    definitions.update({name: node.lineno for name, node in parser.classes.items()})
    definitions.update(parser.math_import_lines)
    classes = tuple(
        check_class(parser, signatures, node,
                    {name for name, line in definitions.items() if line < node.lineno})
        for node in parser.classes.values()
    )
    return Module(tuple(functions), classes)

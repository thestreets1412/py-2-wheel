"""Resolve names, check types and lower control flow to typed IR."""
from __future__ import annotations

import ast
from graphlib import CycleError, TopologicalSorter

from .parser import Parser, body_without_docstring
from ..ir.nodes import Assign, Expr, Function, If, Jump, Loop, Module, Return, Signature, Statement
from ..ir.types import ELEMENT, LIST_OF, Type

BINARY = {ast.Add: "+", ast.Sub: "-", ast.Mult: "*", ast.Div: "/", ast.FloorDiv: "//", ast.Mod: "%"}
COMPARE = {ast.Eq: "==", ast.NotEq: "!=", ast.Lt: "<", ast.LtE: "<=", ast.Gt: ">", ast.GtE: ">="}
NUMERIC = {Type.INT, Type.FLOAT}


class Checker:
    def __init__(self, parser: Parser, signatures: dict[str, Signature], signature: Signature):
        self.parser = parser
        self.error = parser.error
        self.signatures = signatures
        self.signature = signature
        self.locals: dict[str, Type] = {}
        self.calls: set[str] = set()

    def bind(self, node: ast.AST, name: str, typ: Type) -> None:
        self.parser.identifier(name, node)
        if name in self.signatures:
            self.error(node, f"variable '{name}' shadows a function")
        if self.locals.setdefault(name, typ) != typ:
            self.error(node, f"variable '{name}' changes type")

    def expect(self, node: ast.AST, actual: Type, expected: Type) -> None:
        if actual != expected:
            self.error(node, f"expected {expected.value}, got {actual.value}")

    def expr(self, node: ast.expr, assigned: set[str], hint: Type | None = None) -> Expr:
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

    def expression(self, node: ast.expr, assigned: set[str], hint: Type | None) -> Expr:
        if isinstance(node, ast.Constant):
            typ = {bool: Type.BOOL, int: Type.INT, float: Type.FLOAT, str: Type.STR, type(None): Type.NONE}.get(type(node.value))
            if typ == Type.STR and any(0xD800 <= ord(c) <= 0xDFFF for c in node.value):
                self.error(node, "string contains a surrogate outside the UTF-8 domain")
            if typ is None:
                self.error(node, "unsupported literal")
            if typ == Type.INT and not -(2**63) <= node.value < 2**63:
                self.error(node, "integer literal outside i64 range")
            return Expr("literal", typ, node.value)
        if isinstance(node, ast.Name):
            if node.id not in assigned:
                self.error(node, f"'{node.id}' is undefined or may be unassigned")
            return Expr("variable", self.locals[node.id], node.id)
        if isinstance(node, ast.List):
            element = ELEMENT.get(hint)
            items = []
            for item in node.elts:
                value = self.expr(item, assigned, element)
                element = value.type
                items.append(value)
            if element not in LIST_OF:
                self.error(node, "list literal needs a supported element type (annotate empty lists)")
            return Expr("list", LIST_OF[element], args=tuple(items))
        if isinstance(node, ast.Subscript):
            seq = self.expr(node.value, assigned)
            if seq.type not in ELEMENT:
                self.error(node, "indexing requires a list")
            return Expr("index", ELEMENT[seq.type], args=(seq, self.expr(node.slice, assigned, Type.INT)))
        if isinstance(node, ast.BinOp):
            return self.binary(node, node.op, self.expr(node.left, assigned), self.expr(node.right, assigned))
        if isinstance(node, ast.UnaryOp):
            if isinstance(node.op, ast.USub) and isinstance(node.operand, ast.Constant):
                if type(node.operand.value) is int and node.operand.value == 2**63:
                    return Expr("literal", Type.INT, -(2**63))
            item = self.expr(node.operand, assigned)
            op = {ast.Not: "not", ast.USub: "-", ast.UAdd: "+"}.get(type(node.op))
            if not op or (item.type != Type.BOOL if op == "not" else item.type not in NUMERIC):
                self.error(node, "unsupported unary operation")
            return Expr("unary", item.type, op, (item,))
        if isinstance(node, ast.BoolOp):
            args = tuple(self.expr(x, assigned, Type.BOOL) for x in node.values)
            return Expr("boolean", Type.BOOL, "and" if isinstance(node.op, ast.And) else "or", args)
        if isinstance(node, ast.Compare):
            if len(node.ops) != 1 or type(node.ops[0]) not in COMPARE:
                self.error(node, "expected one scalar comparison")
            left = self.expr(node.left, assigned)
            right = self.expr(node.comparators[0], assigned, left.type)
            symbol = COMPARE[type(node.ops[0])]
            if left.type not in NUMERIC | {Type.STR} and not (left.type in {Type.BOOL, Type.NONE} and symbol in {"==", "!="}):
                self.error(node, "unsupported comparison type")
            return Expr("compare", Type.BOOL, symbol, (left, right))
        if isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and not node.keywords:
            return self.call(node, assigned)
        self.error(node, f"unsupported expression {type(node).__name__}")

    def call(self, node: ast.Call, assigned: set[str]) -> Expr:
        name = node.func.id
        if name in self.signatures:
            target = self.signatures[name]
            if len(node.args) != len(target.params):
                self.error(node, f"wrong argument count for '{name}'")
            args = tuple(self.expr(arg, assigned, typ) for arg, (_, typ) in zip(node.args, target.params))
            self.calls.add(name)
            return Expr("call", target.result, name, args)
        args = tuple(self.expr(arg, assigned) for arg in node.args)
        types = [arg.type for arg in args]
        if name == "len" and len(types) == 1 and (types[0] in ELEMENT or types[0] == Type.STR):
            result = Type.INT
        elif name == "sum" and types in ([Type.INTS], [Type.BOOLS]):
            result = Type.INT
        elif name == "abs" and len(types) == 1 and types[0] in NUMERIC:
            result = types[0]
        elif name in {"min", "max"} and len(types) == 1 and types[0] in ELEMENT:
            result = ELEMENT[types[0]]
        elif name in {"min", "max"} and len(types) == 2 and types[0] == types[1] and types[0] in NUMERIC:
            result = types[0]
        else:
            self.error(node, f"unsupported call or argument types for '{name}'")
        return Expr("builtin", result, name, args)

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
        if isinstance(node, (ast.Assign, ast.AnnAssign, ast.AugAssign)):
            if isinstance(node, ast.Assign) and (len(node.targets) != 1 or node.type_comment):
                self.error(node, "expected one plain assignment target")
            target = node.targets[0] if isinstance(node, ast.Assign) else node.target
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
            condition = self.expr(node.test, assigned, Type.BOOL)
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
                expr = self.expr(node.test, assigned, Type.BOOL)
            else:
                if not isinstance(node.target, ast.Name) or node.type_comment:
                    self.error(node, "expected one loop variable")
                target = node.target.id
                it = node.iter
                if isinstance(it, ast.Call) and isinstance(it.func, ast.Name) and it.func.id == "range":
                    if it.keywords or not 1 <= len(it.args) <= 3:
                        self.error(it, "range expects one to three positional integers")
                    expr = Expr("range", Type.RANGE, args=tuple(self.expr(x, assigned, Type.INT) for x in it.args))
                    typ = Type.INT
                else:
                    expr = self.expr(it, assigned)
                    if expr.type not in ELEMENT:
                        self.error(it, "for expects a list or range")
                    typ = ELEMENT[expr.type]
                self.bind(node.target, target, typ)
                inside.add(target)
            body, _ = self.block(node.body, inside, depth + 1)
            return Loop(target, expr, body), assigned
        if isinstance(node, (ast.Break, ast.Continue)) and depth:
            return Jump("break" if isinstance(node, ast.Break) else "continue"), None
        self.error(node, f"unsupported statement {type(node).__name__} in this context")


def analyze(source: str, path: str = "<input>") -> Module:
    parser = Parser(path)
    table = parser.parse(source)
    signatures = {name: sig for name, (sig, _) in table.items()}
    functions = []
    graph = TopologicalSorter()
    for name, (sig, node) in table.items():
        checker = Checker(parser, signatures, sig)
        for param, typ in sig.params:
            checker.bind(node, param, typ)
        body, flow = checker.block(body_without_docstring(node.body), set(checker.locals), 0)
        if flow is not None and sig.result != Type.NONE:
            parser.error(node, "function can finish without returning a value")
        functions.append(Function(sig, tuple(checker.locals.items()), body, flow is not None))
        graph.add(name, *checker.calls)
    try:
        graph.prepare()
    except CycleError as exc:
        parser.error(table[exc.args[1][0]][1], "recursive calls are unsupported")
    return Module(tuple(functions))

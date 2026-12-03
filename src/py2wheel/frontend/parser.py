"""Parse without importing or executing the supplied module."""
import ast
import keyword
from typing import NoReturn

from ..diagnostics import CompileError
from ..ir.nodes import Expr, Signature
from ..ir.types import LIST_OF, SCALARS, SET_OF, TupleType, Type, ValueType

ITERATOR_BUILTINS = {"range", "enumerate", "zip"}
BUILTINS = ITERATOR_BUILTINS | {"len", "abs", "min", "max", "sum", "any", "all",
                               "sorted", "int", "float", "str", "bool", "print", "set", "bytes"}
LITERAL_TYPES = {int: Type.INT, float: Type.FLOAT, bool: Type.BOOL, str: Type.STR,
                 bytes: Type.BYTES, type(None): Type.NONE}
MATH_ARITY = {"sqrt": (1,), "log": (1, 2), "log10": (1,), "sin": (1,), "cos": (1,),
              "ceil": (1,), "floor": (1,), "isfinite": (1,), "isnan": (1,), "isinf": (1,)}
MATH_CONSTANTS = {"pi", "e", "tau", "inf", "nan"}


def body_without_docstring(body: list[ast.stmt]) -> list[ast.stmt]:
    if body and isinstance(body[0], ast.Expr) and isinstance(body[0].value, ast.Constant):
        if isinstance(body[0].value.value, str):
            return body[1:]
    return body


class Parser:
    def __init__(self, path: str):
        self.path = path
        self.lines: list[str] = []
        self.classes: dict[str, ast.ClassDef] = {}
        self.math_imports: dict[str, str | None] = {}
        self.math_import_lines: dict[str, int] = {}

    def error(self, node: ast.AST, message: str) -> NoReturn:
        # AST offsets are UTF-8 bytes; publish a one-based Unicode character column.
        prefix = self.lines[node.lineno - 1].encode("utf8")[:node.col_offset]
        raise CompileError(self.path, node.lineno, len(prefix.decode("utf8")) + 1, message)

    def annotation(self, node: ast.expr | None, owner: ast.AST) -> ValueType:
        if isinstance(node, ast.Constant) and node.value is None:
            return Type.NONE
        if isinstance(node, ast.Name) and node.id in ("int", "float", "bool", "str", "bytes"):
            return Type(node.id)
        if isinstance(node, ast.Subscript) and isinstance(node.value, ast.Name) and node.value.id == "list":
            if (element := self.annotation(node.slice, node)) in LIST_OF:
                return LIST_OF[element]
        if isinstance(node, ast.Subscript) and isinstance(node.value, ast.Name) and node.value.id == "set":
            element = self.annotation(node.slice, node)
            if element in SET_OF:
                return SET_OF[element]
            self.error(node, "set annotations require int or str elements")
        if isinstance(node, ast.Subscript) and isinstance(node.value, ast.Name) and node.value.id == "tuple":
            nodes = node.slice.elts if isinstance(node.slice, ast.Tuple) else [node.slice]
            items = tuple(self.annotation(item, node) for item in nodes)
            if all(item in SCALARS for item in items):
                return TupleType(items)
            self.error(node, "tuple annotations require fixed scalar element types")
        if (isinstance(node, ast.Subscript) and isinstance(node.value, ast.Name) and node.value.id == "dict"
                and isinstance(node.slice, ast.Tuple) and len(node.slice.elts) == 2):
            key, value = node.slice.elts
            if isinstance(key, ast.Name) and key.id == "str" and isinstance(value, ast.Name) and value.id == "int":
                return Type.STR_INT_DICT
        self.error(node or owner, "expected a supported scalar, list, tuple, set or dict[str, int] annotation")

    def literal(self, node: ast.AST, value) -> Expr:
        typ = LITERAL_TYPES.get(type(value))
        if typ is None:
            self.error(node, "unsupported literal")
        if typ == Type.INT and not -(2**63) <= value < 2**63:
            self.error(node, "integer literal outside i64 range")
        if typ == Type.STR and any(0xD800 <= ord(c) <= 0xDFFF for c in value):
            self.error(node, "string contains a surrogate outside the UTF-8 domain")
        return Expr("literal", typ, value)

    def default(self, node: ast.expr, typ: ValueType) -> Expr:
        if isinstance(node, ast.Constant):
            value = self.literal(node, node.value)
        elif (isinstance(node, ast.UnaryOp) and isinstance(node.op, (ast.USub, ast.UAdd))
              and isinstance(node.operand, ast.Constant) and type(node.operand.value) in (int, float)):
            number = node.operand.value
            value = self.literal(node, -number if isinstance(node.op, ast.USub) else number)
        else:
            self.error(node, "defaults must be immutable scalar literals")
        if typ != value.type:
            self.error(node, f"default requires {typ.value}, got {value.type.value}")
        return value

    def identifier(self, name: str, node: ast.AST) -> None:
        if not name.isascii():
            self.error(node, f"identifier '{name}' must use ASCII letters, digits or underscores")
        if keyword.iskeyword(name):
            self.error(node, f"'{name}' is a Python keyword")
        if name.startswith("__"):
            self.error(node, f"names starting with '__' are unsupported: '{name}'")

    def signature(self, node: ast.FunctionDef, kind: str = "function", owner: str = "") -> Signature:
        args = node.args
        if (args.kwonlyargs or args.posonlyargs or args.vararg or args.kwarg
                or getattr(node, "type_params", ()) or node.type_comment):
            self.error(node, "generic and special parameters are unsupported")
        parameters = args.args
        receiver = {"constructor": "self", "instance": "self", "class": "cls"}.get(kind)
        if receiver:
            if not parameters or parameters[0].arg != receiver or parameters[0].annotation:
                self.error(node, f"expected an unannotated '{receiver}' as the first parameter")
            parameters = parameters[1:]
        if len(args.defaults) > len(parameters):
            self.error(node, "the receiver cannot have a default")
        params = []
        for arg in parameters:
            self.identifier(arg.arg, arg)
            if (arg.arg[0].isupper() or arg.arg in {"self", "Self", "super", "crate", "_", receiver}
                    or arg.type_comment):
                self.error(arg, f"cannot expose parameter '{arg.arg}' as a native keyword argument; "
                                "use a lowercase name such as 'value'")
            if any(name == arg.arg for name, _ in params):
                self.error(arg, f"duplicate parameter '{arg.arg}'")
            params.append((arg.arg, self.annotation(arg.annotation, arg)))
        if (kind == "class" and isinstance(node.returns, ast.Constant)
                and node.returns.value == owner):
            result = Type.SELF
        else:
            result = self.annotation(node.returns, node)
        if kind == "constructor" and result != Type.NONE:
            self.error(node, "__init__ must return None")
        defaults = tuple(self.default(value, typ) for value, (_, typ) in
                         zip(args.defaults, params[len(params) - len(args.defaults):]))
        return Signature(node.name, tuple(params), result, defaults)

    def math_import(self, node: ast.Import | ast.ImportFrom):
        direct = isinstance(node, ast.Import)
        if not direct and (node.module != "math" or node.level):
            self.error(node, "only allowlisted imports from math are supported")
        for alias in node.names:
            if (direct and alias.name != "math") or (
                not direct and alias.name not in MATH_CONSTANTS and alias.name not in MATH_ARITY
            ):
                self.error(alias, "only allowlisted imports from math are supported")
            name = alias.asname or alias.name
            self.identifier(name, alias)
            if name in self.math_imports:
                self.error(alias, f"duplicate definition '{name}'")
            self.math_imports[name] = None if direct else alias.name
            self.math_import_lines[name] = node.lineno
            yield name

    def parse(self, source: str) -> dict[str, tuple[Signature, ast.FunctionDef]]:
        self.lines = source.replace("\r\n", "\n").replace("\r", "\n").split("\n")
        try:
            tree = ast.parse(source, self.path, type_comments=True)
        except SyntaxError as exc:
            raise CompileError(self.path, exc.lineno or 1, exc.offset or 1, exc.msg) from exc
        table = {}
        self.classes = {}
        self.math_imports = {}
        self.math_import_lines = {}
        for node in body_without_docstring(tree.body):
            if isinstance(node, (ast.Import, ast.ImportFrom)):
                for name in self.math_import(node):
                    if name in table or name in self.classes:
                        self.error(node, f"duplicate definition '{name}'")
                continue
            if not isinstance(node, (ast.FunctionDef, ast.ClassDef)):
                self.error(node, "expected a typed function or class definition at module scope")
            self.identifier(node.name, node)
            if node.name in table or node.name in self.classes or node.name in self.math_imports:
                self.error(node, f"duplicate definition '{node.name}'")
            if isinstance(node, ast.ClassDef):
                if node.bases or node.keywords or node.decorator_list or getattr(node, "type_params", ()):
                    self.error(node, "inheritance, class decorators and generic classes are unsupported")
                self.classes[node.name] = node
            else:
                if node.decorator_list:
                    self.error(node, "decorators on module functions are unsupported")
                table[node.name] = self.signature(node), node
        if not table and not self.classes:
            raise CompileError(self.path, 1, 1, "expected at least one typed function or class")
        return table

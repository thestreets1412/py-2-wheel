"""Parse without importing or executing the supplied module."""
import ast
import keyword
from typing import NoReturn

from ..diagnostics import CompileError
from ..ir.nodes import Signature
from ..ir.types import LIST_OF, Type

BUILTINS = {"range", "len", "abs", "min", "max", "sum"}
RESERVED = BUILTINS | {"int", "float", "bool", "str", "list"}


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

    def error(self, node: ast.AST, message: str) -> NoReturn:
        # AST offsets are UTF-8 bytes; publish a one-based Unicode character column.
        prefix = self.lines[node.lineno - 1].encode("utf8")[:node.col_offset]
        raise CompileError(self.path, node.lineno, len(prefix.decode("utf8")) + 1, message)

    def annotation(self, node: ast.expr | None, owner: ast.AST) -> Type:
        if isinstance(node, ast.Constant) and node.value is None:
            return Type.NONE
        if isinstance(node, ast.Name) and node.id in ("int", "float", "bool", "str"):
            return Type(node.id)
        if isinstance(node, ast.Subscript) and isinstance(node.value, ast.Name) and node.value.id == "list":
            if (element := self.annotation(node.slice, node)) in LIST_OF:
                return LIST_OF[element]
        self.error(node or owner, "expected annotation int, float, bool, str, None or a supported list[T]")

    def identifier(self, name: str, node: ast.AST) -> None:
        if not name.isascii() or keyword.iskeyword(name) or name in RESERVED or name.startswith("__"):
            self.error(node, f"unsupported or reserved name '{name}'")

    def signature(self, node: ast.FunctionDef, kind: str = "function", owner: str = "") -> Signature:
        args = node.args
        if (args.defaults or args.kwonlyargs or args.posonlyargs or args.vararg or args.kwarg
                or getattr(node, "type_params", ()) or node.type_comment):
            self.error(node, "generic, optional and special parameters are unsupported")
        parameters = args.args
        receiver = {"constructor": "self", "instance": "self", "class": "cls"}.get(kind)
        if receiver:
            if not parameters or parameters[0].arg != receiver or parameters[0].annotation:
                self.error(node, f"expected an unannotated '{receiver}' as the first parameter")
            parameters = parameters[1:]
        params = []
        for arg in parameters:
            self.identifier(arg.arg, arg)
            if (arg.arg[0].isupper() or arg.arg in {"self", "Self", "super", "crate", "_", receiver}
                    or arg.type_comment):
                self.error(arg, "unsupported binding parameter")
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
        return Signature(node.name, tuple(params), result)

    def parse(self, source: str) -> dict[str, tuple[Signature, ast.FunctionDef]]:
        self.lines = source.replace("\r\n", "\n").replace("\r", "\n").split("\n")
        try:
            tree = ast.parse(source, self.path, type_comments=True)
        except SyntaxError as exc:
            raise CompileError(self.path, exc.lineno or 1, exc.offset or 1, exc.msg) from exc
        table = {}
        self.classes = {}
        for node in body_without_docstring(tree.body):
            if not isinstance(node, (ast.FunctionDef, ast.ClassDef)):
                self.error(node, "expected a typed function or class definition at module scope")
            self.identifier(node.name, node)
            if node.name in table or node.name in self.classes:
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

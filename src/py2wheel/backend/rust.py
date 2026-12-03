"""Deterministic Rust emitter. Only validated IR reaches this module."""
from pathlib import Path

from ..ir.nodes import (Assign, Expr, Function, If, Jump, Loop, Module, NativeClass, Pass,
                        Raise, Return, SetField, SetItem, Statement, Try, Unpack)
from ..ir.types import ELEMENT, ITERABLE_ELEMENT, SET_ELEMENT, TupleType, Type

RUST = {Type.INT: "i64", Type.FLOAT: "f64", Type.BOOL: "bool", Type.STR: "String", Type.NONE: "()"}
RUST.update({seq: "Py<pyo3::types::PyList>" for seq in ELEMENT})
RUST[Type.SELF] = "Self"
RUST[Type.STR_INT_DICT] = "rt::Dict"
RUST[Type.BYTES] = "Py<pyo3::types::PyBytes>"
RUST.update({typ: "Py<pyo3::types::PySet>" for typ in SET_ELEMENT})


def rust_type(typ):
    return "Py<pyo3::types::PyTuple>" if isinstance(typ, TupleType) else RUST[typ]


def read_value(typ, bound):
    if typ in ELEMENT:
        return f"rt::input_list({bound}, rt::input_{ELEMENT[typ].value})"
    if typ in SET_ELEMENT:
        return f"rt::input_set({bound}, rt::input_{SET_ELEMENT[typ].value})"
    if typ == Type.STR_INT_DICT:
        return f"rt::input_dict({bound})"
    if isinstance(typ, TupleType):
        checks = " ".join(f"rt::input_{item.value.lower()}(&tuple.get_item({i})?)?;"
                          for i, item in enumerate(typ.items))
        return (f"{{ let tuple = rt::input_tuple({bound}, {len(typ.items)})?; "
                f"{checks} Ok::<_, PyErr>(tuple.unbind()) }}")
    return f"rt::input_{typ.value.lower()}({bound})"


def py_objects(args, children):
    return ", ".join(
        f"{{ {arg}; py.None().into_bound(py) }}" if child.type == Type.NONE
        else f"rt::object(py, {arg})?"
        for arg, child in zip(args, children)
    )


def py_tuple(objects):
    return (f"pyo3::types::PyTuple::new(py, [{objects}])?" if objects
            else "pyo3::types::PyTuple::empty(py)")


def compare_chain(ops, args, children):
    def pair(i):
        op = ops[i]
        left, right = f"cmp_{i}", f"cmp_{i+1}"
        if op in {"in", "not in"}:
            items = py_objects([f"&{left}", f"&{right}"], children[i:i+2])
            test = (f"Python::attach(|py| -> PyResult<bool> {{ let [needle, haystack] = [{items}]; "
                    "haystack.contains(needle) })?")
            return f"!({test})" if op == "not in" else test
        if children[i].type == Type.BYTES:
            names = {"==": "Eq", "!=": "Ne", "<": "Lt", "<=": "Le", ">": "Gt", ">=": "Ge"}
            return (f"Python::attach(|py| {left}.bind(py).rich_compare({right}.bind(py), "
                    f"pyo3::basic::CompareOp::{names[op]})?.is_truthy())?")
        return f"{left} {op} {right}"

    rest = ""
    for i in reversed(range(len(ops))):
        test = pair(i)
        if rest:
            test += " && " + rest
        rest = f"{{ let cmp_{i+1} = {args[i+1]}; {test} }}"
    return f"{{ let cmp_0 = {args[0]}; {rest} }}"


def expression(expr: Expr) -> str:
    kind, typ, value = expr.kind, expr.type, expr.value
    args = [expression(child) for child in expr.args]
    if kind in ("variable", "field"):
        name = f"v_{value}" if kind == "variable" else f"self.field_{value}"
        if typ in ELEMENT or typ in SET_ELEMENT or typ in {Type.STR_INT_DICT, Type.BYTES} or isinstance(typ, TupleType):
            return f"Python::attach(|py| {name}.clone_ref(py))"
        return f"{name}.clone()" if typ == Type.STR else name
    if kind == "literal":
        if typ == Type.STR:
            # Rust Unicode escapes also cover quotes, backslashes and control characters.
            literal = "".join(f"\\u{{{ord(c):x}}}" for c in value)
            return f'String::from("{literal}")'
        if typ == Type.BYTES:
            values = ", ".join(str(byte) for byte in value)
            return f"Python::attach(|py| pyo3::types::PyBytes::new(py, &[{values}]).unbind())"
        if typ == Type.NONE:
            return "()"
        if typ == Type.BOOL:
            return str(value).lower()
        if typ == Type.INT:
            return "i64::MIN" if value == -(2**63) else f"({value}_i64)"
        if value == float("inf"):
            return "f64::INFINITY"
        if value == -float("inf"):
            return "f64::NEG_INFINITY"
        return f"({value!r}_f64)"
    if kind in {"list", "tuple", "set"}:
        objects = py_objects(args, expr.args)
        if kind == "tuple":
            value = py_tuple(objects)
        elif kind == "set":
            value = (f"pyo3::types::PySet::new(py, [{objects}])?" if objects
                     else "pyo3::types::PySet::empty(py)?")
        elif objects:
            value = f"pyo3::types::PyList::new(py, [{objects}])?"
        else:
            value = "pyo3::types::PyList::empty(py)"
        return f"Python::attach(|py| Ok::<_, PyErr>(({value}).unbind()))?"
    if kind == "comprehension":
        empty = "dict" if typ == Type.STR_INT_DICT else "set" if typ in SET_ELEMENT else "list"
        initial = expression(Expr(empty, typ))
        body = (Expr("collect_item", typ, args=expr.args),)
        if value.filters:
            condition = Expr("boolean", Type.BOOL, "and", value.filters)
            body = (If(condition, body, ()),)
        loop = Loop(value.target, value.iterable, body, scoped=True)
        return "{ let collection = " + initial + "; " + " ".join(statements((loop,))) + " collection }"
    if kind == "collect_item":
        if typ == Type.STR_INT_DICT:
            return (f"{{ let key = {args[0]}; let value = {args[1]}; "
                    "Python::attach(|py| collection.bind(py).set_item(key, value))? }")
        method = "add" if typ in SET_ELEMENT else "append"
        return f"{{ let item = {args[0]}; Python::attach(|py| collection.bind(py).{method}(item))? }}"
    if kind in {"math_call", "math_constant"}:
        item = f'py.import("math")?.getattr("{value}")'
        if kind == "math_call":
            item += f"?.call1({py_tuple(py_objects(args, expr.args))})"
        return f"Python::attach(|py| {{ let result = {item}?; {read_value(typ, '&result')} }})?"
    if kind == "dict":
        entries = ", ".join(f"({key}, {item})" for key, item in zip(args[::2], args[1::2]))
        return f"rt::dict_literal([{entries}])?"
    if kind in {"dict_index", "dict_get"}:
        return f"rt::{kind}({', '.join(args)})?"
    if kind == "strip":
        return f"rt::strip(&{args[0]})"
    if kind == "truth":
        if expr.args[0].type == Type.STR:
            return f"(!({args[0]}).is_empty())"
        if expr.args[0].type == Type.BYTES:
            return f"{{ let value = {args[0]}; Python::attach(|py| !value.bind(py).as_bytes().is_empty()) }}"
        return f"{{ let value = {args[0]}; Python::attach(|py| !value.bind(py).is_empty()) }}"
    if kind in {"index", "slice", "python_method", "python_builtin", "iterator"}:
        if kind in {"python_builtin", "iterator"}:
            params = py_tuple(py_objects(args, expr.args))
            call = f'rt::builtin(py, "{value}", {params})'
        else:
            receiver = f"rt::object(py, {args[0]})?"
            if kind == "index":
                call = f"{receiver}.get_item({args[1]})"
            elif kind == "slice":
                params = py_tuple(py_objects(args[1:], expr.args[1:]))
                call = f'{receiver}.get_item(rt::builtin(py, "slice", {params})?)'
            else:
                params = py_tuple(py_objects(args[1:], expr.args[1:]))
                call = f'{receiver}.call_method1("{value}", {params})'
        read = "Ok::<_, PyErr>(result.unbind())" if kind == "iterator" else read_value(typ, "&result")
        return f"Python::attach(|py| {{ let result = {call}?; {read} }})?"
    if kind == "binary":
        a, b = args
        if typ == Type.STR:
            return f"({a} + ({b}).as_str())"
        if typ == Type.INT and value in {"+", "-", "*"}:
            method = {"+": "checked_add", "-": "checked_sub", "*": "checked_mul"}[value]
            return f"rt::checked(({a}).{method}({b}))?"
        if value in {"/", "//", "%"}:
            helper = {"//": "floor", "%": "modulo", "/": "int_div" if expr.args[0].type == Type.INT else "float_div"}[value]
            return f"rt::{helper}({a}, {b})?"
        return f"({a} {value} {b})"
    if kind == "unary":
        if value == "-" and typ == Type.INT:
            return f"rt::checked(({args[0]}).checked_neg())?"
        return args[0] if value == "+" else f"({'!' if value == 'not' else '-'}{args[0]})"
    if kind == "boolean":
        return "(" + (" && " if value == "and" else " || ").join(args) + ")"
    if kind == "compare":
        return compare_chain(value, args, expr.args)
    if kind in {"call", "construct", "method_call"}:
        target = {"call": f"f_{value}", "construct": "Self::create", "method_call": f"self.method_{value}"}[kind]
        if expr.order or kind == "method_call":
            # Evaluate arguments in source order before reordering or borrowing self.
            temps = [f"a{i}" for i in range(len(args))]
            bindings = " ".join(f"let {v} = {arg};" for v, arg in zip(temps, args))
            ordered = [temps[i] for i in expr.order] if expr.order else temps
            return f"{{ {bindings} {target}({', '.join(ordered)})? }}"
        return f"{target}({', '.join(args)})?"
    if kind == "range":
        params = (["0_i64"] + args if len(args) == 1 else args).copy()
        if len(params) == 2:
            params.append("1_i64")
        return f"rt::range({', '.join(params)})?"
    if kind == "builtin":
        a = args[0]
        if value == "len":
            if expr.args[0].type == Type.STR:
                return f"(({a}).chars().count() as i64)"
            if expr.args[0].type == Type.BYTES:
                return f"{{ let value = {a}; Python::attach(|py| value.bind(py).as_bytes().len() as i64) }}"
            return f"{{ let value = {a}; Python::attach(|py| value.bind(py).len() as i64) }}"
        if value == "abs":
            return f"rt::checked(({a}).checked_abs())?" if typ == Type.INT else f"({a}).abs()"
        if value == "sum":
            if expr.args[0].type == Type.INTS:
                return f"rt::sum_int(&rt::list_values(&{a}, rt::input_int)?)?"
            return f"rt::sum_bool(&rt::list_values(&{a}, rt::input_bool)?)"
        if value in {"min", "max"}:
            items = (f"rt::list_values(&{a}, rt::input_{typ.value})?" if len(args) == 1
                     else f"[{', '.join(args)}]")
            return f"rt::extreme(&{items}, {str(value == 'min').lower()})?"
    raise AssertionError(f"unknown IR expression {expr!r}")


def unpack_lines(names, typ, value, pad):
    result = [f"{pad}let unpack = {value};"]
    if names:
        items = ", ".join(f"rt::input_{item.value.lower()}(&unpack.bind(py).get_item({i})?)?"
                          for i, item in enumerate(typ.items))
        result.append(f"{pad}let values = Python::attach(|py| Ok::<_, PyErr>(({items},)))?;")
        result.extend(f"{pad}v_{name} = values.{i};" for i, name in enumerate(names))
    return result


def statements(body: tuple[Statement, ...], level: int = 1, protected: bool = False) -> list[str]:
    lines = []
    pad = "    " * level
    for stmt in body:
        if isinstance(stmt, Pass):
            continue
        if isinstance(stmt, Assign):
            lines.append(f"{pad}v_{stmt.name} = {expression(stmt.value)};")
        elif isinstance(stmt, SetField):
            lines.append(f"{pad}self.field_{stmt.name} = {expression(stmt.value)};")
        elif isinstance(stmt, SetItem):
            args = ", ".join(expression(arg) for arg in (stmt.value, stmt.receiver, stmt.key))
            lines.append(f"{pad}rt::dict_set({args})?;")
        elif isinstance(stmt, Unpack):
            lines.append(pad + "{")
            lines.extend(unpack_lines(stmt.names, stmt.value.type, expression(stmt.value), pad + "    "))
            lines.append(pad + "}")
        elif isinstance(stmt, Expr):
            lines.append(f"{pad}{expression(stmt)};")
        elif isinstance(stmt, Return):
            value = expression(stmt.value)
            lines.append(f"{pad}return Ok({'Some(' + value + ')' if protected else value});")
        elif isinstance(stmt, Raise):
            if stmt.exception is None:
                lines.append(f"{pad}return Err(Python::attach(|py| caught.clone_ref(py)));")
            else:
                args = f"({expression(stmt.message)},)" if stmt.message else "()"
                lines.append(f"{pad}return Err(pyo3::exceptions::Py{stmt.exception}::new_err({args}));")
        elif isinstance(stmt, Try):
            lines.append(f"{pad}let attempt = (|| -> PyResult<Option<_>> {{")
            lines.extend(statements(stmt.body, level + 1, protected=True))
            if stmt.body_falls_through:
                lines.append(f"{pad}    Ok(None)")
            lines.append(f"{pad}}})();")
            returned = "Some(value)" if protected else "value"
            lines.extend([f"{pad}match attempt {{",
                          f"{pad}    Ok(Some(value)) => return Ok({returned}),",
                          f"{pad}    Ok(None) => {{}},"])
            for handler in stmt.handlers:
                types = " || ".join(f"caught.is_instance_of::<pyo3::exceptions::Py{name}>(py)"
                                    for name in handler.exceptions)
                guard = f" if Python::attach(|py| {types})" if types else ""
                lines.append(f"{pad}    Err(caught){guard} => {{")
                lines.extend(statements(handler.body, level + 2, protected))
                lines.append(f"{pad}    }},")
            if stmt.handlers[-1].exceptions:
                lines.append(f"{pad}    Err(caught) => return Err(caught),")
            lines.append(f"{pad}}}")
            if not stmt.falls_through:
                lines.append(f'{pad}unreachable!("all try/except paths terminate");')
        elif isinstance(stmt, Jump):
            lines.append(f"{pad}{stmt.kind};")
        elif isinstance(stmt, If):
            lines.append(f"{pad}if {expression(stmt.condition)} {{")
            lines.extend(statements(stmt.yes, level + 1, protected))
            if stmt.no:
                lines.append(f"{pad}}} else {{")
                lines.extend(statements(stmt.no, level + 1, protected))
            lines.append(pad + "}")
        elif isinstance(stmt, Loop):
            expr = expression(stmt.expression)
            body = statements(stmt.body, level + 1, protected)
            binding = "let " if stmt.scoped else ""
            if stmt.target is None:
                lines.append(f"{pad}while {expr} {{")
            elif stmt.expression.type == Type.RANGE:
                lines.extend([f"{pad}for item in {expr} {{", f"{pad}    {binding}v_{stmt.target} = item;"])
            else:
                lines.extend([f"{pad}let iterator = Python::attach(|py| rt::iterate({expr}, py))?;",
                              f"{pad}while let Some(item) = rt::next(&iterator)? {{"])
                seq = stmt.expression
                typ = seq.type if seq.kind == "iterator" else ITERABLE_ELEMENT[seq.type]
                read = read_value(typ, "item.bind(py)")
                value = f"Python::attach(|py| {{ {read} }})?"
                if isinstance(stmt.target, tuple):
                    lines.extend(unpack_lines(stmt.target, typ, value, pad + "    "))
                else:
                    lines.append(f"{pad}    {binding}v_{stmt.target} = {value};")
            lines.extend(body)
            lines.append(pad + "}")
        else:
            raise AssertionError(stmt)
    return lines


def has_try(body):
    return any(isinstance(stmt, Try) or
               (isinstance(stmt, If) and (has_try(stmt.yes) or has_try(stmt.no))) or
               (isinstance(stmt, Loop) and has_try(stmt.body)) for stmt in body)


def empty_value(typ):
    if typ in ELEMENT:
        return expression(Expr("list", typ))
    if typ in SET_ELEMENT:
        return expression(Expr("set", typ))
    if typ == Type.STR_INT_DICT:
        return expression(Expr("dict", typ))
    if isinstance(typ, TupleType):
        return expression(Expr("tuple", typ))
    if typ == Type.BYTES:
        return expression(Expr("literal", typ, b""))
    return "Default::default()"


def core_function(fn: Function, kind: str = "function") -> str:
    sig = fn.signature
    params = [f"mut v_{name}: {rust_type(typ)}" for name, typ in sig.params]
    if kind in ("instance", "constructor"):
        params.insert(0, "&mut self")
    prefix = "f_" if kind == "function" else "method_"
    lines = [f"fn {prefix}{sig.name}({', '.join(params)}) -> PyResult<{rust_type(sig.result)}> {{"]
    protected = has_try(fn.body)
    for name, typ in fn.locals:
        if name not in dict(sig.params):
            # Rust closures require captured locals to have storage before the try.
            initializer = f" = {empty_value(typ)}" if protected else ""
            lines.append(f"    let mut v_{name}: {rust_type(typ)}{initializer};")
    lines.extend(statements(fn.body))
    if fn.falls_through:
        lines.append("    Ok(())")
    return "\n".join([*lines, "}"])


def binding(fn: Function, kind: str = "function") -> str:
    sig = fn.signature
    defaults = sig.default_values
    params = [f"r#{name}: " + ("Py<PyAny>" if name in defaults else "&Bound<'_, PyAny>")
              for name, _ in sig.params]
    result = rust_type(sig.result)
    if kind == "instance":
        params.insert(0, "&mut self")
    elif kind == "class":
        params.insert(0, "__p2w_cls: &Bound<'_, pyo3::types::PyType>")
    attrs = {
        "function": [f'#[pyfunction(name = "{sig.name}")]'],
        "constructor": ["#[new]"],
        "class": ["#[classmethod]"],
        "static": ["#[staticmethod]"],
        "instance": [],
    }[kind]
    if kind in ("instance", "static", "class"):
        attrs.append(f'#[pyo3(name = "{sig.name}")]')
    if defaults:
        params_meta = []
        for name, _ in sig.params:
            entry = f"r#{name}"
            if name in defaults:
                value = defaults[name]
                obj = "py.None()" if value.type == Type.NONE else (
                    f'rt::object(py, {expression(value)}).expect("scalar default").unbind()'
                )
                entry += f" = Python::attach(|py| {obj})"
            params_meta.append(entry)
        attrs.append(f"#[pyo3(signature = ({', '.join(params_meta)}))]")
    if kind == "constructor":
        result = "Self"
    lines = [*attrs, f"fn wrap_{sig.name}({', '.join(params)}) -> PyResult<{result}> {{"]
    args = []
    for name, typ in sig.params:
        local = f"__p2w_arg_{name}"
        read = (f"Python::attach(|py| {{ {read_value(typ, f'r#{name}.bind(py)')} }})"
                if name in defaults else read_value(typ, f"r#{name}"))
        lines.append(f"    let {local} = {read}?;")
        args.append(local)
    target = {"function": f"crate::f_{sig.name}", "constructor": "Self::create",
              "instance": f"self.method_{sig.name}", "class": f"Self::method_{sig.name}",
              "static": f"Self::method_{sig.name}"}[kind]
    call = f"{target}({', '.join(args)})"
    lines.append(f"    {call}")
    return "\n".join([*lines, "}"])


def class_code(cls: NativeClass, module_name: str) -> str:
    native = "Class_" + cls.name
    init = cls.constructor
    params = ", ".join(f"v_{n}: {rust_type(t)}" for n, t in init.signature.params)
    arguments = ", ".join("v_" + n for n, _ in init.signature.params)
    lines = [f'#[pyclass(name = "{cls.name}", module = "{module_name}")]', "#[derive(Default)]",
             f"struct {native} {{"]
    lines.extend(f"    field_{n}: {RUST[t]}," for n, t in cls.fields)
    lines.extend(["}", f"impl {native} {{", core_function(init, "constructor"),
                  f"fn create({params}) -> PyResult<Self> {{", "    let mut instance = Self::default();",
                  f"    instance.method___init__({arguments})?;", "    Ok(instance)", "}"])
    lines.extend(core_function(m.function, m.kind) for m in cls.methods)
    lines.extend(["}", "#[pymethods]", f"impl {native} {{", binding(init, "constructor")])
    for n, typ in cls.fields:
        value = f"self.field_{n}" + (".clone()" if typ == Type.STR else "")
        lines.extend(["#[getter]", f'#[pyo3(name = "{n}")]', f"fn read_{n}(&self) -> {RUST[typ]} {{ {value} }}",
                      "#[setter]", f'#[pyo3(name = "{n}")]', f"fn write_{n}(&mut self, value: &Bound<'_, PyAny>) -> PyResult<()> {{",
                      f"    self.field_{n} = rt::input_{typ.value.lower()}(value)?;", "    Ok(())", "}"])
    lines.extend(binding(m.function, m.kind) for m in cls.methods)
    return "\n".join([*lines, "}"])


def generate(module: Module, name: str) -> str:
    from ..config import module_name

    module_name(name)
    parts = ["#![allow(unused_parens, unused_mut, unused_variables, unused_assignments, non_snake_case)]",
             "use pyo3::prelude::*;", "#[allow(dead_code)]\nmod rt {\n" + Path(__file__).with_name("runtime.rs").read_text(encoding="utf8") + "}"]
    for fn in module.functions:
        parts.extend([core_function(fn), binding(fn)])
    parts.extend(class_code(cls, name) for cls in module.classes)
    registration = [f'#[pymodule(name = "{name}")]',
                    "fn extension(m: &Bound<'_, PyModule>) -> PyResult<()> {"]
    for fn in module.functions:
        registration.append(f"    m.add_function(wrap_pyfunction!(wrap_{fn.signature.name}, m)?)?;")
    registration.extend(f"    m.add_class::<Class_{cls.name}>()?;" for cls in module.classes)
    parts.append("\n".join([*registration, "    Ok(())", "}"]))
    return "\n\n".join(parts) + "\n"

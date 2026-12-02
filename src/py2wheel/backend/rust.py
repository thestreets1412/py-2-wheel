"""Deterministic Rust emitter. Only validated IR reaches this module."""
from pathlib import Path

from ..ir.nodes import Assign, Expr, Function, If, Jump, Loop, Module, NativeClass, Pass, Return, SetField, Statement
from ..ir.types import ELEMENT, Type

RUST = {Type.INT: "i64", Type.FLOAT: "f64", Type.BOOL: "bool", Type.STR: "String", Type.NONE: "()"}
RUST.update({seq: f"rt::List<{RUST[item]}>" for seq, item in ELEMENT.items()})
RUST[Type.SELF] = "Self"


def expression(expr: Expr) -> str:
    kind, typ, value = expr.kind, expr.type, expr.value
    args = [expression(child) for child in expr.args]
    if kind in ("variable", "field"):
        name = f"v_{value}" if kind == "variable" else f"self.field_{value}"
        return f"{name}.clone()" if typ in ELEMENT or typ == Type.STR else name
    if kind == "literal":
        if typ == Type.STR:
            # Rust Unicode escapes also cover quotes, backslashes and control characters.
            literal = "".join(f"\\u{{{ord(c):x}}}" for c in value)
            return f'String::from("{literal}")'
        if typ == Type.NONE:
            return "()"
        if typ == Type.BOOL:
            return str(value).lower()
        if typ == Type.INT:
            return "i64::MIN" if value == -(2**63) else f"({value}_i64)"
        if value == float("inf"):
            return "f64::INFINITY"
        return f"({value!r}_f64)"
    if kind == "list":
        return f"std::rc::Rc::new(vec![{', '.join(args)}])"
    if kind == "index":
        return f"rt::index(&{args[0]}, {args[1]})?"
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
        return f"({args[0]} {value} {args[1]})"
    if kind == "call":
        return f"f_{value}({', '.join(args)})?"
    if kind == "construct":
        return f"Self::create({', '.join(args)})?"
    if kind == "method_call":
        # Evaluate nested calls before borrowing the receiver for the outer call.
        temps = [f"a{i}" for i in range(len(args))]
        bindings = " ".join(f"let {v} = {arg};" for v, arg in zip(temps, args))
        return f"{{ {bindings} self.method_{value}({', '.join(temps)})? }}"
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
            return f"(({a}).len() as i64)"
        if value == "abs":
            return f"rt::checked(({a}).checked_abs())?" if typ == Type.INT else f"({a}).abs()"
        if value == "sum":
            return f"rt::sum_int(&{a})?" if expr.args[0].type == Type.INTS else f"rt::sum_bool(&{a})"
        if value in {"min", "max"}:
            items = a if len(args) == 1 else f"[{', '.join(args)}]"
            return f"rt::extreme(&{items}, {str(value == 'min').lower()})?"
    raise AssertionError(f"unknown IR expression {expr!r}")


def statements(body: tuple[Statement, ...], level: int = 1) -> list[str]:
    lines = []
    pad = "    " * level
    for stmt in body:
        if isinstance(stmt, Pass):
            continue
        if isinstance(stmt, Assign):
            lines.append(f"{pad}v_{stmt.name} = {expression(stmt.value)};")
        elif isinstance(stmt, SetField):
            lines.append(f"{pad}self.field_{stmt.name} = {expression(stmt.value)};")
        elif isinstance(stmt, Expr):
            lines.append(f"{pad}{expression(stmt)};")
        elif isinstance(stmt, Return):
            lines.append(f"{pad}return Ok({expression(stmt.value)});")
        elif isinstance(stmt, Jump):
            lines.append(f"{pad}{stmt.kind};")
        elif isinstance(stmt, If):
            lines.append(f"{pad}if {expression(stmt.condition)} {{")
            lines.extend(statements(stmt.yes, level + 1))
            if stmt.no:
                lines.append(f"{pad}}} else {{")
                lines.extend(statements(stmt.no, level + 1))
            lines.append(pad + "}")
        elif isinstance(stmt, Loop):
            expr = expression(stmt.expression)
            if stmt.target is None:
                lines.append(f"{pad}while {expr} {{")
            else:
                iterator = expr if stmt.expression.type == Type.RANGE else f"({expr}).iter().copied()"
                lines.extend([f"{pad}for item in {iterator} {{", f"{pad}    v_{stmt.target} = item;"])
            lines.extend(statements(stmt.body, level + 1))
            lines.append(pad + "}")
        else:
            raise AssertionError(stmt)
    return lines


def core_function(fn: Function, kind: str = "function") -> str:
    sig = fn.signature
    params = [f"mut v_{name}: {RUST[typ]}" for name, typ in sig.params]
    if kind in ("instance", "constructor"):
        params.insert(0, "&mut self")
    prefix = "f_" if kind == "function" else "method_"
    lines = [f"fn {prefix}{sig.name}({', '.join(params)}) -> PyResult<{RUST[sig.result]}> {{"]
    for name, typ in fn.locals:
        if name not in dict(sig.params):
            lines.append(f"    let mut v_{name}: {RUST[typ]};")
    lines.extend(statements(fn.body))
    if fn.falls_through:
        lines.append("    Ok(())")
    return "\n".join([*lines, "}"])


def binding(fn: Function, kind: str = "function") -> str:
    sig = fn.signature
    params = [f"r#{name}: &Bound<'_, PyAny>" for name, _ in sig.params]
    result = RUST[sig.result]
    if sig.result in ELEMENT:
        params.insert(0, "__p2w_py: Python<'_>")
        result = "Py<PyAny>"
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
    if kind == "constructor":
        result = "Self"
    lines = [*attrs, f"fn wrap_{sig.name}({', '.join(params)}) -> PyResult<{result}> {{"]
    args = []
    for name, typ in sig.params:
        local = f"__p2w_arg_{name}"
        if typ in ELEMENT:
            read = f"rt::input_list(r#{name}, rt::input_{ELEMENT[typ].value})?"
        else:
            read = f"rt::input_{typ.value.lower()}(r#{name})?"
        lines.append(f"    let {local} = {read};")
        args.append(local + ".clone()" if typ == sig.result and typ in ELEMENT else local)
    target = {"function": f"crate::f_{sig.name}", "constructor": "Self::create",
              "instance": f"self.method_{sig.name}", "class": f"Self::method_{sig.name}",
              "static": f"Self::method_{sig.name}"}[kind]
    call = f"{target}({', '.join(args)})"
    if sig.result in ELEMENT:
        lines.append(f"    let __p2w_result_value = {call}?;")
        for name, typ in sig.params:
            if typ == sig.result:
                lines += [f"    if std::rc::Rc::ptr_eq(&__p2w_result_value, &__p2w_arg_{name}) {{",
                          f"        return Ok(r#{name}.clone().unbind());", "    }"]
        lines.append("    Ok(pyo3::types::PyList::new(__p2w_py, __p2w_result_value.iter().copied())?.into_any().unbind())")
    else:
        lines.append(f"    {call}")
    return "\n".join([*lines, "}"])


def class_code(cls: NativeClass, module_name: str) -> str:
    native = "Class_" + cls.name
    init = cls.constructor
    params = ", ".join(f"v_{n}: {RUST[t]}" for n, t in init.signature.params)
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
        lines.extend([f'#[getter("{n}")]', f"fn read_{n}(&self) -> {RUST[typ]} {{ {value} }}",
                      f'#[setter("{n}")]', f"fn write_{n}(&mut self, value: &Bound<'_, PyAny>) -> PyResult<()> {{",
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

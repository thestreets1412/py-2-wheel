//! Runtime for checked scalar arithmetic and typed collections.
use pyo3::exceptions::{PyKeyError, PyOverflowError, PyTypeError, PyValueError, PyZeroDivisionError};
use pyo3::prelude::*;
use pyo3::types::{PyBool, PyBytes, PyDict, PyFloat, PyInt, PyIterator, PyList, PyNone, PySet, PyTuple};
use pyo3::BoundObject;

pub fn checked(value: Option<i64>) -> PyResult<i64> {
    value.ok_or_else(|| PyOverflowError::new_err("integer outside signed 64-bit range"))
}

fn zero() -> PyErr {
    PyZeroDivisionError::new_err("division by zero")
}

pub fn floor(a: i64, b: i64) -> PyResult<i64> {
    if b == 0 { return Err(zero()); }
    let q = checked(a.checked_div(b))?;
    Ok(if a % b != 0 && (a < 0) != (b < 0) { q - 1 } else { q })
}

pub fn modulo(a: i64, b: i64) -> PyResult<i64> {
    if b == 0 { return Err(zero()); }
    if b == -1 { return Ok(0); }
    let r = a % b;
    Ok(if r != 0 && (r < 0) != (b < 0) { r + b } else { r })
}

pub fn float_div(a: f64, b: f64) -> PyResult<f64> {
    if b == 0.0 { Err(zero()) } else { Ok(a / b) }
}

pub fn int_div(a: i64, b: i64) -> PyResult<f64> {
    if b == 0 { return Err(zero()); }
    let negative = (a < 0) != (b < 0);
    let n = u128::from(a.unsigned_abs());
    let d = u128::from(b.unsigned_abs());
    if n == 0 { return Ok(if negative { -0.0 } else { 0.0 }); }
    // Scale the exact rational to 53 bits and round once, ties to even.
    let mut exponent = d.leading_zeros() as i32 - n.leading_zeros() as i32;
    if (n << (-exponent).max(0)) < (d << exponent.max(0)) { exponent -= 1; }
    let shift = 52 - exponent;
    let numerator = n << shift.max(0);
    let denominator = d << (-shift).max(0);
    let mut mantissa = numerator / denominator;
    let twice_remainder = (numerator % denominator) * 2;
    if twice_remainder > denominator || (twice_remainder == denominator && mantissa % 2 == 1) {
        mantissa += 1;
    }
    let magnitude = mantissa as f64 * 2.0_f64.powi(-shift);
    Ok(if negative { -magnitude } else { magnitude })
}

pub fn range(start: i64, stop: i64, step: i64) -> PyResult<impl Iterator<Item = i64>> {
    if step == 0 { return Err(PyValueError::new_err("range() step cannot be zero")); }
    Ok(std::iter::successors(Some(start), move |n| n.checked_add(step))
        .take_while(move |&n| if step > 0 { n < stop } else { n > stop }))
}

pub fn extreme<T: Clone + PartialOrd>(items: &[T], minimum: bool) -> PyResult<T> {
    let (first, rest) = items.split_first().ok_or_else(|| PyValueError::new_err("empty sequence"))?;
    Ok(rest.iter().fold(first, |best, next| {
        if (minimum && next < best) || (!minimum && next > best) { next } else { best }
    }).clone())
}

pub fn sum_int(items: &[i64]) -> PyResult<i64> {
    items.iter().try_fold(0_i64, |total, &item| checked(total.checked_add(item)))
}

pub fn sum_bool(items: &[bool]) -> i64 {
    items.iter().filter(|&&item| item).count() as i64
}

macro_rules! exact_input {
    ($name:ident, $python:ty, $native:ty, $label:literal) => {
        pub fn $name(value: &Bound<'_, PyAny>) -> PyResult<$native> {
            if !value.is_exact_instance_of::<$python>() {
                return Err(PyTypeError::new_err(concat!("expected ", $label)));
            }
            value.extract()
        }
    };
}
exact_input!(input_int, PyInt, i64, "int");
exact_input!(input_bool, PyBool, bool, "bool");
exact_input!(input_float, PyFloat, f64, "float");
exact_input!(input_str, pyo3::types::PyString, String, "str");

pub fn input_none(value: &Bound<'_, PyAny>) -> PyResult<()> {
    if value.is_exact_instance_of::<PyNone>() { Ok(()) } else { Err(PyTypeError::new_err("expected None")) }
}

pub fn input_list<T>(value: &Bound<'_, PyAny>, read: fn(&Bound<'_, PyAny>) -> PyResult<T>) -> PyResult<Py<PyList>> {
    let list = value.cast_exact::<PyList>()?;
    for item in list.iter() {
        read(&item)?;
    }
    Ok(list.clone().unbind())
}

pub fn list_values<T>(list: &Py<PyList>, read: fn(&Bound<'_, PyAny>) -> PyResult<T>) -> PyResult<Vec<T>> {
    Python::attach(|py| list.bind(py).iter().map(|item| read(&item)).collect())
}

pub fn input_tuple<'py>(value: &Bound<'py, PyAny>, len: usize) -> PyResult<Bound<'py, PyTuple>> {
    let tuple = value.cast_exact::<PyTuple>()?;
    if tuple.len() != len {
        return Err(PyTypeError::new_err(format!("expected a tuple of length {len}")));
    }
    Ok(tuple.clone())
}

pub fn input_set<T>(value: &Bound<'_, PyAny>, read: fn(&Bound<'_, PyAny>) -> PyResult<T>) -> PyResult<Py<PySet>> {
    let set = value.cast_exact::<PySet>()?;
    for item in set.iter() {
        read(&item)?;
    }
    Ok(set.clone().unbind())
}

pub fn input_bytes(value: &Bound<'_, PyAny>) -> PyResult<Py<PyBytes>> {
    Ok(value.cast_exact::<PyBytes>()?.clone().unbind())
}

pub fn object<'py>(py: Python<'py>, value: impl IntoPyObject<'py>) -> PyResult<Bound<'py, PyAny>> {
    Ok(value.into_pyobject(py).map_err(Into::into)?.into_any().into_bound())
}

pub fn builtin<'py>(py: Python<'py>, name: &str, args: Bound<'py, PyTuple>) -> PyResult<Bound<'py, PyAny>> {
    py.import("builtins")?.getattr(name)?.call1(args)
}

pub fn iterate<'py>(value: impl IntoPyObject<'py>, py: Python<'py>) -> PyResult<Py<PyIterator>> {
    Ok(object(py, value)?.try_iter()?.unbind())
}

pub fn next(iter: &Py<PyIterator>) -> PyResult<Option<Py<PyAny>>> {
    Python::attach(|py| iter.bind(py).clone().next().map(|item| item.map(Bound::unbind)).transpose())
}

// Keep Python's identity, insertion order, and shared mutations at the boundary.
pub type Dict = Py<PyDict>;

pub fn input_dict(value: &Bound<'_, PyAny>) -> PyResult<Dict> {
    let dict = value.cast_exact::<PyDict>()?;
    for (key, item) in dict.iter() {
        input_str(&key)?;
        input_int(&item)?;
    }
    Ok(dict.clone().unbind())
}

pub fn dict_literal(items: impl IntoIterator<Item = (String, i64)>) -> PyResult<Dict> {
    Python::attach(|py| {
        let dict = PyDict::new(py);
        for (key, value) in items {
            dict.set_item(key, value)?;
        }
        Ok(dict.unbind())
    })
}

pub fn dict_index(dict: Dict, key: String) -> PyResult<i64> {
    Python::attach(|py| match dict.bind(py).get_item(&key)? {
        Some(value) => input_int(&value),
        None => Err(PyKeyError::new_err(key)),
    })
}

pub fn dict_get(dict: Dict, key: String, default: i64) -> PyResult<i64> {
    Python::attach(|py| match dict.bind(py).get_item(key)? {
        Some(value) => input_int(&value),
        None => Ok(default),
    })
}

pub fn dict_set(value: i64, dict: Dict, key: String) -> PyResult<()> {
    Python::attach(|py| dict.bind(py).set_item(key, value))
}

pub fn strip(value: &str) -> String {
    // Python treats these four separators as whitespace as well.
    value.trim_matches(|c: char| c.is_whitespace() || matches!(c, '\u{1c}'..='\u{1f}')).to_owned()
}

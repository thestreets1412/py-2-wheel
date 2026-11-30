//! Runtime for checked scalar arithmetic and read-only native lists.
use pyo3::exceptions::{PyIndexError, PyOverflowError, PyTypeError, PyValueError, PyZeroDivisionError};
use pyo3::prelude::*;
use pyo3::types::{PyBool, PyFloat, PyInt, PyList, PyNone};
use std::rc::Rc;

pub type List<T> = Rc<Vec<T>>;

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

pub fn index<T: Copy>(items: &[T], index: i64) -> PyResult<T> {
    let normalized = if index < 0 { items.len() as i64 + index } else { index };
    usize::try_from(normalized).ok().and_then(|i| items.get(i)).copied()
        .ok_or_else(|| PyIndexError::new_err("list index out of range"))
}

pub fn range(start: i64, stop: i64, step: i64) -> PyResult<impl Iterator<Item = i64>> {
    if step == 0 { return Err(PyValueError::new_err("range() step cannot be zero")); }
    Ok(std::iter::successors(Some(start), move |n| n.checked_add(step))
        .take_while(move |&n| if step > 0 { n < stop } else { n > stop }))
}

pub fn extreme<T: Copy + PartialOrd>(items: &[T], minimum: bool) -> PyResult<T> {
    let (first, rest) = items.split_first().ok_or_else(|| PyValueError::new_err("empty sequence"))?;
    Ok(rest.iter().copied().fold(*first, |best, next| {
        if (minimum && next < best) || (!minimum && next > best) { next } else { best }
    }))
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

pub fn input_list<T>(value: &Bound<'_, PyAny>, read: fn(&Bound<'_, PyAny>) -> PyResult<T>) -> PyResult<List<T>> {
    let list = value.cast_exact::<PyList>()?;
    list.iter().map(|item| read(&item)).collect::<PyResult<Vec<T>>>().map(Rc::new)
}

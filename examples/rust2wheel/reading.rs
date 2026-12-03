#[pyfunction]
#[pyo3(signature = (raw, fallback = -1))]
fn reading(raw: &str, fallback: i64) -> i64 {
    match raw.trim().parse::<i64>() {
        Ok(value) if value >= 0 => (value as f64).sqrt() as i64,
        _ => fallback,
    }
}

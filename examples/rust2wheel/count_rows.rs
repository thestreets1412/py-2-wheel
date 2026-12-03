use pyo3::types::PyDict;

#[pyfunction]
fn count_rows<'py>(py: Python<'py>, rows: Vec<String>) -> PyResult<Bound<'py, PyDict>> {
    let counts = PyDict::new(py);
    for row in &rows {
        // Python also treats these four ASCII separators as whitespace.
        let key = row.trim_matches(|c: char| c.is_whitespace() || matches!(c, '\u{1c}'..='\u{1f}'));
        if key.is_empty() {
            continue;
        }
        let previous = match counts.get_item(key)? {
            Some(value) => value.extract::<i64>()?,
            None => 0,
        };
        counts.set_item(key, previous + 1)?;
    }
    Ok(counts)
}

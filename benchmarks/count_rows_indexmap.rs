use indexmap::IndexMap;
use pyo3::types::PyDict;

#[pyfunction]
fn count_rows<'py>(py: Python<'py>, rows: Vec<String>) -> PyResult<Bound<'py, PyDict>> {
    let mut counts: IndexMap<&str, i64> = IndexMap::new();
    for row in &rows {
        let key = row.trim_matches(|c: char| c.is_whitespace() || matches!(c, '\u{1c}'..='\u{1f}'));
        if !key.is_empty() {
            *counts.entry(key).or_default() += 1;
        }
    }
    let result = PyDict::new(py);
    for (key, count) in counts {
        result.set_item(key, count)?;
    }
    Ok(result)
}

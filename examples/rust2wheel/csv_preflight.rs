use csv::ReaderBuilder;
use pyo3::exceptions::PyValueError;
use std::collections::{hash_map::Entry, HashMap, HashSet};

type Issue = (usize, String, &'static str, Option<usize>);

// The csv reader deliberately recovers from broken quotes. For an import check,
// reject ambiguous fields before they can hide the records we need to validate.
fn check_quoting(text: &str) -> PyResult<()> {
    enum Field {
        Start,
        Plain,
        Quoted,
        AfterQuote,
    }
    use Field::*;
    let mut state = Start;
    for (offset, byte) in text.bytes().enumerate() {
        state = match (state, byte) {
            (Start | AfterQuote, b'"') => Quoted,
            (Quoted, b'"') => AfterQuote,
            (Quoted, _) => Quoted,
            (_, b',' | b'\r' | b'\n') => Start,
            (Plain, b'"') | (AfterQuote, _) => {
                return Err(PyValueError::new_err(format!(
                    "Invalid CSV quoting at byte {}",
                    offset + 1
                )));
            }
            _ => Plain,
        };
    }
    if matches!(state, Quoted) {
        return Err(PyValueError::new_err(
            "Invalid CSV quoting: missing closing quote",
        ));
    }
    Ok(())
}

fn column_indexes(headers: &csv::StringRecord, columns: Vec<String>) -> PyResult<Vec<usize>> {
    let mut seen = HashSet::new();
    let mut indexes = Vec::new();
    for column in columns {
        let index = headers
            .iter()
            .position(|header| header == column)
            .ok_or_else(|| PyValueError::new_err(format!("Missing column: {column}")))?;
        if seen.insert(index) {
            indexes.push(index);
        }
    }
    Ok(indexes)
}

#[pyfunction]
fn validate_csv(
    csv_text: &str,
    required_columns: Vec<String>,
    unique_columns: Vec<String>,
) -> PyResult<Vec<Issue>> {
    let csv_text = csv_text.strip_prefix('\u{feff}').unwrap_or(csv_text);
    check_quoting(csv_text)?;
    let mut reader = ReaderBuilder::new()
        .flexible(true)
        .from_reader(csv_text.as_bytes());
    let headers = reader
        .headers()
        .map_err(|err| PyValueError::new_err(err.to_string()))?
        .clone();
    let mut header_names = HashSet::new();
    if headers.is_empty()
        || headers
            .iter()
            .any(|header| header.trim().is_empty() || !header_names.insert(header))
    {
        return Err(PyValueError::new_err(
            "CSV needs a header with nonempty, distinct column names",
        ));
    }

    let required = column_indexes(&headers, required_columns)?;
    let unique = column_indexes(&headers, unique_columns)?;
    let mut first_records = vec![HashMap::new(); unique.len()];
    let mut issues = Vec::new();
    for (index, result) in reader.records().enumerate() {
        let number = index + 2;
        let record = result.map_err(|err| PyValueError::new_err(err.to_string()))?;
        if record.len() != headers.len() {
            issues.push((number, String::new(), "column_count", None));
            continue;
        }
        for &column in &required {
            if record[column].trim().is_empty() {
                issues.push((number, headers[column].to_owned(), "required", None));
            }
        }
        for (&column, seen) in unique.iter().zip(&mut first_records) {
            let value = record[column].trim();
            if value.is_empty() {
                continue;
            }
            match seen.entry(value.to_owned()) {
                Entry::Vacant(first) => {
                    first.insert(number);
                }
                Entry::Occupied(first) => {
                    issues.push((
                        number,
                        headers[column].to_owned(),
                        "duplicate",
                        Some(*first.get()),
                    ));
                }
            }
        }
    }
    Ok(issues)
}

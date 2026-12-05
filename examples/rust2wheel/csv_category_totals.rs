use csv::Reader;
use pyo3::exceptions::{PyOverflowError, PyValueError};
use std::collections::BTreeMap;

#[pyfunction]
fn totals_by_category(csv_text: &str) -> PyResult<BTreeMap<String, i64>> {
    let mut reader = Reader::from_reader(csv_text.as_bytes());
    let headers = reader
        .headers()
        .map_err(|err| PyValueError::new_err(err.to_string()))?;
    if !headers.iter().eq(["category", "amount"]) {
        return Err(PyValueError::new_err(
            "Expected CSV header: category,amount",
        ));
    }
    let mut totals = BTreeMap::<String, i64>::new();
    for (index, result) in reader.records().enumerate() {
        let record = result.map_err(|err| PyValueError::new_err(err.to_string()))?;
        let category = &record[0];
        if category.is_empty() {
            return Err(PyValueError::new_err(format!(
                "CSV record {} has an empty category",
                index + 2
            )));
        }
        let amount = record[1].parse::<i64>().map_err(|_| {
            PyValueError::new_err(format!("CSV record {} needs an integer amount", index + 2))
        })?;
        let total = totals.entry(category.to_owned()).or_default();
        *total = total.checked_add(amount).ok_or_else(|| {
            PyOverflowError::new_err("Category total is outside the signed 64-bit range")
        })?;
    }
    Ok(totals)
}

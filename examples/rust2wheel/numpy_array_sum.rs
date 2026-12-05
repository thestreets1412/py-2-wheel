use numpy::PyReadonlyArray1;

#[pyfunction]
fn sum_array(values: PyReadonlyArray1<'_, f64>) -> f64 {
    values.as_array().sum()
}

#[pyclass]
struct Inspector {
    threshold: f64,
}

#[pymethods]
impl Inspector {
    #[new]
    fn new(threshold: f64) -> Self {
        Self { threshold }
    }

    #[getter("threshold")]
    fn read_threshold(&self) -> f64 {
        self.threshold
    }

    #[setter("threshold")]
    fn write_threshold(&mut self, threshold: f64) {
        self.threshold = threshold;
    }

    #[classmethod]
    fn from_percent(_cls: &Bound<'_, pyo3::types::PyType>, percent: f64) -> Self {
        Self::new(percent / 100.0)
    }

    #[staticmethod]
    fn valid_score(score: f64) -> bool {
        (0.0..=1.0).contains(&score)
    }

    fn is_defect(&self, score: f64) -> bool {
        score >= self.threshold
    }

    fn set_threshold(&mut self, threshold: f64) {
        self.threshold = threshold;
    }
}

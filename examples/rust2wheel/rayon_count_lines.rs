use rayon::prelude::*;

#[pyfunction]
fn count_matching_lines(py: Python<'_>, text: String, needle: String) -> usize {
    py.detach(move || {
        text.par_lines()
            .filter(|line| line.contains(&needle))
            .count()
    })
}

"""Versioned, server-owned dependencies for generated wheel projects."""

from dataclasses import dataclass

CORE_LIBRARY_SET = "core-v1"
RAYON_LIBRARY_SET = "rayon-v1"
NUMPY_LIBRARY_SET = "numpy-v1"
CSV_LIBRARY_SET = "csv-v1"

# Saved revisions refer to these pins. Change dependencies under a new set ID.
_PYO3_V1 = 'pyo3 = { version = "=0.27.2", features = ["extension-module", "abi3-py310"] }'


@dataclass(frozen=True)
class LibrarySet:
    cargo_dependencies: tuple[str, ...]
    lockfile: str
    python_dependencies: tuple[str, ...] = ()


_LIBRARY_SETS = {
    CORE_LIBRARY_SET: LibrarySet((_PYO3_V1,), "Cargo.lock"),
    RAYON_LIBRARY_SET: LibrarySet((_PYO3_V1, 'rayon = "=1.11.0"'), "rayon-Cargo.lock"),
    NUMPY_LIBRARY_SET: LibrarySet(
        (_PYO3_V1, 'numpy = "=0.27.1"'), "numpy-Cargo.lock", ("numpy>=2.2.6,<3",)
    ),
    CSV_LIBRARY_SET: LibrarySet((_PYO3_V1, 'csv = "=1.4.0"'), "csv-Cargo.lock"),
}


class ModuleDependencyConflict(ValueError):
    """The extension would replace a package it needs at runtime."""


def check_runtime_name(name: str, library_set_id: str) -> None:
    if library_set_id == NUMPY_LIBRARY_SET and name == "numpy":
        raise ModuleDependencyConflict("Choose a module name other than the runtime dependency 'numpy'")


def library_set(identifier: str, language: str = "rust") -> LibrarySet:
    if not isinstance(identifier, str) or identifier not in _LIBRARY_SETS:
        raise ValueError("Unknown library set")
    if language != "rust" and identifier != CORE_LIBRARY_SET:
        raise ValueError("This library set requires Rust source")
    return _LIBRARY_SETS[identifier]

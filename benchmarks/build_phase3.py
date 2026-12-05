"""Build the Phase 3 wheels into build/phase3 and record fresh-target build times."""

import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
from time import perf_counter

BENCHMARKS = Path(__file__).resolve().parent
REPO = BENCHMARKS.parent
WORK = REPO / "build" / "phase3"
sys.path.insert(0, str(REPO / "src"))

from py2wheel.build.library_sets import CORE_LIBRARY_SET, RAYON_LIBRARY_SET
from py2wheel.build.project import write_crate
from py2wheel.build.wheel import package_wheel

EXAMPLES = REPO / "examples" / "rust2wheel"
WHEELS = (
    ("rows_pydict", EXAMPLES / "count_rows.rs", CORE_LIBRARY_SET),
    ("rows_indexmap", BENCHMARKS / "count_rows_indexmap.rs", CORE_LIBRARY_SET),
    ("lines_serial", BENCHMARKS / "count_lines_serial.rs", CORE_LIBRARY_SET),
    ("lines_rayon", EXAMPLES / "rayon_count_lines.rs", RAYON_LIBRARY_SET),
)


def main():
    WORK.mkdir(parents=True, exist_ok=True)
    results = []
    for name, source, library_set in WHEELS:
        with TemporaryDirectory(prefix=f"phase3-{name}-") as directory:
            root = Path(directory)
            code = source.read_text(encoding="utf-8")
            write_crate(root, name, f'#[pyo3::pymodule(name = "{name}")]\nmod extension {{\n'
                        f"use pyo3::prelude::*;\n{code}\n}}\n", library_set)
            if name == "rows_indexmap":
                cargo = root / "Cargo.toml"
                cargo.write_text(cargo.read_text(encoding="utf-8").replace(
                    "[workspace]", 'indexmap = "=2.12.1"\n\n[workspace]'), encoding="utf-8")
                (root / "Cargo.lock").write_bytes((BENCHMARKS / "indexmap-Cargo.lock").read_bytes())
            subprocess.run(["cargo", "fetch", "--locked"], cwd=root, check=True)
            started = perf_counter()
            wheel = package_wheel(root, name, WORK / "wheels", None)
            result = {"wheel": wheel.name, "seconds": round(perf_counter() - started, 3),
                      "bytes": wheel.stat().st_size}
            results.append(result)
            print(json.dumps(result), flush=True)
    subprocess.run([sys.executable, "-m", "pip", "install", "--disable-pip-version-check", "--no-index",
                    "--no-deps", "--upgrade", "--target", str(WORK / "site"),
                    *(str(WORK / "wheels" / result["wheel"]) for result in results)], check=True)
    (WORK / "build_times.json").write_text(json.dumps(results, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()

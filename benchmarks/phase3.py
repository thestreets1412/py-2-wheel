"""Run Phase 3 end-to-end Python benchmarks with pyperf."""

import os
from pathlib import Path
import sys

import pyperf

REPO = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(REPO / "build" / "phase3" / "site"), str(REPO / "examples")]
os.environ.setdefault("RAYON_NUM_THREADS", "4")

from count_rows import count_rows as python_count_rows
from lines_rayon import count_matching_lines as rayon_count_lines
from lines_serial import count_matching_lines as serial_count_lines
from rows_indexmap import count_rows as indexmap_count_rows
from rows_pydict import count_rows as pydict_count_rows

ROW_FUNCTIONS = (("python", python_count_rows), ("pydict", pydict_count_rows), ("indexmap", indexmap_count_rows))
LINE_FUNCTIONS = (("serial", serial_count_lines), ("rayon", rayon_count_lines))


def sample_rows(size):
    keys = [f"กลุ่ม-{index:04d}" for index in range(1024)]
    samples = [f" \x1c{key}\u00a0\t" for key in keys]
    return [" \t\x1f" if index % 23 == 0 else samples[index * 31 % len(samples)] for index in range(size)]


def sample_text(size):
    samples = ("INFO task started", "WARN queue is full", "ERROR could not read input",
               "INFO task complete", "DEBUG waiting for next input")
    return "\n".join(samples[index % len(samples)] for index in range(size)) + "\n"


def main():
    runner = pyperf.Runner()
    runner.metadata["rayon_threads"] = int(os.environ["RAYON_NUM_THREADS"])
    runner.parse_args()
    for size in (128, 8192, 131072):
        rows = sample_rows(size)
        expected = list(python_count_rows(rows).items())
        for label, function in ROW_FUNCTIONS:
            if list(function(rows).items()) != expected:
                raise RuntimeError(f"Row count or key order differs: {label}, {size} rows")
            runner.bench_func(f"count_rows/{size}/{label}", function, rows)
    for size in (128, 8192, 131072, 524288):
        text, needle = sample_text(size), "ERROR"
        expected = sum(needle in line for line in text.splitlines())
        for label, function in LINE_FUNCTIONS:
            if function(text, needle) != expected:
                raise RuntimeError(f"Line count differs: {label}, {size} lines")
            runner.bench_func(f"count_lines/{size}/{label}", function, text, needle)


if __name__ == "__main__":
    main()

# Verification record

Verified on 2026-11-29 on Windows 10 x64, build 19045. The native toolchain was rustc and Cargo 1.99.0 with the x86_64-pc-windows-msvc target, PyO3 0.27.2 and Maturin 1.16.0.

## Automated results

| Build and runtime interpreter | Final pytest run | Elapsed |
| --- | ---: | ---: |
| CPython 3.10.20 x64 | 36 passed | 131.36 s |
| CPython 3.14.6 x64 | 36 passed | 127.85 s |

Both final runs used CARGO_NET_OFFLINE=true with a populated crate cache. Each run built a release wheel, created a fresh virtual environment, installed using pip --no-index --find-links, and imported the extension with isolated Python (-I). The runtime PATH contained only the virtual environment's executables. Assertions checked the absence of rustc, cargo and Maturin, the extension loader type and the native callable.

The differential runner compared 1,000 seeded random signed integer pairs plus 100 edge pairs for division and modulo. It compared float results by binary64 bit pattern, accepting any NaN payload. It also exercised control flow, empty lists, checked overflow, exception types, short-circuiting, bounds, list rebinding and identity on return. Overflow tests check the documented i64 contract separately from Python's arbitrary-precision result.

The two inspection_native wheels exported to dist/ were also installed separately from that directory into fresh matching environments. Both loaded a .pyd and returned **3** for count_defects([0.1, 0.85, 0.9, 0.2, 0.95], 0.8). Those environments contained neither Py2Wheel nor Maturin.

Two additional concurrent builds of inspection_native targeted the same wheel output with a shared CARGO_TARGET_DIR configured. Both succeeded, and the exported wheel passed its ZIP integrity check and contained the native extension. These builds ran alongside the two pytest runs above.

## Measured benchmark

CPython 3.14.6, release inspection_native extension. The same prebuilt list and threshold were supplied to each implementation. Median of seven samples of 300 calls per workload. Times include the benchmark's calling wrapper.

| Scores | Python (ns/call) | Native (ns/call) | Native receive_scores probe (ns/call) |
| ---: | ---: | ---: | ---: |
| 8 | 466.7 | 601.0 | 469.3 |
| 8,192 | 247,141.7 | 138,076.0 | 109,492.7 |

The Python loop finished sooner for eight scores in this run. The native extension finished sooner for 8,192. The probe accepts the same argument types and returns None. Its time includes dispatch, list validation, scalar extraction, allocation, cleanup and return conversion. Independent measurements vary with system load.

~~~console
py2wheel benchmark examples/inspection.py --native inspection_native --trust-source --probe receive_scores --number 300 --repeats 7
~~~

## Verification scope

The offline runtime checks used isolated environments on the build host. Separate physical target machines, Windows 11, other platforms, other Python minor versions, free-threaded builds and interactive PyCharm/VS Code sessions were not exercised. Each delivered wheel is specific to its platform and interpreter tag. See [supported syntax](supported_syntax.md) for the language contract.

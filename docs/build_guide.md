# Building and distributing a module

Use standard GIL-enabled CPython on the build host. On Windows x64 install the Rust MSVC toolchain, Visual Studio C++ Build Tools with the Desktop development with C++ workload and a Windows SDK. Select a virtual environment for the intended Python minor version. On Unix-like systems the equivalent native linker and Python development configuration are required. See the verification record for platforms exercised.

The compiler uses the standard Python AST. Its installed Maturin dependency is pinned to 1.16.0. Generated projects use PyO3 0.27.2 and include a Cargo.lock. Both Cargo check and Maturin release build use --locked. The Rust toolchain and system linker affect the binary, so matching crate versions alone do not guarantee byte-identical wheels. Cargo needs network access on the first build unless the locked dependencies are already cached. For a populated cache set CARGO_NET_OFFLINE=true to require an offline build.

The Python API accepts a report callback for subprocess logs including stage, command argument list, both output streams and exit code. An unsuccessful subprocess raises BuildError with its log. The CLI uses exit status 0 for success, 1 for operational errors and 2 for invalid command-line syntax. Generated crates are staged before export. The wheel name includes Python and platform tags. To inspect or rebuild the crate manually, use transpile, then run cargo check --locked or python -m maturin build --release --locked from that generated directory.

The installed extension uses CPython and the platform C runtime. A Windows target needs a compatible x64 Python installation and its Microsoft runtime DLLs. The wheel contains the compiled extension, import shim and type stubs. The compiler, Maturin, Cargo and the reference Python source are build-time inputs. No third-party Python runtime dependencies are declared. Copy a compatible wheel to the target and use pip install --no-index --find-links as shown in the README.

The output project and wheel remain local. Use an output directory you control. The static compiler accepts untrusted input as data. As with other native builds, use trusted build tools, package caches, configuration, output directories and environment variables. Benchmarking explicitly opts into executing a reference source and installed binary. The differential tests execute only repository-owned fixtures.

Upstream tool references are the [PyO3 guide](https://pyo3.rs/v0.27.2/) and [Maturin package](https://pypi.org/project/maturin/1.16.0/).

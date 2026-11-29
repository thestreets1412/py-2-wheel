# Compiler architecture

Py2Wheel compiles a closed module of annotated Python functions ahead of time. Reading and parsing the source is the only contact the build pipeline has with the original Python.

1. The parser accepts module and function docstrings and collects plain, fully annotated signatures in a module symbol table. Built-ins have reserved names.
2. The checker lowers the AST into immutable typed IR, resolves calls against the entire module, tracks definite assignment through branches, and checks return paths. Loops may execute zero times. Recursive call graphs are rejected.
3. The backend consumes IR alone. Function-scoped locals preserve Python's block visibility. Scalar values are copied. Lists are read-only snapshots at the extension boundary. Native functions call each other directly. Checked runtime helpers implement fallible operations.
4. PyO3 exposes one wrapper per function. The build service writes an isolated cdylib crate, checks it with Cargo and runs Maturin for the selected interpreter. Only a successful wheel is exported.
5. The CLI delegates to the Python API. Benchmarking trusted files is a separate explicit execution path.

The typed module is the interface for future optimization passes, alternate emitters and a Tkinter client. NumPy arrays will require a separate ownership model.

## Milestones and verification checklist

- [x] 1. Parse signatures and diagnose unsupported module syntax. Run frontend tests.
- [x] 2. Lower and type-check statements and expressions. Run IR and flow tests.
- [x] 3. Emit Rust and bindings. Run backend tests.
- [x] 4. Generate and compile a crate. Check Cargo and Maturin diagnostics.
- [x] 5. Install a wheel in a clean environment offline and compare with trusted reference functions.
- [x] 6. Exercise the CLI, measure small and large workloads, and record results and limitations.

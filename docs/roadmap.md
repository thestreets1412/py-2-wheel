# Roadmap

1. **Numerical computing.** Add typed ndarray IR nodes, dimensionality and dtype checks, and a buffer ownership contract before lowering through rust-numpy and ndarray.
2. **Computer vision.** Add image kernels, boxes, IoU, IoS, NMS and statistics against reference fixtures. Consider individual OpenCV mappings with explicit semantics.
3. **Optimization.** Insert passes between type checking and Rust emission. Verify overflow and exception order for constant folding and dead-code elimination. Benchmark SIMD, parallel execution, allocation changes and GIL release independently.
4. **Desktop GUI.** Build a Tkinter client over the existing check, transpile and build_wheel API. Show diagnostics, Rust preview, target settings, build events and measurements.

These are future phases. The current deliverable is the CLI and compiler library.

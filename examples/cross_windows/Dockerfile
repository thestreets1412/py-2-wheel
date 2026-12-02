FROM ghcr.io/pyo3/maturin@sha256:50bf2ff99eeff7b09332bad9baf4a5e925e2502304ae2f88f48ce8c06fd9957c
RUN rustup target add x86_64-pc-windows-msvc \
    && rustup component add llvm-tools-preview \
    && ln -sf "$(rustc --print sysroot)/lib/rustlib/x86_64-unknown-linux-gnu/bin/rust-lld" /usr/local/bin/lld-link
ENV XWIN_CROSS_COMPILER=clang \
    XWIN_MSVC_SYSROOT_DOWNLOAD_URL=https://github.com/trcrsired/windows-msvc-sysroot/releases/download/2026-01-16/windows-msvc-sysroot.tar.xz \
    CARGO_BUILD_JOBS=2

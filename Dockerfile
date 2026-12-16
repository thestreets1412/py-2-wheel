FROM node:22-bookworm-slim AS ui
WORKDIR /ui
COPY web/package*.json web/
RUN npm --prefix web ci
COPY web web
COPY examples examples
RUN npm --prefix web run build

FROM docker:27-cli AS dockercli
FROM rust:1.90-slim-bookworm
COPY --from=dockercli /usr/local/bin/docker /usr/local/bin/docker
RUN apt-get update && apt-get install -y --no-install-recommends python3-venv clang lld llvm curl ca-certificates unzip && rm -rf /var/lib/apt/lists/* \
    && rustup target add x86_64-pc-windows-msvc \
    && python3 -m venv /opt/venv
ENV PATH="/opt/venv/bin:${PATH}" \
    XWIN_CROSS_COMPILER=clang \
    XWIN_MSVC_SYSROOT_DOWNLOAD_URL=https://github.com/trcrsired/windows-msvc-sysroot/releases/download/2026-01-16/windows-msvc-sysroot.tar.xz \
    PY2WHEEL_LINUX_PYTHON_LIBS=/opt/python-libs CARGO_BUILD_JOBS=2
RUN mkdir -p /opt/python-libs \
    && curl --fail --location --retry 3 https://api.nuget.org/v3-flatcontainer/python/3.12.10/python.3.12.10.nupkg -o /tmp/python.zip \
    && echo '0eb85c2dfccccf1b17352de4c397f69194035b7d37149eacc16f1147d93de3b8  /tmp/python.zip' | sha256sum -c - \
    && unzip -p /tmp/python.zip tools/libs/python3.lib > /opt/python-libs/python3.lib && rm /tmp/python.zip
WORKDIR /app
COPY pyproject.toml README.md ./
COPY examples/rust2wheel examples/rust2wheel
COPY examples/inspector.py examples/inspector.py
COPY src src
RUN python -m pip install --no-cache-dir --upgrade pip==26.3 setuptools==84.1.0 \
    && python -m pip install --no-cache-dir '.[web]' \
    && python -m pip check
COPY web/server.py web/workspace.py web/supabase_account.py web/terms-version.txt web/
COPY --from=ui /ui/web/dist web/dist
CMD ["python", "web/server.py"]

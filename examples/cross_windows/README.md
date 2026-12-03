# สร้าง Windows wheel บน Linux

## เปิดเว็บผ่าน HTTPS บน Railway

เปิด [rustpy2wheel](https://py-2-wheel-production.up.railway.app/) แล้วกรอกชื่อผู้ใช้ `wheel` กับรหัสที่ตั้งไว้สำหรับ deployment นี้ ผู้ดูแลอ่านรหัสได้จาก `%LOCALAPPDATA%\rustpy2wheel-railway-access.txt` บนเครื่องที่ใช้ตั้งค่า Railway

โหมดนี้ใช้ `PY2WHEEL_PUBLIC_HOST` เป็นชื่อโฮสต์และ `PY2WHEEL_ACCESS_HASH` เป็น SHA-256 ของรหัสแบบสุ่ม ตั้ง Railway domain ให้ชี้ไปพอร์ต 8766 เว็บตรวจรหัสก่อนให้เข้าถึงทั้งหน้าเว็บและ API ใช้สำหรับเจ้าของที่ส่งซอร์สที่เชื่อถือได้

## เปิดเว็บทดสอบส่วนตัวบน Railway

Dockerfile ที่ราก repo สร้างหน้าเว็บและติดตั้งเครื่องมือ cross-compile ลงใน Linux container เดียว เมื่อเปิด service แบบ SSH โดยเว้น `PY2WHEEL_PUBLIC_HOST` เว็บฟังที่ `127.0.0.1:8766` ภายใน container เมื่อ service ทำงานแล้ว เปิด PowerShell บนเครื่องที่ตั้ง SSH alias `rustpy2wheel-private` แล้วรัน

~~~powershell
ssh -N -o ExitOnForwardFailure=yes -L 127.0.0.1:8766:127.0.0.1:8766 rustpy2wheel-private
~~~

เปิด [เว็บผ่าน SSH](http://127.0.0.1:8766) ขณะที่ PowerShell ยังเปิดอยู่ กด Ctrl+C เพื่อปิด tunnel เว็บใช้ SQLite ใน container ให้ดาวน์โหลด wheel ที่ต้องการเก็บก่อน redeploy

รันจากราก repo ใน PowerShell ที่เปิด Docker แบบ Linux containers สคริปต์สร้าง crate จากซอร์ส Python และ Rust บน Linux แล้วใช้ Maturin กับ target `x86_64-pc-windows-msvc` ทั้งสามงานใช้ Cargo.lock ของโปรเจกต์

เตรียม import library สำหรับ Python stable ABI จากแพ็กเกจ CPython x64 บน NuGet ตัว linker ต้องใช้เพียง `python3.lib` ขั้นนี้ใช้ Python บนเครื่องที่เรียก Docker เพื่อแตกไฟล์ ZIP

~~~powershell
$poc = 'build/linux-windows-poc'
$out = 'dist/linux-windows-poc'
New-Item -Force -ItemType Directory "$poc/python-libs", $out | Out-Null
curl.exe -fLsS https://api.nuget.org/v3-flatcontainer/python/3.12.10/python.3.12.10.nupkg -o "$poc/cpython.nupkg"
if ((Get-FileHash "$poc/cpython.nupkg").Hash -ne '0EB85C2DFCCCCF1B17352DE4C397F69194035B7D37149EACC16F1147D93DE3B8') { throw 'Unexpected CPython package' }
py -c "from pathlib import Path; import sys, zipfile; p=Path(sys.argv[1]); (p/'python-libs/python3.lib').write_bytes(zipfile.ZipFile(p/'cpython.nupkg').read('tools/libs/python3.lib'))" $poc
~~~

ใช้ image ที่ล็อกด้วย digest เวอร์ชันนี้มี Maturin 1.16.0, Rust 1.99.1 และ LLD จาก Rust toolchain ครั้งแรกต้องดาวน์โหลด Rust target, crates และส่วนของ Windows SDK ที่ cargo-xwin ใช้

~~~powershell
$image = 'ghcr.io/pyo3/maturin@sha256:50bf2ff99eeff7b09332bad9baf4a5e925e2502304ae2f88f48ce8c06fd9957c'
$mounts = @('-v', "${PWD}/src:/project/src:ro", '-v', "${PWD}/examples:/project/examples:ro",
            '-v', "${PWD}/${poc}/python-libs:/python-libs:ro", '-v', "${PWD}/${out}:/out")
$mounts += @('-v', 'rp2w-xwin-cache:/root/.cache/cargo-xwin')
$envArgs = @('-e', 'PYTHONPATH=/project/src', '-e', 'PYO3_CROSS_LIB_DIR=/python-libs', '-e', 'PYO3_CROSS_PYTHON_VERSION=3.10',
             '-e', 'XWIN_CROSS_COMPILER=clang', '-e', 'XWIN_MSVC_SYSROOT_DOWNLOAD_URL=https://github.com/trcrsired/windows-msvc-sysroot/releases/download/2026-01-16/windows-msvc-sysroot.tar.xz')
$run = 'set -eu; rustup target add x86_64-pc-windows-msvc; rustup component add llvm-tools-preview; ln -sf "$(rustc --print sysroot)/lib/rustlib/x86_64-unknown-linux-gnu/bin/rust-lld" /usr/local/bin/lld-link; /opt/python/cp311-cp311/bin/python /project/examples/cross_windows/build_linux.py --out /out'
docker run --rm --platform linux/amd64 --entrypoint bash @mounts @envArgs $image -c $run 2>&1 | Tee-Object "$poc/build.log"
if ($LASTEXITCODE -ne 0) { throw 'Cross-build failed. See build.log' }
~~~

`add_smoke` ตรวจว่า toolchain สร้าง wheel ได้ ส่วน `inspect_rs` และ `inspect_py` เป็นโมดูลสำหรับตรวจบน Windows แต่ละโมดูลมีฟังก์ชันและคลาส `Inspector` ตัวอย่าง คาดหวังไฟล์ลงท้ายด้วย `cp310-abi3-win_amd64.whl`

เมื่อโฟลเดอร์ wheel มี `SHA256SUMS` จากเครื่อง build ให้ทดสอบด้วย CPython x64 รุ่นที่ต้องการ สคริปต์จะตรวจ hash ติดตั้งแบบออฟไลน์ใน venv ใหม่ และรันฟังก์ชันกับคลาสจาก `.pyd` ที่ติดตั้งจริง

~~~powershell
py -V:Astral/CPython3.13.14 -I examples/cross_windows/verify_windows.py dist/linux-windows-poc
~~~

## ทดลองผ่านหน้าเว็บบน localhost

หลังเตรียม `python3.lib` ตามขั้นตอนข้างต้น ให้ build image แล้วเปิดเว็บด้วยฐานข้อมูลงานทดลองแยกต่างหาก

~~~powershell
docker build --platform linux/amd64 -t rustpy2wheel-cross:local examples/cross_windows
npm.cmd --prefix web run build
$env:PY2WHEEL_DOCKER_PYTHON_LIBS = (Resolve-Path build/linux-windows-poc/python-libs).Path
$env:PY2WHEEL_PORT = '8769'
$env:PY2WHEEL_DATA_DIR = Join-Path $env:LOCALAPPDATA 'rustpy2wheel-linux-preview'
.venv/Scripts/python.exe web/server.py
~~~

เปิด [หน้าเว็บทดลอง](http://127.0.0.1:8769) เลือกตัวอย่างฟังก์ชันหรือคลาสฝั่ง Python หรือ Rust แล้วกดสร้าง wheel ป้าย Linux / Docker ระบุเครื่อง build ส่วน `win_amd64` ระบุเครื่องปลายทาง ขั้นตอนนี้ใช้กับซอร์สที่คุณเชื่อถือผ่าน runner บน localhost

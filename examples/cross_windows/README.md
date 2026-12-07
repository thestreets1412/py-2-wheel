# สร้าง Windows wheel บน Linux

## เปิดเว็บผ่าน HTTPS บน Railway

เปิด [rustpy2wheel](https://py-2-wheel-production.up.railway.app/) แล้วเข้าสู่ระบบด้วย GitHub เพื่อส่ง Build หรือเปิดประวัติของบัญชี ตั้ง `PY2WHEEL_PUBLIC_HOST` เป็น Railway domain ที่ชี้ไปพอร์ต 8766 โหมด HTTPS ต้องตั้งค่า Supabase Auth และ GitHub ให้ครบจึงจะเริ่มบริการได้

บัญชีทั่วไปส่งงานเข้าคิวได้วันละ 5 ครั้ง เริ่มวันใหม่ตอนเที่ยงคืนเวลาไทย งานที่ Build ไม่ผ่านหลังเข้าคิวจะนับด้วย บัญชี GitHub เจ้าของ `thestreets1412` ใช้ได้ไม่จำกัด

### Guest และเครื่อง Build สำหรับรุ่นถัดไป

รุ่นใน workspace ให้ Guest บนเว็บสาธารณะดาวน์โหลด wheel ที่สร้างไว้ล่วงหน้า ส่วน Build และประวัติส่วนตัวต้องล็อกอิน ช่องเวอร์ชันรับ PEP 440 เช่น `1.2.0` หรือ `2.3.0rc1` ร่างและประวัติเดิมใช้ `0.1.0` เมื่อเว้นชื่อโมเดล ระบบใช้ชื่อโมดูลแทน

ก่อนเปิดบน Railway ให้เตรียมสิ่งต่อไปนี้

1. ใช้ migration [เวอร์ชัน wheel](../../supabase/migrations/20261205050000_wheel_version.sql) และ [เพดานประวัติ](../../supabase/migrations/20261206001000_bound_revision_inserts.sql) ตามลำดับ ฐานข้อมูลจำกัดประวัติบัญชีทั่วไปที่ 20 รายการใหม่ต่อนาทีและ 512 รายการที่ยังเก็บอยู่ ผู้ใช้ลบรายการเก่าได้
2. ติด persistent volume ให้เว็บหนึ่ง instance ค่าเริ่มต้นเก็บ SQLite ที่ `RAILWAY_VOLUME_MOUNT_PATH` หากตั้ง `PY2WHEEL_DATA_DIR` ให้ชี้ภายใน mount ส่วนไฟล์ตัวอย่างแจกจาก `web/dist/sample-wheels` ในอิมเมจ
3. ให้ทราฟฟิกสาธารณะผ่าน Railway HTTPS proxy แล้วตรวจว่า Guest ดาวน์โหลดตัวอย่างซ้ำได้ และคำขอ Guest ไปยัง `POST /api/jobs` ได้ `401 sign_in_required` แม้มีคุกกี้ทดลองจากรุ่นก่อน
4. เตรียม Docker engine ส่วนตัวสำหรับ worker บน Linux amd64 แยกจากเครื่องที่รันบริการอื่น สร้าง image จาก Dockerfile ที่ราก repo แล้วเติม cache ด้วยซอร์สที่ทีมดูแลตามตัวอย่างข้างล่าง
5. ตั้ง `PY2WHEEL_SANDBOX_IMAGE` ให้ตรงกับ image บน engine (production ใช้ image ID หรือ digest ของรุ่นที่ตรวจแล้ว) ให้เว็บติดต่อ engine ผ่าน `DOCKER_HOST` บน private network พร้อม mutual TLS โดยใช้ `DOCKER_TLS_VERIFY=1` และ `DOCKER_CERT_PATH` เก็บ credential นี้ไว้เฉพาะเว็บ เมื่อยังไม่ตั้ง image เว็บสาธารณะรับเฉพาะซอร์สที่ตรงกับตัวอย่าง หาก worker ที่ตั้งค่าไว้ล้มเหลว ระบบจะรายงานข้อผิดพลาด

รันครั้งเดียวบนเครื่องดูแล Docker engine เพื่อเตรียม cache และ Windows SDK สำหรับ image รุ่นนั้น ตัวอย่างใช้ PowerShell จากราก repo

~~~powershell
docker build --platform linux/amd64 -t py2wheel-worker:release .
if ($LASTEXITCODE -ne 0) { throw 'Worker image build failed' }
$seedWorker = @'
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
from py2wheel.build.project import write_crate

for profile in ("core-v1", "rayon-v1", "numpy-v1", "csv-v1"):
    with TemporaryDirectory() as directory:
        root = Path(directory)
        write_crate(root, "seed", "#[pyo3::pymodule] mod seed {}", profile)
        subprocess.run(["cargo", "fetch", "--locked"], cwd=root, check=True)
        if profile == "core-v1":
            subprocess.run(["maturin", "build", "--release", "--locked", "--target",
                            "x86_64-pc-windows-msvc"], cwd=root, check=True)
'@
$seedWorker | docker run --rm -i --mount type=volume,source=rp2w-cross-registry,target=/usr/local/cargo/registry `
    --mount type=volume,source=rp2w-xwin-cache,target=/root/.cache/cargo-xwin `
    -e CARGO_HOME=/usr/local/cargo -e PYO3_CROSS_LIB_DIR=/opt/python-libs -e PYO3_CROSS_PYTHON_VERSION=3.10 `
    --entrypoint python py2wheel-worker:release -
if ($LASTEXITCODE -ne 0) { throw 'Worker cache setup failed' }
~~~

งานที่รับจากเว็บอ่าน cache แบบ read-only ปิดเครือข่าย และจำกัด CPU, RAM, พื้นที่ชั่วคราวและเวลา หลัง deploy ให้ตรวจการ Build ตัวอย่าง การ Build ซอร์สที่แก้เอง และการใช้สิทธิ์ซ้ำผ่านหน้าเว็บ โควตา Build จำกัดงานที่เข้าคิว สำหรับทราฟฟิก HTTP ปริมาณสูงควรตั้ง rate limit ที่ ingress เพิ่ม

#### ตรวจ worker ก่อนเปิดบน Railway

- ใช้เครื่อง Linux `amd64` แยกสำหรับงาน Build เริ่มที่ 2 vCPU และ RAM 4 GB เพื่อให้มีพื้นที่สำหรับ Docker และงานหนึ่งงานที่จำกัดไว้ที่ 2 GB เก็บ image และ volume `rp2w-cross-registry` กับ `rp2w-xwin-cache` บน Docker engine ของเครื่อง worker
- ให้ Docker daemon ฟังบน loopback ด้วย mutual TLS หาก worker อยู่นอก Railway ให้เว็บเปิด SSH tunnel ไปยัง worker แล้ว forward พอร์ต loopback ไปยัง Docker daemon ตั้งบัญชี SSH เฉพาะ tunnel ให้ forward ได้แค่ปลายทางนั้น และตรวจ host key ของ worker จากค่าที่บันทึกไว้ ส่วนใบรับรอง TLS ของ daemon ต้องมี SAN ที่ตรงกับชื่อหรือ IP ใน `DOCKER_HOST` [การจำกัดขอบเขต Railway private networking](https://docs.railway.com/networking/private-networking) · [การป้องกัน Docker daemon](https://docs.docker.com/engine/security/protect-access/)
- ในสภาพแวดล้อมทดสอบ ตั้ง `DOCKER_HOST` เป็นพอร์ตของ tunnel ตั้ง `DOCKER_TLS_VERIFY=1` และชี้ `DOCKER_CERT_PATH` ไปยังโฟลเดอร์ที่มี `ca.pem`, `cert.pem` และ `key.pem` เก็บ private key นอก Git และส่งให้เฉพาะเว็บที่มีสิทธิ์ควบคุม worker ใช้ `docker version` ตรวจว่าติดต่อ daemon ถูกตัว แล้วใช้ค่า `docker image inspect --format '{{.Id}}' py2wheel-worker:release` ของ engine นั้นสำหรับ `PY2WHEEL_SANDBOX_IMAGE`
- บน Windows x64 ใช้ค่าชุดเดียวกันรัน `python -m pytest -q web/test_rust_build.py` เพื่อตรวจ Core, Rayon, NumPy, CSV, ข้อผิดพลาดของ Rust และซอร์สที่เขียนขึ้นใหม่ สำหรับกรณี NumPy ให้ตั้ง `PY2WHEEL_TEST_NUMPY_WHEELHOUSE` ไปยังโฟลเดอร์ที่มี NumPy wheel ตรงกับ Python ที่ใช้ทดสอบก่อนรัน

### เปิดบัญชี Supabase Auth

1. เปิด GitHub ใน Supabase Auth และตั้ง GitHub OAuth App ให้ callback กลับไปที่ `https://<project-ref>.supabase.co/auth/v1/callback`
2. ตั้ง Site URL เป็น `https://py-2-wheel-production.up.railway.app` และเพิ่ม redirect URL `https://py-2-wheel-production.up.railway.app/auth/github/callback`
3. ตั้ง `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` และ `SUPABASE_AUTH_PROVIDERS=github` ใน Railway service
4. หลัง deploy ให้ทดสอบเข้าเว็บ ล็อกอินบัญชี A แล้วออกจากระบบ จากนั้นล็อกอินบัญชี B และยืนยันว่าไม่เห็น draft หรือประวัติจากบัญชี A

เมื่อเปิด Supabase Auth การส่ง Build และปุ่มบันทึกด้วยตนเองจะเก็บซอร์สในประวัติของบัญชี Supabase ชื่อไฟล์ที่เปิดจากประวัติใช้ชื่อโมดูลตามด้วย `.py` หรือ `.rs` ตามภาษา ก่อน redeploy ให้ตรวจจำนวนรายการใน SQLite อีกครั้ง หากมีรายการเดิม ให้จับคู่เจ้าของกับบัญชี Supabase ก่อนย้ายข้อมูล

ถ้าล็อกอินได้แต่ทั้งประวัติและการบันทึกก่อน Build ล้มเหลว ให้ตรวจ Supabase Data API และ PostgREST logs หากพบ `PGRST002` ร่วมกับ `pg_pgrst_no_exposed_schemas` ให้ตรวจว่า Data API ใช้ schema `public` อยู่ โปรเจกต์ production ตั้งค่า `pgrst.db_schemas` ของ role `authenticator` ผ่าน SQL ให้ใช้ `public` ค่านี้มีผลเหนือการตั้ง Exposed schemas ในแดชบอร์ด หากจะย้ายกลับไปจัดการผ่านแดชบอร์ด ให้รีเซ็ตค่า SQL และเปิด schema `public` ตามคู่มือ Supabase [การตั้งค่า PostgREST schema cache](https://supabase.com/kb/troubleshooting/postgrest-error-pgrst002-could-not-query-the-database-for-the-schema-cache-c396e9)

## ติดตั้ง wheel ชุด NumPy แบบออฟไลน์

ใน Rust editor เลือก **อาร์เรย์ NumPy** หรือกด **ตัวอย่าง NumPy** แล้วสร้าง wheel ตามปกติ ตัวอย่างรับ `numpy.ndarray` หนึ่งมิติชนิด `float64` และใช้ได้กับ slice เช่น `a[::2]` ตัว wheel ประกาศ dependency ฝั่ง Python เป็น `numpy>=2.2.6,<3`

บนเครื่อง Windows x64 ที่ออนไลน์ ให้เริ่มในโฟลเดอร์ใหม่ที่มีเฉพาะ wheel จาก Build นี้ เพื่อให้ `wheelhouse` ได้ไฟล์ล่าสุดแม้ชื่อและเวอร์ชันจะซ้ำ ใช้ CPython รุ่นเดียวกับเครื่องปลายทาง ตัวอย่างนี้ใช้ Python 3.10 หากปลายทางเป็น Python 3.14 ให้เปลี่ยน `-3.10` ในคำสั่งเป็น `-3.14` และแทนชื่อ wheel ด้วยชื่อไฟล์ที่ดาวน์โหลด

~~~powershell
py -3.10 -m pip download --only-binary=:all: --dest wheelhouse "./numpy_array_sum-0.1.0-cp310-abi3-win_amd64.whl"
~~~

คัดลอกโฟลเดอร์ `wheelhouse` ไปเครื่องออฟไลน์ จากโฟลเดอร์ที่มี `wheelhouse` รัน

~~~powershell
py -3.10 -m pip install --force-reinstall --no-index --find-links=wheelhouse "./wheelhouse/numpy_array_sum-0.1.0-cp310-abi3-win_amd64.whl"
py -3.10 -c "import numpy as np; from numpy_array_sum import sum_array; print(sum_array(np.arange(6.0)[::2]))"
~~~

ตัวอย่างคืน `6.0` ไฟล์ extension ที่ลงท้าย `cp310-abi3-win_amd64.whl` ใช้ร่วมกันได้ระหว่างรุ่น CPython ที่รองรับ ส่วน NumPy ใน `wheelhouse` ต้องตรงกับรุ่น CPython และสถาปัตยกรรมของเครื่องปลายทาง [pip download](https://pip.pypa.io/en/stable/cli/pip_download/)

## สรุปยอดจาก CSV ด้วย Rust

ใน Rust editor กด **ตัวอย่าง CSV** เพื่อเลือกชุด `csv-v1` และโหลดฟังก์ชัน `totals_by_category` ฟังก์ชันรับข้อความ CSV ที่มีหัวตาราง `category,amount` แล้วคืน `dict[str, int]` เรียงตามชื่อกลุ่ม ยอดเป็นจำนวนเต็มแบบมีเครื่องหมาย เช่น สตางค์ และใช้ค่าติดลบสำหรับรายการคืนเงิน

จากโฟลเดอร์ที่ดาวน์โหลด ให้รัน `python -m pip install --force-reinstall --no-index --no-deps "./csv_category_totals-0.1.0-cp310-abi3-win_amd64.whl"` เพื่อติดตั้ง Build นี้บนเครื่องออฟไลน์ แล้วเรียกกับ [CSV ตัวอย่าง](../rust2wheel/category_amounts.csv) ดังนี้

~~~python
from pathlib import Path
from csv_category_totals import totals_by_category

path = Path("category_amounts.csv")
with path.open(encoding="utf-8-sig", newline="") as source:
    print(totals_by_category(source.read()))
~~~

ผลคือ `{'Hardware, parts': 100, 'Support "Priority"': 75, 'ทีม\nทดสอบ': 42}` ตัวอย่างครอบคลุม comma, quote และ newline ภายในฟิลด์เดียว หัวตารางผิด จำนวนฟิลด์ผิด หรือยอดที่อ่านเป็นจำนวนเต็มไม่ได้จะได้ `ValueError` หากยอดรวมเกินขอบเขตจำนวนเต็ม signed 64-bit จะได้ `OverflowError` [Rust CSV Reader](https://docs.rs/csv/1.4.0/csv/struct.Reader.html)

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

# Py2Wheel

Write Python. Compile to Rust. Deploy as a Wheel.

Py2Wheel เป็นคอมไพเลอร์ AOT สำหรับฟังก์ชันและคลาส Python ที่ระบุชนิดข้อมูล เครื่องมือจะแปลงซอร์สเป็น typed IR สร้างโค้ด Rust และ PyO3 bindings แล้วใช้ Cargo กับ Maturin สร้าง wheel ที่เรียกใช้จาก Python ได้โดยตรง

- [ลอง wheel ตัวอย่างบนเว็บ rustpy2wheel](https://py-2-wheel-production.up.railway.app/#workspace) ดาวน์โหลด wheel สำเร็จรูปสำหรับ Windows x64 โดยไม่ต้องล็อกอิน เครื่องมือ Build บนเว็บให้เข้าสู่ระบบด้วย GitHub
- [ทำตามตัวอย่างบน Windows (ภาษาอังกฤษ)](https://py-2-wheel-production.up.railway.app/guides/typed-python-to-windows-wheel/) สร้าง wheel จาก `count_defects` ติดตั้งด้วย `pip` แล้วเรียกฟังก์ชันจาก Python
- [ร่วมเสนอไอเดียใน GitHub Issues](https://github.com/thestreets1412/py-2-wheel/issues) เล่าว่าคุณอยากให้ตัวอย่างตรวจ CSV รองรับกฎอะไร หรืออยาก Build wheel ไปใช้กับงานไหน ใช้ข้อมูลสมมติเมื่อยกตัวอย่างใน Issue สาธารณะ

สำหรับการ Build ในเครื่อง ใช้คำสั่ง CLI `py2wheel` ตามขั้นตอนด้านล่าง

## ติดตั้งบนเครื่อง build

ต้องมี CPython 3.10 ขึ้นไป, Rust stable พร้อม Cargo และสำหรับ Windows x64 ต้องมี MSVC C++ Build Tools กับ Windows SDK ชุดคำสั่ง PowerShell นี้ใช้ virtual environment โดยไม่ต้อง activate

~~~powershell
py -3.14 -m venv .venv
.\.venv\Scripts\python -m pip install -e ".[test]"
.\.venv\Scripts\py2wheel check examples/inspection.py
.\.venv\Scripts\py2wheel transpile examples/inspection.py --module inspection_native --output build
.\.venv\Scripts\py2wheel build examples/inspection.py --module inspection_native --output dist
~~~

คำสั่ง transpile สร้างโปรเจกต์ที่ build/inspection_native/ พร้อม src/lib.rs, Cargo.toml, Cargo.lock, pyproject.toml และไฟล์ .pyi โดยจะรายงานข้อผิดพลาดหากโฟลเดอร์โปรเจกต์มีอยู่แล้ว คำสั่ง build อ่านไฟล์ Python โดยตรง สร้าง release wheel ใน dist/ และแทนที่ wheel ชื่อเดียวกันเมื่อ build สำเร็จ รายงานแต่ละ subprocess เป็น JSON ทาง stderr และพิมพ์ตำแหน่งไฟล์ผลลัพธ์ทาง stdout

## ติดตั้งแบบออฟไลน์บนเครื่องปลายทาง

wheel ใหม่ที่ลงท้ายด้วย `cp310-abi3-win_amd64.whl` ใช้ไฟล์เดียวกันได้บน Windows x64 ที่มี CPython แบบปกติ (เปิด GIL) ตั้งแต่ 3.10 รวมถึง 3.13 รุ่น free-threaded ต้องใช้ wheel คนละแบบ หากมีไฟล์เดิมที่ลงท้ายด้วย `cp314-cp314-win_amd64.whl` ให้สร้างใหม่ก่อนใช้กับ 3.13 เครื่องปลายทางใช้เพียง Python, pip และไลบรารีระบบที่ native extension ต้องใช้

~~~powershell
py -3.13 -m venv runtime
.\runtime\Scripts\python -m pip install --no-index --find-links dist inspection-native
.\runtime\Scripts\python -c "from inspection_native import count_defects; print(count_defects([0.1, 0.85, 0.9, 0.2, 0.95], 0.8))"
~~~

ผลลัพธ์คือ 3 ตรวจไฟล์ไบนารีที่ให้บริการฟังก์ชันได้ดังนี้

~~~python
import inspect
import sys
from inspection_native import count_defects

assert inspect.isbuiltin(count_defects)
print(sys.modules[count_defects.__module__].__file__)
~~~

## CLI และ Python API

ใน environment ที่ติดตั้ง Py2Wheel แล้ว ใช้คำสั่งต่อไปนี้ได้

~~~console
py2wheel init --output my_project
py2wheel features
py2wheel check my_project/inspection.py
py2wheel --help
~~~

init สร้าง inspection.py ในโฟลเดอร์ที่เลือก ค่าเริ่มต้นคือโฟลเดอร์ปัจจุบัน สำหรับ PyCharm หรือ VS Code ให้เลือก .venv เป็น interpreter และเรียก API โดยตรงได้

~~~python
from py2wheel.compiler import analyze, build_wheel, check, transpile

ir = check("examples/inspection.py")
print([fn.signature.name for fn in ir.functions])
ir_from_text = analyze("def add(x: int) -> int:\n    return x + 1")
wheel = build_wheel("examples/inspection.py", "inspection_native", "dist")
~~~

## ทดสอบและวัดเวลา

~~~powershell
.\.venv\Scripts\python -m pytest -q
.\.venv\Scripts\python -m pip install --no-index --find-links dist inspection-native
.\.venv\Scripts\py2wheel benchmark examples/inspection.py --native inspection_native --function count_defects --probe receive_scores --trust-source
~~~

คำสั่ง benchmark โหลดทั้งซอร์ส Python และโมดูล native ที่ติดตั้ง จึงต้องระบุ --trust-source เมื่อเชื่อถือทั้งสองไฟล์ สามารถส่ง positional arguments เองด้วย --args เป็น JSON array กรณีที่ใช้ข้อมูลเฉพาะ ค่าเริ่มต้นสำหรับฟังก์ชันที่รับลิสต์จะทดสอบ 8 และ 8,192 สมาชิก ผลลัพธ์เป็นมัธยฐานหน่วยนาโนวินาทีต่อการเรียก ค่า probe รวมเวลาเรียกฟังก์ชัน ตรวจชนิด แปลงอาร์กิวเมนต์ และส่ง None กลับ

## ขอบเขตของ MVP

### ทดลองเว็บ rustpy2wheel บน localhost

ที่โฟลเดอร์โปรเจกต์ ใช้ environment ที่ติดตั้ง Py2Wheel และเครื่องมือ build ตามขั้นตอนข้างต้น พร้อม Node.js 22.12 ขึ้นไป

~~~powershell
.\.venv\Scripts\python.exe -m pip install -e ".[web]"
npm --prefix web ci
npm --prefix web run build
.\.venv\Scripts\python.exe web/server.py
~~~

เปิด [rustpy2wheel บน localhost](http://127.0.0.1:8766) แล้วเลือกโหมดในหน้า builder

- **Python → Wheel** แก้ตัวอย่างหรือเปิดไฟล์ .py ตั้งชื่อโมดูล แล้วกดสร้าง wheel หน้าเว็บแสดงแพลตฟอร์มและรุ่น Python ที่ติดตั้งไฟล์ได้ [ผลทดสอบแยกตามรุ่น](docs/verification.md)
- **Rust → Wheel** แก้ตัวอย่าง PyO3 หรือเปิดไฟล์ .rs ของตัวเอง ตั้งชื่อโมดูล แล้วกดสร้าง wheel บน runner ในเครื่อง เมื่อพร้อมให้ดาวน์โหลดไฟล์และใช้คำสั่งติดตั้งที่แสดงใต้ผลลัพธ์ หากคอมไพล์ผิด กดบรรทัดและคอลัมน์เพื่อกลับไปแก้ซอร์สได้

ทั้งสองโหมดมีปุ่ม **ตัวอย่างฟังก์ชัน** และ **ตัวอย่างคลาส** ลองเลือกตัวอย่างคลาสแล้วสร้าง wheel ด้วยชื่อโมดูลเริ่มต้น `inspector_native` เมื่อติดตั้งแล้วเรียกจาก Python ได้ดังนี้

~~~python
from inspector_native import Inspector

strict = Inspector.from_percent(80.0)
relaxed = Inspector(0.5)
assert not strict.is_defect(0.7) and relaxed.is_defect(0.7)
strict.set_threshold(0.6)
assert strict.is_defect(0.7) and relaxed.threshold == 0.5
~~~

ดูซอร์สตัวอย่าง [Python](examples/inspector.py), [Rust](examples/rust2wheel/inspector.rs) และ [ขอบเขตคลาสที่คอมไพล์จาก Python ได้](docs/supported_syntax.md#classes-and-methods)

สองโหมดแยกร่างและงานล่าสุดของแต่ละภาษาในแท็บเดิม รีเฟรชหรือสลับโหมดแล้วกลับมาดูงานต่อได้ ประวัติสมาชิกแสดงตามภาษาที่เลือก เมื่อเชื่อมกับ runner รุ่นเก่าที่รองรับเฉพาะ Python หน้า Rust จะแจ้งให้เปลี่ยน runner ก่อนส่งงาน

#### ส่งงาน Rust ผ่าน API บน localhost

ใช้ runner บนเครื่องส่วนตัวกับ Rust source ที่เชื่อถือได้ ตัวอย่างนี้อ่าน [add.rs](examples/rust2wheel/add.rs) จากราก repo โมดูล PyO3 และ dependency ที่ล็อกเวอร์ชันไว้จัดเตรียมโดย runner

~~~powershell
$baseUrl = 'http://127.0.0.1:8766'
if ('rust' -notin (Invoke-RestMethod "$baseUrl/api/target").languages) {
    throw 'Restart web/server.py from the Phase 3 checkout to enable Rust builds.'
}
$account = Invoke-RestMethod "$baseUrl/api/account" -SessionVariable wheelSession
$scope = if ($account.draftScope) { $account.draftScope } else { $account.sessionScope }
$headers = @{ 'X-Py2wheel-Draft-Scope' = $scope }
$wheelTerms = Invoke-RestMethod "$baseUrl/api/terms/acceptance" -WebSession $wheelSession -Headers $headers
if ($wheelTerms.required -ne $false -and $null -eq $wheelTerms.acceptedAt) {
    $confirmation = Read-Host "Review $baseUrl/terms/$($wheelTerms.version)/th/ and enter YES to accept"
    if ($confirmation -cne 'YES') { throw 'Terms were not accepted. No build was submitted.' }
    $acceptanceBody = @{ version = $wheelTerms.version } | ConvertTo-Json
    Invoke-RestMethod "$baseUrl/api/terms/acceptance" -Method Post -WebSession $wheelSession -Headers $headers -Body $acceptanceBody -ContentType 'application/json' | Out-Null
}
$requestBody = @{
    id = [guid]::NewGuid().ToString('N')
    language = 'rust'
    module = 'math_native'
    source = [IO.File]::ReadAllText((Resolve-Path examples/rust2wheel/add.rs).Path)
}
if ($wheelTerms.required -ne $false) {
    $requestBody['termsVersion'] = $wheelTerms.version
}
$requestBody = $requestBody | ConvertTo-Json
$job = Invoke-RestMethod "$baseUrl/api/jobs" -Method Post -WebSession $wheelSession -Headers $headers -Body ([Text.Encoding]::UTF8.GetBytes($requestBody)) -ContentType 'application/json'
$jobUrl = "$baseUrl/api/jobs/$($job.id)"
while ($job.status -in 'queued', 'checking', 'building') {
    Start-Sleep -Seconds 1
    $job = Invoke-RestMethod $jobUrl -WebSession $wheelSession
}
if ($job.status -eq 'ready') {
    Invoke-WebRequest "$jobUrl/wheel" -WebSession $wheelSession -OutFile $job.filename
} else {
    $job | Select-Object error, line, column
}
~~~

`POST /api/jobs` และ `POST /api/history` รับ `language` เป็น `python` หรือ `rust` ค่าเริ่มต้นสำหรับคำขอและข้อมูลเดิมคือ `python` เมื่อ Terms เป็นฉบับร่าง ทั้ง localhost และเว็บสาธารณะจะส่ง `required: false` จาก `GET /api/terms/acceptance` ผู้ที่มีสิทธิ์ Build ส่งงานได้โดยไม่ต้องยอมรับหรือระบุ `termsVersion` สำหรับฉบับที่มีผลต้องบันทึกการยอมรับและส่ง `termsVersion` ให้ตรงกับฉบับปัจจุบัน การยอมรับ การอ่านงาน และการดาวน์โหลดในตัวอย่างใช้ session เดียวกับตอนส่งงาน ตำแหน่งข้อผิดพลาดของซอร์สเริ่มนับบรรทัดและคอลัมน์ที่ 1

Guest ใน workspace ที่เปิดบนเครื่องตัวเองสร้างงานทดลองจากหน้าแรกได้ เว็บสาธารณะให้ Guest ดาวน์โหลด wheel ตัวอย่างที่สร้างไว้ล่วงหน้า ระบบเก็บ source ของงาน Build 24 ชั่วโมงนับจากส่งงาน และให้ดาวน์โหลด wheel 24 ชั่วโมงนับจาก build สำเร็จ ระบบแสดงเวลาหมดอายุและ SHA-256 ที่หน้าผลลัพธ์ สมาชิกบันทึก source เป็นรุ่น เปิดใน editor สร้าง wheel ใหม่ หรือลบรุ่นที่เลือกได้ บัญชี Google และ GitHub แยกกันตามรหัสผู้ใช้ของแต่ละบริการ

เซิร์ฟเวอร์เก็บข้อมูลใน SQLite ที่ `%LOCALAPPDATA%\Py2Wheel` หรือโฟลเดอร์ที่กำหนดด้วย `PY2WHEEL_DATA_DIR` งานและ session ที่ยังไม่หมดอายุใช้ต่อได้หลังปิดแล้วเปิดใหม่ด้วยที่อยู่เดิม ระบบตรวจอายุทุกครั้งที่ขอไฟล์และล้างข้อมูลเมื่อเริ่มเซิร์ฟเวอร์กับทุก 30 วินาทีระหว่างรัน งานที่ค้างจากการปิดเครื่องจะแสดงสถานะล้มเหลวและเริ่มงานใหม่ได้

#### ตั้งค่า Google และ GitHub สำหรับการล็อกอินจริง

ลงทะเบียน Web OAuth client ของแต่ละบริการ ตั้งค่าตัวแปรด้านล่างใน environment ของเครื่องที่เปิดเซิร์ฟเวอร์ แล้วเริ่มเซิร์ฟเวอร์ใหม่ ปุ่มของบริการนั้นจะเปิดให้ใช้งาน ตั้งค่าเฉพาะบริการที่ต้องการทดลองได้ Guest ใช้งานได้ทันที [Google OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect) · [GitHub OAuth Apps](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps)

| บริการ | ตัวแปรบนเซิร์ฟเวอร์ | Callback URL |
| --- | --- | --- |
| Google | `PY2WHEEL_GOOGLE_CLIENT_ID`, `PY2WHEEL_GOOGLE_CLIENT_SECRET` | `http://127.0.0.1:8766/auth/google/callback` |
| GitHub | `PY2WHEEL_GITHUB_CLIENT_ID`, `PY2WHEEL_GITHUB_CLIENT_SECRET` | `http://127.0.0.1:8766/auth/github/callback` |

ใช้ hostname และ port เดียวกันทั้งตอนเปิดเว็บและตอนลงทะเบียน callback ถ้าตั้ง `PY2WHEEL_PORT` เองให้เปลี่ยน callback ด้วย เก็บ client secret ไว้ฝั่งเซิร์ฟเวอร์เท่านั้น

จำนวนเต็มใช้ signed 64-bit การดำเนินการที่ล้นขอบเขตทำให้เกิด OverflowError ลิสต์รองรับการอ่านและการกำหนดตัวแปรใหม่ การแก้ไขสมาชิกยังอยู่นอกขอบเขตของภาษา ฟังก์ชันที่คอมไพล์เรียกกันผ่าน Rust ได้โดยตรง ระบบตรวจ syntax และชนิดก่อนเริ่ม build

- [ไวยากรณ์และข้อจำกัดเชิงความหมาย](docs/supported_syntax.md)
- [สถาปัตยกรรมและแผนแต่ละ milestone](docs/architecture.md)
- [รายละเอียดการ build และการนำไปใช้งาน](docs/build_guide.md)
- [ผลทดสอบและ benchmark](docs/verification.md)
- [แผนพัฒนาระยะต่อไป](docs/roadmap.md)

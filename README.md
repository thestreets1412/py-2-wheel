# Py2Wheel

Write Python. Compile to Rust. Deploy as a Wheel.

Py2Wheel เป็นคอมไพเลอร์ AOT สำหรับฟังก์ชัน Python ที่ระบุชนิดข้อมูล เครื่องมือจะแปลงซอร์สเป็น typed IR สร้างโค้ด Rust และ PyO3 bindings แล้วใช้ Cargo กับ Maturin สร้าง wheel ที่เรียกใช้จาก Python ได้โดยตรง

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

### ทดลองเว็บบน localhost (Phase C)

ที่โฟลเดอร์โปรเจกต์ ใช้ environment ที่ติดตั้ง Py2Wheel และเครื่องมือ build ตามขั้นตอนข้างต้น พร้อม Node.js 22.12 ขึ้นไป

~~~powershell
.\.venv\Scripts\python.exe -m pip install -e ".[web]"
npm --prefix web ci
npm --prefix web run build
.\.venv\Scripts\python.exe web/server.py
~~~

เปิด [Py2Wheel บน localhost](http://127.0.0.1:8766) แก้ตัวอย่างหรือเลือกไฟล์ .py ตั้งชื่อโมดูลแล้วกดสร้าง wheel ได้เลย หน้าเว็บแสดงรุ่น Python และแพลตฟอร์มที่ติดตั้งไฟล์ได้ งานหนึ่งได้ wheel หนึ่งไฟล์สำหรับใช้ข้ามรุ่น รวมถึง 3.11, 3.12, 3.13, 3.14, 3.15 และ 3.16 รุ่นทดลอง ดู [ผลทดสอบแยกตามรุ่น](docs/verification.md)

Guest สร้างงานจากหน้าแรกได้ทีละงาน ระบบเก็บ source ที่ส่งมา 24 ชั่วโมงนับจากส่งงาน และให้ดาวน์โหลด wheel 24 ชั่วโมงนับจาก build สำเร็จ ระบบแสดงเวลาหมดอายุและ SHA-256 ที่หน้าผลลัพธ์ สมาชิกบันทึก source เป็นรุ่น เปิดใน editor สร้าง wheel ใหม่ หรือลบรุ่นที่เลือกได้ บัญชี Google และ GitHub แยกกันตามรหัสผู้ใช้ของแต่ละบริการ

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

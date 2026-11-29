# Py2Wheel

Write Python. Compile to Rust. Deploy as a Wheel.

Py2Wheel เป็นคอมไพเลอร์ AOT สำหรับฟังก์ชัน Python ที่ระบุชนิดข้อมูล เครื่องมือจะแปลงซอร์สเป็น typed IR สร้างโค้ด Rust และ PyO3 bindings แล้วใช้ Cargo กับ Maturin สร้าง wheel ที่เรียกใช้จาก Python ได้โดยตรง

## ติดตั้งบนเครื่อง build

ต้องมี CPython 3.10 ขึ้นไป, Rust stable พร้อม Cargo และสำหรับ Windows x64 ต้องมี MSVC C++ Build Tools กับ Windows SDK ชุดคำสั่ง PowerShell นี้ใช้ virtual environment โดยไม่ต้อง activate

~~~powershell
py -m venv .venv
.\.venv\Scripts\python -m pip install -e ".[test]"
.\.venv\Scripts\py2wheel check examples/inspection.py
.\.venv\Scripts\py2wheel transpile examples/inspection.py --module inspection_native --output build
.\.venv\Scripts\py2wheel build examples/inspection.py --module inspection_native --output dist
~~~

คำสั่ง transpile สร้างโปรเจกต์ที่ build/inspection_native/ พร้อม src/lib.rs, Cargo.toml, Cargo.lock, pyproject.toml และไฟล์ .pyi โดยจะรายงานข้อผิดพลาดหากโฟลเดอร์โปรเจกต์มีอยู่แล้ว คำสั่ง build อ่านไฟล์ Python โดยตรง สร้าง release wheel ใน dist/ และแทนที่ wheel ชื่อเดียวกันเมื่อ build สำเร็จ รายงานแต่ละ subprocess เป็น JSON ทาง stderr และพิมพ์ตำแหน่งไฟล์ผลลัพธ์ทาง stdout

## ติดตั้งแบบออฟไลน์บนเครื่องปลายทาง

คัดลอกไดเรกทอรี dist/ ไปยังเครื่องที่มี CPython รุ่นย่อย ระบบปฏิบัติการ และสถาปัตยกรรมตรงกับแท็ก wheel ตัวอย่างนี้ใช้ CPython 3.14 บน Windows x64 เครื่องปลายทางใช้เพียง Python, pip และไลบรารีระบบที่ native extension ต้องใช้

~~~powershell
py -3.14 -m venv runtime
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

จำนวนเต็มใช้ signed 64-bit การดำเนินการที่ล้นขอบเขตทำให้เกิด OverflowError ลิสต์รองรับการอ่านและการกำหนดตัวแปรใหม่ การแก้ไขสมาชิกยังอยู่นอกขอบเขตของภาษา ฟังก์ชันที่คอมไพล์เรียกกันผ่าน Rust ได้โดยตรง ระบบตรวจ syntax และชนิดก่อนเริ่ม build

- [ไวยากรณ์และข้อจำกัดเชิงความหมาย](docs/supported_syntax.md)
- [สถาปัตยกรรมและแผนแต่ละ milestone](docs/architecture.md)
- [รายละเอียดการ build และการนำไปใช้งาน](docs/build_guide.md)
- [ผลทดสอบและ benchmark](docs/verification.md)
- [แผนพัฒนาระยะต่อไป](docs/roadmap.md)

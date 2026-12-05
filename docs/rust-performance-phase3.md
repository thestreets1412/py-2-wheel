# ผลวัด Rust wheel บน Windows

ทดสอบบน Windows 10 Pro x64, CPython 3.14.6, Intel Core i7-6700HQ (4 คอร์, 8 logical processors), Rust 1.99.0, PyO3 0.27.2 และ Maturin 1.16.0

## นับแถว

| จำนวนแถว | Python เดิม | Rust + PyDict ทุกแถว | Rust + IndexMap |
|---:|---:|---:|---:|
| 128 | 41.8 ± 5.5 µs | 60.5 ± 5.2 µs | 46.6 ± 3.3 µs |
| 8,192 | 2.33 ± 0.28 ms | 3.74 ± 0.37 ms | 1.99 ± 0.11 ms |
| 131,072 | 38.1 ± 4.7 ms | 66.8 ± 3.1 ms | 29.7 ± 3.0 ms |

Rust แบบที่อ่านและเขียน `PyDict` ในลูปใช้เวลามากกว่า Python ทุกขนาดที่วัด เมื่อเก็บตัวนับใน Rust แล้วสร้าง `dict` ตอนคืนผล เวลาลดลงประมาณ 47–56% จาก Rust เดิมที่ 8,192 และ 131,072 แถว และลดลงประมาณ 15–22% จาก Python ข้อมูล 128 แถวให้ค่าเฉลี่ยฝั่ง Python ต่ำกว่า `IndexMap` จุดที่เริ่มคุ้มจึงควรพิจารณาตามขนาดข้อมูลและรูปแบบคีย์ของงานที่จะย้าย

## นับบรรทัดด้วย Rayon

| จำนวนบรรทัด | Rust เธรดเดียว | Rayon 4 เธรด |
|---:|---:|---:|
| 128 | 6.68 ± 0.43 µs | 32.4 ± 2.2 µs |
| 8,192 | 408 ± 49 µs | 222 ± 12 µs |
| 131,072 | 6.68 ± 0.48 ms | 3.21 ± 0.19 ms |
| 524,288 | 28.5 ± 1.8 ms | 12.8 ± 0.7 ms |

ที่ 128 บรรทัด Rayon ใช้เวลาราว 4.8 เท่าของ Rust เธรดเดียว ขนาดแรกที่ลองแล้ว Rayon ใช้เวลาน้อยกว่าคือ 8,192 บรรทัด โดยใช้เวลาลดลงประมาณ 46% ที่ 524,288 บรรทัดใช้เวลาลดลงประมาณ 55% ช่วงระหว่าง 128 ถึง 8,192 บรรทัดยังไม่ได้วัด จึงใช้ 8,192 เป็นตัวอย่างขนาดที่เห็นผลสำหรับข้อมูลชุดนี้ได้ โดยไม่ตั้งเป็นเกณฑ์สลับอัตโนมัติ

## เวลา Build และขนาด wheel

| wheel | เวลา Build (วินาที) | ขนาด (KiB) |
|---|---:|---:|
| `rows_pydict` | 21.54 | 99.8 |
| `rows_indexmap` | 22.08 | 105.1 |
| `lines_serial` | 21.17 | 98.4 |
| `lines_rayon` | 23.60 | 136.9 |

ในรอบนี้ `IndexMap` เพิ่มขนาด wheel ราว 5% และ Rayon เพิ่มราว 39% เมื่อเทียบกับ Rust เธรดเดียวของงานเดียวกัน เวลาที่วัดเป็นการ build ในเครื่อง Windows

## วิธีวัด

วัดจากการเรียกฟังก์ชันใน Python ด้วย [pyperf 2.11.0](https://pyperf.readthedocs.io/en/latest/runner.html) เวลาแต่ละครั้งรวมการส่งข้อมูลจาก Python เข้า extension การคำนวณ และการคืนผล การเตรียมข้อมูลและการตรวจคำตอบอยู่นอกเวลาที่จับ

เวลาที่แสดงคือค่าเฉลี่ย ± ส่วนเบี่ยงเบนมาตรฐาน จาก 5 worker processes และ 4 ตัวอย่างต่อ worker ในแต่ละกรณี ส่วนเบี่ยงเบนมาตรฐานอยู่ประมาณ 5–13% ของค่าเฉลี่ย และ pyperf แจ้งความผันผวนหรือจำนวนตัวอย่างไม่พอสำหรับความละเอียดระดับ 1% ผลจึงเหมาะกับการดูขนาดของผลต่างใน workload นี้

- **นับแถว** ใช้คำสั่ง `count_rows(list[str])` จากตัวอย่างเดิมทั้ง Python และ Rust แบบ `PyDict` แล้วเทียบกับ Rust ที่รับ `Vec<String>` เหมือนกัน นับด้วย `IndexMap<&str, i64>` และสร้าง Python `dict` ตอนคืนผล ข้อมูลวนจากคีย์ภาษาไทย 1,024 คีย์ มีแถวว่างและอักขระช่องว่างหลายแบบ ตรวจค่าและลำดับคีย์กับ Python ทุกขนาด
- **ค้นบรรทัด** ใช้ข้อความ ASCII หลายบรรทัดที่ประมาณหนึ่งในห้ามีคำว่า `ERROR` ทั้งสองเวอร์ชันรับ `String` และเรียก `py.detach` เหมือนกัน เวอร์ชันหนึ่งใช้ `lines()` อีกเวอร์ชันใช้ `par_lines()` ของ Rayon โดยกำหนด pool ที่ 4 เธรด ตรวจผลกับ Python ทุกขนาด
- **เวลา Build** จับหนึ่งครั้งต่อ wheel ด้วย Maturin `--release --locked` หลัง Cargo ดึง dependency แล้ว แต่ละ crate เริ่มด้วย target directory ใหม่ ตัวเลขจึงรวมการคอมไพล์และแพ็กไฟล์ในเครื่องครั้งนั้น ขนาดเป็นขนาด wheel แบบบีบอัด

## รันซ้ำ

ที่ราก repo บน Windows x64 ให้ใช้ CPython 3.14, Rust toolchain และ MSVC linker จากนั้นรัน PowerShell

```powershell
py -3.14 -m venv build/phase3/.venv
$bench = ".\build\phase3\.venv\Scripts\python.exe"
& $bench -m pip install "maturin==1.16.0" "pyperf==2.11.0"
& $bench -B benchmarks/build_phase3.py
$env:RAYON_NUM_THREADS = "4"
$timings = "build/phase3/timings-$(Get-Date -Format yyyyMMdd-HHmmss).json"
& $bench -B benchmarks/phase3.py --processes 5 --values 4 --warmups 2 --min-time 0.08 --inherit-environ RAYON_NUM_THREADS -o $timings
& $bench -m pyperf stats $timings
```

wheel และเวลา Build อยู่ใต้ `build/phase3/` ตัว build ติดตั้ง wheel ทั้งสี่ด้วย `pip --no-index --no-deps` ก่อนวัด [สคริปต์ Build](../benchmarks/build_phase3.py) · [ชุดกรณีวัด](../benchmarks/phase3.py)

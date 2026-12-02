# ส่งต่องาน rustpy2wheel · 3 ธันวาคม 2026

การ์ดคู่มือบน workspace สลับดูซอร์สเต็มของ Function/Class ได้โดยไม่เขียนทับ draft หน้าอ่านมีสารบัญระบุบทตามตำแหน่งเลื่อน และใช้ SourceInk ร่วมกับ editor เพื่อลงสีซอร์สตามภาษาจริงของแต่ละบล็อก ตรวจ TypeScript/Vite และทดสอบบน Edge ที่ 1172 และ 390 พิกเซล ทั้ง Python/Rust และ dark/light แล้ว

คู่มือฉบับเต็มอยู่ที่ `/?page=guide` เลือกโหมดด้วย `mode=python` หรือ `mode=rust` และเข้าบท OOP โดยตรงด้วย `#classes` หน้า builder แสดงตัวอย่างย่อและลิงก์ไปคู่มือ บทคลาสมีไฟล์ Inspector ให้ดาวน์โหลดไปลองเปิดใน workspace ตรวจบน Edge ว่าไฟล์ที่โหลดทั้งสองโหมดตรงกับตัวอย่างใน repo และเปิดใน editor ได้ ตรวจสารบัญ ลิงก์กลับ การรีเฟรช และความกว้างหน้า 390/1280 พิกเซลแล้ว TypeScript/Vite ผ่าน

คู่มือเขียนโค้ดบนหน้าเว็บมีบทเรียนฟังก์ชันและคลาสสำหรับทั้ง Python และ Rust พร้อมลำดับสร้าง ดาวน์โหลด ติดตั้ง และลองเรียกใช้บน Windows มีทั้งไทยและอังกฤษ เนื้อหาอยู่ใน `web/src/GuideLessons.tsx` และรับตัวอย่างจาก workspace ตรวจ TypeScript/Vite ผ่าน และตรวจบทเรียน การเปิดหัวข้อคลาส ลิงก์ติดตั้ง และความกว้างหน้าบน Edge ที่ 390 และ 1280 พิกเซลทั้งสองภาษาและสองโหมดแล้ว

**Phase 5.4 · เชื่อมตัวอย่างและผลลัพธ์กับ Linux runner ในเครื่องผ่านแล้ว** หน้า [localhost 8769](http://127.0.0.1:8769) ใช้ Flask และ SQLite บน Windows กับ Docker Linux สำหรับขั้น Maturin เมื่อกำหนด `PY2WHEEL_DOCKER_PYTHON_LIBS` ดู[วิธีเปิด runner](../examples/cross_windows/README.md#ทดลองผ่านหน้าเว็บบน-localhost) หน้าเว็บแสดง Linux / Docker และเป้าหมาย Windows x64 ระบบตรวจ platform tag ก่อนเก็บ wheel

ทดสอบบน Edge ด้วย guest ทั้งตัวอย่างฟังก์ชันและคลาสของ Python และ Rust ดาวน์โหลด wheel สี่ไฟล์และติดตั้งแบบออฟไลน์บน Windows x64 CPython 3.13.14 ตรวจค่าของ `add` และ `count_defects` พร้อมสถานะของ `Inspector` ที่แยกกันในแต่ละ instance ยืนยันว่า session อื่นดาวน์โหลดงานคลาสไม่ได้ และกดจากผลล้มเหลวไปยังตำแหน่ง type error ได้ทั้งสองภาษา ชุด pytest ผ่าน 60 เคส และ TypeScript/Vite build ผ่าน บันทึกใน `build/linux-windows-poc/web-e2e.log` และ `web-functions-e2e.log` ขั้นทดสอบเว็บผ่าน deployment บน Railway เป็นงานถัดไป

**POC สำหรับทางเลือก B · Phase 4** wheel จาก Linux ชุดเดิมผ่านการติดตั้งออฟไลน์และทดสอบฟังก์ชันกับคลาสบน Windows x64 CPython แบบเปิด GIL รุ่น 3.10.20, 3.11.15, 3.12.10, 3.13.14, 3.14.6 และ 3.15.0 รวมถึง 3.16.0a2 รุ่นทดลอง ดู `build/linux-windows-poc/windows-matrix.log`

ใช้ VM ชั่วคราวของ Railway ผ่าน SSH สร้าง wheel ใหม่ทั้งสามไฟล์ด้วย Linux image เดิมและ Cargo.lock เดิม คำสั่ง Docker รอบแรกใช้ 4 นาที 35 วินาทีรวมการดึง image และเตรียม toolchain ค่า peak ที่ cgroup ของ VM รายงานคือประมาณ 1.75 GB และไม่มี OOM kill ไฟล์ที่ดาวน์โหลดมาอยู่ใน `dist/linux-windows-poc/railway/` ผ่านการตรวจ SHA-256 จากเครื่อง build, ZIP CRC, tag และ PE AMD64 รวมถึงติดตั้งและรันบน Windows CPython 3.13.14 ผ่านด้วย [สคริปต์ตรวจบน Windows](../examples/cross_windows/verify_windows.py) ดู `build/linux-windows-poc/railway-build.log` และ `railway-windows-cp313.log` ในโฟลเดอร์เดียวกัน ผลนี้ครอบคลุมการส่งงานผ่าน SSH ขั้นทดสอบผ่านหน้าเว็บบน Railway รอการเชื่อมเว็บกับ Linux runner ตาม Phase 5.4

**POC สำหรับทางเลือก B · Phase 3 ผ่านแล้ว** เทียบ SHA-256 และติดตั้ง wheel จาก Linux ทั้งสามไฟล์แบบออฟไลน์ด้วย `pip --no-index --no-deps` ใน venv ใหม่บน Windows x64 และ CPython 3.13.14 แบบเปิด GIL ทั้งสามโมดูลโหลด `.pyd` จาก `site-packages` ของ venv ผล `add(2, 3)` คือ 5 และ `count_defects([0.1, 0.85, 0.9], 0.8)` คือ 2 คลาส `Inspector` ทั้งสองภาษาให้ผลตรงกับ Python ต้นฉบับเมื่อสร้าง instance เรียก factory และ static method และแก้ threshold โดยแต่ละ instance เก็บค่าแยกกัน ดู log ใน `build/linux-windows-poc/windows-cp313.log` ขั้นถัดไปคือ Phase 4 ทดสอบ wheel เดิมกับ CPython รุ่นอื่นและทดลอง Linux runner บน Railway

**POC สำหรับทางเลือก B · Phase 2 ตรวจไฟล์ผ่านแล้ว** wheel ทั้งสามไฟล์ใน `dist/linux-windows-poc/` ผ่านการตรวจ ZIP CRC มี tag ภายใน `cp310-abi3-win_amd64` ตรงกับชื่อไฟล์ และมี `.pyd` เป็น PE32+ AMD64 DLL ค่า SHA-256 ที่คำนวณจาก Linux container และ Windows ตรงกันผ่านโฟลเดอร์ที่ bind mount และบันทึกไว้ใน `dist/linux-windows-poc/SHA256SUMS`

**POC สำหรับทางเลือก B · Phase 1 สร้าง wheel บน Linux ผ่านแล้ว** Docker Linux amd64 บน WSL2 ใช้ Maturin 1.16.0, rustc 1.99.1 และ PyO3 0.27.2 สร้าง `add_smoke`, `inspect_rs` และ `inspect_py` ด้วย target `x86_64-pc-windows-msvc` log ที่สำเร็จอยู่ใน `build/linux-windows-poc/build-final.log` รอบที่ผ่านใช้ MSVC sysroot รุ่น 2026-01-16 กับ rust-lld ตาม[วิธีทำซ้ำ](../examples/cross_windows/README.md)

**งานถัดไปตามแผน rustpy2wheel** Phase 6 · ทดสอบและเตรียมเปิดใช้ สรุปว่าจะใช้บนเครื่องส่วนตัวหรือเปิดผ่านโดเมน และกำหนดการแยกเครื่อง build หากจะรับ Rust จากผู้อื่น

## ผล Phase 5 · รองรับ Class และ Method

- Python compiler ส่งออก native class กับฟังก์ชันในโมดูลเดียว พร้อมลายเซ็นในไฟล์ .pyi รองรับ constructor, instance field ชนิด scalar, instance method, class method และ static method ดู [ขอบเขตภาษา](supported_syntax.md#classes-and-methods)
- Runner ที่ [พอร์ต 8768](http://127.0.0.1:8768) ใช้ฐานข้อมูลเดิม หน้าเว็บสองภาษามีตัวอย่างฟังก์ชันและคลาสทั้งในโหมด Python และ Rust ทดสอบผ่าน Edge ในฐานะ guest กดไปยังตำแหน่งที่กำหนด field ผิดชนิดได้ ส่งงานและดาวน์โหลด wheel ทั้งสองภาษา ติดตั้งแบบออฟไลน์ใน venv ใหม่บน CPython 3.13.14 ผลของ Inspector ตรงกับต้นฉบับ Python ทั้ง constructor, factory, static method, การแก้ค่า และการเก็บสถานะแยกตาม instance
- ผ่าน 58 เคส รวม unit, เว็บและ integration พร้อม TypeScript/Vite build ชุด integration ของแต่ละภาษาติดตั้ง wheel ที่มีทั้งคลาสและฟังก์ชันจากไฟล์เดิมบน Windows x64 CPython แบบเปิด GIL รุ่น 3.10–3.15 และ 3.16.0a2

## ผล Phase 4 · สร้าง wheel จากหน้าเว็บจริง

- เปิด runner รุ่นสองภาษาบน [พอร์ต 8768](http://127.0.0.1:8768) โดยใช้ `%LOCALAPPDATA%\rustpy2wheel-phase4` แยกจาก runner เก่าบน 8766 และ 8767 เว็บตรวจภาษาที่ runner รองรับก่อนให้ส่งงาน ส่งชนิดภาษาพร้อมซอร์ส และแสดงผลจริงทั้งสองโหมด ประวัติสมาชิกแสดงและเปิดได้ตามภาษาที่เลือก
- ทดสอบบน Edge ด้วย guest ส่งไฟล์ Rust ที่ผิด (CRLF, ภาษาไทย, emoji) กดตำแหน่งผิดแล้วได้อักขระที่ต้องแก้ ทดสอบ runner ไม่ว่าง ตัดการตอบกลับ POST หลังรับงาน และสลับโหมด/รีเฟรชแล้วติดตามงานเดิมได้ ทั้งสองโหมดดาวน์โหลด wheel ได้เฉพาะเจ้าของ ติดตั้งไฟล์ที่ดาวน์โหลดแบบออฟไลน์ใน venv ใหม่บน Windows x64 CPython 3.13.14 และยืนยันว่า Rust `add(2, 3)` ได้ 5 ส่วน Python `count_defects([0.1, 0.85, 0.9], 0.8)` ได้ 2
- ทดสอบ UI ประวัติผ่าน API จริงด้วยบัญชีทดสอบ OAuth จำลอง บันทึก เปิด และรีเฟรชประวัติของทั้งสองภาษาได้ ตรวจร่างแยกโหมดเมื่อเขียน session storage ไม่ได้ การสลับธีม และจอ 320 px แล้ว TypeScript/Vite build ผ่าน และ `web/test_phase_c.py` ผ่าน 4 เคส

## ผล Phase 3 · API และเครื่อง build

- `POST /api/jobs` และ `POST /api/history` รับ `language` เป็น `python` หรือ `rust` คำขอ งาน และประวัติเก่าที่ขาดฟิลด์นี้อ่านเป็น Python การส่งซ้ำด้วย ID เดิมตรวจภาษาด้วย Python editor แสดงประวัติ Python ส่วนประวัติ Rust อ่านผ่าน API ได้แล้ว
- [ตัวสร้าง Rust](../src/py2wheel/build/rust.py) รับฟังก์ชัน PyO3 ในไฟล์เดียวสำหรับใช้กับซอร์สที่เชื่อถือบนเครื่องส่วนตัว ทั้งสองภาษาใช้ Cargo manifest, lockfile, ขั้นแพ็ก Maturin, การตรวจ ABI และการส่งออกไฟล์ร่วมกัน Rust แปลง byte offset ของ rustc เป็นตำแหน่งในซอร์สเดิมก่อนส่งผลให้ editor มี [ตัวอย่าง PowerShell สำหรับส่งงานและดาวน์โหลด](../README.md#ส่งงาน-rust-ผ่าน-api-บน-localhost)
- ตรวจผ่าน HTTP บน runner ชั่วคราวที่แยกฐานข้อมูล ส่ง Rust `add.rs` ดาวน์โหลด wheel ผ่าน session เจ้าของ ตรวจ SHA-256 แล้วติดตั้งออฟไลน์และเรียก native `add(2, 3)` ได้ `5` บน CPython 3.13.14 ตรวจว่า guest อื่นดาวน์โหลดไม่ได้ และตำแหน่ง error ตรงกับซอร์สที่ใช้ CRLF, Tab, ภาษาไทย และ emoji
- ระหว่างตรวจ พอร์ต 8766 และ 8767 ยังเป็น process ที่เปิดไว้ก่อน Phase 3 ตัวอย่างใน README ตรวจความสามารถจาก runner ก่อนส่ง Rust
- รวมผลทดสอบ 42 เคสผ่าน (unit และเว็บ 41 เคส, Python wheel integration 1 เคส) และ frontend build ผ่าน สำหรับแต่ละภาษาสร้าง wheel หนึ่งไฟล์แล้วติดตั้งออฟไลน์ไฟล์เดิมบน Windows x64 ใน CPython แบบเปิด GIL รุ่น 3.10, 3.11, 3.12, 3.13, 3.14, 3.15 และ 3.16.0a2 ฝั่ง Python รัน differential suite เดิม ส่วนฝั่ง Rust ตรวจ native import และผลบวก

## ผล Phase 2 · หน้าสร้าง wheel สองโหมด

- เพิ่มสวิตช์รูปดวงอาทิตย์และดวงจันทร์ข้างตัวเลือกภาษา เปิดครั้งแรกด้วยธีมมืด และจำธีมที่เลือกในเบราว์เซอร์ ทั้ง editor, syntax highlighting, คู่มือ และหน้าผลลัพธ์ใช้ชุดสีตามธีม ตรวจบนเดสก์ท็อปและ viewport 320 px รวมถึงการสลับด้วย Space และคืนค่าธีมหลังรีเฟรช

- หน้าเว็บใช้ชื่อ `rustpy2wheel` โหมด Python ส่งงานจริงตาม API เดิม โหมด Rust เปิด [add.rs](../examples/rust2wheel/add.rs) เป็นค่าเริ่มต้น ใช้ editor ร่วมกันและเก็บร่างแยกกัน ปุ่มดูตัวอย่างแสดงสถานะกำลังสร้าง เครื่องไม่ว่าง ล้มเหลว และพร้อมดาวน์โหลด พร้อมตัวอย่างคำสั่งตามชื่อโมดูล
- TypeScript และ Vite build ผ่าน การทดสอบ `web/test_phase_c.py` ผ่าน 3 เคส Edge ทดสอบทั้งภาษาไทยและอังกฤษ ตรวจความกว้าง 320, 390, 820 และ 1280 px และดูภาพเดสก์ท็อป 1440 px ตรวจสลับโหมด คืนร่างหลังรีเฟรช เปิดไฟล์ .rs ออกจาก editor ด้วยคีย์บอร์ด และยืนยันว่าโหมดตัวอย่าง Rust ไม่ส่งงานไปที่ API
- ทดสอบ Python บน runner ที่ใช้ข้อมูลชั่วคราว ส่งโค้ดผิดแล้วกดไปยังตำแหน่งปัญหา จากนั้นสร้างงานจริง สลับโหมดและรีเฟรชระหว่าง build ดาวน์โหลด wheel แล้วติดตั้งออฟไลน์บน CPython 3.13.14 ฟังก์ชัน native `count_defects([0.1, 0.85, 0.9], 0.8)` คืนค่า `2`

## ผล Phase 1 · Rust → Wheel

- ผู้ใช้เขียนเฉพาะฟังก์ชัน Rust และใส่ `#[pyfunction]` เหมือนใน [add.rs](../examples/rust2wheel/add.rs) ตัวอย่างใช้ `i32` สองตัวและส่งผลรวมเป็น `i64` สคริปต์ [build_demo.py](../examples/rust2wheel/build_demo.py) สร้างโมดูล `demo` และไฟล์โปรเจกต์ชั่วคราว โดยใช้ Cargo manifest และ lockfile ของ repo จากนั้น Maturin สร้าง wheel ใน `dist/`
- สร้างซ้ำจากราก repo ด้วย `.\.venv\Scripts\python.exe examples/rust2wheel/build_demo.py` ใน environment ที่ติดตั้ง Py2Wheel แบบ editable และมี Rust toolchain ตาม README
- วันที่ 30 พฤศจิกายน 2026 สร้างด้วย CPython 3.14.6 บน Windows x64 และ `CARGO_NET_OFFLINE=true` ได้ `demo-0.1.0-cp310-abi3-win_amd64.whl` จากนั้นติดตั้งไฟล์ด้วย `pip --isolated install --no-index --no-deps` ใน venv ใหม่ของ CPython 3.13.14 ตรวจ tag ภายใน wheel และยืนยันว่า `from demo import add` โหลดฟังก์ชัน native จาก `demo.pyd` โดย `add(2, 3)` ได้ `5` การตรวจนี้ครอบคลุมตัวอย่าง Rust บน 3.13.14 เท่านั้น

## ฐานที่ทำเสร็จแล้ว

- ฐานก่อน Phase 1–3 ที่ review และ push แล้วอยู่บน `main` commit `7cc7434` งานทั้งสามเฟสอยู่ใน checkout เดิม
- Flask ให้บริการทั้งหน้าเว็บและ API เครื่อง Windows x64 รัน Cargo/Maturin ทีละงาน Guest ใช้งานได้อยู่แล้ว ระบบเก็บ source ของ guest และไฟล์ wheel 24 ชั่วโมง ส่วนสมาชิกเลือกบันทึก source จนกว่าจะลบเอง
- ชุดทดสอบผ่าน 40 เคส รวมติดตั้ง wheel เดียวบน CPython แบบเปิด GIL รุ่น 3.10–3.15 และ 3.16.0a2 ทดสอบดาวน์โหลดจากเว็บแล้วติดตั้งออฟไลน์บน 3.13.14 แล้ว ดู [ผลทดสอบ](verification.md) เมื่อต้องการรายละเอียด OAuth ผ่านการทดสอบด้วย provider จำลอง ผู้ใช้ยังไม่มี OAuth app

## คุยให้ชัดก่อนเปลี่ยนพฤติกรรม

1. **เครื่องที่จะรัน** Tunnel ส่งคำขอไปยังเครื่องที่รันแอป เครื่องนั้นต้องเปิดพร้อมทั้ง Py2Wheel และ `cloudflared` ตลอดเวลาที่ต้องการเข้าเว็บ ผู้ใช้เคยระบุว่าอยากปิดคอมบ้าน จึงควรถามว่าเปิดที่บ้านเฉพาะช่วงใช้งานได้ไหม หรือมีเครื่องอื่นที่จะเป็น host ยังไม่มีหลักฐานว่าได้สร้าง Tunnel หรือผูกโดเมนแล้ว
2. **ความหมายของ “เอาล็อกอินออก”** ผู้ใช้เพิ่งเสนอแนวทางนี้ ให้ยืนยันว่าจะใช้ guest-only และเอาหน้าสมาชิก/ประวัติออก หรือแค่ซ่อนปุ่มล็อกอิน ถ้าใช้คนเดียว สามารถให้ Cloudflare Access ตรวจอีเมลก่อนเข้าเว็บ แล้วใช้งานเป็น guest ภายใน Py2Wheel ได้ การยกเลิกหน้าประวัติและการลบ source ที่เคยบันทึกเป็นคนละการตัดสินใจ

## จุดเริ่มลงมือหลังได้ข้อสรุป

- [web/server.py](../web/server.py) ตรวจ `local_session` ก่อน ปัจจุบันตรวจ Host และ Origin ตาม localhost จึงต้องกำหนด HTTPS origin ของ subdomain ที่อนุญาตให้ตรง รักษาการตรวจ origin, guest session และสิทธิ์ดาวน์โหลดงานรายเจ้าของไว้ พอร์ตปกติคือ 8766 ส่วน 8767 เคยเป็น preview ที่ใช้ข้อมูลแยก ให้เช็กว่า runner ไหนใช้ข้อมูลที่ต้องการก่อนตั้ง Tunnel
- หากปรับเป็น guest-only ดู [History.tsx](../web/src/History.tsx), จุดเรียกใน [main.tsx](../web/src/main.tsx) และ route บัญชี/OAuth/history ใน server ข้อมูล SQLite และอายุงานอยู่ใน [workspace.py](../web/workspace.py)
- ทดสอบส่วนที่เปลี่ยนด้วย [web/test_phase_c.py](../web/test_phase_c.py) แล้วตรวจผ่านโดเมนจริงด้วย guest สร้าง wheel หนึ่งงาน ดาวน์โหลด และติดตั้งบน Windows CPython 3.13 ตรวจด้วยว่า guest คนอื่นเปิดงานเดียวกันไม่ได้ รัน matrix ทุกเวอร์ชันอีกครั้งเมื่อการเปลี่ยนกระทบ compiler, ABI หรือ packaging

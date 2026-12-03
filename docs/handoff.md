# ส่งต่องาน rustpy2wheel · 3 ธันวาคม 2026

**จุดเริ่ม session ถัดไป** ผู้ใช้ทดสอบบน PC บริษัทแล้ว เว็บใช้งานได้จริง แต่รูปแบบภาษาที่รองรับยังไม่ครอบคลุม Checkout เพิ่ม keyword arguments และค่า default, comprehension, set, bytes, exception handling และรายการนำเข้าจาก `math` ใน Phase 4 แล้ว ใช้ [ชุดวัดความครอบคลุม](language-coverage-baseline.md) เป็นฐานก่อนเริ่ม Phase 5 ซึ่งจะยืนยันผ่านเว็บและสภาพแวดล้อมของ PC บริษัทเมื่อผู้ใช้ขอให้เริ่ม

## เว็บที่ใช้งานอยู่

- [เปิดเว็บบน Railway](https://py-2-wheel-production.up.railway.app/) ผ่าน HTTPS จากเบราว์เซอร์ด้วยบัญชี `wheel` รหัสเก็บบน PC ที่ตั้งค่าใน `%LOCALAPPDATA%\rustpy2wheel-railway-access.txt` วิธีเข้าและตั้งค่าอยู่ใน [คู่มือ deploy](../examples/cross_windows/README.md) ปัจจุบันใช้ URL นี้ได้โดยตรง
- Railway project `ideal-illumination` / service `py-2-wheel` / environment `production` ล่าสุดที่ตรวจคือ deployment `db19e77e-6233-4ccd-94db-83041ff2ebde` จาก workspace ผ่าน CLI เว็บและตัว build อยู่ใน container เดียว ใช้กับซอร์สที่เจ้าของเชื่อถือ SQLite และไฟล์งานอยู่ใน container และอาจหายเมื่อ redeploy ยังไม่ได้เชื่อม Supabase
- Python และ Rust รองรับทั้งฟังก์ชันและคลาสในไฟล์เดียว ผลลัพธ์เป้าหมาย `cp310-abi3-win_amd64` สำหรับ Windows x64 กับ CPython แบบเปิด GIL ดู [ขอบเขต Python/OOP](supported_syntax.md) และ [คู่มือหน้าเว็บ](../web/src/GuideLessons.tsx)

## ฐาน Git และผลตรวจ

- `main` และ `origin/main` ที่ตรวจในเครื่องอยู่ที่ `bc0a681` งาน deploy อยู่ต่อจาก commit นี้: `Dockerfile` และ `.dockerignore` ยัง untracked ส่วน `src/py2wheel/build/wheel.py`, `web/server.py`, `web/workspace.py` และ `examples/cross_windows/README.md` มีการแก้ในเครื่อง ต้องรวมงาน deploy ก่อนใช้ GitHub เป็นฐานสำหรับ deploy ซ้ำ นอกจากนี้มีการแก้ `AGENTS.md` และเพิ่มเอกสารกับสคริปต์สำหรับฐานวัด Phase 0
- Deployment HTTPS ผ่านการตรวจหน้าเว็บและ assets, การขอรหัสผ่าน และการปฏิเสธ Origin อื่น ทดสอบส่ง Rust ผ่าน API ดาวน์โหลด wheel ตรวจ SHA-256 ติดตั้งออฟไลน์บน Windows x64 CPython 3.14.6 และเรียก `add(2, 3)` ได้ `5` ส่วนกรณีที่ผู้ใช้พบจาก PC บริษัทยังไม่มีซอร์สฉบับย่อและ diagnostic สำหรับรันซ้ำ
- Deployment ส่วนตัวก่อนหน้าผ่าน API สำหรับ Python/Rust ทั้งฟังก์ชันและคลาส รวม 4 wheels บน Windows 3.14.6 ส่วนการทดสอบข้ามรุ่นก่อนหน้านั้นใช้ wheel จาก Linux บน Windows 3.10–3.15 และ 3.16.0a2 ดู log ใน `build/linux-windows-poc/` ของ checkout เดิม
- Phase 0 วัดบน Windows x64 CPython 3.14.6 ได้ผลตามคาด 13 กรณี สร้าง ติดตั้งออฟไลน์ และเรียกใช้ 3 wheels อีก 10 กรณีหยุดที่ขั้นตรวจซอร์สตามฐาน และ unit tests ผ่าน 54 รายการ ดู [ผลและวิธีรันซ้ำ](language-coverage-baseline.md)
- Phase 1 ใช้เครื่องและรุ่น Python เดิม ผลตรงตามที่คาด 13 กรณี โดยสร้าง ติดตั้ง และเรียกได้ 4 wheels ขณะที่ 9 กรณีหยุดที่ขั้นตรวจซอร์ส Unit tests ผ่าน 62 รายการ, wheel integration ผ่าน 1 รายการ และ web build ผ่าน ผลนี้มาจาก checkout ในเครื่องพัฒนา
- Phase 2 วัดบน Windows x64 CPython 3.14.6 ได้ผลตามคาด 12 กรณี สร้าง ติดตั้งออฟไลน์ และเรียกใช้ 6 wheels ผ่าน unit tests 69 รายการ, wheel integration และ web build สร้าง wheel จากไฟล์ตัวอย่างจริงแยกไว้ที่ `dist/phase2` ในนาม `row_counts_python` กับ `row_counts_rust` ทั้งคู่เรียก `count_rows` ได้และให้ค่าและลำดับคีย์ตรงกับ CPython ผลนี้มาจากเครื่องพัฒนาและยังไม่ได้ deploy Phase 2 ขึ้น Railway
- Phase 3 วัดบน Windows x64 CPython 3.14.6 ได้ผลตามคาดครบ 9 กรณี สร้าง ติดตั้งออฟไลน์ และเรียกใช้ 7 wheels ผ่าน unit tests 73 รายการ, wheel integration และ web build กรณี Phase 3 ยืนยันผลคืน stdout การแก้ list และลำดับการประเมินกับ CPython การเปลี่ยน list เป็นการอ้างอิง PyList ทำให้รองรับ aliasing และ mutation ระหว่างลูป ประสิทธิภาพของลูปยังไม่มีผลวัดรอบนี้ และงานยังไม่ได้ deploy ขึ้น Railway
- Phase 4 วัดบน Windows x64 CPython 3.14.6 ได้ผลตามคาดครบ 9 กรณี สร้าง ติดตั้งออฟไลน์ และเรียกใช้ 8 wheels ผ่าน unit tests 80 รายการ, wheel integration และ web build ตรวจ stub ว่ามีค่า default ของฟังก์ชันและเมธอด ตัวอย่าง [Phase 4](../tests/fixtures/phase4.py) จัดการข้อความผิดรูปและ UTF-8 ผิดรูปได้ `int` ยังใช้ checked `i64` จึงให้ `OverflowError` สำหรับค่าเกินช่วง งานยังไม่ได้ deploy ขึ้น Railway
- รีวิว Workspace และ Guide ใน checkout นี้แล้ว แก้การคืนร่างหลังเปิดตัวอย่างแล้วสลับ Python/Rust หรือรีเฟรช แก้ตำแหน่งเลขบรรทัดและไฮไลต์ท้ายไฟล์เมื่อแถบเลื่อนกินพื้นที่ และเพิ่มบทนับข้อความที่ซ้ำในสารบัญพร้อมปรับการติดตามบทบนจอเตี้ย
- [ชุดทดสอบหน้าเว็บ](../web/tests/workspace.spec.ts) ผ่าน 7 กรณีใน Chrome บน Windows รวม footer ภาษาอังกฤษ เมนูติดขอบบน การจำภาษา และการปรับความสูง editor รันจากราก repo ด้วย PowerShell หลัง `npm --prefix web ci` โดยตั้ง `$env:PLAYWRIGHT_CHANNEL='chrome'` แล้วรัน `npm --prefix web run test:ui` ชุดนี้ build เว็บและเปิด preview เอง ส่วน `python -m pytest -q tests web/test_phase_c.py web/test_rust_build.py` ผ่าน 86 กรณี
- ประเด็นจาก review เดิมที่ยังเปิดในฝั่ง compiler คือการเรียก `__init__` ซ้ำ Phase 1 แก้การประกาศชื่อ field ที่ตรงกับ Rust keyword และแก้การค้นหา decorator ให้เห็นเฉพาะนิยามที่มีอยู่ตอนสร้างคลาส

## ประเด็นคุยต่อ

กลุ่มแรกที่สนใจคือคนที่ใช้ Python บน Windows บริษัทซึ่งติดตั้ง Rust/compiler ได้ยาก สมมติฐานที่ควรตรวจด้วยกรณีใช้งานจริงคือ บริษัทอนุญาตให้ส่งซอร์สประเภทใดออกไป build และใครตัดสินใจจ่าย

แนวทางที่เสนอคือเปิดหน้าแนะนำและคู่มือให้ค้นเจอ ทดลอง builder แบบเชิญก่อน แล้ววัดต้นทุนต่อ build เพื่อประเมินการขายเครดิต หากเปิดรับซอร์สจากผู้อื่น ต้องออกแบบการแยกงาน build จากเว็บ ข้อมูลลับ และงานข้ามผู้ใช้ พร้อมกำหนดเวลาและทรัพยากรต่อ build ส่วน SEO เสนอเริ่มจากบทสร้าง Windows wheel บน Linux บทติดตั้งโดยไม่มี Rust บนเครื่อง และบท Python class โดยอ้างผลทดสอบจริง ราคา คำค้น และภาษาญี่ปุ่นยังไม่ได้ยืนยันกับผู้ใช้เป้าหมาย

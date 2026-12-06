# ส่งต่องาน rustpy2wheel · 6 ธันวาคม 2026

**จุดเริ่ม session ถัดไป** รุ่นใหม่เปิดบน [Railway](https://py-2-wheel-production.up.railway.app/) แล้ว งานที่ยังค้างคือเชื่อม isolated worker สำหรับซอร์สที่ผู้ใช้เขียนเอง และทดสอบ Build/ดาวน์โหลดแบบ end-to-end ผ่านเว็บจริง

## Production ล่าสุด

- Deploy จาก archive ของ Git `6b12cb2` ที่ push ขึ้น branch `codex/rust-library-release` แล้ว Deployment `a98eebb4-2ab4-41bd-88c1-f91b0b1afcea` สถานะ SUCCESS โดยไฟล์ภายนอก commit เช่น `.agents/`, `docs/superpowers/`, `skills-lock.json` และ `supabase/.temp/` อยู่เฉพาะในเครื่อง
- ติด Railway volume ที่ `/data` และใช้ migration `20261205050000` กับ `20261206001000` บนฐาน Supabase จริง ตรวจผ่าน SQL แล้วว่ามีทั้งสองรายการใน migration ledger มีคอลัมน์ wheel_version และ trigger จำกัดประวัติเปิดอยู่
- ตรวจ HTTPS ได้ 200 และ API รายงาน guestBuildAvailable=true กับ trialExamplesOnly=true ขณะนี้ให้ Build เฉพาะซอร์สตัวอย่างทั้ง guest และสมาชิกจนกว่าจะตั้ง worker ประวัติ guest ตอบ 401 และ GitHub sign-in ส่งต่อไป Supabase ด้วย 302
- ทดสอบบน Edge ที่หน้า production แล้วว่าเมนูตัวอย่างกับชุดไลบรารีตรงแนวที่ 1002 พิกเซล และเลือก CSV แล้วได้ csv-v1 การตรวจรอบนี้ยังไม่ได้ส่งงาน Build จริงหรือทดสอบด้วยเซสชัน GitHub ของผู้ใช้

## ผลก่อน deploy บนฐาน Git `87ef48d`

- ตามรีวิว UI ล่าสุด เมนูโหลดตัวอย่าง Rust อยู่แถวเดียวกับตัวเลือกชุดไลบรารี ส่วนเมนู Python อยู่ข้างหัวข้อตัวแก้ไข ตรวจบน Edge ที่พอร์ต 8767 แล้วว่าตรงแนวที่ 1002 พิกเซล และที่ 390 พิกเซลหน้าไม่ล้นจอ
- เมนูโหลดตัวอย่างรวม 2 รายการใน Python และ 5 ใน Rust เลือกตัวอย่างแล้วได้ชุดไลบรารีที่ตรงกับซอร์ส เหตุที่ช่องชื่อโมเดลเคยหายบน localhost คือ UI เดิมเช็กโหมดบัญชี Supabase ตอนนี้แสดงทั้งสองโหมด พร้อมช่องเวอร์ชันตาม PEP 440 ที่ใช้สร้าง wheel และเก็บในประวัติ บทใหม่ในคู่มืออธิบาย PyO3, Rayon, NumPy และ CSV
- ผู้ใช้ยืนยันให้ guest Build เป็นข้อยกเว้นบน Railway โควตาบังคับบนเซิร์ฟเวอร์ใน transaction เดียวกับการสร้างงาน เมื่อใช้เซสชันเดิมหรือ IP เดิมแล้วจะส่งงานใหม่ไม่ได้ การระบุตัวคนผ่าน IP มีข้อจำกัดสำหรับเครือข่ายที่แชร์ IP และผู้เปลี่ยนทั้ง IP และเซสชัน บัญชีทั่วไปยังได้ 5 งานต่อวันเวลาไทย เจ้าของใช้ได้ไม่จำกัด
- จากการตรวจโค้ดพบว่าเดิม compiler ใช้ filesystem และ environment ของเว็บ รุ่นใหม่รับซอร์สที่แก้เองบนเว็บสาธารณะเมื่อมี worker แยกเท่านั้น ใน worker ปิด network ใช้ cache อ่านอย่างเดียวและจำกัดทรัพยากร ขณะยังไม่มี worker เว็บสาธารณะรับเฉพาะซอร์สตัวอย่าง โควตา guest ต้องใช้ Railway volume ถาวร ทั้งสองค่าเป็นเงื่อนไขของ production rollout
- ผลในเครื่องผ่าน unit/API 91 กรณี, Playwright บน Edge 20 กรณี และชุด Rust Build/diagnostics 5 กรณี ตรวจหน้า preview จริงทั้ง 390 และ 1414 พิกเซล ตัวอย่าง Rust ทั้งห้าชุดแสดงพอดีกับจอ ทดสอบ worker แบบ offline บน Docker ในเครื่อง ติดตั้ง Rust CSV wheel `1.2.3` และ typed-Python wheel `1.6.0.post1` บน Windows แล้ว import เรียกฟังก์ชันและตรวจเวอร์ชันสำเร็จ
- ทดสอบ migration ทั้งหมดกับ PostgreSQL ในเครื่องผ่าน PGlite รวม RLS, เวอร์ชัน, ขนาดซอร์ส, การ retry, 20 รายการใหม่ต่อนาที, 512 รายการคงค้าง และการยกเว้นบัญชีเจ้าของ `npm audit --omit=dev` รายงาน 0 รายการ ณ วันที่ตรวจ
- ตรวจ dependency ของ Python ที่ติดตั้งในเครื่องกับ advisory ของ PyPI พบรายการใน filelock 3.32.7 จึงนำ dependency นี้ออกจากเว็บและใช้ file lock ของระบบปฏิบัติการ ตรวจว่ากัน process ที่สองและคืน lock ได้ทั้ง Windows และ Linux

## รุ่นก่อนหน้าบน Railway

- Deploy จาก Git `bc552ca` ใน branch `codex/rust-library-release` ผ่าน archive ที่มีเฉพาะไฟล์ใน commit สถานะ `SUCCESS` และ deployment ID `3cb75eb0-9cf5-4feb-8b25-12662e18e0ce` ไฟล์ใน workspace ที่ไม่เข้า Git เช่น `.agents/`, `skills-lock.json`, `docs/superpowers/` และ `supabase/.temp/` ไม่ได้ถูกส่งขึ้น Railway
- นำ migration ทั้งสี่ไฟล์วันที่ `20261205` ขึ้น Supabase project `mkcqcvksjqzxmgieppqo` ด้วย SQL transaction และบันทึก migration ledger ใน transaction เดียวกัน เพราะเส้นทาง pooler ของ `migration up` หลุด ตรวจจาก Data API แล้วว่ามีคอลัมน์ `library_set` และ anonymous ยังถูกปฏิเสธด้วย `42501` ตรวจสิทธิ์ RPC แล้วว่า `authenticated` เรียกฟังก์ชันจองโควตาได้และ `anon` เรียกไม่ได้ ฐานข้อมูลมี identity ของบัญชีเจ้าของแล้ว
- ตรวจเว็บ production จากเซสชันใหม่ได้ HTTP 200 โดยไม่มี Basic Auth challenge, Build ตอบ 401 `sign_in_required`, History ตอบ 401 และ GitHub sign-in พาไป Supabase Auth ด้วย HTTP 302 ส่วนการ Build และเปิดประวัติจากบัญชีจริงยังรอผลทดสอบในเบราว์เซอร์

- กำหนด 5 งานต่อบัญชีต่อวันตามเวลาไทย งานที่ compiler แจ้งข้อผิดพลาดนับหนึ่งครั้ง คิวเต็มและการลองส่ง ID เดิมไม่กินสิทธิ์เพิ่ม ยกเว้น GitHub ID `81806285` ของ `thestreets1412` ตรวจจาก auth.identities บนฐานข้อมูล [migration โควตา](../supabase/migrations/20261205040000_limit_daily_builds.sql) ทดสอบฐานข้อมูลในเครื่องผ่านกรณีครั้งที่หก, retry, ข้ามวัน, เจ้าของ และ anonymous ส่วนชุดทดสอบ API ผ่าน 10 กรณี
- โควตาจำกัดจำนวนงานต่อบัญชี ตัว compiler ปัจจุบันอยู่ใน container เดียวกับเว็บ เมื่อเปิดให้บัญชีภายนอกส่ง Rust ควรแยก runner ออกจาก environment และฐานข้อมูลเซสชันของเว็บก่อนใช้งานสาธารณะ

## รีวิวหลัง Phase 5

- ทดสอบการแก้จากฐาน Git `1966adb` ในเครื่องก่อน commit ผลบน production อยู่ในหัวข้อด้านบน
- ชุด NumPy ตรวจชื่อโมดูล `numpy` ก่อนบันทึกซอร์สและเข้าคิว เพราะ wheel รุ่น `0.1.0` ที่ใช้ชื่อนี้ชนกับ dependency ของตัวเองและ pip ติดตั้งไม่ได้ คู่มือออฟไลน์ให้เตรียม wheel ในโฟลเดอร์ใหม่และใช้ `--force-reinstall` เมื่อชื่อและเวอร์ชันซ้ำกับ Build ก่อน [การตรวจชื่อ](../src/py2wheel/build/library_sets.py) · [คำสั่งติดตั้ง](../examples/cross_windows/README.md#ติดตั้ง-wheel-ชุด-numpy-แบบออฟไลน์)
- Editor เก็บชื่อโมเดลและชุดไลบรารีที่ผู้ใช้เปลี่ยนไว้ก่อนเปิดตัวอย่าง และคืนชุดพื้นฐานให้ร่างสำรองเก่าที่ไม่มีฟิลด์ชุดไลบรารี เมื่อ compiler หา Rayon ในชุดอื่นไม่เจอ หน้าเว็บแนะนำชุดที่ต้องเลือก หากเซสชันเปลี่ยนระหว่างเปิดแท็บ Build และ History จะแจ้งให้เก็บร่างแล้วรีเฟรช [ชุดทดสอบหน้าเว็บ](../web/tests/workspace.spec.ts)

- pytest ผ่านทั้ง 96 กรณี ครอบคลุม compiler, API และการสร้าง ดาวน์โหลด ติดตั้งออฟไลน์และเรียก wheel ทั้งสี่ชุดบน Windows x64 CPython 3.10.20 และ 3.14.6 ผลรอบสุดท้ายอยู่ที่ [pytest log](../build/review-phase5-pytest.log) และ [JUnit XML](../build/review-phase5-tests.xml) ในเครื่อง Playwright ผ่าน 19 กรณีบน Edge และแพ็กเกจ `py2wheel` ที่สร้างจริงมี Cargo.lock ตรงกับไฟล์ต้นฉบับของทั้งสี่ชุด
- ทดสอบติดตั้ง wheel ชุด NumPy สอง Build ที่ชื่อไฟล์และเวอร์ชันเดียวกัน แต่ส่งออกคนละฟังก์ชัน หลังติดตั้งทับแบบออฟไลน์บน CPython ทั้งสองรุ่น เรียกฟังก์ชันได้เฉพาะของ Build ใหม่และ `pip check` ผ่านทั้งคู่

## Phase 5 — สรุปยอดจาก CSV

- ชุด `csv-v1` เพิ่ม crate `csv 1.4.0` พร้อม Cargo.lock สำหรับชุดนี้และใช้ PyO3 เหมือนชุดพื้นฐาน ไม่มี Python dependency เพิ่ม ตัวอย่าง `totals_by_category` รับข้อความหัวตาราง `category,amount` แล้วสรุปยอดจำนวนเต็มตามกลุ่ม พร้อมรองรับฟิลด์ที่มี comma, quote และ newline [ตัวอย่าง Rust](../examples/rust2wheel/csv_category_totals.rs) · [ข้อมูลตัวอย่าง](../examples/rust2wheel/category_amounts.csv) · [คู่มือ](../examples/cross_windows/README.md#สรุปยอดจาก-csv-ด้วย-rust)
- [Migration เปิดชุด CSV](../supabase/migrations/20261205033504_allow_csv_library_set.sql) ขึ้น production แล้วหลัง migration ของ NumPy
- Playwright บน Edge ผ่าน 17 กรณี รวมเปิด History แล้ว Build ซ้ำด้วยชุด CSV ชุดทดสอบ API ผ่าน 10 กรณี และกรณี Build, ดาวน์โหลด, ตรวจ metadata, ติดตั้งออฟไลน์ และเรียก CSV บน CPython 3.10.20 กับ 3.14.6 ผ่าน ตัวอย่างให้ผลตรงกับ Python `csv.DictReader` และรายงานข้อผิดพลาดสำหรับหัวตารางผิด, ฟิลด์ไม่ครบ, ยอดไม่ใช่จำนวนเต็ม และยอดรวมเกินช่วง PostgreSQL ในเครื่องยืนยันว่าทั้งสี่ชุดยังอยู่และบัญชีอื่นอ่านรายการไม่ได้
- wheel ตัวอย่างที่ cross-build จาก Dockerfile เดียวกับ Railway ติดตั้งด้วย `pip --no-index --no-deps` และผ่านการตรวจเทียบผลทั้ง CPython 3.10.20 และ 3.14.6 บน Windows x64 ค่า SHA-256 คือ `4c2f2fac553c1024d0d33c6d0eb3608d7164bcdfd5a60b9f124745529c571c9c` ชุดออฟไลน์ `build/phase5/csv-offline-win_amd64.zip` มี wheel และไฟล์ CSV ทดสอบ

## Phase 4 — NumPy และการติดตั้งออฟไลน์

- ชุด `numpy-v1` ใช้ rust-numpy 0.27.1 กับ PyO3 0.27.2 และระบุ `numpy>=2.2.6,<3` ใน metadata ของ wheel ตัวอย่าง `sum_array` รองรับอาร์เรย์หนึ่งมิติ `float64` และ slice หน้าเว็บแสดงคำสั่งดาวน์โหลด dependency และติดตั้งออฟไลน์เมื่อ wheel พร้อม [ตัวอย่าง Rust](../examples/rust2wheel/numpy_array_sum.rs) · [คู่มือออฟไลน์](../examples/cross_windows/README.md#ติดตั้ง-wheel-ชุด-numpy-แบบออฟไลน์)
- Playwright บน Edge ผ่าน 16 กรณี สำหรับ Supabase ให้ใช้ [migration เพิ่มคอลัมน์](../supabase/migrations/20261205023224_add_source_revision_library_set.sql) ก่อน [migration เปิดชุด NumPy](../supabase/migrations/20261205030601_allow_numpy_library_set.sql) ผลทดสอบ PostgreSQL ในเครื่องยืนยันว่า Rayon เดิมยังอยู่, NumPy ใช้ได้กับ Rust และ RLS ยังแยกบัญชี สถานะ deploy ล่าสุดอยู่ในหัวข้อ Production ด้านบน
- wheel ตัวอย่างที่ cross-build บน Linux Docker ในเครื่องติดตั้งด้วย `pip --no-index --find-links` ใน virtualenv ใหม่บน Windows x64 ได้ทั้ง CPython 3.10.20 กับ NumPy 2.2.6 และ CPython 3.14.6 กับ NumPy 2.5.5 ผลตรงกับ NumPy ทั้งอาร์เรย์ปกติ, stride บวก, stride ลบ และอาร์เรย์ว่าง ตัวอย่างปฏิเสธ `int64` ด้วย `TypeError`
- สร้าง wheel ซ้ำด้วย Dockerfile เดียวกับ Railway ผ่านบน Rust 1.90 ในเครื่อง และตรวจเรียกตัวอย่างซ้ำผ่านทั้งสอง runtime ค่า SHA-256 คือ `5e651439460e7b778531032e13200b0b309da402689e12282bb7d027ff4166d3` ชุดออฟไลน์อยู่ที่ `build/phase4/numpy-offline-win_amd64.zip` มี wheel ตัวอย่างและ NumPy ของทั้งสองรุ่น ส่วน pytest ผ่าน 12 กรณีในเส้นทาง API และ Rust wheel

## Phase 3 — วัดผลจาก Python

- pyperf ผ่านครบ 17 กรณีและตรวจผลลัพธ์เทียบ Python ทุกขนาด รวมลำดับคีย์ของ `count_rows` ที่ 8,192 และ 131,072 แถว `IndexMap` ลดเวลาจาก Python ราว 15–22% ส่วน Rayon 4 เธรดลดเวลาจาก Rust เธรดเดียวราว 46–55% ในสามขนาดที่วัดตั้งแต่ 8,192 บรรทัด ข้อมูล 128 บรรทัดใช้ Rust เธรดเดียวเร็วกว่า
- ใช้ Windows x64 CPython 3.14.6 จากฐาน Git `1966adb` พร้อมโค้ด Phase 1–2 ใน workspace สคริปต์ ตัวอย่าง Rust และ lockfile สำหรับ IndexMap อยู่ใน `benchmarks/` ข้อมูลดิบ `build/phase3/timings.json` และ `build/phase3/build_times.json` อยู่ในโฟลเดอร์ build ที่ Git ข้าม

## Phase 2 — Rayon ใน Rust editor

- Rust editor เลือกชุดพื้นฐานหรือ Rayon ได้ ปุ่ม **ตัวอย่าง Rayon** เปิดซอร์สพร้อมเลือกชุดให้ เมื่อเปิดรายการจาก History จะได้ชุดเดิม และถ้า compiler แจ้งว่าหา Rayon ไม่พบในชุดพื้นฐาน หน้าเว็บจะแนะนำให้เปลี่ยนชุด [ตัวอย่าง Rayon](../examples/rust2wheel/rayon_count_lines.rs)
- เว็บ build และ Playwright บน Edge ผ่าน 15 กรณี รวมขั้นโหลดตัวอย่าง Rayon แก้ชุดหลัง compiler แจ้งปัญหา และเปิดรายการ Rust จาก History แล้วส่ง Build ด้วยชุดเดิม
- API และ Rust wheel ผ่าน pytest 10 กรณีบน Windows ผลครอบคลุม Build และดาวน์โหลด wheel ของทั้งสองชุด ติดตั้งด้วย pip แบบออฟไลน์ และเรียก `count_matching_lines("ok\\nerror\\nerror", "error")` จาก wheel ชุด Rayon ได้ `2`
- ฐาน Git ยังอยู่ที่ `1966adb` ตัวเลือก Rust, งาน History และ migration ยังอยู่ใน workspace Railway CLI ตรวจว่า deployment `7107a267-1b99-4b43-a8a5-229d00ba235c` ออนไลน์ คอลัมน์ `library_set` ยังรอตรวจบน Supabase production เพราะ MCP ต่ออายุ OAuth ไม่สำเร็จ และ CLI ยังไม่มีเซสชัน

## Phase 1 — ชุดไลบรารี Rust

- `core-v1` ใช้ PyO3 0.27.2 สำหรับ Python และ Rust ส่วน `rayon-v1` เพิ่ม Rayon 1.11.0 สำหรับ Rust ทั้งสองชุดใช้ Cargo lockfile ของตัวเองและติดตั้ง wheel โดยใช้ Python อย่างเดียวได้ [รายการชุดไลบรารี](../src/py2wheel/build/library_sets.py)
- API รับ `librarySet` ในคำขอ Build และบันทึกประวัติ ใช้ `core-v1` เมื่อไม่ได้ส่งค่า ตรวจชุดก่อนบันทึกและเข้าคิว รหัสคำขอเดิมลองใหม่ได้เมื่อใช้ชุดเดิม เปิดรายการจาก History แล้ว editor ส่งชุดเดิมใน Build ครั้งใหม่
- ใช้ [migration เพิ่ม library_set](../supabase/migrations/20261205023224_add_source_revision_library_set.sql) ก่อน deploy แอป รายการเดิมจะได้ `core-v1` ทดสอบ migration ใน PostgreSQL แบบฝังตัวแล้ว การ migrate และผลตรวจ Data API บน production ยังรอรอบ deploy
- ผลบน Windows x64 CPython 3.14.6 ผ่าน pytest 91 กรณี รวม Build, ดาวน์โหลด, ตรวจ hash, ติดตั้งออฟไลน์ และเรียกฟังก์ชันของ wheel ทั้งสองชุด ตัวอย่าง Rayon ให้ `square_sum([1, 2, 3]) == 14` หลังปรับการรายงาน conflict รัน API ซ้ำผ่าน 8 กรณี Playwright บน Edge ผ่าน 14 กรณี รวมเปิดงาน Rust จาก History ในแท็บใหม่ รีเฟรช และส่ง Build ด้วย `rayon-v1` ตรวจแพ็กเกจ `py2wheel` แล้วว่ารวม lockfile ทั้งสองไว้

## ผลตรวจ Phase 0 ฝั่ง Rust

- ผู้ใช้ให้ปิด Phase 0 หลังยืนยันล็อกอิน, Build, ดาวน์โหลด และเปิดรายการเดิมจาก History การ Build ซ้ำจากรายการนั้นบน Railway ยังไม่มีผลยืนยันในแชตนี้
- พบสาเหตุที่ประวัติ Rust ดูเหมือนหายเมื่อเปิดแท็บหรือเบราว์เซอร์ใหม่ ตัวเว็บเดิมขอประวัติเฉพาะภาษาของ editor แท็บใหม่เริ่มที่ Python ส่วนรีเฟรชในแท็บเดิมยังอยู่ที่ Rust ใน workspace แก้ให้ History ขอประวัติทั้งสองภาษาของเจ้าของผ่าน Data API และสลับภาษา editor เมื่อเปิดซอร์ส การทดสอบ API ยืนยันว่าบัญชีเดียวกันในอีกเซสชันเห็นรายการ Rust และบัญชีอื่นเห็นรายการว่าง การทดสอบบน Edge ยืนยันว่าแท็บที่เริ่มที่ Python เปิดซอร์ส Rust ได้โดยร่าง Python ยังอยู่
- Railway CLI ยืนยันว่า production ออนไลน์และ deployment `7107a267-1b99-4b43-a8a5-229d00ba235c` สำเร็จ HTTP log ยืนยันการดาวน์โหลด wheel ได้ 200 เวลา 21:42 น. วันที่ 4 ธันวาคม 2026 ตามเวลาไทย Deployment มาจาก workspace ผ่าน CLI และใช้ฐาน Git `1966adb` การแก้ Supabase ที่ระบุด้านล่างยังอยู่ใน workspace
- ติดตั้ง `count_prime_gaps_over-0.1.0-cp310-abi3-win_amd64.whl` จากโฟลเดอร์ Downloads ใน virtualenv ใหม่บน Windows x64 CPython 3.14.6 ด้วย `pip install --no-index --no-deps` สำเร็จ ตรวจ `import` และผลกับ Python อ้างอิงผ่าน 5 กรณี เช่น `count_prime_gaps_over(20, 3) == 2` ค่า SHA-256 คือ `7d2d6f29e35d15e5e3d3372c09fc298e053e73dad85d3de44af9d781e06592c0`
- Playwright บน Edge ในเครื่องผ่าน 2 กรณีที่ตรวจการใช้รหัสคำขอเดิมเมื่อ retry และการเปิดซอร์สจาก History ส่วน `web/test_phase_c.py` และ `web/test_rust_build.py` ผ่านรวม 9 กรณี การตรวจบน Railway ใช้ผลที่ผู้ใช้ยืนยันและ HTTP log เนื่องจากเบราว์เซอร์ของ Codex เข้าไม่ถึงเซสชันที่ล็อกอินแล้ว

## เว็บที่ใช้งานอยู่

- [เปิดเว็บบน Railway](https://py-2-wheel-production.up.railway.app/) ผ่าน HTTPS จากเบราว์เซอร์ด้วยบัญชี `wheel` รหัสเก็บบน PC ที่ตั้งค่าใน `%LOCALAPPDATA%\rustpy2wheel-railway-access.txt` วิธีเข้าและตั้งค่าอยู่ใน [คู่มือ deploy](../examples/cross_windows/README.md) ปัจจุบันใช้ URL นี้ได้โดยตรง
- Railway project `ideal-illumination` / service `py-2-wheel` / environment `production` ใช้ deployment `7107a267-1b99-4b43-a8a5-229d00ba235c` จาก workspace ผ่าน CLI ตรวจแล้วว่า HTTPS ตอบ 200 และ redirect ผ่าน Supabase ไป GitHub ด่าน Basic Auth ยังทำงาน ประวัติซอร์สใช้ Supabase ส่วนงาน Build และ wheel ชั่วคราวอยู่ใน container
- เปิดเฉพาะ GitHub ผ่าน `SUPABASE_AUTH_PROVIDERS=github` ส่วน UI ของ Google อยู่ในคอมเมนต์ Callback ของเว็บคือ `https://py-2-wheel-production.up.railway.app/auth/github/callback` หากกลับไป `localhost:3000` หลังอนุญาต ให้ตรวจ Site URL และ Redirect URLs ใน Supabase
- เมื่อส่ง Build เว็บบันทึกชื่อโมเดล ชื่อโมดูล ภาษา และซอร์สลง `public.source_revisions` ตามเจ้าของก่อนเข้าคิว จึงเก็บฉบับที่คอมไพล์ไม่ผ่านได้ รหัสคำขอเดิมใช้ลองใหม่ได้ ปุ่มบันทึกด้วยตนเองใช้ตารางเดียวกัน ก่อนเปิด production ตรวจ SQLite เดิมพบประวัติ 0 รายการ
- หลังล็อกอินครั้งแรก ทั้งประวัติและการบันทึกก่อน Build ได้ HTTP 503 รหัส `PGRST002` บันทึก PostgREST ระบุ `pg_pgrst_no_exposed_schemas` แก้โดยตั้ง `pgrst.db_schemas=public` ให้ role `authenticator` ผ่าน SQL แล้ว reload config และ schema ค่านี้มีผลเหนือ Exposed schemas ในแดชบอร์ด
- หลังแก้ ทดสอบ Data API จริงด้วยสองบัญชี บัญชีเจ้าของบันทึกได้ HTTP 201 อ่านชื่อภาษาไทยและซอร์สกลับมาตรงต้นฉบับ และลบได้หนึ่งรายการ อีกบัญชีอ่านและลบได้ศูนย์รายการ ล้างข้อมูลและบัญชีทดสอบทั้งสองแล้ว
- Python และ Rust รองรับทั้งฟังก์ชันและคลาสในไฟล์เดียว ผลลัพธ์เป้าหมาย `cp310-abi3-win_amd64` สำหรับ Windows x64 กับ CPython แบบเปิด GIL ดู [ขอบเขต Python/OOP](supported_syntax.md) และ [คู่มือหน้าเว็บ](../web/src/GuideLessons.tsx)

## ฐาน Git และผลตรวจ

- ฐาน Git ในเครื่องอยู่ที่ `1966adb` บน `main` งาน Supabase และปุ่ม GitHub ที่ deploy ยังเป็นการเปลี่ยนแปลงใน workspace ให้รวมงานเหล่านี้ก่อนใช้ GitHub เป็นฐานสำหรับ deploy ซ้ำ
- ไฟล์ใหม่ที่ต้องติดตามเมื่อรวมงาน ได้แก่ [ตัวเชื่อม Supabase](../web/supabase_account.py), [การแยก draft ตามเซสชัน](../web/src/account.ts) และ [migration ตารางประวัติ](../supabase/migrations/20261203185045_create_source_revisions.sql) รวมถึงการแก้ Dockerfile และ `.dockerignore` เพื่อให้ image มีไฟล์ที่ backend ใช้
- รุ่น UI ที่เปิดเฉพาะ GitHub ผ่าน `web/test_phase_c.py` 8 กรณีและ Playwright บน Edge 13 กรณีในเครื่อง บน production ตรวจหน้าเว็บได้ HTTP 200 เส้นทาง Google ได้ 404 และการอ่านประวัติโดยไม่มีเซสชัน GitHub ได้ 401

## หลักฐานเดิมของ compiler และหน้าเว็บก่อนเชื่อม Supabase

สถานะ deploy และจำนวน tests ด้านล่างเป็นผล ณ รอบทดสอบของแต่ละระยะ สำหรับงานภาษาบน PC บริษัทให้เริ่มจาก [ชุดวัดความครอบคลุม](language-coverage-baseline.md)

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

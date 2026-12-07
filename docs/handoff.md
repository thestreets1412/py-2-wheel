# ส่งต่องาน rustpy2wheel · 7 ธันวาคม 2026

**งานถัดไป** Phase 1–3 เปิดบน Production แล้ว Guest ดาวน์โหลด wheel ได้และส่ง Build ไม่ได้ ใช้ log ของเว็บและ GitHub Issues เพื่อดูความสนใจ ผู้ใช้ให้พักการเปิด worker บน Production และใช้ Trial/Free สำหรับงานช่วงนี้ การประเมิน Railway Sandbox แยกอยู่ใน Phase 4 ส่วน Google Search Console นัดตรวจดัชนีและคำค้นซ้ำวันที่ 3 มกราคม 2027 เวลา 10:00 น. ตามเวลาไทย [เปิด workspace](https://py-2-wheel-production.up.railway.app/#workspace) · [คู่มือ typed Python](https://py-2-wheel-production.up.railway.app/guides/typed-python-to-windows-wheel/)

ฐานแอปที่รันจริงคือ `71c5f0b` บน `codex/rust-library-release` บริการคือ `py-2-wheel` ใน environment `production` ของ project `ideal-illumination` ส่วน `main` มี commit `781a330` ซึ่งเพิ่มลิงก์ไปยังเว็บและคู่มือใน README สำหรับผู้เข้าชม GitHub

## เผยแพร่ Phase 1–3 บน Railway

- Push `71c5f0b362fc5424c6e08aa2ef56f5e024c98f9c` เข้า GitHub แล้ว deploy จาก Git archive ของ commit เดียวกันผ่าน Railway CLI ได้ deployment `9f89272d-2bdf-4eb8-b9b6-6aeebf2d9ad2` สถานะ `SUCCESS` ส่วน `.agents/`, `docs/superpowers/`, `skills-lock.json` และ `supabase/.temp/` อยู่นอก Git และไม่ได้อยู่ในชุด deploy [GitHub](https://github.com/thestreets1412/py-2-wheel/commit/71c5f0b362fc5424c6e08aa2ef56f5e024c98f9c) · [Railway](https://railway.com/project/edd10201-170c-4089-9227-09e8d36365c1/service/7e22c53f-f534-4a7a-ad99-94b00ee821b6?id=9f89272d-2bdf-4eb8-b9b6-6aeebf2d9ad2)
- บน Production `/api/target` ตอบ `guestBuildAvailable=false` และ `trialExamplesOnly=true` คำขอ Build ของ Guest ตอบ `401 sign_in_required` หน้าแรก คู่มือ ข้อกำหนด robots และ sitemap ตอบ 200 Edge ตรวจหน้า Guest ภาษาไทยที่ 390 พิกเซลและภาษาอังกฤษที่ 1280 พิกเซล ดาวน์โหลด wheel ได้ ไฟล์ CSV สคริปต์ และซอร์สตรงกับ archive และลิงก์ Community ชี้ไปที่หน้าเขียน Issue บน GitHub
- ดาวน์โหลด wheel ทั้งสองจาก Production ซ้ำโดยไม่ใช้เซสชัน SHA-256 ตรงกับไฟล์ release ติดตั้งออฟไลน์ใน CPython 3.10.20 บน Windows x64 แล้ว `import` และเรียกใช้ได้ ตัวตรวจพบปัญหา 4 จุดตามคาด ตัวรวมยอดให้ผล `{'Parts': 12}`
- การตรวจ GitHub sign-in บน Production ยืนยันการส่งต่อ 302 ยังไม่ได้ล็อกอินด้วยบัญชีจริงหรือทดสอบ Supabase Data API ไม่มีการเปลี่ยนแผนหรือเปิด Sandbox

## รีวิวและแก้บัค Phase 1–3

- บนฐาน `988d6a6` ทำซ้ำได้ว่า CSV ที่เปิดเครื่องหมายคำพูดค้างไว้ข้ามเรคอร์ดเคยออกด้วยรหัส 0 แก้ตัวตรวจและสร้าง wheel รุ่น `0.1.1` บน Windows ให้แจ้งข้อผิดพลาดและสคริปต์ออกด้วยรหัส 2 สำหรับ quote ผิดรูป รุ่นใหม่รองรับฟิลด์ที่มีคอมมา ขึ้นบรรทัดใหม่ และเครื่องหมายคำพูดซ้อนตามกติกา CSV [ซอร์ส](../examples/rust2wheel/csv_preflight.rs) · [เทสต์ wheel](../web/test_rust_build.py)
- แก้หน้า Guest ให้แจ้งเมื่อ GitHub ส่งกลับ `?login=failed` และให้โหลดตัวอย่างพร้อมปุ่มลองตรวจบัญชีอีกครั้งเมื่อ Account API ล้มเหลว แก้คำสั่งตัวอย่างรวมยอดให้ทดลองแยกจากตัวตรวจหลักได้ และปรับคู่มือ Railway ให้ตรงกับสิทธิ์ Guest ปัจจุบัน [หน้า Guest](../web/src/main.tsx) · [เทสต์ Edge](../web/tests/workspace.spec.ts)
- SHA-256 ของ `csv_preflight-0.1.1-cp310-abi3-win_amd64.whl` คือ `057da119be2fda6de519b3416a9d07533cd7c72fb3d1cfd88cece2be1b28a5b0` ไฟล์รุ่น 0.1.0 ด้านล่างเป็นข้อมูลประวัติของ Phase 2 ทดแทนในชุดแจกด้วยรุ่น 0.1.1
- ผลรอบรีวิวผ่าน Python unit/API และเทสต์ wheel 101 กรณี (เว้นชุดคอมไพล์และ worker เดิม 6 กรณี), Edge 48 กรณี และตรวจ Flask โหมดเว็บสาธารณะในเครื่องบน CPython 3.10.20 ดาวน์โหลด wheel ทั้งสองตัว ติดตั้งออฟไลน์แล้วเรียกใช้ได้จริง ตรวจว่า Guest ส่ง Build ได้ 401 และไม่มีการส่งงานให้ worker

## ชวนเข้าร่วม Community · Phase 3

- ท้ายตัวอย่าง CSV มีปุ่มเสนอกฎและขอเข้าเบตา ไทยและอังกฤษ ทั้งสองปุ่มเปิดหน้าเขียน Issue บน GitHub โดยกรอกเพียงชื่อและคำถามตั้งต้น ผู้ใช้เลือกเองว่าจะส่งอะไร หน้าเว็บระบุว่า Issue เป็นสาธารณะและควรยกข้อมูลสมมติ คำขอเบตายังต้องให้เจ้าของอนุมัติ [หน้าชวนเข้าร่วม](../web/src/main.tsx) · [GitHub Issues](https://github.com/thestreets1412/py-2-wheel/issues)
- หลังเผยแพร่ ใช้ log ของเว็บเดิมดูจำนวนคำขอ `GET /sample-wheels/<ชื่อไฟล์> 200` แยกตามตัวอย่าง และใช้ Issue ที่หัวข้อขึ้นต้นด้วย `[CSV rule]` หรือ `[Beta request]` ดูกรณีใช้งานจริง จำนวนคำขออาจรวมการดาวน์โหลดซ้ำและบอต จึงใช้วัดความสนใจเบื้องต้น และแอปไม่รู้ว่าผู้ใช้ติดตั้งหรือรันบนเครื่องแล้วหรือยัง [ตัวบันทึกคำขอเดิม](../web/server.py#L532)
- ข้อเสนอและคำขอเบตาส่งเมื่อผู้ใช้กดโพสต์ Issue บน GitHub เอง
- Playwright บน Edge ผ่าน 2 กรณีที่ 390 และ 1280 พิกเซล ตรวจชื่อและคำถามของ Issue ทั้งสองภาษาและยืนยันว่าการคลิกใช้ GET โดยไม่มี POST ไปยัง GitHub หรือ Build API ทาง GitHub จริงตอบให้เข้าสู่ระบบสำหรับทั้งสองลิงก์ [เทสต์หน้า Guest](../web/tests/workspace.spec.ts)

## ตัวอย่างตรวจ CSV ก่อนนำเข้าระบบ · Phase 2

- ตัวอย่างหลักของ Guest คือ CSV Preflight ตรวจคอลัมน์บังคับที่ว่าง ค่าซ้ำในคอลัมน์ที่กำหนด และเรคอร์ดที่จำนวนคอลัมน์ต่างจากหัวตาราง รายการซ้ำอ้างกลับไปยังเรคอร์ดแรกที่พบ โดยนับหัวตารางเป็นเรคอร์ด 1 ไฟล์ทดลองแสดงปัญหา 4 จุด คำสั่งภาษาไทยและอังกฤษมีทั้งรันตัวอย่างและตั้งชื่อคอลัมน์เอง ตัวอย่างรวมยอด Phase 1 ยังดาวน์โหลดได้จากหน้าเดียวกัน [ซอร์ส Rust](../examples/rust2wheel/csv_preflight.rs) · [สคริปต์ Python](../examples/rust2wheel/check_csv.py) · [ไฟล์ทดลอง](../examples/rust2wheel/inventory_sample.csv)
- ใช้ `build_rust` กับชุด `csv-v1` สร้างต้นแบบ `csv_preflight-0.1.0-cp310-abi3-win_amd64.whl` ในเครื่อง ก่อนแทนด้วยรุ่น 0.1.1 Vite จัดซอร์ส สคริปต์ และ CSV ต้นฉบับเป็น static assets ทุกไฟล์ดาวน์โหลดได้โดยไม่สร้างงาน Build
- ผ่าน Flask/API 18 กรณี และ Playwright บน Edge เฉพาะส่วนที่แก้ 4 กรณี ตรวจการดาวน์โหลดไฟล์ทั้งสี่ที่ 390 และ 1280 พิกเซล รวมเนื้อไฟล์ที่ตรงกับต้นฉบับ ติดตั้ง wheel แบบออฟไลน์บน CPython 3.10.20 และ 3.14.6 พบปัญหาตามตัวอย่างทั้งสี่จุด ทดสอบเพิ่มกรณี UTF-8 BOM, CRLF, คอลัมน์ซ้ำ และชื่อคอลัมน์ที่ไม่มีจริงบน 3.14.6 [เทสต์ wheel](../web/test_rust_build.py)

## Guest ดาวน์โหลดอย่างเดียว · Phase 1

- เปลี่ยนหน้าเว็บสาธารณะสำหรับ Guest เป็นหน้าดาวน์โหลด wheel รวมยอดตามหมวดจาก CSV พร้อมคำสั่งติดตั้งและทดลองใช้ภาษาไทยและอังกฤษ ใช้ซอร์สตัวอย่างเดิม `csv_category_totals.rs` กับชุด `csv-v1` สร้างในเครื่องและบรรจุไฟล์ไว้ใน `web/public/sample-wheels/` ซึ่ง Vite คัดลอกเข้าอิมเมจผ่าน `web/dist` เมื่อปรับซอร์สตัวอย่างให้สร้าง wheel ด้วยเลขรุ่นใหม่และอัปเดตชื่อไฟล์ที่หน้าเว็บ [ซอร์ส Rust](../examples/rust2wheel/csv_category_totals.rs) · [หน้าดาวน์โหลด](../web/src/main.tsx)
- บนเว็บสาธารณะ `POST /api/jobs` ตอบ `401 sign_in_required` สำหรับ Guest ก่อนจองสิทธิ์หรือเข้าคิว แม้ตั้ง worker แล้วหรือมี volume เดิม ส่วนผู้ที่ล็อกอินและ Guest ใน workspace ที่เปิดในเครื่องใช้เส้นทาง Build เดิม การดาวน์โหลดตัวอย่างไม่ต้องมีเซสชัน [Flask API](../web/server.py) · [เทสต์ API](../web/test_phase_c.py) · [เทสต์หน้าเว็บ](../web/tests/workspace.spec.ts)
- ไฟล์ wheel `csv_category_totals-0.1.0-cp310-abi3-win_amd64.whl` ขนาด 121,237 ไบต์ SHA-256 `b3d46b555938518f77e7fc54ec624bb31dbad32b049e9a2a3b1f9664c82ef664`
- ผ่าน unit และ Flask API 100 กรณี และ Playwright บน Edge 46 กรณี รวมดาวน์โหลดซ้ำบนเดสก์ท็อปและมือถือโดยไม่ส่ง Build ครบทั้งสองภาษา ทดสอบดาวน์โหลดจาก Flask โหมดสาธารณะจำลองและติดตั้งออฟไลน์บน Windows x64 ด้วย CPython 3.10.20 และ 3.14.6 ได้ `{'Parts': 12}` ทั้งสองรุ่น

## ข้อกำหนดการใช้งาน Phase 1–3

- ร่างภาษาไทยครบแล้วบนฐานในเครื่อง `842cef2` ตรวจเงื่อนไขจากโค้ดและอ่าน `/api/target` บน Railway ได้ว่าเว็บสร้าง wheel สำหรับ Windows x64 / CPython 3.10+ แบบเปิด GIL และเปิด Build เฉพาะตัวอย่าง งานรอบนี้เพิ่มร่างและปรับ handoff [ร่างข้อกำหนดการใช้งาน](terms-of-use.th.md)
- ร่าง `draft-1` ไทยและอังกฤษมี `noindex` และเปิดอ่านได้โดยไม่ล็อกอิน `/terms/` และ `/terms/th/` บน Flask ส่งไปยัง URL ของฉบับปัจจุบัน ลิงก์จากหน้า Build เปิดแท็บใหม่ และมีคำแนะนำทดสอบผลหลัง `import` บนเว็บสาธารณะร่างเปิดให้อ่านอย่างเดียว ผู้ใช้ Build ได้โดยไม่ต้องยอมรับร่าง [ฉบับอังกฤษ](../web/terms/draft-1/index.html) · [ฉบับไทย](../web/terms/draft-1/th/index.html)
- เมื่อเปิดการยอมรับ Flask บันทึกผ่าน `/api/terms/acceptance` ใน SQLite บนพื้นที่เก็บข้อมูลเดิม โดยสมาชิกอิงบัญชีและ Guest อิงเซสชัน เก็บรหัสอ้างอิงแบบ HMAC แยกขอบเขตจากโควตา พร้อมเวอร์ชันและเวลา UTC ของการยอมรับครั้งแรก บันทึก Guest หมดอายุหลัง 30 วัน การส่ง Build ต้องมีทั้งเวอร์ชันปัจจุบันและบันทึกการยอมรับของผู้ส่ง ก่อนบันทึกซอร์สหรือใช้โควตา [API](../web/server.py) · [การจัดเก็บ](../web/workspace.py)
- Phase 3 ผ่าน Playwright บน Edge 31 กรณี ชุด `web/test_phase_c.py` 11 กรณี และ Rust diagnostics 1 กรณี ใช้ Edge ต่อกับ Flask จริงในเครื่องด้วยฐานใหม่ ยืนยันว่าเรียก Build ก่อนยอมรับได้ 409 การยอมรับยังอยู่หลังรีโหลดโดย Guest ใหม่ไม่ได้รับสถานะตามไป และดาวน์โหลด `inspection_native-0.1.0-cp310-abi3-win_amd64.whl` ได้หลังยอมรับ ส่วนการสลับบัญชี การเข้าสู่ระบบใหม่ และการเปิด History มาทำ Build ใช้ Supabase จำลอง
- รอบรีวิวแก้การตรวจเซสชันของแท็บเก่าบน runner ในเครื่อง และตรวจอายุการยอมรับของ Guest ตอนอ่านและตอนยืนยันซ้ำ UI แจ้งเมื่อเปลี่ยนฉบับระหว่างติ๊กและเมื่อบันทึกล้มเหลว ลิงก์ footer ใช้ฉบับปัจจุบันทั้งบน Flask และ Vite ส่วน Docker รับไฟล์ไกด์ ข้อกำหนด และ Vite config ใน build context แล้ว
- หลังแก้ ผ่าน Playwright บน Edge 34 กรณี และชุด Flask/API 14 กรณี ชุด Rust Build ผ่าน 4 กรณีในรอบหลักและข้าม NumPy จากนั้นรันกรณี NumPy พร้อม wheelhouse แล้วผ่านการติดตั้งแบบออฟไลน์ ตรวจอิมเมจ Docker ตัวรันในเครื่องแล้ว ทั้ง `/terms/` และ `/terms/th/` ส่งต่อไปหน้า `draft-1` ตามภาษา ได้ HTTP 200 โดยไม่สร้างคุกกี้เซสชัน
- ก่อนใช้ข้อกำหนดฉบับจริง ให้เติมชื่อผู้ให้บริการ ช่องทางติดต่อ เลขฉบับ วันที่มีผล และลิงก์ประกาศความเป็นส่วนตัว แล้วทบทวนถ้อยคำความรับผิดทั้งสองภาษา ให้เพิ่มหน้า HTML ทั้งสองภาษาในโฟลเดอร์เวอร์ชันใหม่ เก็บไฟล์เดิม และเปลี่ยน [เลขฉบับปัจจุบัน](../web/terms-version.txt) ที่ Flask และ Vite อ่านร่วมกัน เว็บสาธารณะจะขอการยอมรับเมื่อเลขฉบับขึ้นต้นด้วยชื่ออื่นนอกเหนือจาก `draft-`

## รีวิว UI ตั้งแต่เลือกตัวอย่างถึงเปิดประวัติ

- แผนในแชตกำหนด 4 Phase คือข้อมูลก่อน Build การอ่านคู่มือ จาก Build ไปถึง import และการเปิดงานเดิม พร้อมเกณฑ์ร่วมสำหรับไทยและอังกฤษบนมือถือและเดสก์ท็อป งานรีวิวรวมอยู่ใน `4f56c9c` บน `codex/rust-library-release`
- แก้การเปิดประวัติที่ตอบช้าแล้วทับร่างที่เพิ่งแก้หรือสลับโหมด เปิดประวัติได้แม้โหลดข้อมูลเครื่อง Build ล้มเหลว และลองโหลดเครื่องหรือรายการประวัติใหม่ได้จากหน้าเดิม การออกจากระบบกลับไปหน้า Guest ได้แม้เบราว์เซอร์บล็อกการลบร่าง [History](../web/src/History.tsx) · [ขอบเขตของร่าง](../web/src/account.ts)
- ร่างที่เก็บไว้แล้วมีบางช่องผิดชนิดเปิดได้โดยรักษาค่าที่ถูกต้อง และข้อความผลการคัดลอกคำสั่งเปลี่ยนตามภาษาที่เลือก [Workspace](../web/src/main.tsx) · [ปุ่มคัดลอก](../web/src/CopyCommand.tsx)
- Playwright บน Edge ผ่าน 41 กรณี รวมหน้า Workspace และคู่มือทั้งสองภาษาที่ความกว้าง 390 และ 1280 พิกเซล ชุด Flask/API ผ่าน 14 กรณี และทดสอบ Rust จริง 2 กรณี ได้แก่ตำแหน่งข้อผิดพลาดและดาวน์โหลด ติดตั้ง เรียกใช้ CSV wheel บน Windows การทดสอบสมาชิกใช้ข้อมูลบัญชีจำลอง ขั้นต่อไปก่อนยืนยันบน Railway คือเปิดงานข้ามเซสชันด้วยบัญชี GitHub จริงหลังเผยแพร่ [เทสต์ UI](../web/tests/workspace.spec.ts) · [เทสต์ wheel](../web/test_rust_build.py)

- ทดสอบครบเส้นทางบน Edge ที่ต่อกับ Flask จริงในเครื่อง เลือก Rust → CSV ยอมรับข้อกำหนด กด Build แล้วดาวน์โหลด `csv_category_totals-0.1.0-cp310-abi3-win_amd64.whl` นำคำสั่งติดตั้งและ import ที่หน้าเว็บแสดงไปรันใน Python environment ใหม่บน Windows แบบออฟไลน์ ได้ผล `{'Parts': 12}` ตรงกับข้อมูล 5 + 7
- รอบเผยแพร่เพิ่มกรณีกด “Choose an example” ก่อนโหลดบัญชีเสร็จ และกรณีที่ร่างข้อกำหนดบนเว็บสาธารณะเปิดให้อ่านโดยไม่บันทึกการยอมรับ ผ่าน Playwright บน Edge 43 กรณี และ Flask/API 15 กรณี

## Production ล่าสุด

- Deploy ผ่าน Railway CLI จาก archive ของ Git `fcea70c` ที่ push ขึ้น `codex/rust-library-release` แล้ว Deployment `8ba61b52-5261-4460-a4bd-04a7e81dbbfd` ขึ้น `SUCCESS` ไฟล์นอก Git ที่อยู่เฉพาะในเครื่องคือ `.agents/`, `docs/superpowers/`, `skills-lock.json` และ `supabase/.temp/` [Railway deployment](https://railway.com/project/edd10201-170c-4089-9227-09e8d36365c1/service/7e22c53f-f534-4a7a-ad99-94b00ee821b6?id=8ba61b52-5261-4460-a4bd-04a7e81dbbfd)
- ตรวจหน้าแรก คู่มือ `robots.txt` `sitemap.xml` และร่างข้อกำหนดทั้งสองภาษาได้ HTTP 200 บน production ส่วน History ตอบ 401 สำหรับ Guest และ GitHub sign-in ส่งต่อด้วย 302 บน Edge ที่ 390 พิกเซล กดเลือกตัวอย่างระหว่างโหลดบัญชีแล้วเมนูรับโฟกัสเมื่อพร้อม เลือก Rust → CSV เห็น Windows x64 และปุ่ม Build พร้อมใช้โดยไม่ต้องยอมรับร่าง จากนั้นเปิดคู่มือภาษาไทยในธีมสว่างได้ รอบนี้ยังไม่ได้ส่ง Build หรือเปิด History ด้วยบัญชีจริงบน production
- ตรวจ `robots.txt`, `sitemap.xml` และหน้า HTML ทั้งสองโดยไม่ล็อกอินบน Railway ได้ HTTP 200 ยืนยันสิทธิ์ URL-prefix ใน Search Console ด้วยแท็ก HTML แล้ว และ sitemap ขึ้น Success โดย Google พบ 2 URL [robots.txt](https://py-2-wheel-production.up.railway.app/robots.txt) · [Sitemaps ใน Search Console](https://search.google.com/search-console/sitemaps?resource_id=https%3A%2F%2Fpy-2-wheel-production.up.railway.app%2F)
- วันที่ 6 ธันวาคม 2026 ทั้งสอง URL มีสถานะ `Discovered - currently not indexed` แต่ Live Test ขึ้น `URL is available to Google` ทั้งคู่ คำขอ Request indexing ทั้งสองครั้งติดโควตารายวัน รายงาน Performance ช่วง 28 วันยังประมวลผลและไม่มีข้อมูลคำค้นให้รายงาน [Performance](https://search.google.com/search-console/performance/search-analytics?resource_id=https%3A%2F%2Fpy-2-wheel-production.up.railway.app%2F&num_of_days=28)
- Railway ยัง deploy อัตโนมัติจาก `main` การอัปเดต README ที่ `781a330` ทำให้ deployment `729794a4-d817-4618-a8e0-9e0abd0255c5` เอาโค้ดเก่าที่ใช้ HTTP Basic Auth กลับขึ้นชั่วคราว จึงต้อง deploy archive ของ `995e454` ซ้ำ หาก push เข้า `main` ก่อนรวมโค้ดรุ่นสาธารณะ ให้ตรวจหน้าเว็บโดยไม่ล็อกอินหลัง Railway deploy
- ติด Railway volume ที่ `/data` และใช้ migration `20261205050000` กับ `20261206001000` บนฐาน Supabase จริง ตรวจผ่าน SQL แล้วว่ามีทั้งสองรายการใน migration ledger มีคอลัมน์ wheel_version และ trigger จำกัดประวัติเปิดอยู่
- รอบ SEO ตรวจหน้าแรก คู่มือ และ CSS บน Railway ได้ HTTP 200 และ API รายงาน `guestBuildAvailable=true` กับ `trialExamplesOnly=true` ตั้ง Website ของ GitHub แล้ว และใช้ Edge แบบไม่ล็อกอินทดสอบว่าลิงก์ทั้งสองใน README ไปถึงเมนูเลือกตัวอย่างบน production ได้ รอบนี้ยังไม่ได้ส่ง Build บน production ทดสอบ Data API ของ Supabase จริงซ้ำ หรือทดสอบด้วยเซสชัน GitHub ของผู้ใช้
- รอบเผยแพร่ก่อนหน้า `6b12cb2` ตรวจว่า guest history ตอบ 401, GitHub sign-in ส่งต่อไป Supabase ด้วย 302 และบน Edge ที่ 1002 พิกเซล เลือก CSV แล้วได้ `csv-v1` ผลที่ผู้ใช้ยืนยันบน Railway รุ่นก่อนคือ Build และดาวน์โหลดได้

## เปิด Build ซอร์สที่เขียนเอง · Phase 1

- วันที่ 7 ธันวาคม 2026 ตรวจ `/api/target` บน Railway พบ `trialExamplesOnly: true` โค้ดจำกัดทั้ง Guest และสมาชิกไว้ที่ซอร์สตัวอย่างเมื่อยังไม่มี `PY2WHEEL_SANDBOX_IMAGE` คำขอซอร์สอื่นจึงหยุดก่อนเข้าคิว [API บน Railway](https://py-2-wheel-production.up.railway.app/api/target) · [จุดตรวจซอร์ส](../web/server.py)
- เทสต์ใหม่อยู่ใน working tree บนฐาน `988d6a6` รันผ่าน Flask ในเครื่องกับ Docker Linux amd64 ใช้ image `rustpy2wheel-phase5:local` ID `sha256:b34cad7f2f24921717384dcd5630f3cf742e923c2a1e7b6f1c0d8aa02334a5da` และ cache เดิม ตรวจ container แล้วใช้ `network=none` พร้อม root filesystem และ cache แบบอ่านอย่างเดียว [โค้ด worker](../src/py2wheel/build/sandbox.py)
- งานแรกที่คืนค่าผิดชนิดรายงาน `mismatched types` ที่บรรทัด 3 คอลัมน์ 5 และดาวน์โหลด wheel ได้ HTTP 404 คิวเดิมรับซอร์ส Rust ใหม่ด้วย Core ต่อจนได้ `worker_multiply-0.1.0-cp310-abi3-win_amd64.whl` เนื้อไฟล์ตรงกับ SHA-256 ที่ API รายงาน ติดตั้งแบบออฟไลน์ใน virtual environment ใหม่บน CPython 3.14.6 Windows x64 แล้ว `multiply(6, 7)` ได้ `42` [เทสต์](../web/test_rust_build.py)
- ผลตรวจวันเดียวกัน worker integration ผ่าน 1 กรณี และชุด unit ร่วมกับ `web/test_phase_c.py` ผ่าน 96 กรณี รันทดสอบ worker ซ้ำได้โดยตั้ง `PY2WHEEL_SANDBOX_IMAGE` ให้ตรงกับ image ที่เตรียม cache แล้วใช้ `python -m pytest -q -s web/test_rust_build.py -k isolated_worker` รอบนี้ยังไม่ได้เปลี่ยนค่า Railway หรือทดสอบ remote worker

## เตรียม worker สำหรับ Production · Phase 2

- ผู้ใช้เลือกทดสอบในเครื่องก่อน ไม่ได้สร้าง VPS เปลี่ยนการตั้งค่า Railway หรือเปิดพอร์ต Docker สาธารณะ สร้าง image `py2wheel-worker:phase2` จาก Dockerfile บนฐาน `988d6a6` ตรวจ image ID จาก engine ทดสอบได้ `sha256:65e1e811c79b5b65cf662a7a0d050ef79c435f2efa6acd7f7ad1dc18df8fefa6`
- โหลด image เข้า Docker Engine 29.2.1 บน Linux amd64 แยกสำหรับการทดสอบ เชื่อมผ่าน TCP ที่ bind เฉพาะ loopback ด้วย `DOCKER_TLS_VERIFY=1` และ client certificate ตรวจว่า engine ปฏิเสธคำขอที่ไม่มีใบรับรองฝั่ง client จากนั้นเตรียม Cargo registry และ Windows SDK จาก volume ว่างด้วยขั้นตอนในคู่มือ ตรวจ container ที่คอมไพล์แล้วมี `network=none` และ mount cache แบบอ่านอย่างเดียว
- รัน `web/test_rust_build.py` ผ่านการเชื่อมต่อนี้ **6 กรณีใน 199.65 วินาที** Core, Rayon, NumPy และ CSV สร้าง wheel ดาวน์โหลด ติดตั้งออฟไลน์ และ `import` เรียกใช้ได้บน Windows x64 รวมตรวจตำแหน่งข้อผิดพลาดและ Build ซอร์ส `multiply` ต่อหลังงานเสีย ผลิตภัณฑ์ทดสอบใช้ CPython 3.14.6 กับ NumPy wheel `2.5.5` เก็บ image ไว้ใน Docker Desktop และปิด engine ทดสอบชั่วคราวแล้ว
- ขั้นต่อไปคือ seed บนเครื่องจริงและตรวจการเชื่อมต่อจากเว็บทดสอบ Railway ผ่าน SSH tunnel กับ mutual TLS ตามคู่มือ ก่อนเปลี่ยนตัวแปรใน Production [การเตรียมและตรวจ worker](../examples/cross_windows/README.md#ตรวจ-worker-ก่อนเปิดบน-railway)

## ทดสอบตั้งแต่หน้าเว็บถึง import · Phase 3

- ทดสอบในเครื่องบนฐาน `988d6a6` ด้วย Edge, Flask โหมดเว็บสาธารณะผ่าน HTTPS แบบ loopback และ Docker Engine แยกที่เชื่อมผ่าน mutual TLS ใช้ worker image ที่ตรวจไว้ใน Phase 2 และ volume ทดสอบที่ seed ใหม่ `/api/target` ตอบ `guestBuildAvailable: true` และ `trialExamplesOnly: false`
- Guest เขียน Rust ใหม่ด้วย Core กด Build ดาวน์โหลด `phase3_guest-0.1.0-cp310-abi3-win_amd64.whl` และถูกปฏิเสธ Build ครั้งที่สองด้วย 429 สมาชิกเขียน Rust ใหม่ด้วย Rayon ดาวน์โหลด `phase3_member-2.4.1-cp310-abi3-win_amd64.whl` และเปิด History จากเซสชันใหม่ได้ครบทั้งซอร์ส ภาษา ชุดไลบรารี ชื่อโมดูล ชื่อโมเดล และเวอร์ชัน ติดตั้งทั้งสอง wheel แบบออฟไลน์ใน virtual environment ใหม่บน Windows แล้ว `multiply(6, 7)` ได้ `42` และ `weighted([2, 3, 4], 4)` ได้ `36`
- เมื่อชี้ `DOCKER_HOST` ไปยังพอร์ตที่ไม่มี worker งานขึ้น `failed` พร้อม `worker_unavailable` และดาวน์โหลดตอบ 404 หน้าเว็บแจ้งให้ลองใหม่เมื่อเครื่องกลับมาออนไลน์และยังเก็บร่างไว้ ระบบปฏิเสธ Build สมาชิกครั้งถัดไปเมื่อครบ 5 งานในโควตาจำลอง การเข้าสู่ระบบ GitHub, Supabase Data API และโควตาสมาชิกใช้ข้อมูลทดสอบ ส่วนคิว Build, Docker, wheel และการติดตั้งเป็นของจริง
- แก้ลิงก์ดาวน์โหลดให้ระบุชื่อไฟล์ wheel และแยกข้อผิดพลาดก่อน Docker เริ่ม worker ออกจากข้อผิดพลาดในซอร์ส โดยคงตำแหน่ง diagnostic ของ Rust ไว้ รอบสุดท้ายผ่าน Playwright 44 กรณี, unit/API 97 กรณี และ Rust diagnostics ผ่าน Docker 1 กรณี งานอยู่ใน working tree และยังไม่ได้ deploy หรือตั้งค่า worker บน Railway [โค้ด worker](../src/py2wheel/build/sandbox.py) · [เทสต์ UI](../web/tests/workspace.spec.ts) · [เทสต์ API](../web/test_phase_c.py)

## เปิด worker บน Railway · Phase 4 พักไว้

- ผู้ใช้เลือกใช้เครื่อง Linux ที่มีอยู่และขอพักการเปิด Production รอบนี้ยังไม่ได้รับ SSH alias ของเครื่อง worker และไม่มีการเช่าเครื่อง เปลี่ยนตัวแปร Railway หรือ deploy โค้ด
- ตรวจ Production ผ่าน Railway CLI พบ service `py-2-wheel` เพียงตัวเดียว สถานะ `SUCCESS` จาก deployment `8ba61b52-5261-4460-a4bd-04a7e81dbbfd` มี volume สำหรับ Guest ส่วนตัวแปร `PY2WHEEL_SANDBOX_IMAGE` และ `DOCKER_HOST` ยังไม่มีค่า `/api/target` ตอบ `guestBuildAvailable: true` กับ `trialExamplesOnly: true` [API บน Railway](https://py-2-wheel-production.up.railway.app/api/target)
- สร้าง release candidate Linux amd64 ใน Docker Desktop จาก working tree บนฐาน `988d6a6` ชื่อ `py2wheel-worker:phase4-candidate` ID `sha256:da317df912bf944514b641e60e0f992898292d46bafe02efbf900e166063cce0` ทดสอบ startup ในโหมดเว็บสาธารณะจำลองผ่าน loopback ได้ HTTP 200 สำหรับหน้าแรก คู่มือ `robots.txt`, `sitemap.xml` และร่างข้อกำหนดทั้งสองภาษา API แสดงโหมดตัวอย่างตามที่คาดก่อนเชื่อม worker
- ใช้ image เดียวกันรันเทสต์ worker ในเครื่องผ่าน 1 กรณีใน 64.49 วินาที ยืนยันว่าเมื่อเจอ Rust compile error คิวรับงานถัดไปได้ และ wheel ของซอร์สใหม่ติดตั้งแบบออฟไลน์บน Windows แล้ว `multiply(6, 7)` ได้ `42`

## เริ่มงานต่อ

1. ตรวจสถานะหน้าแรกกับหน้าคู่มือด้วย URL Inspection และดู impressions, clicks และคำค้นแยกตามหน้า โดยใช้ช่วง 28 วันในรายงาน Performance
2. หลังเผยแพร่ Phase 1–3 ให้ดูคำขอดาวน์โหลดใน log และข้อเสนอจาก GitHub Issues เพื่อเลือกว่าเมื่อไหร่ควรเพิ่มตัวอย่างเทียบไฟล์หรือหาช่วงข้อมูลขาด
3. เมื่อถึง Phase 4 ประเมิน Railway Sandbox บนแผนฟรีพร้อมโควตารวมสำหรับผู้ใช้ที่อนุมัติ ทดสอบ Build ดาวน์โหลด และ `import` จากบัญชี GitHub จริงหลังได้รับอนุญาต

## หลักฐานในเครื่องก่อนเผยแพร่

- รอบ SEO ผ่าน Playwright 24 กรณีและชุด API 10 กรณี ทดสอบ Build ตัวอย่างผ่าน Flask ในเครื่อง ดาวน์โหลด `inspection_native-0.1.0-cp310-abi3-win_amd64.whl` แล้วรันคำสั่งในคู่มือด้วย CPython 3.12 บน Windows ได้ผล `3`
- ผลในเครื่องผ่าน unit/API 91 กรณี, Playwright บน Edge 20 กรณี และชุด Rust Build/diagnostics 5 กรณี ตรวจหน้า preview จริงทั้ง 390 และ 1414 พิกเซล ตัวอย่าง Rust ทั้งห้าชุดแสดงพอดีกับจอ ทดสอบ worker แบบ offline บน Docker ในเครื่อง ติดตั้ง Rust CSV wheel `1.2.3` และ typed-Python wheel `1.6.0.post1` บน Windows แล้ว import เรียกฟังก์ชันและตรวจเวอร์ชันสำเร็จ
- ทดสอบ migration ทั้งหมดกับ PostgreSQL ในเครื่องผ่าน PGlite รวม RLS, เวอร์ชัน, ขนาดซอร์ส, การ retry, 20 รายการใหม่ต่อนาที, 512 รายการคงค้าง และการยกเว้นบัญชีเจ้าของ `npm audit --omit=dev` รายงาน 0 รายการ ณ วันที่ตรวจ
- ตรวจ dependency ของ Python ที่ติดตั้งในเครื่องกับ advisory ของ PyPI พบรายการใน filelock 3.32.7 จึงนำ dependency นี้ออกจากเว็บและใช้ file lock ของระบบปฏิบัติการ ตรวจว่ากัน process ที่สองและคืน lock ได้ทั้ง Windows และ Linux

## เอกสารและงานเดิมที่ยังเปิด

- [ผลวัดประสิทธิภาพ Rust](rust-performance-phase3.md) · [ขอบเขตไวยากรณ์ Python](supported_syntax.md) · [ผลวัดความครอบคลุม](language-coverage-baseline.md)
- ฝั่ง compiler ยังมีประเด็นเรื่องการเรียก `__init__` ซ้ำ ส่วนกรณีที่พบใน PC บริษัท ยังต้องการซอร์สย่อและ diagnostic เพื่อทดสอบซ้ำ
- ผู้ใช้เคยยืนยันว่า Build และดาวน์โหลดได้บน Railway รุ่นก่อน หลักฐานแต่ละ Phase ผลทดสอบ Data API ข้ามบัญชี และประวัติ deployment เก็บไว้ใน [handoff ก่อนย่อ](https://github.com/thestreets1412/py-2-wheel/blob/d95c559/docs/handoff.md)

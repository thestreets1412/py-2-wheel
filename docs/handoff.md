# Handoff · rustpy2wheel · 16 ธ.ค. 2026

**ก่อนบันทึกโค้ด** ฐาน Git 4324fbf บน codex/rust-library-release ผู้ใช้อนุมัติให้คงเฉพาะ 48 รายการเดิมของ Biome (43 ID และ 5 accessibility) สำหรับรุ่นนี้ ผล lint ยังรายงานครบทั้ง 48 จุด ห้ามนับรายการใหม่รวมกับข้อยกเว้นนี้ หลักฐานนอก Git อยู่ในโฟลเดอร์ข้าง repo ชื่อ py-2-wheel-release-20261214-b4d2 ใน final-static.md และ ready5

**ผลในเครื่อง** Edge ผ่าน 133 กรณี Firefox และ WebKit ผ่านชุดย่อยอย่างละ 20 กรณี Python ผ่าน 112 กรณี และ Docker worker ผ่านอีก 1 กรณี ผลดังกล่าวเป็นของชุดโค้ดก่อนปรับเอกสารส่งต่อครั้งนี้

**ก่อนส่งขึ้น GitHub** ตรวจสาขาหลักอีกครั้งและแก้จุดชนใน README ตอนรวมสาขา เนื้อหาในสาขานี้มีลิงก์ที่เพิ่มมาครบแล้ว

**ก่อนนำขึ้นใช้งาน** ตรวจ Railway Networking ว่าไม่มีทางเข้าตรงถึงพอร์ตแอปจากเครือข่ายที่ไม่เชื่อถือ และ proxy เป็นผู้กำหนด X-Forwarded-Proto ตรวจแผนสำรองและย้อนรุ่น การเปิดหน้าเว็บเดิมผ่าน HTTPS ได้ยังยืนยันเรื่องเหล่านี้ไม่ได้

**หลังขึ้นรุ่น** ตรวจรุ่น UX บน Production ทดสอบ GitHub OAuth สำเร็จและการลองใหม่หลังล้มเหลว (V07) จากนั้นใช้บัญชีสมาชิกจริง Build ตัวอย่าง เปิด revision ใน session ใหม่ แล้วเทียบซอร์ส ชื่อโมดูล ชื่อแสดง ภาษา ชุดไลบรารี และเวอร์ชัน (V08) [เว็บจริง](https://py-2-wheel-production.up.railway.app/#workspace)

## UX Backlog

- **ฐาน Git** `4324fbf` บน `codex/rust-library-release` การแก้ UX ทั้งสามช่วงอยู่ใน working tree
- **B-01** หัวเรื่องไทยเก็บ “สำหรับ Windows x64” ไว้ด้วยกันที่ 320, 360 และ 1280 px แถบตัวแก้ไขให้ชื่อไฟล์ยาวใช้แถวเต็มเมื่อพื้นที่ไม่พอ ผลตรวจ text spacing ที่ 320 px ไม่พบส่วนที่ล้นหน้า ตัวอย่าง contrast หลังปรับหัวเรื่องผ่าน 112 จุดและตรวจซ้ำที่ความกว้าง 320–365 px ผ่าน 35 จุด
- **B-02** หน้า Build ใช้หัวข้อสถานะเป็นชื่อของ progress bar มี live region เดียวสำหรับสถานะและสาเหตุสั้นเมื่อ Build ล้มเหลว การดึงสถานะเดิมซ้ำไม่อัปเดตข้อความที่ประกาศ ตรวจ Edge accessibility tree ไทยและอังกฤษแล้ว ส่วนเสียงจริงจาก NVDA ยังรอตรวจ
- **Local รอบสุดท้าย** Edge Playwright ผ่าน 92 กรณี รวม TypeScript และ Vite build ชุด Flask `web/test_phase_c.py` ผ่าน 24 กรณี
- **V10** Production ตอบ HTTP 200 สำหรับ Terms ทั้งสองภาษา และยังรายงาน `draft-1` กับ `required:false` ยืนยันจากโค้ดและ local tests ว่าโควตาสมาชิก ประวัติส่วนตัว และอายุลิงก์ดาวน์โหลดตรงกับร่าง รายการที่ต้องแก้และยืนยันก่อนประกาศอยู่ในหัวข้อ Terms ด้านล่าง

## UX Phase 1

- **ฐาน Git** `4324fbf` บน `codex/rust-library-release` Phase 0 และ Phase 1 อยู่ใน working tree
- **Local · P1-01–03** ขณะรอบัญชียังคงภาษาและธีมที่บันทึกไว้ และ History แยกกำลังโหลด กำลังอัปเดต ไม่มีรายการ และล้มเหลว โหมด Python/Rust มีเครื่องหมายถูกแม้ใช้ Forced Colors ปุ่มคัดลอกและตัดบรรทัดอยู่ก่อนคำสั่ง และผล CSV อ่านได้ครบที่ 320/360 px
- **Local regression** Edge Playwright ผ่าน 86 กรณี และผ่านซ้ำ 32 กรณีหลังปรับ Hero รอบสุดท้าย รวม TypeScript และ Vite build ทดสอบ keyboard 16 กรณีด้วย Edge, Chrome, Firefox และ Playwright WebKit ชื่อปุ่ม Copy และ Wrap ตรงกับข้อความบนปุ่มภาษาไทยและอังกฤษตาม accessibility tree และ axe
- **V01 Contrast** ลดความสว่างของภาพ Hero ถึง 820 px ตัวอักษรสีส้มใน Hero ภาษาไทยที่ 541 px วัดจากภาพและสีพื้นหลังได้ 5.33:1 จากเดิม 1.00:1 ตัวอย่าง Hero ผ่าน 64/64 และ axe ไม่พบ color-contrast violation ใน 10 หน้ารวมธีมที่ตรวจ
- **V04–V06** Edge accessibility tree แสดง validation พร้อมชื่อช่อง, GitHub Retry, History refresh และ Build progress กับผลสำเร็จหรือผิดพลาด ตรวจ Thai glyph และปุ่มด้วย Edge 125–200% กับ Pixel 7/iPhone 13 emulation และตรวจ Edge browser zoom 200%/400% ร่วมกับ text spacing หลังแก้ navbar ที่ 320 px
- **ค้างตรวจบนอุปกรณ์จริง** การประกาศเสียงด้วย NVDA, การสั่งปุ่มด้วย Voice Access, และ Thai text/keyboard บน Android หรือ Safari บนอุปกรณ์จริง

## UX Phase 0

- **ฐาน Git** `4324fbf` บน `codex/rust-library-release` การแก้ Phase 0 อยู่ใน working tree
- **ร่างและ History** เปิด revision และคืนร่างที่จะแทนงานค้างต้องยืนยันและย้อนกลับได้หลัง reload ในแท็บเดิม มีทางดาวน์โหลดร่างสองภาษาก่อนออกจากระบบ หาก browser storage เขียนไม่ได้ ระบบแจ้งให้ส่งออกร่างก่อน reload การ์ดและข้อความยืนยันลบแสดงรหัส revision เดียวกัน
- **Build และ Guest** Build กับ Save แสดง validation ข้างช่องเดียวกัน ตัวอย่าง Rust ตรวจ library set ก่อนส่ง แสดงกติกาโควตาก่อนส่ง เก็บลิงก์ผลสำเร็จจนหมดอายุ และแสดง GitHub sign-in กับข้อความลองใหม่ของ Guest ด้านบน
- **Local regression** Edge Playwright 77 กรณีผ่าน รวม TypeScript และ Vite build ชุด pytest รวมผ่าน 111 กรณีและข้าม 2 กรณี จากนั้น Flask สำหรับ API ที่แก้ผ่านซ้ำ 24 กรณีด้วยโค้ดล่าสุด และ NumPy offline install ผ่านเมื่อชี้ไปที่ wheelhouse ในเครื่อง เหลือ Docker worker ที่ข้ามเพราะไม่มี daemon และ worker image ที่ตั้งค่าไว้
- **Local V09** Edge ทดสอบกับ Flask และ SQLite แยกโดยใช้ผล compiler จำลอง หลังเปลี่ยนชื่อใน History ลิงก์เดิมยังแสดง ตอบ HTTP 200 และได้ข้อมูลเดิม มี Build POST หนึ่งครั้ง เมื่อไฟล์หมดอายุตอบ HTTP 404
- **Production / Data API** การตรวจแบบอ่านอย่างเดียวในรุ่นเดิมพบว่า Home, Build target และ HEAD ของ CSV Preflight ตอบ HTTP 200 ค่า `guestBuildAvailable` เป็น `false` หลักฐาน Data API เดิมยังอ้างอิงได้สำหรับตรวจซ้ำ [บันทึก Data API](https://github.com/thestreets1412/py-2-wheel/blob/513a6bcc1848bf0457499cf024618110bf33df5e/docs/handoff.md)
- **คำยืนยันของผู้ใช้** ผู้ใช้ยืนยัน Build และดาวน์โหลดในรุ่นก่อน ผล OAuth และ History จากบัญชีจริงสำหรับ Phase 0 ยังรอตรวจ

## ฐานและผลตรวจเมื่อ 10 ธ.ค.

- Railway CLI deploy Git archive `5a56092` จาก `codex/rust-library-release` ไปที่ `ideal-illumination / production / py-2-wheel` ใช้ volume `/data` และ deployment `eb2df339-e94f-47a5-b88b-2dddd29d7790` สำเร็จ [Railway](https://railway.com/project/edd10201-170c-4089-9227-09e8d36365c1/service/7e22c53f-f534-4a7a-ad99-94b00ee821b6?id=eb2df339-e94f-47a5-b88b-2dddd29d7790)
- Auto-deploy ผูกกับ `main` ที่ `781a330` การ push เข้า main ก่อนรวมรุ่นนี้อาจเผยแพร่โค้ดเก่า ไฟล์นอก Git ตอน deploy คือ `.agents/`, `docs/superpowers/`, `skills-lock.json` และ `supabase/.temp/`
- **Local** Edge Playwright ผ่าน 62 กรณี และ pytest ผ่าน 113 กรณี รวม Docker worker หลังคอมไพล์พลาด
- **Production** Edge ไทย 360 px และอังกฤษ 1280 px ผ่านทั้งโลโก้กลับหน้าแรกและลิงก์ Terms ตามภาษา Guest Build ได้ `401 sign_in_required` และ Terms `draft-1` ได้ `required=false` ไฟล์ดาวน์โหลดทั้ง 5 ชื่อถูกต้อง SHA-256 ทั้งสอง wheel ตรงกับ release ติดตั้งออฟไลน์บน Windows CPython 3.10.20 ได้ CSV Preflight พบ 4 จุด และ Category Totals ได้ `Parts = 12` [บันทึก release](https://github.com/thestreets1412/py-2-wheel/blob/5ba92e074276242d49baaef279d2561deada3744/docs/handoff.md)

## งานอื่นและเงื่อนไขเริ่ม

- **Feedback** ดู HTTP 200 ของ `/sample-wheels/<filename>` แยกตามไฟล์ ยอดรวม retry และบอต เทียบกับ Issues ที่ขึ้นต้นด้วย `[CSV rule]` หรือ `[Beta request]` [GitHub Issues](https://github.com/thestreets1412/py-2-wheel/issues)
- **Phase 4** พักจนมีคำขอเปิดเบตา คง Trial/Free เพดาน $5/เดือน ยังไม่มีอนุมัติ Hobby เมื่อเริ่มให้จองโควตารวม รัน worker ทีละงาน จำกัดเวลา ปิดหลังจบ และวัดต้นทุน
- **SEO** วันที่ 3 ม.ค. 2027 เวลา 10:00 น. ไทย ตรวจ URL Inspection หน้าแรกและคู่มือ พร้อม impressions/clicks ย้อนหลัง 28 วัน ฐาน 6 ธ.ค. พบ 2 URL ใน sitemap ทั้งคู่ยังไม่เข้า index
- **Terms V10** หน้า HTML ภาษาไทยและอังกฤษในเครื่องแก้ข้อ 5 แล้ว Guest บน Railway ดาวน์โหลดตัวอย่างได้ ต้องเข้าสู่ระบบ GitHub ก่อน Build ส่วน local ทดลองได้ตามเงื่อนไข ร่าง Markdown ที่ลิงก์ท้ายข้อนี้ยังมีข้อความเดิม ให้ปรับก่อนนำไปใช้และยืนยันชื่อผู้ให้บริการ ช่องทางติดต่อ วันที่มีผล และ URL ประกาศความเป็นส่วนตัวตามข้อมูลจริง เมื่อเปลี่ยนเลขรุ่นให้ตรวจลิงก์สลับภาษาทั้งสองหน้าและประสานเวลา deploy กับวันที่มีผล เพราะรุ่นที่ไม่ขึ้นต้นด้วย `draft-` เปิดบังคับยอมรับทันที [ร่าง](terms-of-use.th.md)
- **Compiler** ค้างกรณีเรียก `__init__` ซ้ำ ส่วนปัญหาบน PC บริษัทรอซอร์สย่อและ diagnostic

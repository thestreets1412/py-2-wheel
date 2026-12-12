# Handoff · rustpy2wheel · 12 ธ.ค. 2026

**งานถัดไป** ใช้บัญชีสมาชิกจริง Build ตัวอย่าง แล้วเปิด revision จาก History ใน session ใหม่ เทียบซอร์สและการตั้งค่า รุ่นนี้ตรวจ OAuth ถึง redirect ไป GitHub ผู้ใช้ยืนยัน Build/ดาวน์โหลดในรุ่นก่อน [เว็บจริง](https://py-2-wheel-production.up.railway.app/#workspace) · [หลักฐาน Data API เดิม](https://github.com/thestreets1412/py-2-wheel/blob/513a6bcc1848bf0457499cf024618110bf33df5e/docs/handoff.md)

## ฐานและผลตรวจเมื่อ 10 ธ.ค.

- Railway CLI deploy Git archive `5a56092` จาก `codex/rust-library-release` ไปที่ `ideal-illumination / production / py-2-wheel` ใช้ volume `/data` และ deployment `eb2df339-e94f-47a5-b88b-2dddd29d7790` สำเร็จ [Railway](https://railway.com/project/edd10201-170c-4089-9227-09e8d36365c1/service/7e22c53f-f534-4a7a-ad99-94b00ee821b6?id=eb2df339-e94f-47a5-b88b-2dddd29d7790)
- Auto-deploy ผูกกับ `main` ที่ `781a330` การ push เข้า main ก่อนรวมรุ่นนี้อาจเผยแพร่โค้ดเก่า ไฟล์นอก Git ตอน deploy คือ `.agents/`, `docs/superpowers/`, `skills-lock.json` และ `supabase/.temp/`
- **Local** Edge Playwright ผ่าน 62 กรณี และ pytest ผ่าน 113 กรณี รวม Docker worker หลังคอมไพล์พลาด
- **Production** Edge ไทย 360 px และอังกฤษ 1280 px ผ่านทั้งโลโก้กลับหน้าแรกและลิงก์ Terms ตามภาษา Guest Build ได้ `401 sign_in_required` และ Terms `draft-1` ได้ `required=false` ไฟล์ดาวน์โหลดทั้ง 5 ชื่อถูกต้อง SHA-256 ทั้งสอง wheel ตรงกับ release ติดตั้งออฟไลน์บน Windows CPython 3.10.20 ได้ CSV Preflight พบ 4 จุด และ Category Totals ได้ `Parts = 12` [บันทึก release](https://github.com/thestreets1412/py-2-wheel/blob/5ba92e074276242d49baaef279d2561deada3744/docs/handoff.md)

## งานอื่นและเงื่อนไขเริ่ม

- **Feedback** ดู HTTP 200 ของ `/sample-wheels/<filename>` แยกตามไฟล์ ยอดรวม retry และบอต เทียบกับ Issues ที่ขึ้นต้นด้วย `[CSV rule]` หรือ `[Beta request]` [GitHub Issues](https://github.com/thestreets1412/py-2-wheel/issues)
- **Phase 4** พักจนมีคำขอเปิดเบตา คง Trial/Free เพดาน $5/เดือน ยังไม่มีอนุมัติ Hobby เมื่อเริ่มให้จองโควตารวม รัน worker ทีละงาน จำกัดเวลา ปิดหลังจบ และวัดต้นทุน
- **SEO** วันที่ 3 ม.ค. 2027 เวลา 10:00 น. ไทย ตรวจ URL Inspection หน้าแรกและคู่มือ พร้อม impressions/clicks ย้อนหลัง 28 วัน ฐาน 6 ธ.ค. พบ 2 URL ใน sitemap ทั้งคู่ยังไม่เข้า index
- **Terms** ก่อนประกาศฉบับมีผล ให้เติมผู้ให้บริการ ช่องทางติดต่อ วันที่มีผล และประกาศความเป็นส่วนตัว ตรวจทั้งสองภาษาแล้วออกเวอร์ชันใหม่ [ร่าง](terms-of-use.th.md)
- **Compiler** ค้างกรณีเรียก `__init__` ซ้ำ ส่วนปัญหาบน PC บริษัทรอซอร์สย่อและ diagnostic

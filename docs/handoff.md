# Handoff · rustpy2wheel · 10 ธ.ค. 2026

**รุ่นแก้ Workspace, Terms และ History อยู่บน Production แล้ว** โลโก้กลับหน้าแรกได้ ลิงก์ Terms ใช้ภาษาที่เลือกใน Navbar และไฟล์ประกอบ CSV ดาวน์โหลดด้วยชื่อที่ใช้ในคำสั่ง [เว็บจริง](https://py-2-wheel-production.up.railway.app/#workspace)

## งานต่อ

- ดู `GET /sample-wheels/<filename> 200` แยกตามตัวอย่าง คู่กับ [GitHub Issues](https://github.com/thestreets1412/py-2-wheel/issues) ที่ขึ้นต้นด้วย `[CSV rule]` หรือ `[Beta request]` ยอดดาวน์โหลดรวม retry และบอต
- **Phase 4 พักไว้** ใช้ Railway Trial/Free เพดานบิล $5/เดือน ผู้ใช้ยังไม่ได้อนุมัติ Hobby เมื่อขอเปิดเบตาจึงประเมิน Sandbox สำหรับสมาชิกที่อนุมัติ จองโควตารวมก่อนเปิด worker รันทีละงาน จำกัดเวลาและปิดหลังจบ วัดต้นทุนก่อนเปิดจริง [คู่มือ worker](../examples/cross_windows/README.md)
- **SEO 3 ม.ค. 2027 เวลา 10:00 น. ไทย** ตรวจ URL Inspection ของหน้าแรกและคู่มือ แล้วดูคำค้น impressions และ clicks ย้อนหลัง 28 วัน ฐาน 6 ธ.ค. คือ sitemap พบ 2 URL ทั้งคู่ยังไม่เข้า index
- Terms `draft-1` บนเว็บเป็นฉบับอ่าน ก่อนเปิดใช้จริงต้องเติมผู้ให้บริการ ช่องทางติดต่อ วันที่มีผล และประกาศความเป็นส่วนตัว ทบทวนสองภาษาแล้วออกเวอร์ชันใหม่ [ร่าง](terms-of-use.th.md)
- Compiler ยังมีกรณีเรียก `__init__` ซ้ำ ส่วนปัญหาบน PC บริษัท รอซอร์สย่อและ diagnostic

## ฐานที่เผยแพร่และผลตรวจ

- Railway CLI เผยแพร่ Git archive ของ [`5a56092`](https://github.com/thestreets1412/py-2-wheel/commit/5a560921ff718ed016fd918d1083937e1f09b591) จาก `codex/rust-library-release` ไปที่ `ideal-illumination / production / py-2-wheel` บน volume `/data` Deployment `eb2df339-e94f-47a5-b88b-2dddd29d7790` มีสถานะ `SUCCESS` [Deployment](https://railway.com/project/edd10201-170c-4089-9227-09e8d36365c1/service/7e22c53f-f534-4a7a-ad99-94b00ee821b6?id=eb2df339-e94f-47a5-b88b-2dddd29d7790)
- Railway auto-deploy ผูกกับ `main` ซึ่งยังอยู่ที่ `781a330` การ push เข้า main ก่อนรวมรุ่นนี้อาจนำเว็บเก่ากลับขึ้น Production ไฟล์นอก Git ที่ไม่ได้ส่งใน archive คือ `.agents/`, `docs/superpowers/`, `skills-lock.json` และ `supabase/.temp/`
- **Production** ทดสอบบน Edge ภาษาไทยที่ 360 px และอังกฤษที่ 1280 px หน้าแรกและคู่มือมีลิงก์ Terms หนึ่งลิงก์ตามภาษาที่เลือก หน้า Terms ทั้งสองภาษาและคู่มือกลับหน้าแรกผ่านโลโก้ได้ Guest รับ `401 sign_in_required` เมื่อส่ง Build และ Terms `draft-1` ส่ง `required=false`
- **ดาวน์โหลดจาก Production** ตรวจชื่อทั้ง 5 ไฟล์และ SHA-256 ของทั้งสอง wheel ตรงกับ release ติดตั้งแบบออฟไลน์บน Windows CPython 3.10.20 แล้วรันไฟล์ที่ดาวน์โหลด CSV Preflight พบปัญหา 4 จุดและ Category Totals ได้ `{'Parts': 12}`
- **ในเครื่อง** Edge Playwright ผ่าน 62 กรณี pytest ผ่าน 113 กรณี โดยแยกรัน Docker worker ที่ทดสอบการ Build หลังคอมไพล์พลาด
- **สมาชิกและ Data API** รุ่นนี้ตรวจ GitHub sign-in บน Production ถึง redirect จาก Supabase ไป GitHub ต้องใช้ session สมาชิกจริงเพื่อยืนยันการ Build และเปิด History ข้ามเซสชัน ผู้ใช้เคยยืนยัน Build/ดาวน์โหลดในรุ่นก่อน [ผล Data API และ migrations เดิม](https://github.com/thestreets1412/py-2-wheel/blob/513a6bcc1848bf0457499cf024618110bf33df5e/docs/handoff.md)

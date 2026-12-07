# Handoff · rustpy2wheel · 7 ธ.ค. 2026

**Phase 1–3 อยู่บน Production แล้ว** Guest ดาวน์โหลด CSV Preflight 0.1.1 และ CSV Category Totals 0.1.0 สำหรับ Windows x64 / CPython 3.10+ (GIL) ได้ หน้าไทยและอังกฤษเชื่อมไปเสนอ CSV rule หรือขอเข้าเบตาบน GitHub [เว็บจริง](https://py-2-wheel-production.up.railway.app/#workspace)

## งานต่อ

- ดู `GET /sample-wheels/<filename> 200` แยกตามตัวอย่าง คู่กับ [GitHub Issues](https://github.com/thestreets1412/py-2-wheel/issues) ที่ขึ้นต้นด้วย `[CSV rule]` หรือ `[Beta request]` ยอดดาวน์โหลดรวม retry และบอต
- **Phase 4 พักไว้** ใช้ Railway Trial/Free เพดานบิล $5/เดือน ผู้ใช้ยังไม่ได้อนุมัติ Hobby เมื่อขอเปิดเบตาจึงประเมิน Sandbox สำหรับสมาชิกที่อนุมัติ จองโควตารวมก่อนเปิด worker รันทีละงาน จำกัดเวลาและปิดหลังจบ วัดต้นทุนก่อนเปิดจริง [คู่มือ worker](../examples/cross_windows/README.md)
- **SEO 3 ม.ค. 2027 เวลา 10:00 น. ไทย** ตรวจ URL Inspection ของหน้าแรกและคู่มือ แล้วดูคำค้น impressions และ clicks ย้อนหลัง 28 วัน ฐาน 6 ธ.ค. คือ sitemap พบ 2 URL ทั้งคู่ยังไม่เข้า index
- Terms `draft-1` บนเว็บเป็นฉบับอ่าน ก่อนเปิดใช้จริงต้องเติมผู้ให้บริการ ช่องทางติดต่อ วันที่มีผล และประกาศความเป็นส่วนตัว ทบทวนสองภาษาแล้วออกเวอร์ชันใหม่ [ร่าง](terms-of-use.th.md)
- Compiler ยังมีกรณีเรียก `__init__` ซ้ำ ส่วนปัญหาบน PC บริษัท รอซอร์สย่อและ diagnostic

## ฐานที่เผยแพร่และผลตรวจ

- Branch `codex/rust-library-release` เผยแพร่ Git archive ของ `71c5f0b` ผ่าน Railway CLI ไปที่ `ideal-illumination / production / py-2-wheel` บน volume `/data` Deployment `9f89272d-2bdf-4eb8-b9b6-6aeebf2d9ad2` สำเร็จ [Deployment](https://railway.com/project/edd10201-170c-4089-9227-09e8d36365c1/service/7e22c53f-f534-4a7a-ad99-94b00ee821b6?id=9f89272d-2bdf-4eb8-b9b6-6aeebf2d9ad2)
- Railway auto-deploy ยังผูกกับ `main` ซึ่งอยู่ที่ `781a330` การ push เข้า main ก่อนรวมรุ่นนี้อาจนำเว็บเก่ากลับขึ้น Production ไฟล์นอก Git ตอน deploy คือ `.agents/`, `docs/superpowers/`, `skills-lock.json`, `supabase/.temp/`
- **Production** `guestBuildAvailable=false`, `trialExamplesOnly=true` Guest ส่ง Build ได้ `401 sign_in_required` สมาชิก Build ได้เฉพาะตัวอย่าง ตรวจดาวน์โหลดทั้งสอง wheel ซ้ำแล้ว SHA-256 ตรงกับ release ติดตั้งออฟไลน์และ import บน Windows CPython 3.10.20 พบปัญหา CSV 4 จุดและรวมยอด Parts ได้ 12
- **ในเครื่อง** รอบรีวิวผ่าน Python/API/wheel 101 และ Edge 48 กรณี เว้น worker เดิม 6 กรณี ชุด worker ที่ทดสอบก่อนหน้าใช้ Docker แยก ส่วน OAuth และ Data API ใช้ข้อมูลจำลอง
- **สมาชิก** รุ่นนี้ตรวจ GitHub sign-in ถึง redirect 302 ยังต้องยืนยัน login, History ข้ามเซสชัน และ Build ด้วยบัญชีจริง ผู้ใช้เคยยืนยัน Build/ดาวน์โหลดในรุ่นก่อน [ผล Data API, migrations และประวัติทดสอบเดิม](https://github.com/thestreets1412/py-2-wheel/blob/513a6bcc1848bf0457499cf024618110bf33df5e/docs/handoff.md)

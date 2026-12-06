# ส่งต่องาน rustpy2wheel · 6 ธันวาคม 2026

**งานถัดไป** รอข้อมูลดัชนีและคำค้นจาก Google นัดตรวจซ้ำหนึ่งครั้งวันที่ 3 มกราคม 2027 เวลา 10:00 น. ตามเวลาไทย ส่วนงาน Build ซอร์สที่เขียนเองยังรอ isolated worker ปัจจุบันทั้ง guest และสมาชิก Build ได้เฉพาะซอร์สตัวอย่าง [เปิด workspace](https://py-2-wheel-production.up.railway.app/#workspace) · [คู่มือ typed Python](https://py-2-wheel-production.up.railway.app/guides/typed-python-to-windows-wheel/)

ฐานแอปที่รันจริงคือ `daed7c2` บน `codex/rust-library-release` บริการคือ `py-2-wheel` ใน environment `production` ของ project `ideal-illumination` ส่วน `main` มี commit `781a330` ซึ่งเพิ่มลิงก์ไปยังเว็บและคู่มือใน README สำหรับผู้เข้าชม GitHub

## Production ล่าสุด

- Deploy ผ่าน Railway CLI จาก archive ของ Git `daed7c2` ที่ push ขึ้น `codex/rust-library-release` แล้ว Deployment ล่าสุดคือ `9aee407f-85ed-4d4f-9ac2-04b6dccceb09` สถานะ SUCCESS ไฟล์นอก Git ที่อยู่เฉพาะในเครื่องคือ `.agents/`, `docs/superpowers/`, `skills-lock.json` และ `supabase/.temp/`
- ตรวจ `robots.txt`, `sitemap.xml` และหน้า HTML ทั้งสองโดยไม่ล็อกอินบน Railway ได้ HTTP 200 ยืนยันสิทธิ์ URL-prefix ใน Search Console ด้วยแท็ก HTML แล้ว และ sitemap ขึ้น Success โดย Google พบ 2 URL [robots.txt](https://py-2-wheel-production.up.railway.app/robots.txt) · [Sitemaps ใน Search Console](https://search.google.com/search-console/sitemaps?resource_id=https%3A%2F%2Fpy-2-wheel-production.up.railway.app%2F)
- วันที่ 6 ธันวาคม 2026 ทั้งสอง URL มีสถานะ `Discovered - currently not indexed` แต่ Live Test ขึ้น `URL is available to Google` ทั้งคู่ คำขอ Request indexing ทั้งสองครั้งติดโควตารายวัน รายงาน Performance ช่วง 28 วันยังประมวลผลและไม่มีข้อมูลคำค้นให้รายงาน [Performance](https://search.google.com/search-console/performance/search-analytics?resource_id=https%3A%2F%2Fpy-2-wheel-production.up.railway.app%2F&num_of_days=28)
- Railway ยัง deploy อัตโนมัติจาก `main` การอัปเดต README ที่ `781a330` ทำให้ deployment `729794a4-d817-4618-a8e0-9e0abd0255c5` เอาโค้ดเก่าที่ใช้ HTTP Basic Auth กลับขึ้นชั่วคราว จึงต้อง deploy archive ของ `995e454` ซ้ำ หาก push เข้า `main` ก่อนรวมโค้ดรุ่นสาธารณะ ให้ตรวจหน้าเว็บโดยไม่ล็อกอินหลัง Railway deploy
- ติด Railway volume ที่ `/data` และใช้ migration `20261205050000` กับ `20261206001000` บนฐาน Supabase จริง ตรวจผ่าน SQL แล้วว่ามีทั้งสองรายการใน migration ledger มีคอลัมน์ wheel_version และ trigger จำกัดประวัติเปิดอยู่
- รอบ SEO ตรวจหน้าแรก คู่มือ และ CSS บน Railway ได้ HTTP 200 และ API รายงาน `guestBuildAvailable=true` กับ `trialExamplesOnly=true` ตั้ง Website ของ GitHub แล้ว และใช้ Edge แบบไม่ล็อกอินทดสอบว่าลิงก์ทั้งสองใน README ไปถึงเมนูเลือกตัวอย่างบน production ได้ รอบนี้ยังไม่ได้ส่ง Build บน production ทดสอบ Data API ของ Supabase จริงซ้ำ หรือทดสอบด้วยเซสชัน GitHub ของผู้ใช้
- รอบเผยแพร่ก่อนหน้า `6b12cb2` ตรวจว่า guest history ตอบ 401, GitHub sign-in ส่งต่อไป Supabase ด้วย 302 และบน Edge ที่ 1002 พิกเซล เลือก CSV แล้วได้ `csv-v1` ผลที่ผู้ใช้ยืนยันบน Railway รุ่นก่อนคือ Build และดาวน์โหลดได้

## เริ่มงานต่อ

1. ตรวจสถานะหน้าแรกกับหน้าคู่มือด้วย URL Inspection และดู impressions, clicks และคำค้นแยกตามหน้า โดยใช้ช่วง 28 วันในรายงาน Performance
2. เตรียม Docker engine ส่วนตัวและ cache ของ Cargo กับ Windows SDK สำหรับชุด PyO3, Rayon, NumPy และ CSV ตามคู่มือ แล้วตั้ง `PY2WHEEL_SANDBOX_IMAGE` และการเชื่อมต่อ engine ให้เว็บ [วิธีเตรียม worker](../examples/cross_windows/README.md) · [โค้ด runner](../src/py2wheel/build/sandbox.py)
3. หลังเปิด worker ตรวจ `/api/target` ว่า `guestBuildAvailable=true` และ `trialExamplesOnly=false` แล้วลอง Build ซอร์สที่แก้เอง ดาวน์โหลด wheel ตรวจเวอร์ชัน และติดตั้งบน Windows เพื่อเรียกฟังก์ชันจริง
4. ตรวจ guest ด้วยสิทธิ์ทดลองสำหรับทดสอบโดยเฉพาะ ยืนยันว่าการส่งงานใหม่ครั้งที่สองถูกปฏิเสธ จากนั้นใช้บัญชี GitHub ทดสอบเปิด History ข้ามเซสชันและ Build ซ้ำด้วยชื่อโมเดล ชุดไลบรารี และเวอร์ชันเดิม บัญชีทั่วไปได้ 5 งานต่อวันตามเวลาไทย เจ้าของใช้ได้ไม่จำกัด

## หลักฐานในเครื่องก่อนเผยแพร่

- รอบ SEO ผ่าน Playwright 24 กรณีและชุด API 10 กรณี ทดสอบ Build ตัวอย่างผ่าน Flask ในเครื่อง ดาวน์โหลด `inspection_native-0.1.0-cp310-abi3-win_amd64.whl` แล้วรันคำสั่งในคู่มือด้วย CPython 3.12 บน Windows ได้ผล `3`
- ผลในเครื่องผ่าน unit/API 91 กรณี, Playwright บน Edge 20 กรณี และชุด Rust Build/diagnostics 5 กรณี ตรวจหน้า preview จริงทั้ง 390 และ 1414 พิกเซล ตัวอย่าง Rust ทั้งห้าชุดแสดงพอดีกับจอ ทดสอบ worker แบบ offline บน Docker ในเครื่อง ติดตั้ง Rust CSV wheel `1.2.3` และ typed-Python wheel `1.6.0.post1` บน Windows แล้ว import เรียกฟังก์ชันและตรวจเวอร์ชันสำเร็จ
- ทดสอบ migration ทั้งหมดกับ PostgreSQL ในเครื่องผ่าน PGlite รวม RLS, เวอร์ชัน, ขนาดซอร์ส, การ retry, 20 รายการใหม่ต่อนาที, 512 รายการคงค้าง และการยกเว้นบัญชีเจ้าของ `npm audit --omit=dev` รายงาน 0 รายการ ณ วันที่ตรวจ
- ตรวจ dependency ของ Python ที่ติดตั้งในเครื่องกับ advisory ของ PyPI พบรายการใน filelock 3.32.7 จึงนำ dependency นี้ออกจากเว็บและใช้ file lock ของระบบปฏิบัติการ ตรวจว่ากัน process ที่สองและคืน lock ได้ทั้ง Windows และ Linux

## เอกสารและงานเดิมที่ยังเปิด

- [ผลวัดประสิทธิภาพ Rust](rust-performance-phase3.md) · [ขอบเขตไวยากรณ์ Python](supported_syntax.md) · [ผลวัดความครอบคลุม](language-coverage-baseline.md)
- ฝั่ง compiler ยังมีประเด็นเรื่องการเรียก `__init__` ซ้ำ ส่วนกรณีที่พบใน PC บริษัท ยังต้องการซอร์สย่อและ diagnostic เพื่อทดสอบซ้ำ
- ผู้ใช้เคยยืนยันว่า Build และดาวน์โหลดได้บน Railway รุ่นก่อน หลักฐานแต่ละ Phase ผลทดสอบ Data API ข้ามบัญชี และประวัติ deployment เก็บไว้ใน [handoff ก่อนย่อ](https://github.com/thestreets1412/py-2-wheel/blob/d95c559/docs/handoff.md)

# ส่งต่องาน rustpy2wheel · 6 ธันวาคม 2026

**งานถัดไป** เชื่อม isolated worker เพื่อให้ผู้ใช้ Build ซอร์สที่เขียนเองบน Railway ได้ ปัจจุบันทั้ง guest และสมาชิกเลือก Build ได้เฉพาะซอร์สตัวอย่างจาก editor [เปิด workspace](https://py-2-wheel-production.up.railway.app/#workspace)

ฐาน Git ตอนส่งต่อคือ `d95c559` บน `codex/rust-library-release` ซึ่งเพิ่มบันทึกการ deploy ต่อจาก commit แอป `6b12cb2` ที่รันจริง บริการคือ `py-2-wheel` ใน environment `production` ของ project `ideal-illumination`

## Production ล่าสุด

- Deploy จาก archive ของ Git `6b12cb2` ที่ push ขึ้น branch `codex/rust-library-release` แล้ว Deployment `a98eebb4-2ab4-41bd-88c1-f91b0b1afcea` สถานะ SUCCESS โดยไฟล์ภายนอก commit เช่น `.agents/`, `docs/superpowers/`, `skills-lock.json` และ `supabase/.temp/` อยู่เฉพาะในเครื่อง
- ติด Railway volume ที่ `/data` และใช้ migration `20261205050000` กับ `20261206001000` บนฐาน Supabase จริง ตรวจผ่าน SQL แล้วว่ามีทั้งสองรายการใน migration ledger มีคอลัมน์ wheel_version และ trigger จำกัดประวัติเปิดอยู่
- ตรวจ HTTPS ได้ 200 และ API รายงาน guestBuildAvailable=true กับ trialExamplesOnly=true ขณะนี้ให้ Build เฉพาะซอร์สตัวอย่างทั้ง guest และสมาชิกจนกว่าจะตั้ง worker ประวัติ guest ตอบ 401 และ GitHub sign-in ส่งต่อไป Supabase ด้วย 302
- ทดสอบบน Edge ที่หน้า production แล้วว่าเมนูตัวอย่างกับชุดไลบรารีตรงแนวที่ 1002 พิกเซล และเลือก CSV แล้วได้ csv-v1 การตรวจรอบนี้ยังไม่ได้ส่งงาน Build จริงหรือทดสอบด้วยเซสชัน GitHub ของผู้ใช้

## เริ่มงานต่อ

1. เตรียม Docker engine ส่วนตัวและ cache ของ Cargo กับ Windows SDK สำหรับชุด PyO3, Rayon, NumPy และ CSV ตามคู่มือ แล้วตั้ง `PY2WHEEL_SANDBOX_IMAGE` และการเชื่อมต่อ engine ให้เว็บ [วิธีเตรียม worker](../examples/cross_windows/README.md) · [โค้ด runner](../src/py2wheel/build/sandbox.py)
2. หลังเปิด worker ตรวจ `/api/target` ว่า `guestBuildAvailable=true` และ `trialExamplesOnly=false` แล้วลอง Build ซอร์สที่แก้เอง ดาวน์โหลด wheel ตรวจเวอร์ชัน และติดตั้งบน Windows เพื่อเรียกฟังก์ชันจริง
3. ตรวจ guest ด้วยสิทธิ์ทดลองสำหรับทดสอบโดยเฉพาะ ยืนยันว่าการส่งงานใหม่ครั้งที่สองถูกปฏิเสธ จากนั้นใช้บัญชี GitHub ทดสอบเปิด History ข้ามเซสชันและ Build ซ้ำด้วยชื่อโมเดล ชุดไลบรารี และเวอร์ชันเดิม บัญชีทั่วไปได้ 5 งานต่อวันตามเวลาไทย เจ้าของใช้ได้ไม่จำกัด

## หลักฐานในเครื่องก่อนเผยแพร่

- ผลในเครื่องผ่าน unit/API 91 กรณี, Playwright บน Edge 20 กรณี และชุด Rust Build/diagnostics 5 กรณี ตรวจหน้า preview จริงทั้ง 390 และ 1414 พิกเซล ตัวอย่าง Rust ทั้งห้าชุดแสดงพอดีกับจอ ทดสอบ worker แบบ offline บน Docker ในเครื่อง ติดตั้ง Rust CSV wheel `1.2.3` และ typed-Python wheel `1.6.0.post1` บน Windows แล้ว import เรียกฟังก์ชันและตรวจเวอร์ชันสำเร็จ
- ทดสอบ migration ทั้งหมดกับ PostgreSQL ในเครื่องผ่าน PGlite รวม RLS, เวอร์ชัน, ขนาดซอร์ส, การ retry, 20 รายการใหม่ต่อนาที, 512 รายการคงค้าง และการยกเว้นบัญชีเจ้าของ `npm audit --omit=dev` รายงาน 0 รายการ ณ วันที่ตรวจ
- ตรวจ dependency ของ Python ที่ติดตั้งในเครื่องกับ advisory ของ PyPI พบรายการใน filelock 3.32.7 จึงนำ dependency นี้ออกจากเว็บและใช้ file lock ของระบบปฏิบัติการ ตรวจว่ากัน process ที่สองและคืน lock ได้ทั้ง Windows และ Linux

## เอกสารและงานเดิมที่ยังเปิด

- [ผลวัดประสิทธิภาพ Rust](rust-performance-phase3.md) · [ขอบเขตไวยากรณ์ Python](supported_syntax.md) · [ผลวัดความครอบคลุม](language-coverage-baseline.md)
- ฝั่ง compiler ยังมีประเด็นเรื่องการเรียก `__init__` ซ้ำ ส่วนกรณีที่พบใน PC บริษัท ยังต้องการซอร์สย่อและ diagnostic เพื่อทดสอบซ้ำ
- ผู้ใช้เคยยืนยันว่า Build และดาวน์โหลดได้บน Railway รุ่นก่อน หลักฐานแต่ละ Phase ผลทดสอบ Data API ข้ามบัญชี และประวัติ deployment เก็บไว้ใน [handoff ก่อนย่อ](https://github.com/thestreets1412/py-2-wheel/blob/d95c559/docs/handoff.md)

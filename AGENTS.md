# กติกา Codex

- ตอบภาษาผู้ใช้ ขึ้นต้นด้วยผล ขอแผนให้วางแผน ขอแก้ให้ลงมือ เมื่อพิมพ์ `/graphify` ใช้ skill graphify ก่อน
- คำถามที่ตอบได้จากแชตให้ตอบเลย เมื่อเริ่มงานต่อ อ่าน [handoff](docs/handoff.md) ครั้งเดียว ตรวจ `git status -sb` และ `git log -1 --oneline`
- ใช้ `rg` และ diff เจาะจุดที่แก้ ดู error ก่อน log เต็ม ถ้าแบ่งงานให้ agents ให้แยกไฟล์หรือคำถามและใช้ผลร่วมกัน
- ใช้ผลทดสอบเดิมเมื่อโค้ด config และสภาพแวดล้อมที่เกี่ยวข้องยังตรง ทดสอบเพิ่มตามผลกระทบ งานเอกสารตรวจ diff และลิงก์
- เมื่อส่งต่อ แทนสถานะเก่าใน handoff ด้วยฐาน Git งานค้าง ขั้นถัดไป และหลักฐาน ระบุ commit, deployment ID และไฟล์นอก Git เมื่อ deploy ผ่าน CLI แยกผล local, Production/Data API และคำยืนยันของผู้ใช้ เก็บ secrets นอกเอกสาร

## เมื่อแก้ Build หรือ History

- Railway Guest ดาวน์โหลดตัวอย่างได้ ปฏิเสธ Build ก่อนบันทึกซอร์ส จองสิทธิ์ หรือเข้าคิว รวมถึง session ทดลองเดิม ส่วน local รองรับ Guest Build
- GitHub จำกัด 5 งาน/วันตามเวลาไทย ยกเว้นเจ้าของตาม provider ID ที่ Supabase ยืนยัน งานคอมไพล์พลาดหลังเข้าคิวนับสิทธิ์ คิวเต็มและ retry คำขอเดิมไม่นับเพิ่ม คง Google UI ในคอมเมนต์จนผู้ใช้ขอเปิด
- ตรวจ request/session ก่อนบันทึกซอร์สของสมาชิกพร้อม model, module, ภาษา, library set และ wheel version ก่อนเข้าคิว ใช้ module เมื่อเว้น model การ retry ไม่เพิ่มประวัติ เก็บ wheel ชั่วคราว
- ซอร์สสมาชิกที่แก้เองบนเว็บต้องใช้ worker แยก ถ้าไม่มี worker รับเฉพาะตัวอย่างที่ server รู้จัก ถ้า worker ล้มให้รายงาน ห้าม fallback ไปคอมไพล์ใน web process
- History ใช้ Supabase Data API, token ของเจ้าของ และ RLS ถ้า History กับ Build ล้มพร้อมกันหลัง login ตรวจ HTTP status และรหัส PostgREST ก่อนแก้ UI หรือสิทธิ์ตาราง [คู่มือ](examples/cross_windows/README.md)

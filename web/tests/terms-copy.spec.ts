import { expect, test } from "@playwright/test";

for (const policy of [
	{
		path: "/terms/draft-1/",
		public:
			"On the public Railway site, guests can download sample wheels. To start a build, sign in with GitHub.",
		local:
			"When running locally, guests can try one build, subject to session and network checks.",
		quota:
			"Regular members can submit five builds per day, based on Thailand time.",
		obsolete: "Guests have one trial build",
	},
	{
		path: "/terms/draft-1/th/",
		public:
			"บนเว็บสาธารณะของเราที่ Railway ผู้ใช้ Guest ดาวน์โหลด wheel ตัวอย่างได้ หากต้องการ Build ให้เข้าสู่ระบบด้วย GitHub ก่อน",
		local:
			"เมื่อรันในเครื่อง ผู้ใช้ Guest ทดลอง Build ได้หนึ่งครั้งตามการตรวจเซสชันและเครือข่าย",
		quota: "สมาชิกทั่วไปส่ง Build ได้ 5 งานต่อวันตามเวลาไทย",
		obsolete: "Guest ส่งงานทดลองได้หนึ่งครั้ง",
	},
]) {
	test(`${policy.path} distinguishes public downloads from local trial builds`, async ({
		page,
	}) => {
		await page.goto(policy.path);
		const copy = await page.locator("body").innerText();
		expect(copy).not.toContain(policy.obsolete);
		expect(copy).toContain(policy.public);
		expect(copy).toContain(policy.local);
		expect(copy).toContain(policy.quota);
	});
}

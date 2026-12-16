import { expect, test, type Locator } from "@playwright/test";

const messages = {
	en: {
		jobs: "Build wheel →",
		history: "Save new revision",
		module:
			"Use a lowercase ASCII module name that starts with a letter and ends with a letter or digit. Avoid reserved names.",
		version: "Enter a PEP 440 version such as 1.2.0 or 2.0rc1.",
	},
	th: {
		jobs: "สร้าง wheel →",
		history: "บันทึกเป็นรุ่นใหม่",
		module:
			"ใช้ชื่อโมดูลภาษาอังกฤษตัวเล็ก เริ่มด้วยตัวอักษร ลงท้ายด้วยตัวอักษรหรือตัวเลข และเลี่ยงชื่อสงวน",
		version: "กรอกเวอร์ชันตาม PEP 440 เช่น 1.2.0 หรือ 2.0rc1",
	},
};

async function expectFieldError(field: Locator, message: string) {
	await expect(field).toBeFocused();
	await expect(field).toHaveAttribute("aria-invalid", "true");
	await expect(field).toHaveAccessibleDescription(message);
	const alert = field.locator("..").getByRole("alert");
	await expect(alert).toBeVisible();
	await expect(alert).toHaveText(message);
	const input = await field.boundingBox();
	expect((await alert.boundingBox())!.y).toBeGreaterThanOrEqual(
		input!.y + input!.height,
	);
}

for (const [locale, text] of Object.entries(messages)) {
	for (const endpoint of ["jobs", "history"] as const) {
		test(`${locale} ${text[endpoint]} focuses module before version and handles a legacy reserved name`, async ({
			page,
		}) => {
			await page.route("**/api/account", (route) =>
				route.fulfill({
					json: {
						user: "Member",
						providers: ["github"],
						draftScope: "member-a",
					},
				}),
			);
			await page.route("**/api/target", (route) =>
				route.fulfill({ json: { target: "win-amd64", languages: ["python"] } }),
			);
			await page.route("**/api/history?*", (route) =>
				route.fulfill({ json: [] }),
			);
			await page.route("**/api/terms/acceptance", (route) =>
				route.fulfill({
					json: { version: "draft-1", required: false, acceptedAt: null },
				}),
			);
			const posts: string[] = [];
			await page.route(/\/api\/(jobs|history)$/, (route) => {
				const request = route.request();
				const { module, wheelVersion } = request.postDataJSON();
				posts.push(
					`${request.method()} ${new URL(request.url()).pathname} ${module} ${wheelVersion}`,
				);
				const error = module === "class" ? "Bad Request" : "invalid_version";
				return route.fulfill({ status: 400, json: { error } });
			});
			await page.goto("/#workspace");
			await page.locator(".language").selectOption(locale);
			const name = page.locator("#build-module-name");
			const version = page.locator("#build-wheel-version");
			const submit = page.getByRole("button", {
				name: text[endpoint],
				exact: true,
			});
			await name.fill("Bad!");
			await version.clear();
			await submit.click();
			await expectFieldError(name, text.module);

			await name.fill("inspection_native");
			await expect(name).not.toHaveAttribute("aria-invalid");
			await submit.click();
			await expectFieldError(version, text.version);
			expect(posts).toEqual([]);

			await version.fill("bad");
			await expect(version).not.toHaveAttribute("aria-invalid");
			await submit.click();
			await expectFieldError(version, text.version);
			await version.fill("1.2.0");
			await expect(version).not.toHaveAttribute("aria-invalid");
			await name.fill("class");
			await submit.click();
			await expectFieldError(name, text.module);
			expect(posts).toEqual([
				`POST /api/${endpoint} inspection_native bad`,
				`POST /api/${endpoint} class 1.2.0`,
			]);
		});
	}
}

import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
	await page.route("**/api/account", (route) =>
		route.fulfill({
			json: {
				user: "Member",
				providers: ["github"],
				draftScope: "member-a",
				guestDownloadOnly: true,
			},
		}),
	);
	await page.route("**/api/target", (route) =>
		route.fulfill({
			json: {
				target: "win-amd64",
				languages: ["python", "rust"],
				trialExamplesOnly: true,
			},
		}),
	);
	await page.route("**/api/history?*", (route) => route.fulfill({ json: [] }));
	await page.route("**/api/terms/acceptance", (route) =>
		route.fulfill({
			json: { version: "draft-1", required: false, acceptedAt: null },
		}),
	);
});

for (const [sample, library, librarySet, module] of [
	["CSV example", "CSV", "csv-v1", "csv_category_totals"],
	["NumPy example", "NumPy arrays", "numpy-v1", "numpy_array_sum"],
]) {
	test(`${sample} blocks Core submissions and posts once after correcting the library`, async ({
		page,
	}) => {
		const posts: object[] = [];
		const filename = `${module}-0.1.0-cp310-abi3-win_amd64.whl`;
		const jobs = new Map<string, object>();
		await page.route("**/api/jobs", (route) => {
			const request = route.request();
			const body = request.postDataJSON();
			posts.push({ method: request.method(), ...body });
			const job = {
				id: body.id,
				module,
				librarySet,
				status: "ready",
				filename,
			};
			jobs.set(body.id, job);
			return route.fulfill({ status: 202, json: job });
		});
		await page.route("**/api/jobs/*", (route) =>
			route.fulfill({
				json: jobs.get(
					new URL(route.request().url()).pathname.split("/").at(-1)!,
				),
			}),
		);
		await page.goto("/#workspace");
		await page.getByRole("button", { name: /Rust.*Wheel/ }).click();
		await page
			.getByRole("combobox", { name: "Load example" })
			.selectOption({ label: sample });
		const source = await page.locator("textarea").inputValue();
		const sets = page.getByRole("combobox", { name: "Library set" });
		await sets.selectOption("core-v1");
		const build = page.getByRole("button", { name: "Build wheel →" });
		await expect(build).toBeDisabled();
		await page.locator("#build-module-name").press("Enter");
		// Enter can be swallowed by a disabled submit button. Exercise the form handler too.
		await page
			.locator("#build-settings")
			.evaluate((form: HTMLFormElement) => form.requestSubmit());
		await page
			.getByRole("button", { name: new RegExp("^Use " + library, "i") })
			.click();
		await expect(sets).toHaveValue(librarySet);
		await expect(build).toBeEnabled();
		expect(posts).toHaveLength(0);
		await build.click();
		await expect(page.getByRole("link", { name: filename })).toBeVisible();
		expect(posts).toMatchObject([
			{ method: "POST", module, language: "rust", source, librarySet },
		]);
	});
}

for (const [locale, action, quota] of [
	[
		"en",
		"Build wheel →",
		"Regular members get 5 builds per day, based on Thailand time. Failed compilations count once queued.",
	],
	[
		"th",
		"สร้าง wheel →",
		"สมาชิกทั่วไปส่ง Build ได้ 5 งานต่อวันตามเวลาไทย งานที่เข้าคิวแล้วคอมไพล์ไม่ผ่านนับในโควตา",
	],
]) {
	test(`${locale} ordinary members see the Thai daily limit and queued failures before Build without a balance`, async ({
		page,
	}) => {
		await page.goto("/#workspace");
		await page.locator(".language").selectOption(locale);
		const build = page.getByRole("button", { name: action });
		await expect(build).toBeEnabled();
		const note = page.locator("#member-build-note");
		await expect(note).toBeVisible();
		await expect(note).toHaveText(quota);
		await expect(build).toHaveAccessibleDescription(
			new RegExp(quota.replaceAll(".", "\\.")),
		);
		await expect(page.locator(".build-action")).not.toContainText(
			/remaining|\bleft\b|เหลือ|\d\s*\/\s*5/i,
		);
	});
}

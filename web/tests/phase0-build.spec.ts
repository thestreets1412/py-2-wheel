import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
	await page.route("**/api/account", (route) =>
		route.fulfill({
			json: {
				user: "Member",
				providers: ["github"],
				draftScope: "test-member",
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

test("History and Build direct the Thai editor to the same invalid field", async ({
	page,
}) => {
	let buildPosts = 0;
	let historyPosts = 0;
	await page.route("**/api/jobs", (route) => {
		buildPosts++;
		return route.fulfill({ status: 400, json: { error: "invalid_version" } });
	});
	await page.route("**/api/history", (route) => {
		historyPosts++;
		const reserved = route.request().postDataJSON().module === "class";
		return route.fulfill({
			status: 400,
			json: reserved
				? { error: "Bad Request", field: "module" }
				: { error: "invalid_version" },
		});
	});
	await page.goto("/#workspace");
	await page.locator(".language").selectOption("th");
	const name = page.locator("#build-module-name");
	const version = page.locator("#build-wheel-version");
	const save = page.getByRole("button", { name: "บันทึกเป็นรุ่นใหม่" });
	const build = page.getByRole("button", { name: "สร้าง wheel →" });
	await name.fill("Bad!");
	await save.click();
	await expect(name).toBeFocused();
	await expect(name).toHaveAttribute("aria-invalid", "true");
	await expect(name).toHaveAccessibleDescription(/ชื่อโมดูลภาษาอังกฤษตัวเล็ก/);
	expect(historyPosts).toBe(0);
	await name.fill("inspection_native");
	await version.fill("bad");
	for (const submit of [save, build]) {
		await submit.click();
		await expect(version).toBeFocused();
		await expect(version).toHaveAttribute("aria-invalid", "true");
		await expect(version).toHaveAccessibleDescription(/กรอกเวอร์ชันตาม PEP 440/);
	}
	expect(historyPosts).toBe(1);
	expect(buildPosts).toBe(1);
	await version.fill("1.2.0");
	await expect(version).not.toHaveAttribute("aria-invalid");
	await name.fill("class");
	await save.click();
	await expect(name).toHaveAccessibleDescription(/ชื่อโมดูลภาษาอังกฤษตัวเล็ก/);
	await expect(name).toBeFocused();
	await expect(build).toHaveAccessibleDescription(/5 งานต่อวันตามเวลาไทย/);
});

for (const [sample, library] of [
	["NumPy example", "NumPy arrays"],
	["CSV example", "CSV"],
]) {
	test(`${sample} shows its required library before submitting a build`, async ({
		page,
	}) => {
		await page.goto("/#workspace");
		await page.getByRole("button", { name: /Rust.*Wheel/ }).click();
		await page
			.getByRole("combobox", { name: "Load example" })
			.selectOption({ label: sample });
		const sets = page.getByRole("combobox", { name: "Library set" });
		const selected = await sets.inputValue();
		await sets.selectOption("core-v1");
		const build = page.getByRole("button", { name: "Build wheel →" });
		await expect(build).toBeDisabled();
		await expect(build).toHaveAccessibleDescription(new RegExp(library, "i"));
		await page
			.getByRole("button", { name: new RegExp("^Use " + library, "i") })
			.click();
		await expect(sets).toHaveValue(selected);
		await expect(build).toBeEnabled();
	});
}

test("a completed wheel survives draft edits, mode switches, reload and a later failed build until it expires", async ({
	page,
}) => {
	const now = new Date("2026-12-12T04:00:00Z");
	await page.clock.install({ time: now });
	const jobs = new Map<string, object>();
	let posts = 0;
	await page.route("**/api/jobs/*", (route) => {
		const id = new URL(route.request().url()).pathname.split("/").at(-1)!;
		return route.fulfill({ json: jobs.get(id) });
	});
	await page.route("**/api/jobs", (route) => {
		const { id, module } = route.request().postDataJSON();
		const job =
			++posts === 1
				? {
						id,
						module,
						status: "ready",
						filename: "inspection_native-0.1.0.whl",
						expires: now.getTime() / 1000 + 300,
					}
				: { id, module, status: "failed", error: "Compilation failed" };
		jobs.set(id, job);
		return route.fulfill({ status: 202, json: job });
	});
	await page.goto("/#workspace");
	const build = page.getByRole("button", { name: "Build wheel →" });
	await build.click();
	const download = page.getByRole("link", {
		name: /inspection_native-0.1.0.whl/,
	});
	await expect(download).toBeVisible();
	const url = await download.getAttribute("href");
	await page.locator("#build-model-name").fill("New display name");
	await page.locator("#build-module-name").fill("next_module");
	await expect(download).toHaveAttribute("href", url!);
	await expect(
		page
			.locator("#last-build-result code")
			.filter({ hasText: "import inspection_native as native" }),
	).toBeVisible();
	await page.getByRole("button", { name: /Rust.*Wheel/ }).click();
	await expect(download).toHaveCount(0);
	await page.getByRole("button", { name: /Python.*Wheel/ }).click();
	await page.reload();
	await expect(download).toHaveAttribute("href", url!);
	expect(posts).toBe(1);
	await build.click();
	await expect(page.locator("#build-result")).toContainText(
		"Compilation failed",
	);
	await expect(download).toHaveAttribute("href", url!);
	await page.clock.fastForward(301_000);
	await expect(download).toHaveCount(0);
});

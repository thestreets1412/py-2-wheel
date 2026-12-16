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
			json: { target: "win-amd64", languages: ["python", "rust"] },
		}),
	);
	await page.route("**/api/history?*", (route) => route.fulfill({ json: [] }));
	await page.route("**/api/terms/acceptance", (route) =>
		route.fulfill({
			json: { version: "draft-1", required: false, acceptedAt: null },
		}),
	);
});

for (const settings of [
	{ name: "Dark", theme: "dark", forcedColors: "none" },
	{ name: "Light", theme: "light", forcedColors: "none" },
	{ name: "Forced Colors", theme: "dark", forcedColors: "active" },
] as const) {
	test(`the selected editor mode has a visible check mark in ${settings.name} after focus moves`, async ({
		page,
	}) => {
		await page.addInitScript(
			(theme) => localStorage.setItem("rustpy2wheel-theme", theme),
			settings.theme,
		);
		await page.setViewportSize({ width: 320, height: 720 });
		await page.emulateMedia({ forcedColors: settings.forcedColors });
		await page.goto("/#workspace");
		const python = page.getByRole("button", { name: "Python Wheel" });
		const rust = page.getByRole("button", { name: "Rust Wheel" });
		const examples = page.getByRole("combobox", { name: "Load example" });
		for (const [active, other] of [
			[python, rust],
			[rust, python],
		]) {
			await active.press("Space");
			await examples.focus();
			await expect(examples).toBeFocused();
			await expect(active).toHaveAttribute("aria-pressed", "true");
			await expect(other).toHaveAttribute("aria-pressed", "false");
			await expect
				.poll(() =>
					active.evaluate((button) => {
						const mark = getComputedStyle(button, "::before");
						return [
							mark.visibility,
							mark.borderRightWidth,
							mark.borderBottomWidth,
						];
					}),
				)
				.toEqual(["visible", "2px", "2px"]);
			await expect
				.poll(() =>
					other.evaluate(
						(button) => getComputedStyle(button, "::before").visibility,
					),
				)
				.toBe("hidden");
		}
	});
}

test("the Thai workspace navbar and main content reflow at 320 px with WCAG text spacing", async ({
	page,
}) => {
	await page.setViewportSize({ width: 320, height: 720 });
	await page.goto("/#workspace");
	await page.locator(".language").selectOption("th");
	await page.addStyleTag({
		content: `
    * { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; }
    p { margin-block-end: 2em !important; }
  `,
	});
	for (const mode of [/Python.*Wheel/, /Rust.*Wheel/]) {
		await page.getByRole("button", { name: mode }).click();
		await expect(
			page.getByRole("button", { name: "สร้าง wheel →" }),
		).toBeVisible();
		const widths = await page.evaluate(() => [
			document.documentElement.scrollWidth,
			document.documentElement.clientWidth,
		]);
		expect(widths[0]).toBeLessThanOrEqual(widths[1]);
		const languageBounds = await page.locator(".language").boundingBox();
		expect(languageBounds!.x + languageBounds!.width).toBeLessThanOrEqual(
			widths[1],
		);
	}
});

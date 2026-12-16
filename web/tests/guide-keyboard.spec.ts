import { expect, test, type Locator } from "@playwright/test";

async function checkTabStops(blocks: Locator) {
	const overflowing: number[] = [];
	for (const [index, block] of (await blocks.all()).entries()) {
		await expect(block).toBeVisible();
		if (await block.evaluate((el) => el.scrollWidth > el.clientWidth)) {
			overflowing.push(index);
			await expect(block).toHaveAttribute("tabindex", "0");
			await expect(block).toHaveRole("group");
			await expect(block).toHaveAccessibleName(/\S/);
			expect(
				await block.evaluate((el) =>
					el.matches("[aria-label], [aria-labelledby]"),
				),
			).toBe(true);
		} else {
			await expect(block).not.toHaveAttribute("tabindex");
		}
	}
	return overflowing;
}

for (const [name, path] of [
	["Python", "/?page=guide&mode=python"],
	["Rust", "/?page=guide&mode=rust"],
	["tutorial", "/guides/typed-python-to-windows-wheel/"],
] as const) {
	test(`${name} guide code can be scrolled by keyboard only when it overflows`, async ({
		page,
	}) => {
		await page.setViewportSize({ width: 360, height: 740 });
		await page.goto(path);
		const article = page.locator(".guide-article");
		const blocks = article.locator("pre");
		await expect(blocks.first()).toBeVisible();
		for (const details of await article.locator("details:has(pre)").all()) {
			if ((await details.getAttribute("open")) === null)
				await details.locator("summary").click();
		}
		await page.evaluate(() => document.fonts.ready);
		const narrow = await checkTabStops(blocks);
		expect(narrow.length).toBeGreaterThan(0);

		const tutorial = name === "tutorial";
		const previous = article
			.locator(tutorial ? 'a[href="/#workspace"]' : "#classes summary")
			.first();
		const sample = tutorial
			? blocks.first()
			: article.locator("#classes details pre");
		await previous.focus();
		await page.keyboard.press("Tab");
		await expect(sample).toBeFocused();
		await expect(sample).toHaveCSS("outline-style", /^(?!none|hidden).+/);
		await expect(sample).not.toHaveCSS("outline-width", "0px");
		await page.keyboard.press("ArrowRight");
		await expect
			.poll(() => sample.evaluate((el) => el.scrollLeft))
			.toBeGreaterThan(0);
		await page.keyboard.press("Tab");
		await expect(sample).not.toBeFocused();

		if (name === "Python") {
			await page.setViewportSize({ width: 320, height: 740 });
			const reference = article.locator("#reference pre");
			await expect
				.poll(() => reference.evaluate((el) => el.scrollWidth > el.clientWidth))
				.toBe(true);
			await expect(
				article.locator("#reference pre[tabindex='0']"),
			).toBeVisible();
			await checkTabStops(blocks);
		}

		await page.setViewportSize({ width: 1440, height: 900 });
		const wide = await checkTabStops(blocks);
		expect(wide.length).toBeLessThan(narrow.length);
	});
}

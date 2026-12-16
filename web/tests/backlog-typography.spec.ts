import { expect, test, type Locator } from "@playwright/test";

const longThaiName =
	"ตัวอย่างไฟล์สำหรับตรวจสอบสินค้าคงคลังที่ต้องส่งคืนนี้".repeat(2) + ".py";
const longTechnicalName =
	"warehouse_stock_reconciliation_after_the_second_scheduled_import".repeat(2) +
	".py";

async function textFits(element: Locator) {
	return element.evaluate((node) => {
		const bounds = node.getBoundingClientRect();
		const text = document.createRange();
		text.selectNodeContents(node);
		return Array.from(text.getClientRects()).every(
			(rect) => rect.left >= bounds.left - 1 && rect.right <= bounds.right + 1,
		);
	});
}

test.beforeEach(async ({ page }) => {
	await page.route("**/api/account", (route) =>
		route.fulfill({ json: { user: null, providers: [] } }),
	);
	await page.route("**/api/target", (route) =>
		route.fulfill({
			json: { target: "win_amd64", languages: ["python", "rust"] },
		}),
	);
	await page.route("**/api/terms/acceptance", (route) =>
		route.fulfill({
			json: { version: "draft-1", required: false, acceptedAt: null },
		}),
	);
});

for (const width of [320, 360, 1280]) {
	test(`the Thai Hero keeps its platform together and long filenames fit at ${width} px`, async ({
		page,
	}) => {
		await page.setViewportSize({ width, height: 740 });
		await page.goto("/");
		await page.locator(".language").selectOption("th");
		const heading = page.getByRole("heading", { level: 1 });
		await expect(heading).toHaveText("สร้าง Python wheel สำหรับ Windows x64");
		await expect
			.poll(() =>
				heading.locator(".intro-platform").evaluate((platform) => {
					const prefix = document.createRange();
					prefix.selectNodeContents(platform.firstChild!);
					const prefixBounds = prefix.getBoundingClientRect();
					const windowsBounds = platform
						.querySelector("em")!
						.getBoundingClientRect();
					return (
						prefixBounds.top < windowsBounds.bottom &&
						prefixBounds.bottom > windowsBounds.top
					);
				}),
			)
			.toBe(true);
		await expect.poll(() => textFits(heading)).toBe(true);
		if (width <= 360)
			await expect(page.locator(".disc-art")).toHaveCSS("opacity", "0.24");

		const uploader = page.locator('input[type="file"]');
		const toolbar = page.locator(".toolbar");
		const filename = toolbar.locator("bdi");
		const openFile = toolbar.getByRole("button", { name: /เปิดไฟล์/ });
		for (const name of [longThaiName, longTechnicalName]) {
			await uploader.setInputFiles({
				name,
				mimeType: "text/plain",
				buffer: Buffer.from("# test"),
			});
			await expect(filename).toHaveText(name);
			await expect(openFile).toBeVisible();
			await expect.poll(() => textFits(filename)).toBe(true);
			const tab = (await toolbar.locator("strong").boundingBox())!;
			const button = (await openFile.boundingBox())!;
			expect(
				tab.x + tab.width <= button.x + 1 || tab.y + tab.height <= button.y + 1,
			).toBe(true);
			if (width <= 360) {
				const bar = (await toolbar.boundingBox())!;
				expect(tab.y + tab.height).toBeLessThanOrEqual(button.y + 1);
				expect(tab.width).toBeGreaterThan(bar.width - 12);
			}
		}

		if (width === 320) {
			await page.addStyleTag({
				content: `
        * { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; }
        p { margin-block-end: 2em !important; }
      `,
			});
			await expect.poll(() => textFits(heading)).toBe(true);
			await expect.poll(() => textFits(filename)).toBe(true);
			const widths = await page.evaluate(() => [
				document.documentElement.scrollWidth,
				document.documentElement.clientWidth,
			]);
			expect(widths[0]).toBeLessThanOrEqual(widths[1]);
		}
	});
}

test("the English heading and short filename toolbar stay familiar at desktop width", async ({
	page,
}) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await page.goto("/");
	const heading = page.getByRole("heading", { level: 1 });
	await expect(heading).toHaveText("Python wheels for Windows x64");
	await expect.poll(() => textFits(heading)).toBe(true);
	const tab = page.locator(".toolbar strong");
	const openFile = page.getByRole("button", { name: /Open \.py file/ });
	await expect(tab).toContainText("inspection.py");
	const filenameBounds = (await tab.boundingBox())!;
	const buttonBounds = (await openFile.boundingBox())!;
	expect(filenameBounds.y).toBeLessThan(buttonBounds.y + buttonBounds.height);
	expect(filenameBounds.y + filenameBounds.height).toBeGreaterThan(
		buttonBounds.y,
	);
	expect(filenameBounds.x + filenameBounds.width).toBeLessThan(buttonBounds.x);
});

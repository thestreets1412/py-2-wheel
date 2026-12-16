import { expect, test } from "@playwright/test";

const expectedCommand = [
	"python -m venv .csv-demo",
	".\\.csv-demo\\Scripts\\python.exe -m pip install --no-index --no-deps .\\csv_preflight-0.1.1-cp310-abi3-win_amd64.whl",
	".\\.csv-demo\\Scripts\\python.exe .\\check_csv.py .\\inventory_sample.csv",
].join("\n");

for (const [language, width] of [
	["th", 320],
	["en", 360],
] as const) {
	test(`Guest commands and sample output fit at ${width}px in ${language}`, async ({
		page,
	}) => {
		const thai = language === "th";
		await page.setViewportSize({ width, height: 740 });
		await page.addInitScript((lang) => {
			localStorage.setItem("py2wheel-language", lang);
			const clipboard = Object.getPrototypeOf(navigator.clipboard);
			Object.defineProperty(clipboard, "writeText", {
				value: async (value: string) => {
					sessionStorage.setItem("test-copied-command", value);
				},
			});
		}, language);
		await page.route("**/api/account", (route) =>
			route.fulfill({
				json: { user: null, providers: ["github"], guestDownloadOnly: true },
			}),
		);
		await page.goto("/#workspace");
		const copyLabel = thai
			? "คัดลอกคำสั่งติดตั้งและลองใช้"
			: "Copy install and example commands";
		const block = page.locator(".copy-command").filter({
			has: page.getByRole("button", { name: copyLabel, exact: true }),
		});
		const source = page.getByRole("link", {
			name: thai ? "ซอร์ส Rust ของ wheel" : "Rust source for the wheel",
		});
		const copy = block.getByRole("button", { name: copyLabel, exact: true });
		const wrap = block.getByRole("button", {
			name: thai ? "ตัดบรรทัด" : "Wrap lines",
		});
		const commands = block.getByRole("group", {
			name: thai ? "คำสั่ง" : "Commands",
		});
		const output = page.locator(".sample-output");

		await expect(copy).toHaveText(copyLabel);
		expect(
			await copy.evaluate((button) => {
				const block = button.closest(".copy-command")!;
				return (
					button.getBoundingClientRect().bottom <=
					block.querySelector("pre")!.getBoundingClientRect().top
				);
			}),
		).toBe(true);
		await source.focus();
		await page.keyboard.press("Tab");
		await expect(copy).toBeFocused();
		await page.keyboard.press("Tab");
		await expect(wrap).toBeFocused();
		await expect(wrap).toHaveAttribute("aria-pressed", "false");
		await page.keyboard.press("Tab");
		await expect(commands).toBeFocused();
		await page.keyboard.press("ArrowRight");
		await expect
			.poll(() => commands.evaluate((el) => el.scrollLeft))
			.toBeGreaterThan(0);
		await page.keyboard.press("Shift+Tab");
		await expect(wrap).toBeFocused();
		await page.keyboard.press("Space");
		await expect(wrap).toHaveAttribute("aria-pressed", "true");
		await expect(wrap).toBeFocused();
		expect(await commands.evaluate((el) => el.scrollWidth)).toBeLessThanOrEqual(
			await commands.evaluate((el) => el.clientWidth),
		);
		expect(await output.evaluate((el) => el.scrollWidth)).toBeLessThanOrEqual(
			await output.evaluate((el) => el.clientWidth),
		);
		await expect(output).toContainText(
			"Record 6: column count differs from the header",
		);
		expect(
			await page.evaluate(() => document.documentElement.scrollWidth),
		).toBeLessThanOrEqual(width);

		await page.keyboard.press("Shift+Tab");
		await expect(copy).toBeFocused();
		await page.keyboard.press("Enter");
		await expect(block.getByRole("status")).toHaveText(
			thai ? "คัดลอกแล้ว" : "Copied",
		);
		expect(
			await page.evaluate(() => sessionStorage.getItem("test-copied-command")),
		).toEqual(expectedCommand);
		expect(await commands.textContent()).toEqual(expectedCommand);
		await page.keyboard.press("Tab");
		await page.keyboard.press("Space");
		await expect(wrap).toHaveAttribute("aria-pressed", "false");
		expect(await commands.evaluate((el) => el.scrollWidth)).toBeGreaterThan(
			await commands.evaluate((el) => el.clientWidth),
		);
	});
}

import { expect, test, type Locator } from "@playwright/test";

async function expectWithinFirstViewport(control: Locator) {
	await expect(control).toBeInViewport({ ratio: 1 });
	expect(
		await control.evaluate((element) => {
			const header = document.querySelector("header")?.getBoundingClientRect();
			return element.getBoundingClientRect().top >= (header?.bottom ?? 0);
		}),
	).toBe(true);
}

for (const [locale, viewport] of [
	["th", { width: 360, height: 740 }],
	["en", { width: 1280, height: 800 }],
] as const) {
	test.describe(`${locale} hosted Guest at ${viewport.width}px`, () => {
		test.use({ viewport });
		test.beforeEach(async ({ page }) => {
			await page.addInitScript(
				(lang) => localStorage.setItem("py2wheel-language", lang),
				locale,
			);
			await page.route("**/api/account", (route) =>
				route.fulfill({
					json: { user: null, providers: ["github"], guestDownloadOnly: true },
				}),
			);
		});

		test("the tutorial opens a workspace with GitHub sign-in in view and Guest downloads available", async ({
			page,
		}) => {
			await page.goto("/guides/typed-python-to-windows-wheel/");
			await page.getByRole("link", { name: "Open the wheel builder" }).click();
			await expect(page).toHaveURL(/\/#workspace$/);
			const signIn = page.getByRole("link", {
				name:
					locale === "th"
						? "เข้าสู่ระบบด้วย GitHub เพื่อ Build"
						: "Sign in with GitHub to build",
			});
			await expect(signIn).toHaveAttribute("href", "/auth/github");
			await expectWithinFirstViewport(signIn);
			await expect(
				page.getByRole("link", {
					name:
						locale === "th" ? "ดาวน์โหลด wheel ตัวอย่าง" : "Download sample wheel",
				}),
			).toHaveAttribute(
				"download",
				"csv_preflight-0.1.1-cp310-abi3-win_amd64.whl",
			);
			await expect(page.locator("button[form=build-settings]")).toHaveCount(0);
			await expect(page.locator('a[href="/auth/google"]')).toHaveCount(0);
		});

		test("OAuth failure focuses a visible message and places Retry next in the tab order", async ({
			page,
		}) => {
			await page.goto("/?login=failed");
			const alert = page.getByRole("alert");
			await expect(alert).toHaveText(
				locale === "th"
					? "เข้าสู่ระบบด้วย GitHub ไม่สำเร็จ"
					: "Could not sign in with GitHub.",
			);
			await expect(alert).toBeFocused();
			await expectWithinFirstViewport(alert);
			const retry = page.getByRole("link", {
				name:
					locale === "th"
						? "ลองเข้าสู่ระบบด้วย GitHub อีกครั้ง"
						: "Retry GitHub sign-in",
			});
			await expect(retry).toHaveAttribute("href", "/auth/github");
			await expectWithinFirstViewport(retry);
			await page.keyboard.press("Tab");
			await expect(retry).toBeFocused();

			await page.route("**/auth/github", (route) =>
				route.fulfill({
					body: "OAuth route reached",
					contentType: "text/plain",
				}),
			);
			await retry.press("Enter");
			await expect(page).toHaveURL(/\/auth\/github$/);
		});
	});
}

test("same-time revisions with identical metadata still identify open and delete targets", async ({
	page,
}) => {
	const sharedPrefix = "8c72ebfe";
	const entries = [
		`${sharedPrefix}${"a".repeat(24)}`,
		`${sharedPrefix}${"b".repeat(24)}`,
		"ec91f162" + "c".repeat(24),
	].map((id) => ({
		id,
		name: "inspection_native",
		modelName: "Warehouse sample",
		wheelVersion: "0.1.0",
		createdAt: "2026-12-04T05:30:37Z",
	}));
	await page.route("**/api/account", (route) =>
		route.fulfill({
			json: { user: "Tester", providers: ["github"], draftScope: "member-a" },
		}),
	);
	await page.route("**/api/target", (route) =>
		route.fulfill({ json: { target: "win-amd64", languages: ["python"] } }),
	);
	await page.route("**/api/terms/acceptance", (route) =>
		route.fulfill({
			json: { version: "draft-1", acceptedAt: null, required: false },
		}),
	);
	await page.route("**/api/history?*", (route) =>
		route.fulfill({ json: entries }),
	);
	let deletedId: string | undefined;
	await page.route("**/api/history/*", (route) => {
		const request = route.request();
		if (request.method() === "DELETE") {
			deletedId = new URL(request.url()).pathname.split("/").at(-1);
		}
		return route.fulfill({ json: {} });
	});

	await page.goto("/#private-history");
	const revisions = page.locator("#private-history li");
	const labels = [entries[0].id, entries[1].id, "ec91f162"];
	await expect(revisions).toHaveCount(labels.length);
	for (const [index, id] of labels.entries()) {
		const card = revisions.nth(index);
		await expect(card).toContainText(`Revision ID ${id}`);
		await expect(card.locator("time")).toContainText(/:\d{2}:37/);
		await expect(
			card.getByRole("button", { name: "Open in editor" }),
		).toHaveAccessibleDescription(new RegExp(`Revision ID ${id}`));
	}
	const card = revisions.nth(1);
	await card.getByText("More actions", { exact: true }).press("Enter");
	const remove = card.getByRole("button", { name: "Delete" });
	await expect(remove).toHaveAccessibleDescription(
		new RegExp(`Revision ID ${labels[1]}`),
	);
	const confirmation = page.waitForEvent("dialog");
	page.once("dialog", (dialog) => dialog.accept());
	await remove.press("Enter");
	expect((await confirmation).message()).toContain(`Revision ID ${labels[1]}`);
	await expect(revisions).toHaveCount(2);
	expect(deletedId).toBe(entries[1].id);
});

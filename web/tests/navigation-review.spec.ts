import { expect, test } from "@playwright/test";

test("history actions identify the selected revision when module and version match", async ({
	page,
}) => {
	const revisions = ["Warehouse sample", "Field sample"].map(
		(modelName, index) => ({
			id: String(index),
			name: "inspection_native",
			wheelVersion: "0.1.0",
			modelName,
			createdAt: "2026-12-04T05:30:00Z",
		}),
	);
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
		route.fulfill({ json: revisions }),
	);
	await page.goto("/#private-history");
	for (const { modelName } of revisions) {
		const item = page
			.locator("#private-history li")
			.filter({ hasText: modelName });
		await expect(
			item.getByRole("button", { name: "Open in editor" }),
		).toHaveAccessibleDescription(new RegExp(modelName));
		await item.getByText("More actions", { exact: true }).press("Enter");
		const remove = item.getByRole("button", { name: "Delete" });
		await expect(remove).toHaveAccessibleDescription(new RegExp(modelName));
		const confirmation = page.waitForEvent("dialog");
		page.once("dialog", (dialog) => dialog.dismiss());
		await remove.press("Enter");
		expect((await confirmation).message()).toContain(modelName);
	}
	await expect(page.locator("#private-history li")).toHaveCount(2);
});

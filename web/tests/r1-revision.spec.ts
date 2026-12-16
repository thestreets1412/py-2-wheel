import { expect, test } from "@playwright/test";

test("Delete confirms the card's exact revision ID and timestamp down to the second", async ({
	page,
}) => {
	const entries = ["8c72ebfe", "8c72ebfe", "ec91f162"].map((prefix, index) => ({
		id: prefix + String(index).repeat(24),
		name: "inspection_native",
		modelName: "Warehouse sample",
		wheelVersion: "0.1.0",
		createdAt: `2026-12-04T05:30:${37 - index}Z`,
	}));
	await page.route("**/api/account", (route) =>
		route.fulfill({
			json: { user: "Member", providers: ["github"], draftScope: "member-a" },
		}),
	);
	await page.route("**/api/target", (route) =>
		route.fulfill({ json: { target: "win-amd64", languages: ["python"] } }),
	);
	await page.route("**/api/terms/acceptance", (route) =>
		route.fulfill({
			json: { version: "draft-1", required: false, acceptedAt: null },
		}),
	);
	await page.route("**/api/history?*", (route) =>
		route.fulfill({ json: entries }),
	);
	const deleted: string[] = [];
	await page.route("**/api/history/*", (route) => {
		const request = route.request();
		deleted.push(`${request.method()} ${new URL(request.url()).pathname}`);
		return route.fulfill({ json: {} });
	});
	await page.goto("/#private-history");
	const cards = page.locator("#private-history li");
	await expect(cards).toHaveCount(3);
	// Remove the unique prefix first so both colliding IDs still need their full length.
	for (const index of [2, 1]) {
		const entry = entries[index];
		const label = `Revision ID ${index === 2 ? "ec91f162" : entry.id}`;
		const timestamp = await page.evaluate(
			(value) =>
				new Date(value).toLocaleString("en", {
					dateStyle: "medium",
					timeStyle: "medium",
				}),
			entry.createdAt,
		);
		const card = cards.nth(index);
		await expect(card.getByText(label, { exact: true })).toBeVisible();
		await expect(card.locator("time")).toHaveText(timestamp);
		await expect(card.locator("time")).toBeVisible();
		await card.getByText("More actions", { exact: true }).press("Enter");
		const confirmation = page.waitForEvent("dialog");
		page.once("dialog", (dialog) => dialog.accept());
		await card.getByRole("button", { name: "Delete" }).press("Enter");
		expect((await confirmation).message()).toBe(
			`Delete ${entry.name} version ${entry.wheelVersion} (${entry.modelName} · ${timestamp} · ${label}) from history?`,
		);
		await expect(cards).toHaveCount(index);
		expect(deleted.at(-1)).toBe(`DELETE /api/history/${entry.id}`);
		expect(deleted).toHaveLength(3 - index);
	}
	await expect(cards.locator("time")).toHaveAttribute(
		"datetime",
		new Date(entries[0].createdAt).toISOString(),
	);
});

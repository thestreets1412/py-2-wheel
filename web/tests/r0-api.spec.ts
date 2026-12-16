import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
	await page.route("**/api/account", (route) =>
		route.fulfill({
			json: { user: "Member", providers: ["github"], draftScope: "r0-member" },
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

for (const [action, endpoint, failure] of [
	["Build wheel →", "jobs", "Could not submit the build. Try again."],
	["Save new revision", "history", "Request failed. Please try again."],
]) {
	for (const [shape, json, module, invalid] of [
		["legacy reserved name", { error: "Bad Request" }, "class", true],
		[
			"explicit module field",
			{ error: "Bad Request", field: "module" },
			"new_reserved_name",
			true,
		],
		[
			"unrelated legacy error",
			{ error: "Bad Request" },
			"inspection_native",
			false,
		],
	] as const) {
		test(`${action} handles a 400 with ${shape}`, async ({ page }) => {
			const posts: string[] = [];
			await page.route(`**/api/${endpoint}`, (route) => {
				posts.push(route.request().postDataJSON().module);
				return route.fulfill({ status: 400, json });
			});
			await page.goto("/#workspace");
			const name = page.locator("#build-module-name");
			await name.fill(module);
			await page.getByRole("button", { name: action, exact: true }).click();
			if (invalid) {
				await expect(name).toHaveAttribute("aria-invalid", "true");
				await expect(name).toHaveAccessibleDescription(/Avoid reserved names/);
				await expect(name).toBeFocused();
			} else {
				await expect(page.getByText(failure, { exact: true })).toBeVisible();
				await expect(name).not.toHaveAttribute("aria-invalid");
				await expect(name).not.toBeFocused();
			}
			expect(posts).toEqual([module]);
		});
	}
}

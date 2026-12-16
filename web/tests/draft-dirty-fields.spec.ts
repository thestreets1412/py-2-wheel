import { expect, test, type Page } from "@playwright/test";

async function mockMember(page: Page) {
	await page.route("**/api/account", (route) =>
		route.fulfill({
			json: {
				user: "Member A",
				providers: ["github"],
				draftScope: "Member A",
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
	await page.route("**/api/terms/acceptance", (route) =>
		route.fulfill({
			json: {
				version: "draft-1",
				acceptedAt: null,
				required: false,
			},
		}),
	);
	await page.route("**/api/history**", (route) => route.fulfill({ json: [] }));
	let logoutPosts = 0;
	await page.route("**/api/logout", (route) => {
		if (route.request().method() === "POST") logoutPosts++;
		return route.fulfill({ json: {} });
	});
	return () => logoutPosts;
}

for (const language of ["Python", "Rust"]) {
	const edits = {
		source: language === "Python" ? "# changed" : "// changed",
		module: "edited_module",
		model: "My draft",
		version: "3.2.1",
		...(language === "Rust" ? { library: "csv-v1" } : {}),
	};

	for (const [field, value] of Object.entries(edits)) {
		test(`${language} protects a ${field}-only edit when sign out is cancelled`, async ({
			page,
		}) => {
			const logoutPosts = await mockMember(page);
			await page.goto("/");
			const signOut = page.getByRole("button", {
				name: "Sign out",
				exact: true,
			});
			await expect(signOut).toBeVisible();
			if (language === "Rust")
				await page.getByRole("button", { name: /Rust.*Wheel/ }).click();

			const controls = new Map([
				["source", page.locator("#source-code")],
				[
					"module",
					page.getByRole("textbox", { name: "Module name for import" }),
				],
				[
					"model",
					page.getByRole("textbox", {
						name: "Display name in history (optional)",
					}),
				],
				["version", page.getByRole("textbox", { name: "Wheel version" })],
			]);
			if (language === "Rust")
				controls.set(
					"library",
					page.getByRole("combobox", { name: "Library set" }),
				);
			const expected = new Map<string, string>();
			for (const [key, control] of controls)
				expected.set(key, await control.inputValue());
			expect(expected.get(field)).not.toBe(value);
			expected.set(field, value);
			const input = controls.get(field)!;
			if (field === "library") await input.selectOption(value);
			else await input.fill(value);
			await signOut.click();
			const dialog = page.getByRole("dialog", {
				name: "Sign out and clear drafts?",
			});
			await expect(dialog).toBeVisible();
			expect(logoutPosts()).toBe(0);
			await dialog.getByRole("button", { name: "Cancel" }).click();
			await expect(dialog).toBeHidden();
			await expect(signOut).toBeFocused();
			for (const [key, control] of controls)
				await expect(control).toHaveValue(expected.get(key)!);
			expect(logoutPosts()).toBe(0);
		});
	}
}

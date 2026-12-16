import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

const revision = {
	id: "revision-1",
	name: "saved_module",
	source: "# saved example",
	file: "saved.py",
	language: "python",
	modelName: "Saved name",
	wheelVersion: "2.0",
	librarySet: "core-v1",
};

async function setup(page: Page, saved = revision) {
	let account = "Member A";
	let logoutRequests = 0;
	await page.route("**/api/account", (route) =>
		route.fulfill({
			json: {
				user: account || null,
				providers: ["github"],
				draftScope: account || "guest",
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
	await page.route("**/api/history", (route) =>
		route.fulfill({ json: [{ id: "new-revision" }] }),
	);
	await page.route("**/api/history?*", (route) =>
		route.fulfill({ json: [saved] }),
	);
	await page.route(`**/api/history/${saved.id}`, (route) =>
		route.fulfill({ json: saved }),
	);
	await page.route("**/api/logout", (route) => {
		logoutRequests += 1;
		account = "";
		return route.fulfill({ json: {} });
	});
	return {
		signInAs: (name: string) => {
			account = name;
		},
		logoutRequests: () => logoutRequests,
	};
}

const editor = (page: Page) => page.locator("#source-code");
const undo = (page: Page) =>
	page.getByRole("button", { name: "Undo draft replacement" });
const moduleName = (page: Page) =>
	page.getByRole("textbox", { name: "Module name for import" });
const modelName = (page: Page) =>
	page.getByRole("textbox", { name: "Display name in history (optional)" });
const wheelVersion = (page: Page) =>
	page.getByRole("textbox", { name: "Wheel version" });
const libraries = (page: Page) =>
	page.getByRole("combobox", { name: "Library set" });
const openRevision = (page: Page) =>
	page.getByRole("button", { name: "Open in editor" });

test("opening History preserves the previous source and settings after reload", async ({
	page,
}) => {
	await setup(page);
	await page.goto("/");
	await editor(page).fill("# work in progress");
	await moduleName(page).fill("working_module");
	await modelName(page).fill("ฉบับร่าง");
	await wheelVersion(page).fill("1.4");

	await openRevision(page).click();
	const dialog = page.getByRole("dialog", { name: "Open this revision?" });
	await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
	await page.keyboard.press("Escape");
	await expect(dialog).toBeHidden();
	await expect(openRevision(page)).toBeFocused();
	await expect(editor(page)).toHaveValue("# work in progress");

	await openRevision(page).click();
	await dialog.getByRole("button", { name: "Open revision" }).click();
	await expect(editor(page)).toHaveValue(revision.source);
	await page.reload();
	await undo(page).click();
	await expect(editor(page)).toHaveValue("# work in progress");
	await expect(editor(page)).toBeFocused();
	await expect(moduleName(page)).toHaveValue("working_module");
	await expect(modelName(page)).toHaveValue("ฉบับร่าง");
	await expect(wheelVersion(page)).toHaveValue("1.4");
});

test("cross-language History recovery stays with the destination editor", async ({
	page,
}) => {
	const rustRevision = {
		...revision,
		source: "// saved Rust",
		file: "saved.rs",
		language: "rust",
	};
	await setup(page, rustRevision);
	await page.goto("/");
	await page.getByRole("button", { name: /Rust.*Wheel/ }).click();
	await editor(page).fill("// unsaved Rust");
	await libraries(page).selectOption("csv-v1");
	await page.getByRole("button", { name: /Python.*Wheel/ }).click();
	await editor(page).fill("# unsaved Python");

	await openRevision(page).click();
	await page
		.getByRole("dialog")
		.getByRole("button", { name: "Open revision" })
		.click();
	await expect(editor(page)).toHaveValue(rustRevision.source);
	await page.reload();
	await undo(page).click();
	await expect(editor(page)).toHaveValue("// unsaved Rust");
	await expect(libraries(page)).toHaveValue("csv-v1");
	await page.getByRole("button", { name: /Python.*Wheel/ }).click();
	await expect(editor(page)).toHaveValue("# unsaved Python");
	await expect(undo(page)).toHaveCount(0);
});

test("restoring the prior draft preserves new edits in the intervening example", async ({
	page,
}) => {
	await setup(page);
	await page.goto("/");
	await editor(page).fill("# original");
	await page
		.getByRole("combobox", { name: "Load example" })
		.selectOption({ label: "Class example" });
	await editor(page).fill("# newer edits");
	await modelName(page).fill("New work");
	await page
		.getByRole("button", { name: "Restore draft", exact: true })
		.click();
	const dialog = page.getByRole("dialog", {
		name: "Restore the previous draft?",
	});
	await dialog.getByRole("button", { name: "Cancel" }).click();
	await expect(editor(page)).toHaveValue("# newer edits");
	await page
		.getByRole("button", { name: "Restore draft", exact: true })
		.click();
	await dialog.getByRole("button", { name: "Restore previous draft" }).click();
	await expect(editor(page)).toHaveValue("# original");
	await page.reload();
	await undo(page).click();
	await expect(editor(page)).toHaveValue("# newer edits");
	await expect(modelName(page)).toHaveValue("New work");
	await undo(page).click();
	await expect(editor(page)).toHaveValue("# original");
});

test("sign out allows exporting the dirty drafts from both modes or cancelling", async ({
	page,
}) => {
	const account = await setup(page);
	await page.goto("/");
	await editor(page).fill("# unsaved Python");
	await moduleName(page).fill("python_draft");
	await page.getByRole("button", { name: /Rust.*Wheel/ }).click();
	await modelName(page).fill("Rust settings only");
	await libraries(page).selectOption("csv-v1");
	const signOut = page.getByRole("button", { name: "Sign out", exact: true });
	const dialog = page.getByRole("dialog", {
		name: "Sign out and clear drafts?",
	});
	await signOut.click();
	await dialog.getByRole("button", { name: "Cancel" }).click();
	await expect(signOut).toBeFocused();
	expect(account.logoutRequests()).toBe(0);

	await signOut.click();
	const download = page.waitForEvent("download");
	await dialog.getByRole("button", { name: "Download drafts (.json)" }).click();
	const file = await download;
	expect(file.suggestedFilename()).toBe("rustpy2wheel-drafts.json");
	expect(JSON.parse(await readFile(await file.path(), "utf8"))).toMatchObject([
		{
			language: "python",
			name: "python_draft",
			source: "# unsaved Python",
			file: "inspection.py",
		},
		{
			language: "rust",
			modelName: "Rust settings only",
			librarySet: "csv-v1",
			file: "add.rs",
		},
	]);
	expect(account.logoutRequests()).toBe(0);
	await dialog
		.getByRole("button", { name: "Sign out and discard drafts" })
		.click();
	await expect(page.locator(".sample-wheel")).toBeVisible();
	expect(account.logoutRequests()).toBe(1);
	account.signInAs("Member B");
	await page.reload();
	await expect(editor(page)).toHaveValue(/^def count_defects/);
	await page.getByRole("button", { name: /Rust.*Wheel/ }).click();
	await expect(modelName(page)).toHaveValue("");
	await expect(libraries(page)).toHaveValue("core-v1");
	await expect(undo(page)).toHaveCount(0);
});

test("a session scope change clears stored recovery before another account opens it", async ({
	page,
}) => {
	const account = await setup(page);
	await page.goto("/");
	await editor(page).fill("# previous account only");
	await openRevision(page).click();
	await page
		.getByRole("dialog")
		.getByRole("button", { name: "Open revision" })
		.click();
	await expect(undo(page)).toBeVisible();
	account.signInAs("Member B");
	await page.reload();
	await expect(editor(page)).toHaveValue(/^def count_defects/);
	await expect(undo(page)).toHaveCount(0);
	expect(
		await page.evaluate(() => JSON.stringify(sessionStorage)),
	).not.toContain("previous account only");
});

test("when draft writes are blocked, the editor offers to export the recoverable copy", async ({
	page,
}) => {
	await setup(page);
	await page.addInitScript(() => {
		const write = Storage.prototype.setItem;
		Storage.prototype.setItem = function (key, value) {
			if (this === sessionStorage && key === "workspace")
				throw new DOMException("Storage full", "QuotaExceededError");
			write.call(this, key, value);
		};
	});
	await page.goto("/");
	await editor(page).fill("# still recoverable in memory");
	await openRevision(page).click();
	await page
		.getByRole("dialog")
		.getByRole("button", { name: "Open revision" })
		.click();
	await expect(
		page.getByText("This browser cannot keep your drafts after a reload.", {
			exact: false,
		}),
	).toBeVisible();
	const download = page.waitForEvent("download");
	await page.getByRole("button", { name: "Download drafts (.json)" }).click();
	const file = await download;
	expect(JSON.parse(await readFile(await file.path(), "utf8"))).toMatchObject([
		{ source: "# still recoverable in memory", language: "python" },
	]);
	await undo(page).click();
	await expect(editor(page)).toHaveValue("# still recoverable in memory");
});

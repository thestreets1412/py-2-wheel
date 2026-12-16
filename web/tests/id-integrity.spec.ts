import { expect, type Page, test } from "@playwright/test";
import { build } from "vite";

async function checkIds(page: Page) {
	const problems = await page.evaluate(() => {
		const issues: string[] = [];
		const ids = new Set<string>();
		for (const { id } of document.querySelectorAll("[id]")) {
			if (ids.has(id)) issues.push(`Duplicate ID ${id}`);
			ids.add(id);
		}
		const refs = [
			"aria-activedescendant",
			"aria-controls",
			"aria-describedby",
			"aria-details",
			"aria-errormessage",
			"aria-flowto",
			"aria-labelledby",
			"aria-owns",
			"for",
			"form",
			"headers",
			"list",
			"popovertarget",
		];
		for (const element of document.querySelectorAll("*")) {
			for (const attr of refs) {
				const value = element.getAttribute(attr);
				if (value === null) continue;
				for (const id of value.trim().split(/\s+/)) {
					if (!ids.has(id))
						issues.push(`${element.tagName} ${attr} missing ${id}`);
				}
			}
		}
		return issues;
	});
	expect(problems).toEqual([]);
}

test("two mounted draft confirmations reference their own heading and description", async ({
	page,
}) => {
	// Mount both callers' shared component in one React tree without adding an app route.
	const entry = "virtual:dialogs";
	const bundle = await build({
		root: `${test.info().config.rootDir}/..`,
		configFile: false,
		logLevel: "error",
		publicDir: false,
		plugins: [
			{
				name: "dialog-fixture",
				resolveId(id) {
					if (id === entry) return id;
				},
				load(id) {
					if (id === entry)
						return `
							import { createElement } from "react";
							import { createRoot } from "react-dom/client";
							import { DraftConfirmation } from "/src/DraftConfirmation.tsx";
							createRoot(document.body).render(["Open", "Logout"].map(title =>
								createElement(DraftConfirmation, {
									key: title, title, cancelLabel: "Cancel", confirmLabel: "Yes",
									onCancel() {}, onConfirm() {}
								}, title + " details")
							));
						`;
				},
			},
		],
		build: {
			write: false,
			rollupOptions: { input: entry, output: { format: "iife" } },
		},
	});
	if (!("output" in bundle)) throw new Error("Expected one Vite bundle");
	await page.addScriptTag({ content: bundle.output[0].code });
	const dialogs = page.locator("dialog[open]");
	await expect(dialogs).toHaveCount(2);
	await checkIds(page);
	for (const dialog of await dialogs.all()) {
		const heading = await dialog.locator("h2").innerText();
		await expect(dialog).toHaveAccessibleName(heading);
		await expect(dialog).toHaveAccessibleDescription(`${heading} details`);
	}
});

test("guest login and retry keep separate command targets", async ({
	page,
}) => {
	await page.route("**/api/account", (route) =>
		route.fulfill({
			json: { user: null, providers: ["github"], guestDownloadOnly: true },
		}),
	);
	for (const url of ["/", "/?login=failed"]) {
		await page.goto(url);
		await expect(page.locator('a[href="/auth/github"]')).toBeVisible();
		const commands = page.locator(".copy-command");
		await expect(commands.nth(1)).toBeVisible();
		await checkIds(page);
		for (const command of await commands.all()) {
			await expect(command.locator("button[aria-controls]")).toHaveAttribute(
				"aria-controls",
				(await command.locator("pre").getAttribute("id")) ?? "",
			);
		}
	}
});

for (const mode of ["python", "rust"]) {
	test(`${mode} guide chapter links resolve`, async ({ page }) => {
		await page.goto(`/?page=guide&mode=${mode}`);
		await expect(page.locator("#guide-chapters a").first()).toBeAttached();
		await checkIds(page);
		for (const anchor of await page
			.locator('#guide-chapters a[href^="#"]')
			.all()) {
			const hash = await anchor.getAttribute("href");
			if (!hash) throw new Error("Missing chapter link");
			await expect(page.locator(hash)).toHaveCount(1);
		}
	});
	test(
		mode +
			" history revisions and both confirmation flows have intact ID references",
		async ({ page }) => {
			await page.route("**/api/account", (route) =>
				route.fulfill({
					json: { user: "Member", providers: ["github"], draftScope: "member" },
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
					json: { version: "draft-1", required: true, acceptedAt: null },
				}),
			);
			await page.route("**/api/history?*", (route) =>
				route.fulfill({
					json: ["1", "2"].map((suffix) => ({
						id: "a".repeat(31) + suffix,
						name: "sample",
						language: mode,
						modelName: suffix === "1" ? "Example" : undefined,
					})),
				}),
			);
			await page.goto("/");
			if (mode === "rust")
				await page.getByRole("button", { name: /Rust.*Wheel/ }).click();
			await expect(page.locator("#private-history li")).toHaveCount(2);
			await expect(page.locator("#example-restriction")).toBeAttached();
			await checkIds(page);
			await page
				.locator("#source-code")
				.fill(mode === "rust" ? "// edited" : "# edited");
			await page.locator("#build-example").selectOption("1");
			await page.locator("#build-model-name").fill("New edits");
			await page
				.getByRole("button", { name: "Restore draft", exact: true })
				.click();
			const dialog = page.getByRole("dialog");
			await expect(dialog).toHaveAccessibleName("Restore the previous draft?");
			await checkIds(page);
			await dialog.getByRole("button", { name: "Cancel" }).click();
			await expect(dialog).toHaveCount(0);
			await page.getByRole("button", { name: "Sign out", exact: true }).click();
			await expect(dialog).toHaveAccessibleName("Sign out and clear drafts?");
			await checkIds(page);
		},
	);
}

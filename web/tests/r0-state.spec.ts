import { expect, test, type Page, type Request } from "@playwright/test";

const revision = {
	id: "saved-id",
	name: "saved_module",
	source: "# saved revision",
	file: "saved.py",
};
const save = (page: Page) =>
	page.getByRole("button", { name: "Save new revision" });
const build = (page: Page) =>
	page.getByRole("button", { name: "Build wheel →" });
const open = (page: Page) =>
	page.getByRole("button", { name: "Open in editor" });
const editor = (page: Page) => page.locator("#source-code");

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
	await page.route("**/api/terms/acceptance", (route) =>
		route.fulfill({
			json: { version: "draft-1", required: false, acceptedAt: null },
		}),
	);
	await page.route("**/api/history?*", (route) =>
		route.fulfill({ json: [revision] }),
	);
	await page.route("**/api/history/saved-id", (route) =>
		route.fulfill({ json: revision }),
	);
});

test("a late Save error leaves the corrected module and editor focus alone", async ({
	page,
}) => {
	const release = Promise.withResolvers<void>();
	const posts: string[] = [];
	await page.route("**/api/history", async (route) => {
		posts.push(route.request().postDataJSON().module);
		await release.promise;
		await route.fulfill({ status: 400, json: { error: "Bad Request" } });
	});
	await page.goto("/#workspace");
	const name = page.locator("#build-module-name");
	await name.fill("class");
	await save(page).click();
	await expect(save(page)).toBeDisabled();
	await name.fill("corrected");
	await editor(page).fill("# newer source");
	release.resolve();
	await expect(save(page)).toBeEnabled();
	await expect(name).toHaveValue("corrected");
	await expect(name).not.toHaveAttribute("aria-invalid");
	await expect(editor(page)).toBeFocused();
	await open(page).click();
	await expect(
		page.getByRole("dialog", { name: "Open this revision?" }),
	).toBeVisible();
	expect(posts).toEqual(["class"]);
});

test("a late successful Save leaves a newer unsaved edit protected", async ({
	page,
}) => {
	const release = Promise.withResolvers<void>();
	const posts: string[] = [];
	await page.route("**/api/history", async (route) => {
		posts.push(route.request().postDataJSON().source);
		await release.promise;
		await route.fulfill({ json: { id: "older" } });
	});
	await page.goto("/#workspace");
	await editor(page).fill("# older");
	await save(page).click();
	await expect(save(page)).toBeDisabled();
	await editor(page).fill("# unsaved");
	release.resolve();
	await open(page).click();
	await expect(
		page.getByRole("dialog", { name: "Open this revision?" }),
	).toBeVisible();
	await expect(editor(page)).toHaveValue("# unsaved");
	expect(posts).toEqual(["# older"]);
});

test("a lost Build response retries only on request and ignores the old poll after switching modes", async ({
	page,
}) => {
	const pending = Promise.withResolvers<Request>();
	const release = Promise.withResolvers<void>();
	const posts: { id: string; source: string }[] = [];
	await page.route("**/api/jobs", (route) => {
		posts.push(route.request().postDataJSON());
		return route.abort();
	});
	let polls = 0;
	await page.route("**/api/jobs/*", async (route) => {
		const id = route.request().url().split("/").at(-1);
		if (++polls === 1) return route.fulfill({ status: 404 });
		if (polls === 2) {
			pending.resolve(route.request());
			await release.promise;
			return route.fulfill({
				json: { id, status: "failed", error: "Stale result" },
			});
		}
		return route.fulfill({
			json: { id, status: "failed", error: "Current result" },
		});
	});
	await page.goto("/#workspace");
	await editor(page).fill("# submitted");
	await build(page).click();
	await expect(page.getByRole("alert")).toContainText("No build was found");
	await open(page).click();
	await page.getByRole("button", { name: "Cancel" }).click();
	expect(posts).toHaveLength(1);
	await build(page).click();
	const staleRequest = await pending.promise;
	const finished = page.waitForEvent(
		"requestfinished",
		(request) => request === staleRequest,
	);
	await page.getByRole("button", { name: /Rust.*Wheel/ }).click();
	await editor(page).fill("// Rust draft");
	await page.getByRole("button", { name: /Python.*Wheel/ }).click();
	await expect(page.locator("#build-result")).toContainText("Current result");
	release.resolve();
	await finished;
	await expect(page.locator("#build-result")).toContainText("Current result");
	await expect(editor(page)).toHaveValue("# submitted");
	await open(page).click();
	await expect(editor(page)).toHaveValue(revision.source);
	await page.getByRole("button", { name: /Rust.*Wheel/ }).click();
	await expect(editor(page)).toHaveValue("// Rust draft");
	expect(posts[0].source).toBe("# submitted");
	expect(posts).toEqual([posts[0], posts[0]]);
});

test("an older Save response must not mark a newer saved Build draft as unsaved", async ({
	page,
}) => {
	const release = Promise.withResolvers<void>();
	const checkpoint = () =>
		page.evaluate(
			() => JSON.parse(sessionStorage.getItem("workspace")!).checkpoint?.source,
		);
	const posts: string[] = [];
	await page.route("**/api/history", async (route) => {
		posts.push(route.request().postDataJSON().source);
		await release.promise;
		await route.fulfill({ json: { id: "older" } });
	});
	await page.route("**/api/jobs", (route) => {
		const { id, source } = route.request().postDataJSON();
		posts.push(source);
		return route.fulfill({ status: 202, json: { id, status: "queued" } });
	});
	await page.route("**/api/jobs/*", (route) =>
		route.fulfill({
			json: {
				id: route.request().url().split("/").at(-1),
				status: "failed",
				error: "Compilation failed",
			},
		}),
	);
	await page.goto("/#workspace");
	await editor(page).fill("# older");
	await save(page).click();
	await expect(save(page)).toBeDisabled();
	await editor(page).fill("# newer");
	await build(page).click();
	await expect(page.locator("#build-result")).toContainText(
		"Compilation failed",
	);
	await expect.poll(checkpoint).toBe("# newer");
	const refresh = page.waitForResponse("**/api/history?*");
	release.resolve();
	await refresh;
	await expect(save(page)).toBeEnabled();
	await expect(editor(page)).toHaveValue("# newer");
	expect(posts).toEqual(["# older", "# newer"]);
	expect(await checkpoint()).toBe("# newer");
	await open(page).click();
	await expect(editor(page)).toHaveValue(revision.source);
	await expect(page.getByRole("dialog")).toHaveCount(0);
});

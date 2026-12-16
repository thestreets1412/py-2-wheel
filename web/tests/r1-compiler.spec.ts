import { expect, test } from "@playwright/test";

test("custom Rust keeps the draft through compiler details, Edit source and a fresh build", async ({
	page,
}) => {
	await page.route("**/api/account", (route) =>
		route.fulfill({
			json: { user: "Member", providers: ["github"], draftScope: "member-a" },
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
	const diagnostic =
		"error[E0308]: mismatched types\n  expected `i64`, found `&str`\n  help: remove the quotes";
	const filename = "answer_native-0.1.0-cp310-abi3-win_amd64.whl";
	const posts: { id: string; source: string; language: string }[] = [];
	const jobs = new Map<string, object>();
	await page.route("**/api/jobs", (route) => {
		const request = route.request().postDataJSON();
		posts.push(request);
		const { id, module } = request;
		jobs.set(
			id,
			posts.length === 1
				? { id, module, status: "failed", error: diagnostic }
				: { id, module, status: "ready", filename },
		);
		return route.fulfill({ status: 202, json: { id, status: "queued" } });
	});
	await page.route("**/api/jobs/*", (route) =>
		route.fulfill({
			json: jobs.get(
				new URL(route.request().url()).pathname.split("/").at(-1)!,
			),
		}),
	);

	await page.goto("/#workspace");
	await page.getByRole("button", { name: /Rust.*Wheel/ }).click();
	const source = '#[pyfunction]\nfn answer() -> i64 { "42" }';
	const editor = page.locator("textarea");
	await editor.fill(source);
	await page.locator("#build-module-name").fill("answer_native");
	const build = page.getByRole("button", { name: "Build wheel →" });
	await build.click();
	const result = page.locator("#build-result");
	await expect(
		result.getByText("error[E0308]: mismatched types", { exact: true }),
	).toBeVisible();
	const details = result.locator("details");
	await expect(details).not.toHaveAttribute("open");
	await expect(details.locator("pre")).toBeHidden();
	await details.getByText("Compiler details").click();
	await expect(details.locator("pre")).toBeVisible();
	await expect(details.locator("pre")).toHaveJSProperty(
		"textContent",
		diagnostic,
	);
	await result.getByRole("button", { name: "Edit source" }).click();
	await expect(editor).toBeFocused();
	await expect(editor).toHaveValue(source);

	const fixed = source.replace('"42"', "42");
	await editor.fill(fixed);
	await build.click();
	await expect(page.getByRole("link", { name: filename })).toBeVisible();
	expect(posts).toMatchObject(
		[source, fixed].map((source) => ({
			id: expect.stringMatching(/.+/),
			language: "rust",
			module: "answer_native",
			source,
		})),
	);
	expect(posts[1].id).not.toBe(posts[0].id);
});

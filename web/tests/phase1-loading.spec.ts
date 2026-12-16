import { expect, test } from "@playwright/test";

test("the workspace preserves saved preferences through a five-second account lookup", async ({
	page,
}) => {
	const releaseAccount = Promise.withResolvers<void>();
	await page.addInitScript(() => {
		localStorage.setItem("py2wheel-language", "th");
		localStorage.setItem("rustpy2wheel-theme", "light");
	});
	await page.route("**/api/account", async (route) => {
		await Promise.all([
			releaseAccount.promise,
			new Promise((resolve) => setTimeout(resolve, 5000)),
		]);
		await route.fulfill({ json: { user: null, providers: [] } });
	});
	await page.route("**/api/target", (route) =>
		route.fulfill({
			json: { target: "win_amd64", languages: ["python", "rust"] },
		}),
	);
	await page.route("**/api/terms/acceptance", (route) =>
		route.fulfill({
			json: { version: "draft-1", required: false, acceptedAt: null },
		}),
	);
	await page.goto("/");
	const loading = page
		.getByRole("status")
		.filter({ hasText: "กำลังตรวจสอบบัญชี" });
	const workspace = page.locator("main > [aria-busy]");
	const accountResponse = page.waitForResponse(
		(response) =>
			response.request().method() === "GET" &&
			new URL(response.url()).pathname === "/api/account",
	);
	try {
		await expect(page.getByRole("combobox", { name: "ภาษา" })).toHaveValue(
			"th",
		);
		await expect(page.locator("html")).toHaveAttribute("lang", "th");
		await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
		await expect(loading).toBeVisible();
		await expect(workspace).toHaveAttribute("aria-busy", "true");
		await expect(page.locator("textarea")).toHaveCount(0);
		await page.getByRole("link", { name: "เลือกตัวอย่าง" }).click();
		await expect(loading).toBeFocused();
		await expect(page).toHaveURL(/#build-example$/);
	} finally {
		releaseAccount.resolve();
	}
	const response = await accountResponse;
	expect(response.status()).toBe(200);
	expect(await response.finished()).toBeNull();
	await expect(workspace).toHaveAttribute("aria-busy", "false");
	await expect(loading).toHaveCount(0);
	await expect(page.locator("#build-example")).toBeFocused();
	await expect(page.locator("html")).toHaveAttribute("lang", "th");
	await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
});

test("a legacy guide link preserves the workspace mode after a slow account lookup", async ({
	page,
}) => {
	const releaseAccount = Promise.withResolvers<void>();
	await page.addInitScript(() => {
		sessionStorage.setItem("py2wheel-draft-scope", "member-session");
		sessionStorage.setItem("rustpy2wheel-mode", "rust");
	});
	await page.route("**/api/account", async (route) => {
		await releaseAccount.promise;
		await route.fulfill({
			json: { user: "Member", providers: [], sessionScope: "member-session" },
		});
	});
	await page.goto("/#guide-install");
	try {
		await expect(
			page.getByRole("status").filter({ hasText: "Checking your account" }),
		).toBeVisible();
		await expect(page).toHaveURL(/\/#guide-install$/);
	} finally {
		releaseAccount.resolve();
	}
	await expect(page).toHaveURL(/\?page=guide&mode=rust#guide-install$/);
	await expect(
		page.getByRole("button", { name: /Rust.*Wheel/ }),
	).toHaveAttribute("aria-pressed", "true");
});

test("history distinguishes loading, empty results, refresh and failure", async ({
	page,
}) => {
	const firstLoad = Promise.withResolvers<void>();
	const refresh = Promise.withResolvers<void>();
	const retry = Promise.withResolvers<void>();
	await page.route("**/api/account", (route) =>
		route.fulfill({ json: { user: "Member", providers: [] } }),
	);
	await page.route("**/api/target", (route) =>
		route.fulfill({
			json: { target: "win_amd64", languages: ["python", "rust"] },
		}),
	);
	await page.route("**/api/terms/acceptance", (route) =>
		route.fulfill({
			json: { version: "draft-1", required: false, acceptedAt: null },
		}),
	);
	let loads = 0;
	await page.route("**/api/history", async (route) => {
		if (route.request().method() === "POST") return route.fulfill({ json: {} });
		switch (++loads) {
			case 1:
				await firstLoad.promise;
				return route.fulfill({ json: [] });
			case 2:
				await refresh.promise;
				return route.fulfill({ status: 503 });
			case 3:
				await retry.promise;
				return route.fulfill({
					json: [{ id: "revision", name: "saved_module" }],
				});
		}
		throw new Error("Unexpected history request");
	});
	await page.goto("/#workspace");
	const history = page.getByRole("region", { name: "Private history" });
	const status = history.getByRole("status");
	const list = history.getByRole("list");
	const empty = history.getByText("No saved revisions yet.");
	try {
		await expect(status).toHaveText("Loading history…");
		await expect(list).toHaveAttribute("aria-busy", "true");
		await expect(empty).toHaveCount(0);
		firstLoad.resolve();
		await expect(status).toHaveText("No saved revisions yet.");
		await expect(list).toHaveAttribute("aria-busy", "false");

		await page.locator("textarea").fill("# keep editing");
		await history.getByRole("button", { name: "Save new revision" }).click();
		await expect(status).toHaveText("Refreshing history…");
		await expect(list).toHaveAttribute("aria-busy", "true");
		await expect(empty).toHaveCount(0);
		refresh.resolve();
		await expect(history.getByRole("alert")).toHaveText(
			"Could not load your history.",
		);
		await expect(list).toHaveAttribute("aria-busy", "false");
		await expect(empty).toHaveCount(0);

		await history.getByRole("button", { name: "Retry history" }).click();
		await expect(status).toHaveText("Loading history…");
		await expect(list).toHaveAttribute("aria-busy", "true");
		await expect(history.getByRole("alert")).toHaveCount(0);
		retry.resolve();
		await expect(
			history.getByRole("heading", { name: "saved_module" }),
		).toBeVisible();
		await expect(list).toHaveAttribute("aria-busy", "false");
		await expect(page.locator("textarea")).toHaveValue("# keep editing");
	} finally {
		firstLoad.resolve();
		refresh.resolve();
		retry.resolve();
	}
});

import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

const publishedTermsVersion = readFileSync(
	new URL("../terms-version.txt", import.meta.url),
	"utf8",
).trim();
const activeTermsVersion = "v1";
const nextActiveTermsVersion = "v2";

test.beforeEach(async ({ page }) => {
	await page.route("**/api/account", (route) =>
		route.fulfill({ json: { user: null, providers: [] } }),
	);
	await page.route("**/api/target", (route) =>
		route.fulfill({
			json: { target: "win-amd64", languages: ["python", "rust"] },
		}),
	);
	let acceptedAt: number | null = null;
	await page.route("**/api/terms/acceptance", (route) => {
		if (route.request().method() === "POST") {
			expect(route.request().postDataJSON()).toEqual({
				version: activeTermsVersion,
			});
			acceptedAt ??= 1796553600;
		}
		return route.fulfill({ json: { version: activeTermsVersion, acceptedAt } });
	});
});

test("homepage metadata and introduction are available without JavaScript", async ({
	browser,
	baseURL,
}) => {
	const context = await browser.newContext({
		baseURL,
		javaScriptEnabled: false,
	});
	try {
		const page = await context.newPage();
		await page.goto("/");
		await expect(page).toHaveTitle(
			"Build Python Wheels for Windows x64 | rustpy2wheel",
		);
		await expect(page.locator('meta[name="description"]')).toHaveAttribute(
			"content",
			/typed Python or Rust/,
		);
		await expect(page.getByRole("heading", { level: 1 })).toHaveText(
			"Python wheels for Windows x64",
		);
		await expect(
			page.getByRole("link", { name: "Choose an example" }),
		).toHaveAttribute("href", "#build-example");
		await page.getByRole("link", { name: "Terms of Use", exact: true }).click();
		await expect(page.getByRole("heading", { level: 1 })).toHaveText(
			"Terms of Use",
		);
		await page.getByRole("link", { name: "ภาษาไทย" }).click();
		await expect(page.getByRole("heading", { level: 1 })).toHaveText(
			"ข้อกำหนดการใช้งาน",
		);
	} finally {
		await context.close();
	}
});

test("the typed Python tutorial is linked and readable without JavaScript", async ({
	browser,
	baseURL,
}) => {
	const context = await browser.newContext({
		baseURL,
		javaScriptEnabled: false,
	});
	try {
		const page = await context.newPage();
		await page.goto("/");
		await page
			.getByRole("link", { name: "Follow the typed Python tutorial" })
			.click();
		await expect(page).toHaveURL(/\/guides\/typed-python-to-windows-wheel\/$/);
		await expect(page.getByRole("heading", { level: 1 })).toHaveText(
			"Compile typed Python to a Windows wheel",
		);
		await expect(page.locator("pre").first()).toContainText(
			"def count_defects(",
		);
		await expect(page.locator("pre").last()).toContainText(
			"pip install --no-index",
		);
		const footer = page.getByRole("contentinfo");
		await expect(footer.locator('a[href^="/terms/"]')).toHaveCount(1);
		await footer
			.getByRole("link", { name: "Terms of Use", exact: true })
			.click();
		await expect(page.getByRole("heading", { level: 1 })).toHaveText(
			"Terms of Use",
		);
		await page.getByRole("link", { name: "ภาษาไทย" }).click();
		await expect(page.getByRole("heading", { level: 1 })).toHaveText(
			"ข้อกำหนดการใช้งาน",
		);
		await page.goBack();
		await page.goBack();
		await page.getByRole("link", { name: "Open the wheel builder" }).click();
		await expect(page).toHaveURL(/\/#workspace$/);
	} finally {
		await context.close();
	}
});

for (const viewport of [
	{ width: 1280, height: 800 },
	{ width: 390, height: 740 },
]) {
	test(`homepage links to the example picker at ${viewport.width}px`, async ({
		page,
	}) => {
		await page.setViewportSize(viewport);
		await page.goto("/");
		await expect(
			page.getByRole("combobox", { name: "Load example" }),
		).toBeVisible();
		const action = page.getByRole("link", { name: "Choose an example" });
		await expect(action).toBeInViewport();
		await action.click();
		const examples = page.getByRole("combobox", { name: "Load example" });
		await expect(page).toHaveURL(/\/#build-example$/);
		await expect(examples).toBeFocused();
		await expect(examples).toBeInViewport();
		await expect(
			examples.locator("option:not(:disabled)").first(),
		).toBeAttached();
	});

	test(`a public guest downloads a sample at ${viewport.width}px without submitting a build`, async ({
		page,
	}) => {
		const th = viewport.width < 500;
		const submitted: string[] = [];
		page.on("request", (request) => {
			if (
				request.method() === "POST" &&
				new URL(request.url()).pathname === "/api/jobs"
			)
				submitted.push(request.url());
		});
		await page.setViewportSize(viewport);
		await page.route("**/api/account", (route) =>
			route.fulfill({
				json: { user: null, providers: ["github"], guestDownloadOnly: true },
			}),
		);
		await page.goto("/");
		if (th) await page.locator(".language").selectOption("th");
		await page
			.getByRole("link", {
				name: th ? "ดูตัวอย่างดาวน์โหลด" : "Get a sample wheel",
			})
			.click();
		const link = page.getByRole("link", {
			name: th ? "ดาวน์โหลด wheel ตัวอย่าง" : "Download sample wheel",
		});
		await expect(link).toBeFocused();
		await expect(link).toBeInViewport();
		await expect(page.locator("button[form=build-settings]")).toHaveCount(0);
		for (let attempt = 0; attempt < 2; attempt++) {
			const [download] = await Promise.all([
				page.waitForEvent("download"),
				link.click(),
			]);
			expect(download.suggestedFilename()).toBe(
				"csv_preflight-0.1.1-cp310-abi3-win_amd64.whl",
			);
			expect(await download.failure()).toBeNull();
		}
		const files = [
			["inventory_sample.csv", th ? "ไฟล์สต๊อกทดลอง" : "Sample inventory CSV"],
			[
				"check_csv.py",
				th ? "สคริปต์ Python สำหรับตรวจ CSV" : "Python CSV checker script",
			],
			[
				"csv_preflight.rs",
				th ? "ซอร์ส Rust ของ wheel" : "Rust source for the wheel",
			],
		];
		for (const [filename, name] of files) {
			const [download] = await Promise.all([
				page.waitForEvent("download"),
				page.getByRole("link", { name }).click(),
			]);
			expect(download.suggestedFilename()).toBe(filename);
			expect(readFileSync(await download.path())).toEqual(
				readFileSync(
					new URL("../../examples/rust2wheel/" + filename, import.meta.url),
				),
			);
		}
		await page
			.getByText(
				th
					? "อีกตัวอย่าง · รวมยอดตามหมวดจาก CSV"
					: "Another sample · Total amounts by category from a CSV",
			)
			.click();
		await expect(
			page.getByRole("link", {
				name: th
					? "ดาวน์โหลด wheel รวมยอด"
					: "Download the category totals wheel",
			}),
		).toHaveAttribute("href", /csv_category_totals-0\.1\.0.*\.whl$/);
		await expect(
			page.locator(".sample-wheel details .copy-command pre"),
		).toContainText("python -m venv .csv-demo");
		expect(
			await page.evaluate(
				() =>
					document.documentElement.scrollWidth <=
					document.documentElement.clientWidth,
			),
		).toBe(true);

		const community = page.getByRole("region", {
			name: th
				? "อยากให้ตัวตรวจ CSV จับอะไรเพิ่ม?"
				: "What else should the CSV checker catch?",
		});
		const rule = community.getByRole("link", {
			name: th ? "เสนอกฎใหม่บน GitHub" : "Suggest a rule on GitHub",
		});
		const beta = community.getByRole("link", {
			name: th ? "ขอเข้าเบตาบน GitHub" : "Request beta access on GitHub",
		});
		for (const [action, prefix, prompt] of [
			[
				rule,
				"[CSV rule]",
				th ? "อยากตรวจคอลัมน์ไหน" : "Which columns should be checked",
			],
			[
				beta,
				"[Beta request]",
				th
					? "อยาก Build wheel เพื่อใช้กับงานอะไร"
					: "What task would you build a wheel for",
			],
		] as const) {
			const url = new URL((await action.getAttribute("href"))!);
			expect(url.origin + url.pathname).toBe(
				"https://github.com/thestreets1412/py-2-wheel/issues/new",
			);
			expect(url.searchParams.get("title")).toContain(prefix);
			expect(url.searchParams.get("body")).toContain("CSV Preflight");
			expect(url.searchParams.get("body")).toContain(prompt);
			await expect(action).toHaveAccessibleDescription(
				th ? /สาธารณะ.*ต้องรออนุมัติ/ : /public.*requires beta approval/,
			);
		}
		const destination = (await (th ? beta : rule).getAttribute("href"))!;
		await page.route(
			(url) => url.href === destination,
			(route) =>
				route.fulfill({ contentType: "text/html", body: "GitHub issue draft" }),
		);
		const [opened] = await Promise.all([
			page.waitForRequest(destination),
			(th ? beta : rule).click(),
		]);
		expect(opened.method()).toBe("GET");
		expect(opened.postData()).toBeNull();
		expect(submitted).toEqual([]);
	});

	test(`public samples remain usable after an account or sign-in failure at ${viewport.width}px`, async ({
		page,
	}) => {
		const th = viewport.width < 500;
		await page.setViewportSize(viewport);
		await page.addInitScript(
			(lang) => localStorage.setItem("py2wheel-language", lang),
			th ? "th" : "en",
		);
		await page.route("**/api/account", (route) =>
			route.fulfill({
				json: { user: null, providers: ["github"], guestDownloadOnly: true },
			}),
		);
		await page.goto("/?login=failed");
		await expect(page.getByRole("alert")).toContainText(
			th ? "เข้าสู่ระบบ" : "sign in",
			{ ignoreCase: true },
		);
		await expect(page.locator('a[href="/auth/github"]')).toBeVisible();
		await page.route("**/api/account", (route) =>
			route.fulfill({ status: 503 }),
		);
		await page.goto("/");
		await expect(page.getByRole("alert")).toBeVisible();
		await expect(page.locator('a[download$=".whl"]').first()).toBeVisible();
		await expect(page.locator("button[form=build-settings]")).toHaveCount(0);
		await expect(
			page.getByRole("button", { name: th ? "ลองใหม่" : "Retry" }),
		).toBeVisible();
		await page.route("**/api/account", (route) =>
			route.fulfill({
				json: {
					user: "Member",
					providers: ["github"],
					guestDownloadOnly: true,
				},
			}),
		);
		await page.getByRole("button", { name: th ? "ลองใหม่" : "Retry" }).click();
		await expect(page.locator("button[form=build-settings]")).toBeVisible();
	});

	test(`a hosted member sees Rust build scope and can preserve edits at ${viewport.width}px`, async ({
		page,
	}) => {
		const th = viewport.width < 500;
		await page.setViewportSize(viewport);
		await page.route("**/api/account", (route) =>
			route.fulfill({
				json: {
					user: "Member",
					providers: ["github"],
					guestDownloadOnly: true,
				},
			}),
		);
		await page.route("**/api/target", (route) =>
			route.fulfill({
				json: {
					target: "CPython 3.10+ (GIL) · win_amd64 · abi3",
					languages: ["python", "rust"],
					guestBuildAvailable: false,
					trialExamplesOnly: true,
				},
			}),
		);
		await page.goto("/");
		if (th) await page.locator(".language").selectOption("th");
		await page.getByRole("button", { name: /Rust.*Wheel/ }).click();
		const picker = page.locator("#build-example");
		const build = page.locator("button[form=build-settings]");
		const editor = page.locator("textarea");
		await picker.selectOption("4");
		await expect(picker).toHaveValue("4");
		await expect(page.locator(".build-action")).toContainText(/Rust.*CSV/);
		await expect(page.locator(".build-action")).toContainText("Windows x64");
		await expect(build).toHaveAccessibleDescription(
			th ? /เฉพาะซอร์สตัวอย่าง/ : /built-in examples only/,
		);
		await expect(build).toBeEnabled();
		const sample = await editor.inputValue();
		const custom = sample + "\n// My edits";
		await editor.fill(custom);
		await expect(picker).toHaveValue("");
		await expect(page.locator("#example-restriction")).toContainText(
			th ? "ร่างนี้ยัง Build" : "This draft cannot build",
		);
		await expect(build).toBeDisabled();
		await picker.selectOption("4");
		await expect(editor).toHaveValue(sample);
		await expect(build).toBeEnabled();
		await page
			.getByRole("button", { name: th ? "คืนร่างเดิม" : "Restore draft" })
			.click();
		await expect(editor).toHaveValue(custom);
		await expect(build).toBeDisabled();
	});
}

for (const { width, height, mode } of [
	{ width: 1280, height: 800, mode: "Python" },
	{ width: 1280, height: 800, mode: "Rust" },
	{ width: 360, height: 740, mode: "Python" },
	{ width: 360, height: 740, mode: "Rust" },
] as const) {
	test(`reviews the ${mode} editor and settings before Build at ${width}px`, async ({
		page,
	}) => {
		const th = width === 360;
		await page.setViewportSize({ width, height });
		await page.route("**/api/terms/acceptance", (route) =>
			route.fulfill({
				json: { version: "draft-1", acceptedAt: null, required: false },
			}),
		);
		const submissions: unknown[] = [];
		await page.route("**/api/jobs/*", (route) =>
			route.fulfill({
				json: {
					id: route.request().url().split("/").at(-1),
					module: "reviewed_module",
					status: "queued",
				},
			}),
		);
		await page.route("**/api/jobs", (route) => {
			const data = route.request().postDataJSON();
			submissions.push(data);
			return route.fulfill({
				status: 202,
				json: { id: data.id, module: data.module, status: "queued" },
			});
		});
		await page.goto("/#workspace");
		if (th) await page.locator("select.language").selectOption("th");
		await page
			.getByRole("button", { name: new RegExp(`${mode}.*Wheel`) })
			.click();
		const editor = page.locator("textarea");
		const moduleName = page.getByRole("textbox", {
			name: th ? "ชื่อโมดูลสำหรับ import" : "Module name for import",
			exact: true,
		});
		const modelName = page.getByRole("textbox", {
			name: th
				? "ชื่อที่แสดงในประวัติ (ไม่บังคับ)"
				: "Display name in history (optional)",
			exact: true,
		});
		const version = page.getByRole("textbox", {
			name: th ? "เวอร์ชัน wheel" : "Wheel version",
		});
		const build = page.locator("button[form=build-settings]");
		const terms = page.locator(".build-terms a");
		const history = page.locator("#guest-build-note a");
		await expect(build).toBeEnabled();
		await page
			.getByRole("link", {
				name: th ? "ตรวจโค้ดและตั้งค่า" : "Review code and settings",
			})
			.click();
		await expect(page).toHaveURL(/#source-code$/);
		await expect(editor).toBeFocused();
		await expect(editor).toBeInViewport();
		expect(submissions).toHaveLength(0);

		await page.keyboard.press("Escape");
		await page.keyboard.press("Shift+Tab");
		await expect(page.locator(".toolbar button")).toBeFocused();
		await page.keyboard.press("Tab");
		await expect(editor).toBeFocused();

		await page.keyboard.press("Escape");
		for (const field of [
			page.getByRole("separator"),
			moduleName,
			modelName,
			version,
			terms,
			history,
			build,
		]) {
			await page.keyboard.press("Tab");
			await expect(field).toBeFocused();
		}
		await expect(build).toHaveAccessibleDescription(
			th ? /ทดลอง Build ได้ 1 ครั้ง/ : /One trial build/,
		);
		await expect(page.locator("#guest-build-note")).toBeInViewport();
		await moduleName.fill("");
		await build.click();
		await expect(moduleName).toBeFocused();
		expect(submissions).toHaveLength(0);

		await moduleName.fill("reviewed_module");
		await expect(modelName).toHaveAccessibleDescription(
			th ? "เว้นว่างเพื่อใช้ชื่อโมดูล" : "Leave blank to use the module name.",
		);
		await expect(modelName).toHaveValue("");
		await expect(modelName).toHaveAttribute("placeholder", "reviewed_module");
		if (mode === "Rust") await moduleName.press("Enter");
		else await build.click();
		await expect(page.locator("#build-result progress")).toBeVisible();
		expect(submissions).toEqual([
			expect.objectContaining({
				module: "reviewed_module",
				modelName: "",
				language: mode.toLowerCase(),
			}),
		]);
	});
}

test("the homepage example link focuses the picker after a slow account lookup", async ({
	page,
}) => {
	const lookup = Promise.withResolvers<void>();
	await page.route("**/api/account", async (route) => {
		await lookup.promise;
		await route.fulfill({ json: { user: null, providers: [] } });
	});
	await page.setViewportSize({ width: 390, height: 780 });
	await page.goto("/");
	try {
		await page.getByRole("link", { name: "Choose an example" }).click();
		await expect(page).toHaveURL(/#build-example$/);
		await expect(
			page.getByRole("combobox", { name: "Load example" }),
		).toHaveCount(0);
	} finally {
		lookup.resolve();
	}
	const picker = page.getByRole("combobox", { name: "Load example" });
	await expect(picker).toBeFocused();
	await expect(picker).toBeInViewport();
});

test("GitHub is the only sign-in option and remains usable on a narrow screen", async ({
	page,
}) => {
	await page.setViewportSize({ width: 360, height: 740 });
	await page.route("**/api/account", (route) =>
		route.fulfill({
			json: {
				user: null,
				providers: ["google", "github"],
				draftScope: "guest",
			},
		}),
	);
	await page.goto("/#private-history");
	const history = page.getByRole("region", { name: "Private history" });
	const signIn = history.getByRole("link", { name: "Sign in with GitHub" });
	await expect(signIn).toHaveAttribute("href", "/auth/github");
	await expect(signIn).toBeInViewport();
	await expect(history.getByText(/google/i)).toHaveCount(0);
	await signIn.focus();
	await expect(signIn).toBeFocused();
	await expect(signIn).toHaveCSS("outline-style", "solid");
	expect((await signIn.boundingBox())!.height).toBeGreaterThanOrEqual(44);
	await page.getByRole("switch").click();
	await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
	await expect(signIn).toBeVisible();
});

test("history points guests to the editor when GitHub sign-in is unavailable", async ({
	page,
}) => {
	await page.setViewportSize({ width: 360, height: 740 });
	let providers: string[] = [];
	await page.route("**/api/account", (route) =>
		route.fulfill({ json: { user: null, providers } }),
	);
	await page.goto("/?login=failed#private-history");
	const history = page.locator("#private-history");
	const draft = "# keep my local source";
	await page.locator("#source-code").fill(draft);
	await expect(
		history.getByText("Account history is unavailable on this machine."),
	).toBeVisible();
	await expect(history).toContainText(
		"copy your source into a local file before closing this tab.",
	);
	await expect(history.getByRole("alert")).toHaveCount(0);
	await expect(
		history.getByRole("button", { name: "Sign in with GitHub" }),
	).toHaveCount(0);
	await expect(
		history.getByRole("link", { name: "Sign in with GitHub" }),
	).toHaveCount(0);
	await history.getByRole("link", { name: "Open the editor" }).press("Enter");
	await expect(page).toHaveURL(/#source-code$/);
	await expect(page.locator("#source-code")).toBeFocused();
	await expect(page.locator("#source-code")).toHaveValue(draft);

	providers = ["google"];
	await page.reload();
	await page.getByRole("combobox", { name: "Language" }).selectOption("th");
	await expect(history.getByText("ประวัติบัญชียังใช้ไม่ได้บนเครื่องนี้")).toBeVisible();
	await expect(history).toContainText("คัดลอกโค้ดไปบันทึกเป็นไฟล์ในเครื่องก่อนปิดแท็บ");
	await expect(history.getByRole("button")).toHaveCount(0);
	await expect(
		history.getByRole("link", { name: "เปิดตัวแก้ไขโค้ด" }),
	).toHaveAttribute("href", "#source-code");
});

for (const viewport of [
	{ width: 1280, height: 800 },
	{ width: 360, height: 640 },
]) {
	test(`footer, navbar and language on both pages at ${viewport.width}px`, async ({
		page,
	}) => {
		await page.setViewportSize(viewport);
		await page.goto("/");
		const language = page.locator("select.language");
		await expect(language).toHaveValue("en");
		await language.selectOption("th");
		await page.getByRole("switch").click();
		for (const url of ["/#workspace", "/?page=guide&mode=rust"]) {
			await page.goto(url);
			await expect(page.locator("html")).toHaveAttribute("lang", "th");
			await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
			const footer = page.getByRole("contentinfo");
			await expect(footer).toHaveAttribute("lang", "en");
			await expect(footer.getByRole("heading")).toHaveText("Built by Minotaur");
			await expect(footer).toContainText(
				"computer vision, machine learning, and deep learning",
			);
			await expect(footer).toContainText("permission to install Rust");
			const link = footer.getByRole("link", { name: "GitHub repository" });
			await expect(link).toHaveAttribute(
				"href",
				"https://github.com/thestreets1412/py-2-wheel",
			);
			await link.focus();
			await expect(link).toBeInViewport({ ratio: 1 });
			expect(await page.evaluate(() => scrollY)).toBeGreaterThan(0);
			expect(
				await page
					.getByRole("banner")
					.evaluate((el) => el.getBoundingClientRect().top),
			).toBe(0);
			expect(
				await page.evaluate(() => document.documentElement.scrollWidth),
			).toBeLessThanOrEqual(viewport.width);
			await page
				.getByRole("link", { name: "rustpy2wheel – หน้าแรก" })
				.press("Enter");
			await expect(page).toHaveURL(/\/$/);
			await expect(page.locator(".intro h1")).toBeInViewport();
		}
	});
}

test("editor resizes with pointer and keyboard and retains height across modes", async ({
	page,
}) => {
	await page.goto("/");
	const handle = page.getByRole("separator", { name: "Resize source editor" });
	await handle.scrollIntoViewIfNeeded();
	const box = (await handle.boundingBox())!;
	const x = box.x + box.width / 2;
	const y = box.y + box.height / 2;
	await page.mouse.move(x, y);
	await page.mouse.down();
	await page.mouse.move(x, y + 48);
	await page.mouse.up();
	await expect(handle).toHaveAttribute("aria-valuenow", "368");
	await handle.press("Home");
	await handle.press("ArrowUp");
	await expect(page.locator("#source-editor")).toHaveCSS("height", "176px");
	await handle.press("ArrowDown");
	await page.getByRole("button", { name: /Rust.*Wheel/ }).click();
	await expect(page.locator("#source-editor")).toHaveCSS("height", "200px");
	await handle.press("End");
	await handle.press("ArrowDown");
	await expect(page.locator("#source-editor")).toHaveCSS("height", "1200px");
});

test("a draft remains restorable after viewing examples and switching modes", async ({
	page,
}) => {
	await page.goto("/");
	const source = "def answer() -> int:\n    return 42";
	await page.locator("textarea").fill(source);
	await page
		.getByRole("combobox", { name: "Load example" })
		.selectOption({ label: "Class example" });
	await expect(page.locator("textarea")).not.toHaveValue(source);
	await page.getByRole("button", { name: /Rust.*Wheel/ }).click();
	await expect(page.getByRole("button", { name: "Restore draft" })).toHaveCount(
		0,
	);
	await page.getByRole("button", { name: /Python.*Wheel/ }).click();
	await page.reload();
	await page.getByRole("button", { name: "Restore draft" }).click();
	await expect(page.locator("textarea")).toHaveValue(source);
	await page.reload();
	await expect(page.getByRole("button", { name: "Restore draft" })).toHaveCount(
		0,
	);
});

for (const mode of ["Python", "Rust"] as const) {
	test(`opening a ${mode} file preserves the draft and its settings after reload`, async ({
		page,
	}) => {
		await page.goto("/");
		await page
			.getByRole("button", { name: new RegExp(`${mode}.*Wheel`) })
			.click();
		const rust = mode === "Rust";
		const extension = rust ? "rs" : "py";
		const editor = page.getByRole("textbox", { name: `${mode} source` });
		const moduleName = page.getByRole("textbox", {
			name: "Module name for import",
		});
		const modelName = page.getByRole("textbox", {
			name: "Display name in history (optional)",
		});
		const wheelVersion = page.getByRole("textbox", { name: "Wheel version" });
		const librarySet = page.getByRole("combobox", { name: "Library set" });
		const upload = page.locator('input[type="file"]');
		const restore = page.getByRole("button", { name: "Restore draft" });
		const source = rust ? "// local changes" : "# local changes";
		const replacement = rust ? "// new file" : "# new file";

		await editor.fill(source);
		await moduleName.fill("local_module");
		await modelName.fill("Local model");
		await wheelVersion.fill("2.4.0");
		if (rust) {
			await librarySet.selectOption("rayon-v1");
			await page
				.getByRole("combobox", { name: "Load example" })
				.selectOption({ label: "Class example" });
		}
		const chooser = page.waitForEvent("filechooser");
		await page
			.getByRole("button", { name: new RegExp(`Open \\.${extension} file`) })
			.click();
		await (await chooser).setFiles({
			name: `incoming.${extension}`,
			mimeType: "text/plain",
			buffer: Buffer.from(replacement),
		});
		await expect(editor).toHaveValue(replacement);
		await expect(page.locator(".toolbar strong")).toContainText(
			`incoming.${extension}`,
		);

		if (!rust) {
			// An empty selection and rejected files must leave both the current draft and backup intact.
			await upload.setInputFiles([]);
			await upload.setInputFiles({
				name: "wrong.txt",
				mimeType: "text/plain",
				buffer: Buffer.from("wrong type"),
			});
			await expect(page.getByRole("alert")).toHaveText(
				"Choose a .py file no larger than 192 KiB.",
			);
			await page.evaluate(() => {
				File.prototype.text = () =>
					Promise.reject(new Error("File is unavailable"));
			});
			await upload.setInputFiles({
				name: "unreadable.py",
				mimeType: "text/plain",
				buffer: Buffer.from("unreadable"),
			});
			await expect(page.getByRole("alert")).toHaveText(
				"Could not read the file.",
			);
			await expect(editor).toHaveValue(replacement);
		}

		await page.reload();
		await expect(editor).toHaveValue(replacement);
		await restore.click();
		await expect(editor).toHaveValue(source);
		await expect(editor).toBeFocused();
		await expect(editor).toBeInViewport();
		await expect(page.locator(".toolbar strong")).toContainText(
			rust ? "add.rs" : "inspection.py",
		);
		await expect(moduleName).toHaveValue("local_module");
		await expect(modelName).toHaveValue("Local model");
		await expect(wheelVersion).toHaveValue("2.4.0");
		if (rust) await expect(librarySet).toHaveValue("rayon-v1");
		await expect(restore).toHaveCount(0);
	});
}

test("opening examples preserves a draft with just a custom model name or library set", async ({
	page,
}) => {
	await page.route("**/api/account", (route) =>
		route.fulfill({
			json: { user: "Tester", providers: ["github"], draftScope: "account-a" },
		}),
	);
	await page.route("**/api/history?*", (route) => route.fulfill({ json: [] }));
	await page.goto("/");
	await page.getByRole("button", { name: /Rust.*Wheel/ }).click();
	const model = page.getByRole("textbox", {
		name: "Display name in history (optional)",
	});
	const libraries = page.getByRole("combobox", { name: "Library set" });
	const restore = page.getByRole("button", { name: "Restore draft" });
	await model.fill("QC model");
	await page
		.getByRole("combobox", { name: "Load example" })
		.selectOption({ label: "CSV example" });
	await page
		.getByRole("combobox", { name: "Load example" })
		.selectOption({ label: "NumPy example" });
	await page.reload();
	await restore.click();
	await expect(model).toHaveValue("QC model");
	await model.fill("");
	await libraries.selectOption("csv-v1");
	await page
		.getByRole("combobox", { name: "Load example" })
		.selectOption({ label: "Rayon example" });
	await restore.click();
	await expect(libraries).toHaveValue("csv-v1");
});

test("terms acceptance follows the account while a draft follows its session", async ({
	page,
}) => {
	let draftScope = "account-a";
	let account = "Tester";
	const acceptances = new Map<string, number>();
	await page.route("**/api/account", (route) =>
		route.fulfill({
			json: { user: account, providers: ["google"], draftScope },
		}),
	);
	await page.route(/\/api\/history(?:\?.*)?$/, (route) =>
		route.fulfill({ json: [] }),
	);
	await page.route("**/api/terms/acceptance", (route) => {
		if (route.request().method() === "POST") {
			expect(route.request().headers()["x-py2wheel-draft-scope"]).toBe(
				draftScope,
			);
			acceptances.set(account, 1796553600);
		}
		return route.fulfill({
			json: {
				version: activeTermsVersion,
				acceptedAt: acceptances.get(account) ?? null,
			},
		});
	});
	await page.goto("/");
	const source = "def private_draft() -> int:\n    return 42";
	await page.locator("textarea").fill(source);
	const terms = page.getByRole("checkbox", {
		name: "I accept the Terms of Use",
	});
	await terms.check();
	await expect(
		page.getByText(`Acceptance recorded for ${activeTermsVersion}.`),
	).toBeVisible();
	await page.reload();
	await expect(page.locator("textarea")).toHaveValue(source);
	await expect(terms).toBeChecked();
	draftScope = "account-a-new-session";
	await page.reload();
	await expect(page.locator("textarea")).not.toHaveValue(source);
	await expect(terms).toBeChecked();
	draftScope = "account-b";
	account = "Another tester";
	await page.reload();
	await expect(terms).not.toBeChecked();
});

test("a Thai guest can read terms without losing the draft or using the trial before Build", async ({
	page,
	context,
}) => {
	await page.setViewportSize({ width: 390, height: 740 });
	let acceptancePosts = 0;
	page.on("request", (request) => {
		if (
			request.url().endsWith("/api/terms/acceptance") &&
			request.method() === "POST"
		)
			acceptancePosts++;
	});
	await page.route("**/api/target", (route) =>
		route.fulfill({
			json: {
				target: "win-amd64",
				languages: ["python", "rust"],
				guestBuildAvailable: true,
			},
		}),
	);
	const readyJob = {
		module: "inspection_native",
		status: "ready",
		filename: "inspection_native-0.1.0-cp310-abi3-win_amd64.whl",
	};
	const submitted: string[] = [];
	await context.route(`**/terms/${activeTermsVersion}/th/`, (route) =>
		route.fulfill({
			contentType: "text/html; charset=utf-8",
			body: '<html lang="th"><h1>ข้อกำหนดการใช้งาน</h1></html>',
		}),
	);
	await page.route("**/api/jobs/*", (route) =>
		route.fulfill({
			json: {
				...readyJob,
				id: new URL(route.request().url()).pathname.split("/").at(-1),
			},
		}),
	);
	await page.route("**/api/jobs", (route) => {
		const request = route.request().postDataJSON();
		expect(request.termsVersion).toBe(activeTermsVersion);
		submitted.push(request.source);
		return route.fulfill({
			status: 202,
			json: { ...readyJob, id: request.id },
		});
	});
	await page.goto("/#workspace");
	const language = page.locator("select.language");
	await language.selectOption("th");
	const source = "def test_result() -> int:\n    return 42";
	await page.locator("textarea").fill(source);
	const terms = page.getByRole("checkbox", { name: "ฉันยอมรับข้อกำหนดการใช้งาน" });
	const termsFeedback = page.locator(".build-terms").getByRole("alert");
	const moduleName = page.locator("#build-module-name");
	const build = page.locator('button[form="build-settings"]');
	await expect(terms).not.toBeChecked();
	const originalModule = await moduleName.inputValue();
	for (const invalidName of ["", "invalid-name", "ends_with_"]) {
		await moduleName.fill(invalidName);
		await build.click();
		await expect(moduleName).toBeFocused();
		await expect(termsFeedback).toHaveCount(0);
	}
	await moduleName.fill(originalModule);

	await build.click();
	await expect(terms).toBeFocused();
	await expect(terms).toHaveAttribute("aria-invalid", "true");
	await expect(terms).toHaveAccessibleDescription(
		/กรุณาตรวจและยอมรับข้อกำหนดฉบับปัจจุบันก่อนส่ง Build/,
	);
	await expect(termsFeedback).toHaveText(
		"กรุณาตรวจและยอมรับข้อกำหนดฉบับปัจจุบันก่อนส่ง Build",
	);
	await language.selectOption("en");
	await expect(termsFeedback).toHaveText(
		"Review and accept the current Terms of Use before submitting a build.",
	);
	await language.selectOption("th");
	expect(submitted).toEqual([]);
	expect(acceptancePosts).toBe(0);

	const [termsPage] = await Promise.all([
		context.waitForEvent("page"),
		page.getByRole("link", { name: "อ่านข้อกำหนดการใช้งาน (เปิดแท็บใหม่)" }).click(),
	]);
	await expect(termsPage).toHaveURL(
		new URL(`/terms/${activeTermsVersion}/th/`, page.url()).href,
	);
	await expect(termsPage.getByRole("heading", { level: 1 })).toHaveText(
		"ข้อกำหนดการใช้งาน",
	);
	await termsPage.close();
	await expect(page.locator("textarea")).toHaveValue(source);
	await expect(terms).not.toBeChecked();
	await terms.press("Space");
	await expect(
		page.getByText(`บันทึกการยอมรับฉบับ ${activeTermsVersion} แล้ว`),
	).toBeVisible();
	await expect(terms).toBeFocused();
	await expect(termsFeedback).toHaveCount(0);
	expect(acceptancePosts).toBe(1);
	await page.keyboard.press("Space");
	await expect(terms).toBeChecked();
	await page.keyboard.press("Tab");
	await expect(page.getByRole("link", { name: "บัญชีและประวัติ" })).toBeFocused();
	expect(submitted).toEqual([]);
	await build.click();
	await expect(
		page.getByRole("link", { name: /inspection_native.*\.whl/ }),
	).toBeVisible();
	await expect(page.locator(".build-steps")).toContainText(
		"ลองเรียกฟังก์ชันด้วยข้อมูลที่ทราบคำตอบ",
	);
	expect(submitted).toEqual([source]);
});

test("an open editor requests new acceptance after the required version changes", async ({
	page,
}) => {
	let nextVersionActive = false;
	let submitted = 0;
	await page.route("**/api/terms/acceptance", (route) => {
		const version = nextVersionActive
			? nextActiveTermsVersion
			: activeTermsVersion;
		const needsAcceptance =
			nextVersionActive && route.request().method() === "GET";
		return route.fulfill({
			json: { version, acceptedAt: needsAcceptance ? null : 1796553600 },
		});
	});
	await page.route("**/api/jobs", (route) => {
		submitted++;
		expect(route.request().postDataJSON().termsVersion).toBe(
			activeTermsVersion,
		);
		nextVersionActive = true;
		return route.fulfill({
			status: 409,
			json: { error: "terms_required", version: nextActiveTermsVersion },
		});
	});
	await page.goto("/");
	const source = "def still_here() -> int:\n    return 42";
	await page.locator("textarea").fill(source);
	const checkbox = page.getByRole("checkbox", {
		name: "I accept the Terms of Use",
	});
	await expect(checkbox).toBeChecked();
	await page.getByRole("button", { name: "Build wheel →" }).click();
	await expect(page.getByRole("alert")).toContainText(
		"Review and accept the current Terms of Use",
	);
	await expect(checkbox).toBeEnabled();
	await expect(checkbox).not.toBeChecked();
	await expect(checkbox).toHaveAccessibleDescription(
		/Review and accept the current Terms/,
	);
	await page.getByRole("button", { name: "Build wheel →" }).click();
	await expect(page.getByRole("alert")).toHaveCount(1);
	await expect(checkbox).toBeFocused();
	await expect(
		page.getByRole("link", {
			name: "Read the Terms of Use (opens in a new tab)",
		}),
	).toHaveAttribute("href", `/terms/${nextActiveTermsVersion}/`);
	await checkbox.click();
	await expect(
		page.getByText(`Acceptance recorded for ${nextActiveTermsVersion}.`),
	).toBeVisible();
	await expect(page.getByRole("alert")).toHaveCount(0);
	await expect(page.locator("textarea")).toHaveValue(source);
	expect(submitted).toBe(1);
});

test("an outdated checkbox explains why another confirmation is needed", async ({
	page,
}) => {
	let version = activeTermsVersion;
	let attempts = 0;
	await page.route("**/api/terms/acceptance", (route) => {
		if (route.request().method() === "GET")
			return route.fulfill({ json: { version, acceptedAt: null } });
		attempts++;
		if (attempts === 1) {
			version = nextActiveTermsVersion;
			return route.fulfill({
				status: 409,
				json: { error: "terms_required", version },
			});
		}
		if (attempts === 2) return route.fulfill({ status: 503, json: {} });
		return route.fulfill({ json: { version, acceptedAt: 1796553600 } });
	});
	await page.goto("/");
	const checkbox = page.getByRole("checkbox", {
		name: "I accept the Terms of Use",
	});
	await checkbox.click();
	await expect(page.getByRole("alert")).toContainText(
		"Review and accept the current Terms",
	);
	await expect(checkbox).not.toBeChecked();
	await expect(
		page.getByRole("link", { name: /Read the Terms/ }),
	).toHaveAttribute("href", `/terms/${nextActiveTermsVersion}/`);
	await checkbox.click();
	await expect(page.getByRole("alert")).toContainText(
		"Could not record your acceptance",
	);
	await expect(checkbox).not.toBeChecked();
	await checkbox.click();
	await expect(
		page.getByText(`Acceptance recorded for ${nextActiveTermsVersion}.`),
	).toBeVisible();
});

test("the footer terms link follows the navbar language and the terms logo returns home", async ({
	page,
}) => {
	for (const entry of ["/#workspace", "/?page=guide"]) {
		await page.goto(entry);
		const termsLink = page
			.getByRole("contentinfo")
			.locator('a[href^="/terms/"]');
		for (const [language, title, suffix, home] of [
			["en", "Terms of Use", "", "Home"],
			["th", "ข้อกำหนดการใช้งาน", "th/", "หน้าแรก"],
		]) {
			await page.locator("select.language").selectOption(language);
			await expect(termsLink).toHaveCount(1);
			await expect(termsLink).toHaveText(title);
			await expect(termsLink).toHaveAttribute("href", "/terms/" + suffix);
			await termsLink.click();
			await expect(page).toHaveURL(
				new RegExp(`/terms/${publishedTermsVersion}/${suffix}$`),
			);
			await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
			await page.getByRole("link", { name: `rustpy2wheel – ${home}` }).click();
			await expect(page).toHaveURL(/\/$/);
			await expect(page.locator(".intro h1")).toBeInViewport();
			await page.goto(entry);
		}
	}
});

test("a local terms draft is readable in both languages and lets guests build without acceptance", async ({
	page,
}) => {
	const draftTermsVersion = "draft-1";
	let acceptancePosts = 0;
	await page.route("**/api/terms/acceptance", (route) => {
		if (route.request().method() === "POST") {
			acceptancePosts++;
			return route.fulfill({
				status: 409,
				json: { error: "terms_not_active" },
			});
		}
		return route.fulfill({
			json: { version: draftTermsVersion, acceptedAt: null, required: false },
		});
	});
	await page.route("**/api/target", (route) =>
		route.fulfill({
			json: {
				target: "win-amd64",
				languages: ["python", "rust"],
				guestBuildAvailable: true,
			},
		}),
	);
	await page.route("**/api/jobs", (route) =>
		route.fulfill({
			status: 202,
			json: {
				id: route.request().postDataJSON().id,
				module: "inspection_native",
				status: "queued",
			},
		}),
	);
	await page.goto("/");
	await expect(
		page.getByRole("link", {
			name: "Read the draft Terms of Use (opens in a new tab)",
		}),
	).toHaveAttribute("href", `/terms/${draftTermsVersion}/`);
	await expect(
		page.getByRole("checkbox", { name: "I accept the Terms of Use" }),
	).toHaveCount(0);
	await page.getByRole("combobox", { name: "Language" }).selectOption("th");
	await expect(
		page.getByRole("link", { name: "อ่านร่างข้อกำหนดการใช้งาน (เปิดแท็บใหม่)" }),
	).toHaveAttribute("href", `/terms/${draftTermsVersion}/th/`);
	await expect(
		page.getByRole("checkbox", { name: "ฉันยอมรับข้อกำหนดการใช้งาน" }),
	).toHaveCount(0);
	const response = page.waitForResponse(
		(r) => r.url().endsWith("/api/jobs") && r.request().method() === "POST",
	);
	await page.getByRole("button", { name: "สร้าง wheel →" }).click();
	const submitted = await response;
	expect(submitted.status()).toBe(202);
	expect(submitted.request().postDataJSON()).not.toHaveProperty("termsVersion");
	expect(acceptancePosts).toBe(0);
});

test("a runner retries a failed lookup and stops an old tab after sign-in changes", async ({
	page,
}) => {
	await page.route("**/api/account", (route) =>
		route.fulfill({
			json: { user: null, providers: [], sessionScope: "original-session" },
		}),
	);
	let lookups = 0;
	await page.route("**/api/terms/acceptance", (route) => {
		expect(route.request().headers()["x-py2wheel-draft-scope"]).toBe(
			"original-session",
		);
		if (route.request().method() === "POST") {
			return route.fulfill({ status: 409, json: { error: "session_changed" } });
		}
		if (++lookups === 1) return route.fulfill({ status: 503, json: {} });
		return route.fulfill({
			json: { version: activeTermsVersion, acceptedAt: null },
		});
	});
	await page.goto("/");
	const build = page.getByRole("button", { name: "Build wheel →" });
	await expect(page.getByRole("alert")).toContainText(
		"Could not check your Terms",
	);
	await expect(build).toBeDisabled();
	const source = "def unchanged() -> int:\n    return 42";
	await page.locator("textarea").fill(source);
	await page
		.locator(".build-terms")
		.getByRole("button", { name: "Retry" })
		.click();
	await page
		.getByRole("checkbox", { name: "I accept the Terms of Use" })
		.click();
	await expect(page.getByRole("alert")).toContainText(
		"Your sign-in session changed",
	);
	await expect(build).toBeDisabled();
	await expect(page.locator("textarea")).toHaveValue(source);
});

test("Build retries reuse the submission ID and keep source and model name", async ({
	page,
}) => {
	await page.route("**/api/account", (route) =>
		route.fulfill({
			json: { user: "Tester", providers: ["google"], draftScope: "account-a" },
		}),
	);
	await page.route(/\/api\/history(?:\?.*)?$/, (route) =>
		route.fulfill({ json: [] }),
	);
	const submitted: { id: string; modelName: string; source: string }[] = [];
	await page.route("**/api/jobs", async (route) => {
		const data = route.request().postDataJSON();
		submitted.push(data);
		if (submitted.length === 1)
			return route.fulfill({
				status: 503,
				json: { error: "source_save_failed" },
			});
		if (submitted.length === 2)
			return route.fulfill({
				status: 409,
				json: { error: "runner_busy_source_saved" },
			});
		return route.fulfill({
			status: 202,
			json: { id: data.id, status: "failed", error: "Build rejected" },
		});
	});
	await page.route("**/api/jobs/*", (route) =>
		route.fulfill({
			json: { status: "failed", error: "Build rejected" },
		}),
	);
	await page.goto("/");
	const source = "def answer() -> int:\n    return 42";
	const modelName = "ตรวจตำหนิ รุ่น 2";
	await page.locator("textarea").fill(source);
	await page
		.getByRole("textbox", { name: "Display name in history (optional)" })
		.fill(modelName);
	await page
		.getByRole("checkbox", { name: "I accept the Terms of Use" })
		.check();
	const build = page.getByRole("button", { name: "Build wheel →" });
	await build.click();
	await expect(page.getByRole("alert")).toContainText(
		"Could not save the source",
	);
	await expect(page.locator("textarea")).toHaveValue(source);
	await expect(
		page.getByRole("textbox", { name: "Display name in history (optional)" }),
	).toHaveValue(modelName);
	await page.reload();
	await build.click();
	await expect(page.getByRole("alert")).toContainText("Source saved");
	await build.click();
	await expect(
		page.getByRole("heading", { name: "Wheel build failed" }),
	).toBeVisible();
	await build.click();
	await expect.poll(() => submitted.length).toBe(4);
	expect(submitted.slice(0, 3)).toEqual(Array(3).fill(submitted[0]));
	expect(submitted[0]).toMatchObject({ source, modelName });
	expect(submitted[3].id).not.toBe(submitted[0].id);
});

test("a busy runner keeps the Build focus and preserves focus moved during retry", async ({
	page,
}) => {
	const secondResponse = Promise.withResolvers<void>();
	let attempts = 0;
	await page.route("**/api/terms/acceptance", (route) =>
		route.fulfill({
			json: { version: "draft-1", acceptedAt: null, required: false },
		}),
	);
	await page.route("**/api/jobs", async (route) => {
		if (++attempts === 2) await secondResponse.promise;
		return route.fulfill({ status: 409, json: { error: "Conflict" } });
	});
	await page.goto("/#workspace");
	const build = page.locator("button[form=build-settings]");
	const alert = page.getByRole("alert");
	await expect(build).toBeEnabled();
	await build.press("Enter");
	await expect(alert).toContainText("A build is already running");
	await expect(build).toBeFocused();

	try {
		await build.press("Enter");
		await expect(build).toBeDisabled();
		await expect(build).toBeFocused();
		const guide = page.getByRole("link", { name: "Coding guide", exact: true });
		await guide.focus();
		secondResponse.resolve();
		await expect(alert).toContainText("A build is already running");
		await expect(guide).toBeFocused();
		expect(attempts).toBe(2);
	} finally {
		secondResponse.resolve();
	}

	const result = page.waitForResponse(
		(response) =>
			response.url().endsWith("/api/jobs") && response.status() === 409,
	);
	await page
		.getByRole("textbox", { name: "Module name for import" })
		.press("Enter");
	await result;
	await expect(build).toBeEnabled();
	await expect(build).toBeFocused();
	expect(attempts).toBe(3);
});

test("Build and History explain a reserved NumPy name and a changed sign-in session", async ({
	page,
}) => {
	await page.route("**/api/account", (route) =>
		route.fulfill({
			json: { user: "Tester", providers: ["github"], draftScope: "account-a" },
		}),
	);
	await page.route("**/api/history?*", (route) => route.fulfill({ json: [] }));
	let error = "module_dependency_conflict";
	for (const path of ["**/api/jobs", "**/api/history"]) {
		await page.route(path, (route) =>
			route.fulfill({
				status: error === "session_changed" ? 409 : 400,
				json: { error },
			}),
		);
	}
	await page.goto("/");
	await page.getByRole("button", { name: /Rust.*Wheel/ }).click();
	await page
		.getByRole("combobox", { name: "Load example" })
		.selectOption({ label: "NumPy example" });
	const name = page.getByRole("textbox", { name: "Module name for import" });
	await page
		.getByRole("checkbox", { name: "I accept the Terms of Use" })
		.check();
	for (const [module, code, message] of [
		["numpy", "module_dependency_conflict", "Choose a different module name"],
		["my_arrays", "session_changed", "Your sign-in session changed"],
	]) {
		error = code;
		await name.fill(module);
		await page.getByRole("button", { name: "Build wheel →" }).click();
		await expect(
			page.locator(".workspace-panel").getByRole("alert"),
		).toContainText(message);
		await page.getByRole("button", { name: "Save new revision" }).click();
		if (code === "module_dependency_conflict") {
			await expect(name).toHaveAccessibleDescription(new RegExp(message));
			await expect(name).toBeFocused();
		} else {
			await expect(
				page.locator("#private-history").getByRole("alert"),
			).toContainText(message);
		}
	}
});

test("history refreshes after Build and opens or deletes a source revision", async ({
	page,
}) => {
	const modelName = "ตรวจตำหนิ รุ่น 2";
	const source = "def answer() -> int:\n    return 42";
	const revision = {
		id: "revision",
		name: "inspection",
		modelName,
		language: "python",
		createdAt: "2026-12-04T05:30:00Z",
	};
	let saved = false;
	let opened = false;
	await page.route("**/api/account", (route) =>
		route.fulfill({
			json: { user: "Tester", providers: ["google"], draftScope: "account-a" },
		}),
	);
	await page.route(/\/api\/history\?/, (route) =>
		route.fulfill({ json: saved ? [revision] : [] }),
	);
	await page.route("**/api/jobs", (route) => {
		saved = true;
		return route.fulfill({
			status: 202,
			json: { status: "failed", error: "Build rejected" },
		});
	});
	await page.route("**/api/jobs/*", (route) =>
		route.fulfill({ json: { status: "failed", error: "Build rejected" } }),
	);
	await page.route("**/api/history/revision", (route) => {
		if (route.request().method() === "DELETE") {
			saved = false;
			return route.fulfill({ json: { ok: true } });
		}
		opened = true;
		return route.fulfill({
			json: { ...revision, source, file: "inspection.py" },
		});
	});
	await page.goto("/");
	const history = page.getByRole("region", { name: "Private history" });
	await expect(history.getByText("No saved revisions yet.")).toBeVisible();
	await page
		.getByRole("checkbox", { name: "I accept the Terms of Use" })
		.check();
	await page.getByRole("button", { name: "Build wheel →" }).click();
	const item = history.getByRole("listitem").filter({ hasText: modelName });
	await expect(item).toContainText("Python");
	expect(opened).toBe(false);
	await item.getByRole("button", { name: "Open in editor" }).click();
	await expect(page.locator("textarea")).toHaveValue(source);
	await expect(
		page.getByRole("textbox", { name: "Display name in history (optional)" }),
	).toHaveValue(modelName);
	await expect(
		page.getByRole("textbox", { name: "Module name for import" }),
	).toHaveValue("inspection");
	await expect(
		item.getByRole("button", { name: "Delete", exact: true }),
	).toBeHidden();
	await item.getByText("More actions", { exact: true }).click();
	const confirmation = page.waitForEvent("dialog");
	page.once("dialog", (dialog) => dialog.accept());
	await item.getByRole("button", { name: "Delete", exact: true }).click();
	expect((await confirmation).message()).toContain("inspection version 0.1.0");
	await expect(history.getByText("No saved revisions yet.")).toBeVisible();
});

test("a fresh Python tab lists saved Rust sources and opens them in Rust mode", async ({
	page,
}) => {
	const revision = {
		id: "rust_revision",
		name: "sum_native",
		modelName: "Saved Rust",
		language: "rust",
		librarySet: "rayon-v1",
		createdAt: "2026-12-04T05:30:00Z",
	};
	const source = "#[pyfunction]\nfn answer() -> i64 { 42 }";
	await page.route("**/api/account", (route) =>
		route.fulfill({
			json: { user: "Tester", providers: ["github"], draftScope: "account-a" },
		}),
	);
	await page.route("**/api/history?*", (route) =>
		route.fulfill({
			json:
				new URL(route.request().url()).searchParams.get("language") === "all"
					? [revision]
					: [],
		}),
	);
	await page.route("**/api/history/rust_revision", (route) =>
		route.fulfill({
			json: { ...revision, file: "sum_native.rs", source },
		}),
	);
	await page.route("**/api/jobs", (route) =>
		route.fulfill({
			status: 202,
			json: { status: "failed", error: "Test response" },
		}),
	);
	await page.goto("/");
	const python = page.getByRole("button", { name: /Python.*Wheel/ });
	const rust = page.getByRole("button", { name: /Rust.*Wheel/ });
	await expect(python).toHaveAttribute("aria-pressed", "true");
	await page.locator("textarea").fill("# Python draft");
	const history = page.getByRole("region", { name: "Private history" });
	const item = history
		.getByRole("listitem")
		.filter({ hasText: revision.modelName });
	await expect(item).toContainText("Rust · Rayon");
	await item.getByRole("button", { name: "Open in editor" }).click();
	await expect(rust).toHaveAttribute("aria-pressed", "true");
	await expect(page.locator("textarea")).toBeFocused();
	await expect(page.getByRole("combobox", { name: "Library set" })).toHaveValue(
		"rayon-v1",
	);
	await expect(page.locator("textarea")).toHaveValue(source);
	await expect(
		page.getByRole("textbox", { name: "Module name for import" }),
	).toHaveValue(revision.name);
	await expect(
		page.getByRole("textbox", { name: "Display name in history (optional)" }),
	).toHaveValue(revision.modelName);
	await page.reload();
	await expect(page.locator("textarea")).toHaveValue(source);
	await page
		.getByRole("checkbox", { name: "I accept the Terms of Use" })
		.check();
	const buildRequest = page.waitForRequest((request) =>
		request.url().endsWith("/api/jobs"),
	);
	await page.getByRole("button", { name: "Build wheel →" }).click();
	expect((await buildRequest).postDataJSON()).toMatchObject({
		language: "rust",
		librarySet: "rayon-v1",
		source,
		module: revision.name,
	});
	await python.click();
	await expect(page.locator("textarea")).toHaveValue("# Python draft");
});

test("history distinguishes two versions of a module and restores the selected version", async ({
	page,
}) => {
	await page.setViewportSize({ width: 390, height: 844 });
	const name = "inspection_native";
	const oldRevision = {
		id: "old",
		name,
		modelName: "Inspection",
		language: "rust",
		librarySet: "csv-v1",
		wheelVersion: "1.4.0",
		createdAt: "2026-12-04T05:30:00Z",
	};
	const newRevision = {
		...oldRevision,
		id: "new",
		librarySet: "rayon-v1",
		wheelVersion: "2.0.0",
		createdAt: "2026-12-05T05:30:00Z",
	};
	const source = "#[pyfunction]\nfn answer() -> i64 { 14 }";
	await page.route("**/api/account", (route) =>
		route.fulfill({
			json: { user: "Tester", providers: ["github"], draftScope: "account-a" },
		}),
	);
	await page.route("**/api/history?*", (route) =>
		route.fulfill({ json: [newRevision, oldRevision] }),
	);
	await page.route("**/api/history/old", (route) =>
		route.fulfill({
			json: { ...oldRevision, source, file: "inspection_saved.rs" },
		}),
	);
	await page.goto("/#private-history");
	const history = page.getByRole("region", { name: "Private history" });
	await expect(history.getByRole("heading", { name, exact: true })).toHaveCount(
		2,
	);
	const older = history
		.getByRole("listitem")
		.filter({ hasText: "Version 1.4.0" });
	const newer = history
		.getByRole("listitem")
		.filter({ hasText: "Version 2.0.0" });
	await expect(older).toContainText("Rust · CSV");
	await expect(newer).toContainText("Rust · Rayon");
	await expect(older.locator("time")).toHaveAttribute(
		"datetime",
		"2026-12-04T05:30:00.000Z",
	);
	const open = older.getByRole("button", { name: "Open in editor" });
	await expect(open).toHaveAccessibleDescription(
		/inspection_native.*Version 1\.4\.0/,
	);
	await open.click();
	await expect(
		page.getByRole("button", { name: /Rust.*Wheel/ }),
	).toHaveAttribute("aria-pressed", "true");
	await expect(page.getByRole("combobox", { name: "Library set" })).toHaveValue(
		"csv-v1",
	);
	await expect(
		page.getByRole("textbox", { name: "Module name for import" }),
	).toHaveValue(name);
	await expect(
		page.getByRole("textbox", { name: "Wheel version" }),
	).toHaveValue("1.4.0");
	await expect(page.locator(".toolbar")).toContainText("inspection_saved.rs");
	await expect(page.locator("textarea")).toHaveValue(source);
	await expect(page.locator("textarea")).toBeFocused();
	await page.reload();
	await expect(page.locator("textarea")).toHaveValue(source);
	await expect(
		page.getByRole("textbox", { name: "Wheel version" }),
	).toHaveValue("1.4.0");
});

test("a disconnected build worker leaves the draft available and suggests retrying", async ({
	page,
}) => {
	const failed = {
		status: "failed",
		errorCode: "worker_unavailable",
		error: "Could not connect to the build runner.",
	};
	await page.route("**/api/jobs", (route) =>
		route.fulfill({
			status: 202,
			json: { id: route.request().postDataJSON().id, ...failed },
		}),
	);
	await page.route("**/api/jobs/*", (route) => route.fulfill({ json: failed }));
	await page.goto("/");
	await page.getByRole("button", { name: /Rust.*Wheel/ }).click();
	const editor = page.getByRole("textbox", { name: "Rust source" });
	const source = "#[pyfunction]\nfn multiply(a: i64, b: i64) -> i64 { a * b }";
	await editor.fill(source);
	await page
		.getByRole("checkbox", { name: "I accept the Terms of Use" })
		.check();
	await page.getByRole("button", { name: "Build wheel →" }).click();
	const result = page.locator("#build-result");
	await expect(result).toContainText("Could not connect to the build runner.");
	await expect(result).toContainText(
		"Try again when the runner is back online.",
	);
	await expect(result.getByText("Compiler details")).toHaveCount(0);
	await expect(editor).toHaveValue(source);
	await page.locator(".language").selectOption("th");
	await expect(result).toContainText("เชื่อมต่อเครื่อง build ไม่สำเร็จ");
	await expect(result).toContainText("ลอง Build อีกครั้งเมื่อเครื่องกลับมาออนไลน์");
});

test("the Rust editor prevents submitting the Rayon example with the wrong library set", async ({
	page,
}) => {
	await page.route("**/api/account", (route) =>
		route.fulfill({
			json: { user: "Tester", providers: ["github"], draftScope: "account-a" },
		}),
	);
	await page.route("**/api/history?*", (route) => route.fulfill({ json: [] }));
	const submissions: { id: string; librarySet: string; source: string }[] = [];
	const jobs = new Map<string, object>();
	await page.route("**/api/jobs/*", (route) =>
		route.fulfill({
			json: jobs.get(
				new URL(route.request().url()).pathname.split("/").at(-1)!,
			),
		}),
	);
	await page.route("**/api/jobs", (route) => {
		const request = route.request().postDataJSON();
		submissions.push(request);
		const job = {
			id: request.id,
			status: "ready",
			filename: "rayon_count_lines-0.1.0-cp310-abi3-win_amd64.whl",
		};
		jobs.set(request.id, job);
		return route.fulfill({ status: 202, json: job });
	});
	await page.goto("/");
	const libraries = page.getByRole("combobox", { name: "Library set" });
	await expect(libraries).toHaveCount(0);
	await page.getByRole("button", { name: /Rust.*Wheel/ }).click();
	await expect(libraries).toHaveValue("core-v1");
	await page
		.getByRole("combobox", { name: "Load example" })
		.selectOption({ label: "Rayon example" });
	await expect(libraries).toHaveValue("rayon-v1");
	await expect(page.locator("textarea")).toHaveValue(/text\.par_lines\(\)/);
	await page
		.getByRole("checkbox", { name: "I accept the Terms of Use" })
		.check();
	const build = page.getByRole("button", { name: "Build wheel →" });
	for (const incorrect of ["core-v1", "csv-v1"]) {
		await libraries.selectOption(incorrect);
		await expect(build).toBeDisabled();
		await expect(page.locator("#example-library-note")).toContainText("Rayon");
	}
	expect(submissions).toHaveLength(0);
	await page.getByRole("button", { name: /Use .*Rayon/ }).click();
	await expect(build).toBeFocused();
	await expect(libraries).toHaveValue("rayon-v1");
	await expect(page.locator("textarea")).toHaveValue(/text\.par_lines\(\)/);
	await build.click();
	await expect(
		page.getByRole("link", { name: /rayon_count_lines.*\.whl/ }),
	).toBeVisible();
	expect(submissions.map((request) => request.librarySet)).toEqual([
		"rayon-v1",
	]);
});

test("the NumPy example builds with its library set and shows the offline pip commands", async ({
	page,
}) => {
	await page.route("**/api/account", (route) =>
		route.fulfill({
			json: { user: "Tester", providers: ["github"], draftScope: "account-a" },
		}),
	);
	await page.route("**/api/history?*", (route) => route.fulfill({ json: [] }));
	const filename = "numpy_array_sum-0.1.0-cp310-abi3-win_amd64.whl";
	const readyJob = {
		module: "numpy_array_sum",
		librarySet: "numpy-v1",
		status: "ready",
		filename,
	};
	await page.route("**/api/jobs/*", (route) =>
		route.fulfill({
			json: {
				id: new URL(route.request().url()).pathname.split("/").at(-1),
				...readyJob,
			},
		}),
	);
	await page.route("**/api/jobs", (route) => {
		const request = route.request().postDataJSON();
		expect(request).toMatchObject({
			module: "numpy_array_sum",
			language: "rust",
			librarySet: "numpy-v1",
		});
		return route.fulfill({
			status: 202,
			json: { id: request.id, ...readyJob },
		});
	});
	await page.goto("/");
	await page.getByRole("button", { name: /Rust.*Wheel/ }).click();
	await page
		.getByRole("combobox", { name: "Load example" })
		.selectOption({ label: "NumPy example" });
	await expect(page.getByRole("combobox", { name: "Library set" })).toHaveValue(
		"numpy-v1",
	);
	await expect(page.locator("textarea")).toHaveValue(/PyReadonlyArray1/);
	await page
		.getByRole("checkbox", { name: "I accept the Terms of Use" })
		.check();
	await page.getByRole("button", { name: "Build wheel →" }).click();
	await expect(
		page.getByText("Install offline", { exact: true }),
	).toBeVisible();
	await expect(
		page.getByText(
			`py -3.14 -m pip download --only-binary=:all: --dest wheelhouse "./${filename}"`,
		),
	).toBeVisible();
	await expect(
		page.getByText(
			`py -3.14 -m pip install --force-reinstall --no-index --find-links=wheelhouse "./wheelhouse/${filename}"`,
		),
	).toBeVisible();
});

test("custom wheel version and model name survive reload in the local editor", async ({
	page,
}) => {
	await page.goto("/");
	const model = page.getByRole("textbox", {
		name: "Display name in history (optional)",
	});
	const version = page.getByRole("textbox", { name: "Wheel version" });
	await expect(version).toHaveValue("0.1.0");
	await model.fill("QA");
	await version.fill("2.1rc1");
	await page.reload();
	await expect(model).toHaveValue("QA");
	await expect(version).toHaveValue("2.1rc1");
	await page.route("**/api/jobs", (route) =>
		route.fulfill({ status: 400, json: { error: "invalid_version" } }),
	);
	await page
		.getByRole("checkbox", { name: "I accept the Terms of Use" })
		.check();
	const request = page.waitForRequest((req) => req.url().endsWith("/api/jobs"));
	await page.getByRole("button", { name: "Build wheel →" }).click();
	expect((await request).postDataJSON()).toMatchObject({
		modelName: "QA",
		wheelVersion: "2.1rc1",
	});
	await expect(page.getByRole("alert")).toContainText("PEP 440");
});

test("the CSV example builds and can be rebuilt from its saved revision", async ({
	page,
}) => {
	const filename = "csv_category_totals-0.1.0-cp310-abi3-win_amd64.whl";
	const modelName = "Category totals";
	let revision:
		| {
				id: string;
				name: string;
				modelName: string;
				source: string;
				file: string;
				language: string;
				librarySet: string;
				createdAt: string;
		  }
		| undefined;
	await page.route("**/api/account", (route) =>
		route.fulfill({
			json: { user: "Tester", providers: ["github"], draftScope: "account-a" },
		}),
	);
	await page.route("**/api/history?*", (route) =>
		route.fulfill({ json: revision ? [revision] : [] }),
	);
	await page.route("**/api/history/*", (route) =>
		route.fulfill({ json: revision }),
	);
	await page.route("**/api/jobs/*", (route) =>
		route.fulfill({
			json: {
				id: new URL(route.request().url()).pathname.split("/").at(-1),
				module: "csv_category_totals",
				librarySet: "csv-v1",
				status: "ready",
				filename,
			},
		}),
	);
	await page.route("**/api/jobs", (route) => {
		const request = route.request().postDataJSON();
		expect(request).toMatchObject({
			module: "csv_category_totals",
			language: "rust",
			librarySet: "csv-v1",
		});
		revision = {
			...request,
			name: request.module,
			file: "csv_category_totals.rs",
			createdAt: "2026-12-05T05:30:00Z",
		};
		return route.fulfill({
			status: 202,
			json: {
				id: request.id,
				module: request.module,
				librarySet: "csv-v1",
				status: "ready",
				filename,
			},
		});
	});
	await page.goto("/");
	await page.getByRole("button", { name: /Rust.*Wheel/ }).click();
	await page
		.getByRole("combobox", { name: "Load example" })
		.selectOption({ label: "CSV example" });
	const libraries = page.getByRole("combobox", { name: "Library set" });
	await expect(libraries).toHaveValue("csv-v1");
	await expect(page.locator("textarea")).toHaveValue(/totals_by_category/);
	await expect(page.locator(".guide-preview")).toContainText(
		"returns integer totals by category",
	);
	await page
		.getByRole("textbox", { name: "Display name in history (optional)" })
		.fill(modelName);
	await page
		.getByRole("checkbox", { name: "I accept the Terms of Use" })
		.check();
	const build = page.getByRole("button", { name: "Build wheel →" });
	await build.click();
	await expect(
		page.getByRole("link", { name: /csv_category_totals.*\.whl/ }),
	).toBeVisible();
	await expect(page.locator(".download")).toHaveAttribute("download", filename);
	await expect(page.locator(".build-steps h3")).toHaveText([
		"Download the wheel",
		"Install with pip",
		"Try importing from Python",
	]);
	await expect(page.locator(".build-steps")).toContainText(
		"compare the results before using the wheel with real data",
	);
	await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
	await page.getByRole("button", { name: "Copy import command" }).click();
	await expect(page.locator(".build-steps")).toContainText("Copied");
	expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
		`python -c "import csv_category_totals as native; print(native.totals_by_category('category,amount\\nParts,5\\nParts,7'))"`,
	);
	await page.locator(".language").selectOption("th");
	await expect(page.locator(".build-steps [role=status]")).toHaveText([
		"",
		"คัดลอกแล้ว",
	]);
	await page.locator(".language").selectOption("en");
	const item = page.getByRole("listitem").filter({ hasText: modelName });
	await expect(item).toContainText("· CSV");
	await libraries.selectOption("core-v1");
	await item.getByRole("button", { name: "Open in editor" }).click();
	await page
		.getByRole("dialog")
		.getByRole("button", { name: "Open revision" })
		.click();
	await expect(libraries).toHaveValue("csv-v1");
	const nextRequest = page.waitForRequest((request) =>
		request.url().endsWith("/api/jobs"),
	);
	await build.click();
	expect((await nextRequest).postDataJSON()).toMatchObject({
		librarySet: "csv-v1",
		modelName,
	});
});

test("legacy drafts reopen and expired drafts discard the example backup", async ({
	page,
}) => {
	await page.goto("/");
	await expect
		.poll(() => page.evaluate(() => sessionStorage.getItem("workspace")))
		.not.toBeNull();
	const source = "def legacy() -> int:\n    return 1";
	await page.evaluate((source) => {
		sessionStorage.setItem(
			"workspace",
			JSON.stringify({ source, until: Date.now() + 60000 }),
		);
	}, source);
	await page.reload();
	await expect(page.locator("textarea")).toHaveValue(source);
	await page
		.getByRole("combobox", { name: "Load example" })
		.selectOption({ label: "Class example" });
	await expect(
		page.getByRole("button", { name: "Restore draft" }),
	).toBeVisible();
	await page.evaluate(() => {
		const saved = JSON.parse(sessionStorage.getItem("workspace")!);
		sessionStorage.setItem(
			"workspace",
			JSON.stringify({ ...saved, until: Date.now() - 1 }),
		);
	});
	await page.reload();
	await expect(page.locator("textarea")).toHaveValue(/^def count_defects/);
	await expect(page.getByRole("button", { name: "Restore draft" })).toHaveCount(
		0,
	);
	await page.getByRole("button", { name: /Rust.*Wheel/ }).click();
	await page
		.getByRole("combobox", { name: "Load example" })
		.selectOption({ label: "CSV example" });
	await page.evaluate(() => {
		const key = "rustpy2wheel-rust-draft";
		const saved = JSON.parse(sessionStorage.getItem(key)!);
		saved.beforeSample = {
			source: "fn legacy() {}",
			file: "old.rs",
			name: "old",
		};
		sessionStorage.setItem(key, JSON.stringify(saved));
	});
	await page.reload();
	await page.getByRole("button", { name: "Restore draft" }).click();
	await expect(page.locator("textarea")).toHaveValue("fn legacy() {}");
	await expect(page.getByRole("combobox", { name: "Library set" })).toHaveValue(
		"core-v1",
	);
});

test("a damaged stored field leaves the editor and valid draft settings usable", async ({
	page,
}) => {
	await page.addInitScript(() =>
		sessionStorage.setItem(
			"workspace",
			JSON.stringify({
				source: 42,
				modelName: "Inspection",
				wheelVersion: "2.4.0",
				beforeSample: "old format",
			}),
		),
	);
	await page.goto("/");
	await expect(page.locator("textarea")).toHaveValue(/^def count_defects/);
	await expect(
		page.getByRole("textbox", { name: "Display name in history (optional)" }),
	).toHaveValue("Inspection");
	await expect(
		page.getByRole("textbox", { name: "Wheel version" }),
	).toHaveValue("2.4.0");
	await expect(page.getByRole("button", { name: "Restore draft" })).toHaveCount(
		0,
	);
});

test("a member can reopen history during a runner outage and retry without losing edits", async ({
	page,
}) => {
	const revision = {
		id: "saved",
		name: "saved_module",
		source: "# saved draft",
		file: "saved.py",
	};
	let available = false;
	await page.route("**/api/account", (route) =>
		route.fulfill({ json: { user: "Tester", providers: [] } }),
	);
	await page.route("**/api/history", (route) =>
		route.fulfill({ json: [revision] }),
	);
	await page.route("**/api/history/saved", (route) =>
		route.fulfill({ json: revision }),
	);
	await page.route("**/api/target", (route) =>
		available
			? route.fulfill({ json: { target: "win_amd64", languages: ["python"] } })
			: route.fulfill({ status: 503 }),
	);
	await page.goto("/");
	const build = page.locator("button[form=build-settings]");
	await expect(build).toBeDisabled();
	await page
		.getByRole("button", { name: "Open in editor" })
		.click({ timeout: 5000 });
	await expect(page.locator("textarea")).toHaveValue(revision.source);
	await page.locator("textarea").fill("# keep these edits");
	available = true;
	await page.getByRole("button", { name: "Retry build target" }).click();
	await expect(page.locator(".build-target")).toContainText("Windows x64");
	await expect(build).toBeEnabled();
	await expect(page.locator("textarea")).toHaveValue("# keep these edits");
});

test("late history responses preserve newer edits and the selected editor", async ({
	page,
}) => {
	const revision = {
		id: "saved",
		name: "older",
		language: "python",
		source: "# older",
		file: "old.py",
	};
	await page.route("**/api/account", (route) =>
		route.fulfill({ json: { user: "Tester", providers: [] } }),
	);
	await page.route("**/api/history", (route) =>
		route.fulfill({ json: [revision] }),
	);
	await page.goto("/");
	for (const change of ["edit", "switch mode"]) {
		const intercepted = page.waitForEvent("request", (req) =>
			req.url().endsWith("/api/history/saved"),
		);
		const response = Promise.withResolvers<void>();
		await page.route(
			"**/api/history/saved",
			async (route) => {
				await response.promise;
				await route.fulfill({
					json: {
						...revision,
						language: change === "edit" ? "python" : "rust",
					},
				});
			},
			{ times: 1 },
		);
		await page.getByRole("button", { name: "Open in editor" }).click();
		await intercepted;
		if (change === "switch mode") {
			await page.getByRole("button", { name: /Rust.*Wheel/ }).click();
			await page.getByRole("button", { name: /Python.*Wheel/ }).click();
		}
		await page.locator("textarea").fill("# my latest changes");
		const done = page.waitForEvent("requestfinished", (req) =>
			req.url().endsWith("/api/history/saved"),
		);
		response.resolve();
		await done;
		await page.evaluate(
			() =>
				new Promise<void>((resolve) =>
					requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
				),
		);
		await expect(page.locator("textarea")).toHaveValue("# my latest changes");
		await expect(
			page.getByRole("button", { name: /Python.*Wheel/ }),
		).toHaveAttribute("aria-pressed", "true");
	}
});

test("a failed history lookup can be retried from the editor", async ({
	page,
}) => {
	let requests = 0;
	await page.route("**/api/account", (route) =>
		route.fulfill({ json: { user: "Tester", providers: [] } }),
	);
	await page.route("**/api/history", (route) =>
		++requests === 1
			? route.fulfill({ status: 503 })
			: route.fulfill({ json: [{ id: "older", name: "older_module" }] }),
	);
	await page.goto("/");
	await page.locator("textarea").fill("# work in progress");
	const history = page.locator("#private-history");
	await history.getByRole("button", { name: "Retry history" }).click();
	await expect(
		history.getByRole("heading", { name: "older_module" }),
	).toBeVisible();
	await expect(history.getByRole("alert")).toHaveCount(0);
	await expect(page.locator("textarea")).toHaveValue("# work in progress");
});

test("sign out returns to the guest workspace when browser storage is unavailable", async ({
	page,
}) => {
	let user: string | null = "Tester";
	await page.route("**/api/account", (route) =>
		route.fulfill({
			json: {
				user,
				providers: ["github"],
				sessionScope: user ? "member-session" : "guest-session",
			},
		}),
	);
	await page.route("**/api/history", (route) => route.fulfill({ json: [] }));
	await page.route("**/api/logout", (route) => {
		user = null;
		return route.fulfill({ json: {} });
	});
	await page.goto("/");
	await page.locator("textarea").fill("# member-only draft");
	const blockRemoval = () => {
		Storage.prototype.removeItem = () => {
			throw new Error("Storage blocked");
		};
	};
	await page.addInitScript(blockRemoval);
	await page.evaluate(blockRemoval);
	await page.getByRole("button", { name: "Sign out" }).click();
	await page
		.getByRole("dialog")
		.getByRole("button", { name: "Sign out and discard drafts" })
		.click();
	await expect(
		page.getByRole("link", { name: "Sign in with GitHub" }),
	).toBeVisible();
	await expect(page.locator("textarea")).toHaveValue(/^def count_defects/);
});

test("line numbers and highlighting follow the caret to the bottom-right of long source", async ({
	page,
}) => {
	await page.goto("/");
	// Exercise scrollbars that occupy layout space, even on overlay-scrollbar hosts.
	await page.addStyleTag({
		content: "textarea::-webkit-scrollbar { width: 16px; height: 16px }",
	});
	const editor = page.locator("textarea");
	await editor.fill(
		Array.from({ length: 80 }, (_, n) => `# ${n} ${"abcdef".repeat(40)}`).join(
			"\n",
		),
	);
	await editor.evaluate((el) => el.scrollTo(el.scrollWidth, el.scrollHeight));
	await expect
		.poll(() =>
			page.locator("#source-editor").evaluate((el) => {
				const field = el.querySelector("textarea")!;
				const numbers = el.querySelector("pre")!;
				const ink = el.querySelector(".ink")!;
				return [
					numbers.scrollTop - field.scrollTop,
					ink.scrollTop - field.scrollTop,
					ink.scrollLeft - field.scrollLeft,
				];
			}),
		)
		.toEqual([0, 0, 0]);
});

test("guide contents tracks each chapter, including on short screens", async ({
	page,
}) => {
	await page.setViewportSize({ width: 900, height: 320 });
	await page.goto("/?page=guide&mode=python");
	const contents = page.locator(".guide-contents");
	const chapters = await page
		.locator(".guide-article .lesson, #reference")
		.evaluateAll((nodes) => nodes.map((n) => "#" + n.id));
	expect(
		await contents
			.locator(".chapter-link")
			.evaluateAll((nodes) => nodes.map((n) => n.getAttribute("href"))),
	).toEqual(chapters);
	for (const hash of chapters) {
		const link = contents.locator(`a[href="${hash}"]`);
		await link.click();
		await expect(link).toHaveAttribute("aria-current", "location");
		const top = await page
			.locator(hash)
			.evaluate((el) => el.getBoundingClientRect().top);
		const header = await page.getByRole("banner").boundingBox();
		expect(top).toBeGreaterThanOrEqual(header!.height - 1);
	}
});

test("the mobile contents starts collapsed and supports chapter navigation", async ({
	page,
}) => {
	await page.setViewportSize({ width: 390, height: 740 });
	await page.goto("/?page=guide&mode=rust");
	const contents = page.getByRole("navigation", { name: "Contents" });
	const toggle = contents.getByRole("button", { name: "Contents · 9 topics" });
	const troubleshooting = contents.getByRole("link", {
		name: "Troubleshooting",
	});
	await expect(toggle).toHaveAttribute("aria-expanded", "false");
	await expect(troubleshooting).toBeHidden();
	await expect(page.locator("#workspace-tools h2")).toBeInViewport({
		ratio: 1,
	});

	await toggle.focus();
	await page.keyboard.press("Enter");
	await expect(toggle).toHaveAttribute("aria-expanded", "true");
	await troubleshooting.click();
	await expect(page).toHaveURL(/#errors$/);
	await expect(troubleshooting).toHaveAttribute("aria-current", "location");
	await expect(page.locator("#errors h2")).toBeInViewport({ ratio: 1 });
});

test("both guides use the theme selected in the workspace", async ({
	page,
}) => {
	for (const theme of ["light", "dark"]) {
		await page.goto("/");
		await page.getByRole("switch", { name: "Dark theme" }).click();
		await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
		for (const selector of ['.top nav a[href*="page=guide"]', ".intro-guide"]) {
			await page.locator(selector).click();
			await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
			await expect(page.locator(".guide-heading")).toHaveCSS(
				"color",
				theme === "light" ? "rgb(36, 43, 40)" : "rgb(232, 235, 239)",
			);
			await page.goto("/");
		}
	}
});

for (const width of [390, 1280]) {
	test(`the workspace and coding guide fit both languages at ${width}px`, async ({
		page,
	}) => {
		await page.setViewportSize({ width, height: 800 });
		for (const language of ["en", "th"]) {
			await page.goto("/");
			await page.locator(".language").selectOption(language);
			await page.getByRole("button", { name: /Rust.*Wheel/ }).click();
			await page.locator("#build-example").selectOption("4");
			const fits = () =>
				page.evaluate(
					() =>
						document.documentElement.scrollWidth <=
						document.documentElement.clientWidth,
				);
			expect(await fits()).toBe(true);
			await page.locator(".guide-preview a").click();
			await expect(page.locator("html")).toHaveAttribute("lang", language);
			const contents = page.locator(".guide-contents");
			if (width === 390) await contents.getByRole("button").click();
			const libraries = contents.locator('a[href="#rust-libraries"]');
			await libraries.click();
			await expect(libraries).toHaveAttribute("aria-current", "location");
			await expect(page.locator("#rust-libraries h2")).toBeInViewport();
			expect(await fits()).toBe(true);
		}
	});
}

for (const width of [360, 1280]) {
	test(`the Python function preview fits and matches the import command at ${width}px`, async ({
		page,
	}) => {
		await page.setViewportSize({ width, height: 800 });
		await page.route("**/api/terms/acceptance", (route) =>
			route.fulfill({
				json: { version: "draft-1", acceptedAt: null, required: false },
			}),
		);
		const job = {
			module: "inspection_native",
			status: "ready",
			filename: "inspection_native-0.1.0-cp310-abi3-win_amd64.whl",
		};
		await page.route("**/api/jobs", (route) =>
			route.fulfill({
				status: 202,
				json: { ...job, id: route.request().postDataJSON().id },
			}),
		);
		await page.route("**/api/jobs/*", (route) => route.fulfill({ json: job }));

		await page.goto("/#workspace");
		if (width === 360) await page.locator(".language").selectOption("th");
		const preview = page.locator(".guide-preview pre");
		await expect(preview).toContainText("scores = [0.1, 0.85, 0.9]");
		await expect(preview).toContainText("cutoff = 0.8");
		await expect
			.poll(() => preview.evaluate((el) => el.scrollWidth - el.clientWidth))
			.toBe(0);
		const statements = (await preview.innerText()).split("\n");
		await page.locator("button[form=build-settings]").click();
		const command = page
			.locator(".build-steps .copy-command code")
			.filter({ hasText: /^python -c / });
		await expect(command).toHaveText(`python -c "${statements.join("; ")}"`);
	});
}

for (const mode of ["python", "rust"]) {
	test(`reading lesson matches its download and reference in ${mode} mode`, async ({
		page,
	}) => {
		await page.goto(`/?page=guide&mode=${mode}#reading`);
		const lesson = page.locator("#reading");
		for (const language of ["en", "th"]) {
			await page.getByRole("combobox").selectOption(language);
			await expect(lesson.getByRole("heading")).toHaveText(
				language === "en" ? "Parse a reading" : "อ่านค่าที่อาจผิดรูป",
			);
			const file = mode === "rust" ? "reading.rs" : "reading.py";
			const link = lesson.locator(`a[download="${file}"]`);
			const url = await link.getAttribute("href");
			const source = decodeURIComponent(url!.slice(url!.indexOf(",") + 1))
				.replace(/\r\n/g, "\n")
				.trimEnd();
			await expect(lesson.locator("pre").first()).toHaveText(source, {
				useInnerText: false,
			});
			await expect(page.locator("#reference")).toContainText(
				mode === "rust" ? "PyResult" : "OverflowError",
			);
			await expect(page.locator("#workspace-tools")).toContainText("192 KiB");
		}
	});
}

import { expect, test } from "@playwright/test";

for (const language of ["th", "en"] as const) {
	test(`Build progress exposes one visible status and one live message in ${language}`, async ({
		page,
	}) => {
		const thai = language === "th";
		const queuedText = thai ? "รอคิว" : "Queued";
		const checkingText = thai ? "กำลังตรวจ Python" : "Checking Python";
		const buildingText = thai ? "กำลังสร้าง wheel" : "Building wheel";
		const readyText = thai ? "ดาวน์โหลดได้แล้ว" : "Ready to download";
		const failedText = thai ? "สร้าง wheel ไม่สำเร็จ" : "Wheel build failed";
		const compilerSummary = "Cannot find module test_module";
		const compilerDetails =
			"Suggestion: define the module before importing it.";
		await page.addInitScript(
			(value) => localStorage.setItem("py2wheel-language", value),
			language,
		);
		await page.route("**/api/account", (route) =>
			route.fulfill({ json: { user: null, providers: [] } }),
		);
		await page.route("**/api/target", (route) =>
			route.fulfill({ json: { target: "win-amd64", languages: ["python"] } }),
		);
		await page.route("**/api/terms/acceptance", (route) =>
			route.fulfill({
				json: { version: "draft-1", acceptedAt: null, required: false },
			}),
		);
		let status = "queued";
		let polls = 0;
		const compilerError = () =>
			status === "failed"
				? compilerSummary + "\n" + compilerDetails
				: undefined;
		await page.route("**/api/jobs", (route) => {
			const { id, module } = route.request().postDataJSON();
			return route.fulfill({
				status: 202,
				json: { id, module, status, error: compilerError() },
			});
		});
		await page.route("**/api/jobs/*", (route) => {
			polls++;
			const id = new URL(route.request().url()).pathname.split("/").at(-1);
			return route.fulfill({
				json: {
					id,
					module: "inspection_native",
					status,
					stage: "package",
					error: compilerError(),
					filename:
						status === "ready" ? "inspection_native-0.1.0.whl" : undefined,
				},
			});
		});
		await page.goto("/#workspace");
		const announcement = page.locator(".build-announcement");
		await expect(announcement).toHaveAttribute("role", "status");
		await expect(announcement).toBeEmpty();
		const build = page.getByRole("button", {
			name: thai ? "สร้าง wheel →" : "Build wheel →",
		});
		await build.click();

		const result = page.locator("#build-result");
		const heading = result.getByRole("heading");
		const progress = result.getByRole("progressbar");
		await expect(heading).toHaveText(queuedText);
		await expect(result.getByText(queuedText, { exact: true })).toHaveCount(1);
		await expect(
			page.locator(".build-action").getByText(queuedText, { exact: true }),
		).toHaveCount(0);
		await expect(progress).toHaveAccessibleName(queuedText);
		await expect(result).not.toHaveAttribute("aria-live");
		await expect(
			page.getByRole("link", {
				name: thai ? "ดูสถานะ Build" : "View build status",
			}),
		).toHaveAttribute("href", "#build-result");
		await expect(announcement).toHaveText(queuedText);

		await announcement.evaluate((element) => {
			element.setAttribute("data-updates", "0");
			const observer = new MutationObserver(() => {
				element.setAttribute(
					"data-updates",
					String(Number(element.getAttribute("data-updates")) + 1),
				);
			});
			observer.observe(element, {
				childList: true,
				characterData: true,
				subtree: true,
			});
		});
		const previousPolls = polls;
		await expect.poll(() => polls).toBeGreaterThan(previousPolls + 1);
		await expect(announcement).toHaveAttribute("data-updates", "0");

		status = "checking";
		await expect(heading).toHaveText(checkingText);
		await expect(progress).toHaveAccessibleName(checkingText);
		await expect(announcement).toHaveText(checkingText);
		status = "building";
		await expect(heading).toHaveText(buildingText);
		await expect(progress).toHaveAccessibleName(buildingText);
		await expect(progress).toHaveAccessibleDescription("Maturin build");
		await expect(announcement).toHaveText(`${buildingText} · Maturin build`);

		status = "ready";
		await expect(progress).toHaveCount(0);
		await expect(announcement).toHaveText(readyText);
		const completed = page.locator("#last-build-result");
		await expect(completed).not.toHaveAttribute("aria-live");
		await expect(
			completed.getByRole("heading", { name: readyText }),
		).toBeVisible();
		await expect(
			completed.getByRole("link", { name: /inspection_native-0.1.0.whl/ }),
		).toBeVisible();

		status = "failed";
		await build.click();
		await expect(heading).toHaveText(failedText);
		await expect(announcement).toHaveText(`${failedText} · ${compilerSummary}`);
		await expect(announcement.locator('[lang="en"]')).toHaveText(
			compilerSummary,
		);
		await expect(result.locator("details")).not.toHaveAttribute("open");
		await expect(
			result.getByText(compilerDetails, { exact: false }),
		).toBeHidden();
		await expect(
			completed.getByRole("link", { name: /inspection_native-0.1.0.whl/ }),
		).toBeVisible();
	});
}

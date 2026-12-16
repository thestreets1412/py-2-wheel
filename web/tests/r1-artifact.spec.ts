import { expect, test } from "@playwright/test";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

test("renaming the display name preserves the same downloadable wheel until expiry", async ({
	page,
}) => {
	const venv =
		process.platform === "win32" ? "Scripts/python.exe" : "bin/python";
	const local = fileURLToPath(new URL(`../../.venv/${venv}`, import.meta.url));
	const python =
		process.env.R1_PYTHON || (existsSync(local) ? local : "python");
	const server = fileURLToPath(
		new URL("./r1_artifact_server.py", import.meta.url),
	);
	const env = Object.fromEntries(
		Object.entries(process.env).filter(
			([key]) => !/^(PY2WHEEL|SUPABASE|RAILWAY)_/i.test(key),
		),
	);
	const child = spawn(python, ["-I", "-B", server], {
		env,
		stdio: ["pipe", "pipe", "inherit"],
	});
	await once(child, "spawn");
	const closed = once(child, "close");
	try {
		const lines = createInterface({ input: child.stdout })[
			Symbol.asyncIterator
		]();
		const port = (await lines.next()).value;
		expect(port).toMatch(/^\d+$/);
		const origin = `http://127.0.0.1:${port}`;
		const jobs = origin + "/api/jobs";
		let posts = 0;
		page.on("request", (request) => {
			if (request.method() === "POST" && request.url() === jobs) posts++;
		});
		await page.goto(origin + "/#workspace");
		const displayName = page.locator("#build-model-name");
		await displayName.fill("First inspection");
		await page.locator("#build-wheel-version").fill("1.2.3");
		const submitted = page.waitForResponse(
			(r) => r.url() === jobs && r.request().method() === "POST",
		);
		await page.getByRole("button", { name: "Build wheel →" }).click();
		const response = await submitted;
		expect(response.status()).toBe(202);
		const { id } = await response.json();
		const metadata = { id, module: "inspection_native", wheelVersion: "1.2.3" };
		expect(response.request().postDataJSON()).toMatchObject({
			...metadata,
			modelName: "First inspection",
		});

		const filename = "inspection_native-1.2.3-cp310-abi3-win_amd64.whl";
		const href = `/api/jobs/${id}/wheel`;
		const link = page.getByRole("link", { name: filename });
		const expected = Buffer.from("fixture wheel\x00\xff", "latin1");
		async function download() {
			await expect(link).toBeVisible();
			await expect(link).toHaveAttribute("href", href);
			await expect(link).toHaveAttribute("download", filename);
			const wheel = await page.request.get(origin + href);
			expect(wheel.status()).toBe(200);
			expect(wheel.headers()["content-disposition"]).toContain(filename);
			const bytes = await wheel.body();
			expect(bytes).toEqual(expected);
			const sha256 = createHash("sha256").update(bytes).digest("hex");
			const job = await page.request.get(`${jobs}/${id}`);
			expect(job.status()).toBe(200);
			const result = await job.json();
			expect(result).toMatchObject({
				...metadata,
				filename,
				status: "ready",
				sha256,
			});
			return result;
		}

		const original = await download();
		await displayName.fill("Renamed inspection");
		await expect(displayName).toHaveValue("Renamed inspection");
		await expect(page.locator("#build-module-name")).toHaveValue(
			metadata.module,
		);
		await expect(page.locator("#build-wheel-version")).toHaveValue(
			metadata.wheelVersion,
		);
		expect(await download()).toEqual(original);
		child.stdin.write(id + "\n");
		expect((await lines.next()).value).toBe("1");
		expect((await page.request.get(origin + href)).status()).toBe(404);
		expect(posts).toBe(1);
	} finally {
		child.stdin.end();
		const [code] = await closed;
		expect(code).toBe(0);
	}
});

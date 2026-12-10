import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.route("**/api/account", route => route.fulfill({ json: { user: null, providers: [] } }));
  await page.route("**/api/target", route => route.fulfill({
    json: { target: "win-amd64", languages: ["python", "rust"] },
  }));
  await page.route("**/api/terms/acceptance", route => route.fulfill({
    json: { version: "draft-1", acceptedAt: null, required: false },
  }));
});

test("returning to the landing section keeps an in-memory draft when storage is full", async ({ page }) => {
  await page.addInitScript(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (this === sessionStorage) throw new DOMException("Storage full", "QuotaExceededError");
      write.call(this, key, value);
    };
  });
  await page.goto("/#workspace");
  const editor = page.locator("#source-code");
  await editor.fill("# only in this tab");
  await page.getByRole("link", { name: "rustpy2wheel – Home" }).press("Enter");
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator(".intro h1")).toBeInViewport();
  await expect(page.locator(".intro h1")).toBeFocused();
  await expect(editor).toHaveValue("# only in this tab");
  await page.goBack();
  await expect(page).toHaveURL(/\/#workspace$/);
  await expect(editor).toHaveValue("# only in this tab");
});

test("opening an unchanged file twice keeps the original restore point after reload", async ({ page }) => {
  await page.goto("/");
  const editor = page.locator("#source-code");
  const upload = page.locator('input[type="file"]');
  const file = { name: "incoming.py", mimeType: "text/plain", buffer: Buffer.from("# incoming") };
  await editor.fill("# original draft");
  await upload.setInputFiles(file);
  await expect(editor).toHaveValue("# incoming");
  // Make the second read finish within its change event's microtask checkpoint.
  await page.evaluate(() => { File.prototype.text = async () => "# incoming"; });
  await upload.setInputFiles(file);
  await page.reload();
  await page.getByRole("button", { name: "Restore draft" }).click();
  await expect(editor).toHaveValue("# original draft");
});

test("Build and history wait for an open file to finish reading before using its source", async ({ page }) => {
  const builds: string[] = [];
  const saves: string[] = [];
  await page.route("**/api/account", route => route.fulfill({ json: { user: "Tester", providers: ["github"] } }));
  await page.route("**/api/history", route => {
    if (route.request().method() === "POST") saves.push(route.request().postDataJSON().source);
    return route.fulfill({ json: [{ id: "saved", name: "saved_module" }] });
  });
  await page.route("**/api/jobs", route => {
    builds.push(route.request().postDataJSON().source);
    return route.fulfill({ status: 400, json: { error: "invalid_source" } });
  });
  await page.goto("/");
  const build = page.locator('button[form="build-settings"]');
  const save = page.getByRole("button", { name: "Save new revision" });
  const open = page.getByRole("button", { name: "Open in editor" });
  await expect(build).toBeEnabled();
  await page.evaluate(() => {
    const readText = File.prototype.text;
    File.prototype.text = async function () {
      await new Promise(resolve => window.addEventListener("finish-file-read", resolve, { once: true }));
      return readText.call(this);
    };
  });
  await page.locator('input[type="file"]').setInputFiles({
    name: "incoming.py", mimeType: "text/plain", buffer: Buffer.from("# incoming"),
  });
  await page.locator("#build-module-name").press("Enter");
  await expect(build).toBeDisabled();
  await expect(save).toBeDisabled();
  await expect(open).toBeDisabled();
  await expect(page.locator(".toolbar [role=status]")).toContainText("Reading file");
  expect(builds).toEqual([]);
  await page.evaluate(() => window.dispatchEvent(new Event("finish-file-read")));
  await expect(page.locator("#source-code")).toHaveValue("# incoming");
  await expect(open).toBeEnabled();
  await save.click();
  await expect.poll(() => saves).toEqual(["# incoming"]);
  await build.click();
  await expect.poll(() => builds).toEqual(["# incoming"]);
});

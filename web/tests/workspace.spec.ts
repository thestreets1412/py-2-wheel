import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.route("**/api/account", route => route.fulfill({ json: { user: null, providers: [] } }));
  await page.route("**/api/target", route => route.fulfill({
    json: { target: "win-amd64", languages: ["python", "rust"] },
  }));
});

for (const viewport of [{ width: 1280, height: 800 }, { width: 360, height: 640 }]) {
  test(`footer, navbar and language on both pages at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto("/");
    const language = page.getByRole("combobox");
    await expect(language).toHaveValue("en");
    await language.selectOption("th");
    await page.getByRole("switch").click();
    for (const url of ["/", "/?page=guide&mode=rust"]) {
      await page.goto(url);
      await expect(page.locator("html")).toHaveAttribute("lang", "th");
      await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
      const footer = page.getByRole("contentinfo");
      await expect(footer).toHaveAttribute("lang", "en");
      await expect(footer.getByRole("heading")).toHaveText("Built by Minotaur");
      await expect(footer).toContainText("computer vision, machine learning, and deep learning");
      await expect(footer).toContainText("permission to install Rust");
      const link = footer.getByRole("link", { name: "GitHub repository" });
      await expect(link).toHaveAttribute("href", "https://github.com/thestreets1412/py-2-wheel");
      await link.focus();
      await expect(link).toBeInViewport({ ratio: 1 });
      expect(await page.evaluate(() => scrollY)).toBeGreaterThan(0);
      expect(await page.getByRole("banner").evaluate(el => el.getBoundingClientRect().top)).toBe(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
    }
  });
}

test("editor resizes with pointer and keyboard and retains height across modes", async ({ page }) => {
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

test("a draft remains restorable after viewing examples and switching modes", async ({ page }) => {
  await page.goto("/");
  const source = "def answer() -> int:\n    return 42";
  await page.locator("textarea").fill(source);
  await page.locator(".workspace-panel").getByRole("button", { name: "Class example", exact: true }).click();
  await expect(page.locator("textarea")).not.toHaveValue(source);
  await page.getByRole("button", { name: /Rust.*Wheel/ }).click();
  await expect(page.getByRole("button", { name: "Restore draft" })).toHaveCount(0);
  await page.getByRole("button", { name: /Python.*Wheel/ }).click();
  await page.reload();
  await page.getByRole("button", { name: "Restore draft" }).click();
  await expect(page.locator("textarea")).toHaveValue(source);
  await page.reload();
  await expect(page.getByRole("button", { name: "Restore draft" })).toHaveCount(0);
});

test("legacy drafts reopen and expired drafts discard the example backup", async ({ page }) => {
  await page.goto("/");
  const source = "def legacy() -> int:\n    return 1";
  await page.evaluate(source => {
    sessionStorage.setItem("workspace", JSON.stringify({ source, until: Date.now() + 60000 }));
  }, source);
  await page.reload();
  await expect(page.locator("textarea")).toHaveValue(source);
  await page.locator(".workspace-panel").getByRole("button", { name: "Class example", exact: true }).click();
  await expect(page.getByRole("button", { name: "Restore draft" })).toBeVisible();
  await page.evaluate(() => {
    const saved = JSON.parse(sessionStorage.getItem("workspace")!);
    sessionStorage.setItem("workspace", JSON.stringify({ ...saved, until: Date.now() - 1 }));
  });
  await page.reload();
  await expect(page.locator("textarea")).toHaveValue(/^def count_defects/);
  await expect(page.getByRole("button", { name: "Restore draft" })).toHaveCount(0);
});

test("line numbers and highlighting follow the caret to the bottom-right of long source", async ({ page }) => {
  await page.goto("/");
  // Exercise scrollbars that occupy layout space, even on overlay-scrollbar hosts.
  await page.addStyleTag({ content: "textarea::-webkit-scrollbar { width: 16px; height: 16px }" });
  const editor = page.locator("textarea");
  await editor.fill(Array.from({ length: 80 }, (_, n) => `# ${n} ${"abcdef".repeat(40)}`).join("\n"));
  await editor.evaluate(el => el.scrollTo(el.scrollWidth, el.scrollHeight));
  await expect.poll(() => page.locator("#source-editor").evaluate(el => {
    const field = el.querySelector("textarea")!;
    const numbers = el.querySelector("pre")!;
    const ink = el.querySelector(".ink")!;
    return [numbers.scrollTop - field.scrollTop, ink.scrollTop - field.scrollTop, ink.scrollLeft - field.scrollLeft];
  })).toEqual([0, 0, 0]);
});

test("guide contents tracks each chapter, including on short screens", async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 320 });
  await page.goto("/?page=guide&mode=python");
  const contents = page.locator(".guide-contents");
  const chapters = await page.locator(".guide-article .lesson, #reference").evaluateAll(nodes => nodes.map(n => "#" + n.id));
  expect(await contents.locator(".chapter-link").evaluateAll(nodes => nodes.map(n => n.getAttribute("href")))).toEqual(chapters);
  for (const hash of chapters) {
    const link = contents.locator(`a[href="${hash}"]`);
    await link.click();
    await expect(link).toHaveAttribute("aria-current", "location");
    const top = await page.locator(hash).evaluate(el => el.getBoundingClientRect().top);
    const header = await page.getByRole("banner").boundingBox();
    expect(top).toBeGreaterThanOrEqual(header!.height - 1);
  }
});

for (const mode of ["python", "rust"]) {
  test(`reading lesson matches its download and reference in ${mode} mode`, async ({ page }) => {
    await page.goto(`/?page=guide&mode=${mode}#reading`);
    const lesson = page.locator("#reading");
    for (const language of ["en", "th"]) {
      await page.getByRole("combobox").selectOption(language);
      await expect(lesson.getByRole("heading")).toHaveText(language === "en" ? "Parse a reading" : "อ่านค่าที่อาจผิดรูป");
      const file = mode === "rust" ? "reading.rs" : "reading.py";
      const link = lesson.locator(`a[download="${file}"]`);
      const url = await link.getAttribute("href");
      const source = decodeURIComponent(url!.slice(url!.indexOf(",") + 1)).replace(/\r\n/g, "\n").trimEnd();
      await expect(lesson.locator("pre").first()).toHaveText(source, { useInnerText: false });
      await expect(page.locator("#reference")).toContainText(mode === "rust" ? "PyResult" : "OverflowError");
      await expect(page.locator("#workspace-tools")).toContainText("192 KiB");
    }
  });
}

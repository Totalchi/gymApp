const { chromium } = require("playwright");
const assert = require("node:assert/strict");
(async () => {
  const url = "http://127.0.0.1:3111";
  const browser = await chromium.launch({
    executablePath: process.env.GYM_CHROMIUM_PATH,
    args: ["--no-sandbox"],
  });
  try {
    const ctx = await browser.newContext({
      viewport: { width: 320, height: 844 },
      serviceWorkers: "block",
    });
    const page = await ctx.newPage();
    const issues = [];
    page.on("pageerror", (e) => issues.push(e.message));
    page.setDefaultTimeout(13000);
    async function shot(path, name = path.replaceAll("/", "")) {
      await page.goto(url + path, { waitUntil: "networkidle" });
      await page.evaluate(() => document.fonts.ready);
      console.log(
        name,
        page.url(),
        await page.evaluate(() => [
          document.documentElement.scrollWidth,
          document.body.innerText.slice(0, 80),
        ]),
      );
    }
    await fetch("http://127.0.0.1:55321/reset-measurements");

    for (const path of ["/exercises", "/exercises/ex0", "/stats"]) {
      await page.goto(url + path, { waitUntil: "domcontentloaded" });
      await page.waitForURL(/\/login/);
    }
    const session = {
      access_token: "local-test-only",
      refresh_token: "fixture",
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      user: { id: "test-user", role: "authenticated" },
    };
    await ctx.addCookies([
      {
        name: "sb-127-auth-token",
        value: "base64-" + Buffer.from(JSON.stringify(session)).toString("base64url"),
        url,
      },
    ]);
    await shot("/exercises");
    const search = page.locator('input[type="search"]').first();
    await page.getByText("Cable Fly", { exact: true }).first().click();
    const alias = page.getByLabel("Eigen zoeknaam", { exact: true });
    await alias.fill("Toestel roze");
    await page.getByRole("button", { name: "Bewaar", exact: true }).click();
    await page.getByText("Online en offline bijgewerkt.").waitFor();
    await shot("/exercises");
    await search.fill("roze");
    await page.getByText("Toestel roze").waitFor();
    await page.waitForTimeout(500);
    assert.equal(await page.getByText("Barbell Bench Press", { exact: true }).count(), 0);
    await page.getByText("Toestel roze", { exact: true }).first().click();
    await page.getByText("Zoeknaam wissen").click();
    await page.getByText("Online en offline bijgewerkt.").waitFor();
    assert.equal(await alias.inputValue(), "");
    await shot("/stats?range=30d");
    await page.getByText("Meeste werksets").waitFor();
    await page.getByText("112", { exact: true }).first().waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await page.locator('a[href="/stats?range=3m"]').first().click();
    await page.waitForURL(/range=3m/);
    await page.locator('a[aria-current="page"][href="/stats?range=3m"]').last().waitFor();
    assert.deepEqual(issues, []);
    console.log("Personal exercise search and training overview verified");
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});

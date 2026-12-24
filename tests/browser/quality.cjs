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
    await fetch("http://127.0.0.1:55321/quality-mode");
    for (const path of ["/settings", "/notifications", "/goals"]) {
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
    const tap = (name) => page.getByRole("button", { name, exact: true }).first().click();
    const width = async () =>
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await shot("/notifications");
    await page.getByText("Mijn herinneringen").click();
    await page.getByLabel("Tijd in Brussel").fill("23:45");
    assert.equal(await page.getByRole("button", { name: "Planning bewaren" }).isDisabled(), true);
    await page.getByLabel("Tijd in Brussel").fill("16:45");
    await tap("Zondag");
    await tap("Planning bewaren");
    await page.getByText("Planning bewaard").waitFor();
    await page.reload({ waitUntil: "networkidle" });
    await page.getByText(/Ma · Wo · Vr · Zo · 16:45/).waitFor();
    await width();
    await shot("/notifications?page=51");
    await page.getByText(/Oefening 2501/).waitFor();
    await shot("/goals");
    await page.getByText(/150 kg \/ 125 kg/).waitFor();
    await shot("/settings");
    await page.getByText("Voor testers").click();
    await page.getByText("Snelheid en praktijktest").click();
    await tap("Snelheid meten");
    await page.getByText("Stop en wis tellers").waitFor();
    await tap("Start test");
    await shot("/workout/live");
    await page.locator(".set-editor").first().waitFor();
    await page.addScriptTag({ path: require.resolve("axe-core/axe.min.js") });
    const accessibility = await page.evaluate(async () =>
      (await window.axe.run(document.querySelector(".logger"))).violations
        .filter((v) => ["serious", "critical"].includes(v.impact))
        .map((v) => [v.id, v.nodes.map((n) => n.target)]),
    );
    assert.deepEqual(accessibility, []);
    await page.addStyleTag({ content: "html{font-size:20px!important}" });
    await page.locator(".set-editor").first().waitFor();
    await page.locator(".step-field input").first().focus();
    await page.setViewportSize({ width: 320, height: 475 });
    const boxes = await page
      .locator(".step-field button")
      .evaluateAll((nodes) => nodes.map((el) => el.getBoundingClientRect().width));
    assert.ok(boxes.length && boxes.every((w) => w >= 44));
    await width();
    await tap("Stop test");
    await shot("/settings");
    await page.getByText("Voor testers").click();
    await page.getByText("Snelheid en praktijktest").click();
    await page.getByText(/1 ×/).first().waitFor();
    await tap("Test bewaren");
    await page.getByText(/#1 · Herhaal een set/).waitFor();
    await tap("Stop en wis tellers");
    await page.getByText("Snelheid meten").waitFor();
    assert.deepEqual(issues, []);
    console.log(
      "Personal reminders, last goal and notification, large text, trial, local speed and erasure passed",
    );
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});

const { chromium } = require("playwright");
const assert = require("node:assert/strict");
// Superset block in the logger, individual sets in exercise history, and
// readable colours for both in the dark and the light theme.
(async () => {
  const url = "http://127.0.0.1:3111";
  const browser = await chromium.launch({
    executablePath: process.env.GYM_CHROMIUM_PATH,
    args: ["--no-sandbox"],
  });
  try {
    const ctx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      serviceWorkers: "block",
      reducedMotion: "reduce",
    });
    const page = await ctx.newPage();
    const issues = [];
    page.on("pageerror", (e) => issues.push(e.message));
    page.setDefaultTimeout(13000);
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
    const readable = async (name) => {
      await page.addScriptTag({ path: require.resolve("axe-core/axe.min.js") });
      for (const light of [false, true]) {
        await page.evaluate((v) => document.documentElement.classList.toggle("light", v), light);
        await page.waitForTimeout(250);
        const bad = await page.evaluate(async () =>
          (await window.axe.run(document, { runOnly: ["color-contrast"] })).violations.flatMap(
            (v) => v.nodes.map((n) => n.target.join(" ") + " " + n.any[0]?.message),
          ),
        );
        assert.deepEqual(bad, [], name + (light ? " light" : " dark"));
      }
      await page.evaluate(() => document.documentElement.classList.remove("light"));
    };
    const width = async () =>
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);

    await fetch("http://127.0.0.1:55321/superset-mode");
    await page.goto(url + "/workout/live", { waitUntil: "networkidle" });
    const block = page.getByRole("group", { name: "Superset A" });
    assert.equal(await block.locator("section").count(), 2);
    await block.getByText("Ronde 1/3", { exact: false }).waitFor();
    await width();
    await readable("logger");
    const check = (i) =>
      page.locator("#lift-" + i).getByRole("button", { name: "Set afvinken 1", exact: true });
    await check(0).click();
    assert.equal(await page.getByRole("timer").count(), 0);
    await check(1).click();
    await page.getByRole("timer").waitFor();
    await block.getByText("Ronde 2/3", { exact: false }).waitFor();

    // The exercise below jumps over the pair instead of splitting it.
    await page.locator("#lift-2").locator("button:has(.lucide-ellipsis)").click();
    await page.getByRole("button", { name: /Omhoog|Naar boven/ }).click();
    assert.match(await page.locator("#lift-0").innerText(), /Cable Fly/);
    assert.equal(await block.locator("section").count(), 2);

    await page.getByRole("button", { name: "Focus", exact: true }).click();
    await page.getByLabel("Naar oefening").selectOption("1");
    await page.getByRole("button", { name: /^A2 / }).click();
    assert.equal(await page.locator("section:visible").count(), 1);
    await page.locator("#lift-2").waitFor();
    await width();

    await fetch("http://127.0.0.1:55321/superset-mode?on=0");
    await page.goto(url + "/exercises/ex0", { waitUntil: "networkidle" });
    const first = page.locator("article").first();
    assert.equal(await first.locator("li").count(), 3);
    assert.match(await first.innerText(), /80 kg × 8 reps/);
    await width();
    await readable("history");
    for (const path of ["/dashboard", "/routines/r1", "/stats"]) {
      await page.goto(url + path, { waitUntil: "networkidle" });
      await readable(path);
    }
    assert.deepEqual(issues, []);
    console.log("Superset block, rounds, reordering, set history and theme contrast passed");
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});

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
    const lift = page.locator("#lift-0");
    const tap = (name, root = lift) => root.getByRole("button", { name, exact: true }).click();
    const assertWidth = async () =>
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth),
        page.viewportSize().width,
      );
    const state = () => fetch("http://127.0.0.1:55321/program-state").then((r) => r.json());
    await shot("/start");
    await tap("Geen", page);
    await tap("20 min", page);
    await tap("Woensdag", page);
    await assertWidth();
    assert.equal((await state()).starter, null);
    await tap("Maak dit schema", page);
    await page.waitForURL(/\/routines\//);
    const starter = (await state()).starter;
    assert.deepEqual(
      starter.p_days.map((d) => d.weekday),
      [0, 2, 3],
    );
    assert.equal(starter.p_days[0].items[0].id, "Bodyweight_Squat");
    assert.equal(starter.p_days[0].items.length, 3);
    await shot("/routines/r1");
    const editor = page.locator("details").filter({ hasText: "Meerweekse planning" }).first();
    await editor.locator("summary").first().click();
    await assertWidth();
    const day = editor.locator("h3").filter({ hasText: "Borst & triceps" }).locator("..");
    const count = day.getByLabel("Barbell Bench Press sets");
    const load = day.getByLabel("Barbell Bench Press kg");
    await count.fill("2");
    await load.fill("52.5");
    await tap("Week 4", editor);
    await editor.getByLabel("Kopieer van").selectOption("0");
    await tap("Kopieer naar week 4", editor);
    assert.equal(await load.inputValue(), "52.5");
    await count.fill("1");
    await load.fill("30");
    await tap("Week 1", editor);
    assert.equal(await count.inputValue(), "2");
    await tap("Programma opslaan", editor);
    await editor.getByText("Programma opgeslagen").waitFor();
    await page.reload({ waitUntil: "networkidle" });
    const program = (await state()).program;
    assert.equal(program.weeks[0]["push-0"].weight, 52.5);
    assert.equal(program.weeks[3]["push-0"].weight, 30);
    assert.deepEqual(program.weeks[1], {});
    await page
      .locator('form:has(input[name="day_id"][value="push"]):has(input[name="day_name"]) button')
      .first()
      .click();
    // Er loopt al een training: eerst kiezen, nooit stilletjes een tweede.
    await page.waitForURL(/\/start\/open/);
    await page.getByRole("link", { name: "Verdergaan" }).waitFor();
    await assertWidth();
    assert.equal((await state()).discarded, null);
    await tap("Weggooien en nieuw starten", page);
    await page.waitForURL(/\/workout\/live/);
    assert.equal((await state()).discarded, "in.(live)");
    assert.equal(await page.locator("#weight-0-0").inputValue(), "52.5");
    assert.equal(await lift.locator('[id^="entry-"]').count(), 2);
    await page.locator("#reps-0-0").fill("14");
    await tap("Set afvinken 1");
    await tap("Afronden", page);
    await tap("Opslaan", page.locator("dialog[open]"));
    await page.waitForURL(/workout\/live\/done/);
    const review = page.locator("section").filter({ hasText: "Gepland en uitgevoerd" }).last();
    await review.getByRole("checkbox").first().waitFor();
    assert.equal(await review.locator("input:checked").count(), 0);
    assert.equal((await state()).changes, null);
    await review.locator("label").filter({ hasText: "14 reps" }).getByRole("checkbox").check();
    await tap("Basisschema aanpassen (1)", review);
    await review.getByText("Je basisschema is bijgewerkt.").waitFor();
    assert.deepEqual((await state()).changes, [{ id: "push-0", field: "reps", actual: 14 }]);
    await assertWidth();
    assert.deepEqual(issues, []);
    console.log(
      "Starter, independent weeks, plan-based logging and explicit post-workout changes passed",
    );
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});

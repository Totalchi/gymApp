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
    await shot("/workout/live");
    const mode = async (i, m) => {
      const root = page.locator("#lift-" + i);
      const options = root.getByRole("button", { name: "Setopties", exact: true });
      if ((await options.getAttribute("aria-expanded")) === "false") await options.click();
      await root.getByLabel("Meetwijze").selectOption(m);
    };
    const log = async (i, j) => tap("Set afvinken " + j, page.locator("#lift-" + i));
    await mode(0, "time");
    await log(0, 1);
    await page.locator("#measure-0-0-elapsed_s").waitFor();
    await tap("45 s");
    await tap("Kopieer naar volgende open sets (2)");
    await lift.locator("#entry-0-1").getByText("45 s").waitFor();
    await tap("Ongedaan maken", page);
    await lift.locator("#entry-0-1").getByText(/80 kg/).waitFor();
    await log(0, 1);
    await mode(0, "distance");
    await tap("500 m");
    await lift.getByLabel("Tijd (s), optioneel").fill("120");
    await log(0, 2);
    await mode(0, "sides");
    await lift.getByLabel("Gewicht per kant (kg)").fill("12");
    await lift.getByLabel("Links (reps)").fill("10");
    await lift.getByLabel("Rechts (reps)").fill("8");
    await lift
      .getByText(/216 kg/)
      .first()
      .waitFor();
    await assertWidth();
    await log(0, 3);
    await tap("Nog eens loggen · 12 kg · L 10 / R 8");
    await lift.locator("#entry-0-3").getByText(/L 10/).waitFor();
    await tap("Ongedaan maken", page);
    for (const [i, j, m, w] of [
      [1, 1, "assisted", 20],
      [1, 2, "added", 20],
      [1, 3, "per_hand", 12],
      [2, 1, "combined", 24],
    ]) {
      await mode(i, m);
      await page.locator("#weight-" + i + "-" + (j - 1)).fill(String(w));
      await page.locator("#reps-" + i + "-" + (j - 1)).fill("10");
      if (w !== 20)
        await page
          .locator("#lift-" + i)
          .getByText(/240 kg/)
          .first()
          .waitFor();
      await log(i, j);
      await assertWidth();
    }
    await tap("Afronden", page);
    await tap("Opslaan", page.locator("dialog[open]"));
    await page.waitForURL(/workout\/live\/done/);
    await page
      .getByText(/500 m · 120 s/)
      .first()
      .waitFor();
    await page
      .getByText(/20 kg hulp/)
      .first()
      .waitFor();
    await page
      .getByText(/Werkvolume · 896 kg/)
      .first()
      .waitFor();
    const job = (await (await fetch("http://127.0.0.1:55321/synced")).json()).find(
      (s) => s.p_session === "live",
    );
    assert.deepEqual(
      job.p_sets.map((s) => s.measurement),
      ["time", "distance", "sides", "assisted", "added", "per_hand", "combined"],
    );
    assert.equal(job.p_sets[2].reps, 18);
    assert.equal(job.p_sets[2].right_reps, 8);
    await shot("/exercises/ex0");
    for (const title of ["Tijd", "Afstand", "Snelste 500 m"]) {
      const section = page
        .locator("section")
        .filter({ has: page.getByRole("heading", { name: title, exact: true }) });
      await section.locator("svg").first().waitFor();
      await section.locator("summary").click();
      await section.getByText(/Beste set per training \(2\)/).waitFor();
    }
    await assertWidth();
    assert.deepEqual(issues, []);
    console.log("Set measurements, separate charts, comparison and volume passed");
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});

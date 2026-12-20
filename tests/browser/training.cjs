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
      viewport: { width: 390, height: 844 },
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
    await fetch("http://127.0.0.1:55321/reset-test");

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
    const field = async (id, value) =>
      assert.equal(await page.locator("#" + id).inputValue(), value);
    await shot("/workout/live", "newlift");
    await assertWidth();
    await page.getByText("Meer ▾", { exact: true }).click();
    await tap("Training inkorten", page);
    const dialog = page.locator("dialog[open]");
    await dialog.getByLabel("Triceps Extension").check();
    await dialog.getByRole("button", { name: /overslaan/ }).click();
    await page.locator("#lift-3").waitFor({ state: "detached" });
    assert.match(await page.locator("section").last().innerText(), /Triceps Extension/);
    await tap("Ongedaan maken", page);
    await page.locator("#lift-3").waitFor();
    if (await page.getByText("Training inkorten", { exact: true }).isVisible())
      await page.getByText("Meer ▾", { exact: true }).click();
    await lift.getByLabel("RIR", { exact: true }).first().focus();
    await lift
      .getByText(/Hoeveel herhalingen/)
      .first()
      .waitFor();
    console.log("Time budget, priority, undo and RIR help passed");
    await lift.getByLabel("Gewichtsstap").selectOption("1.25");
    await tap("Verhoog kg 1.25");
    await page.locator("#reps-0-0").fill("11");
    await tap("Kopieer naar volgende sets · Beide");
    assert.match(await page.locator("#entry-0-2").innerText(), /81.25 kg × 11/);
    await tap("Ongedaan maken", page);
    assert.match(await page.locator("#entry-0-2").innerText(), /80 kg × 8/);
    await lift.locator(".lift-tools-toggle").click();
    await lift.getByText("Vergelijk de laatste 3 trainingen").click();
    await lift
      .locator("details")
      .filter({ hasText: "Vergelijk de laatste" })
      .locator("b")
      .first()
      .waitFor();
    await lift.getByText("Vergelijk de laatste 3 trainingen").click();
    await field("weight-0-0", "81.25");
    await lift.getByPlaceholder("Stoel 4, rugsteun 2").fill("Stoel 6");

    await tap("Opwarmreeks toevoegen");
    await page.getByText("0/15 sets", { exact: true }).waitFor();
    await tap("Ongedaan maken", page);
    await tap("Training pauzeren", page);
    await page.waitForTimeout(1750);
    await page.reload({ waitUntil: "networkidle" });
    await tap("Hervatten", page);
    await lift.getByText("Stoel 6").waitFor();
    await tap("Verlaag kg 1.25");
    await field("weight-0-0", "80");
    await page.locator("#lift-1").getByRole("button", { name: "Verhoog kg 2.5" }).waitFor();
    await tap("Focus", page);
    assert.equal(await page.locator("section:visible").count(), 1);
    await tap("Set afvinken 1");

    await lift
      .locator("button")
      .filter({ has: page.locator(".lucide-ellipsis") })
      .click();
    await lift.getByText("Oefening wisselen", { exact: false }).click();
    const picker = page.getByRole("dialog");
    await picker.getByText("Alternatieven voor dezelfde spieren").waitFor();
    await picker.getByRole("button", { name: "Thuis", exact: true }).click();
    await picker.getByText("3 gekozen").waitFor();
    await picker.getByRole("button", { name: "Fitness", exact: true }).click();
    await picker.getByText("Al het materiaal").waitFor();
    await page.locator('[role="dialog"]').getByText("Cable Fly", { exact: true }).click();
    await tap("Alle oefeningen", page);
    assert.match(await page.locator("#entry-0-0").innerText(), /80 kg × 11/);
    assert.match(await page.locator("#lift-1").innerText(), /Cable Fly/);
    await field("weight-1-0", "");
    await page.waitForTimeout(2300);
    await page.reload({ waitUntil: "networkidle" });
    assert.match(await page.locator("#entry-0-0").innerText(), /80 kg × 11/);

    await page.setViewportSize({ width: 320, height: 680 });
    await assertWidth();
    console.log("PASS copy and undo, step, notes, warmups, pause, focus and switch after reload");
    await shot("/history?q=bankdrukken&days=90&state=done", "lift-history");
    await assertWidth();
    await page.locator('a[href="/workout/s0/done"]').first().waitFor();
    await shot("/nutrition?date=2026-10-12", "lift-food");
    await assertWidth();
    await shot("/settings", "lift-profile");
    await assertWidth();
    const username = page.locator('input[name="username"]');
    await username.fill("taken");
    await tap("Opslaan", page);
    await page.getByText(/Deze gebruikersnaam is al bezet/).waitFor();
    assert.equal(await username.inputValue(), "taken");
    await username.fill("available");
    await tap("Opslaan", page);
    await page.getByText("Profiel opgeslagen.").waitFor();
    const res = await ctx.request.get(url + "/api/export");
    assert.equal(res.status(), 200);
    const csv = (await res.text()).trim().split("\n");
    assert.equal(csv.length, 2502);
    assert.ok(csv.at(-1).startsWith("2026-07-15,Leg day,Barbell Bench Press,2501,normal,8,150,"));
    console.log("Search, profile, duplicate name, 2501 CSV rows and Brussels dates passed");
    assert.deepEqual(issues, []);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

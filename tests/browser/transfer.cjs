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

    for (const path of ["/compare", "/transfer"]) {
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
    await shot("/compare?exercise=ex0");
    await width();
    await tap("+ Locatie en toestel toevoegen");
    await page.getByPlaceholder("Fitness of thuis").fill("Gent");
    await page.getByPlaceholder("A4", { exact: true }).fill("A4");
    await page.getByPlaceholder("Met pauze").fill("Rustig");
    await tap("Bewaar");
    await page.getByText("Gent · A4 · Rustig ✎").waitFor();
    await page.reload({ waitUntil: "networkidle" });
    await page.getByLabel("Toestel", { exact: false }).first().selectOption("A4");
    await page.getByText("Grafiek vanaf twee metingen.").waitFor();
    await tap("Filters wissen");
    await width();
    await shot("/transfer");
    const jpg = await page.evaluate(() => document.createElement("canvas").toDataURL("image/jpeg"));
    const writes = [];
    await page.route("**/storage/v1/object/**", (route) => {
      const req = route.request();
      const headers = {
        "access-control-allow-origin": "*",
        "access-control-allow-headers": "*",
        "access-control-allow-methods": "POST,GET,OPTIONS",
      };
      if (req.method() === "GET")
        return route.fulfill({
          headers,
          contentType: "image/jpeg",
          body: Buffer.from(jpg.split(",")[1], "base64"),
        });
      if (req.method() === "POST") writes.push(req.url());
      return route.fulfill({ headers, json: { Key: "test" } });
    });
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      tap("Back-up downloaden"),
    ]);
    const backup = JSON.parse(
      await require("node:fs/promises").readFile(await download.path(), "utf8"),
    );
    assert.equal(backup.counts.goals, 1);
    assert.equal(backup.photos["test-user/abc.jpg"], jpg);
    await tap("Herstellen");
    const upload = (name, text) =>
      page.locator('input[type="file"]:enabled').setInputFiles({
        name,
        buffer: Buffer.from(text),
        mimeType: name.endsWith("csv") ? "text/csv" : "application/json",
      });
    await upload("gym.json", JSON.stringify(backup));
    await page.getByText("Er ontbreken geen gegevens.").waitFor();
    backup.data.goals.push({ id: "new" });
    backup.counts.goals++;
    backup.data.progress_photos.push({
      id: "newPhoto",
      path: "test-user/def.jpg",
      taken_on: "2026-03-02",
    });
    backup.photos["test-user/def.jpg"] = jpg;
    backup.counts.progress_photos++;
    const custom =
      "https://project.supabase.co/storage/v1/object/public/exercise-images/test-user/xyz.jpg";
    backup.data.exercises.push({ id: "custom_1", image_urls: [custom] });
    backup.photos[custom] = jpg;
    backup.counts.exercises++;
    await upload("gym.json", JSON.stringify(backup));
    await page.getByText("Ik heb het voorbeeld gecontroleerd").waitFor();
    assert.equal(await page.getByRole("button", { name: "Nu herstellen" }).isDisabled(), true);
    await page.getByText("Ik heb het voorbeeld gecontroleerd").click();
    await tap("Nu herstellen");
    await page.getByText(/Hersteld. Alle aantallen/).waitFor();
    assert.equal(writes.length, 1);
    assert.match(writes[0], /gym-progress-private\/test-user\//);
    await tap("CSV inlezen");
    const csv = "datum,dag,oefening,set,reps,gewicht\n2026-01-03,Push,Barbell Bench Press,1,6,40";
    await upload("test.csv", csv.replace("Barbell Bench Press", "Unknown"));
    await page.getByText(/Onbekende of dubbelzinnige/).waitFor();
    assert.equal(await page.getByRole("button", { name: "Trainingen toevoegen" }).count(), 0);
    await upload("test.csv", csv);
    await page.getByText("Ik heb het voorbeeld gecontroleerd").click();
    await width();
    await tap("Trainingen toevoegen");
    await page.getByText(/Trainingen geïmporteerd · 1/).waitFor();
    await upload("test.csv", csv);
    await page.getByText(/Mogelijke dubbels overgeslagen · 1/).waitFor();
    assert.equal(await page.getByRole("button", { name: "Trainingen toevoegen" }).count(), 0);
    assert.deepEqual(issues, []);
    console.log(
      "Compare, label persistence, archive download, restore confirmation, CSV preview, import and replay passed",
    );
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});

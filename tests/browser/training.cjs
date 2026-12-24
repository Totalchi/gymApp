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
    await tap("Setopties");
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

    await page.evaluate(() =>
      localStorage.setItem(
        "gymapp-plates-kg:gym:test-user",
        JSON.stringify({ bar: 20, plates: [20, 15], limits: { 20: 1, 15: 1 } }),
      ),
    );
    await lift.getByLabel("Gebruik mijn stang en schijven").check();
    await lift.getByText("1 × 20", { exact: true }).waitFor();
    await lift.getByText("20 kg", { exact: true }).first().waitFor();
    await lift.getByText(/Je werkgewicht past niet/).waitFor();
    await tap("Opwarmreeks toevoegen");
    await field("weight-0-0", "20");
    assert.match(await page.locator("#entry-0-1").innerText(), /60 kg/);
    await page.getByText("0/14 sets", { exact: true }).waitFor();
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
    await tap("Nog eens loggen · 80 kg × 10");
    await page.getByText("2/13 sets", { exact: true }).waitFor();
    await tap("Ongedaan maken", page);
    await page.getByText("1/12 sets", { exact: true }).waitFor();
    await shot("/menu", "logout-check");
    await tap("Menu aanpassen", page);
    await tap("Vastzetten · Jouw week", page);
    await tap("Verbergen · Voeding", page);
    await tap("Bekijk menu", page);
    await page.reload({ waitUntil: "networkidle" });
    await page.getByText("Vastgezet", { exact: true }).waitFor();
    // Voeding staat standaard onder "Meer onderdelen"; nog eens tikken toont het gewoon.
    await page.locator('a[href="/nutrition"]').waitFor({ state: "visible" });
    await assertWidth();
    await tap("Menu aanpassen", page);
    await tap("Herstel standaard", page);
    await tap("Bekijk menu", page);
    assert.equal(await page.locator('a[href="/nutrition"]').isVisible(), false);
    await page.getByText(/Meer onderdelen/).click();
    await page.locator('a[href="/nutrition"]').waitFor({ state: "visible" });
    console.log("Pinned and hidden modules persisted, defaults restored");
    await tap("Uitloggen", page);
    await page.getByText(/onafgewerkt/).waitFor();
    await tap("Annuleren", page);
    console.log("Inventory preview, adjacent reps, undo and sign-out warning passed");
    await shot("/planning", "calendar");
    await assertWidth();
    await page.getByRole("button", { name: /Full body test.*Verschuif/ }).click();
    const modal = page.locator("#change-plan");
    await modal.getByLabel("Ook de rest van die week").check();
    await modal.getByLabel("Alleen deze training").check();
    const today = new Intl.DateTimeFormat("sv-SE", {
      timeZone: "Europe/Brussels",
    }).format(new Date());
    await modal.locator("input[type=date]").fill(today);
    await assertWidth();
    await tap("Wijzigingen opslaan", modal);
    await page.getByText(/Datums aangepast/).waitFor();
    await page.reload({ waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Verschuif Full body test · " + today }).waitFor();
    await page
      .getByRole("button", {
        name: /Laatste verschuiving terugdraaien · Full body/,
      })
      .click();
    await tap("Datums herstellen", modal);
    await page.getByText("Oorspronkelijke datums hersteld.").waitFor();
    await page.reload({ waitUntil: "networkidle" });
    await page.getByRole("button", { name: /Full body test.*Verschuif/ }).waitFor();
    const periodPanel = page.locator("#compare");
    const period = (days) => periodPanel.getByRole("link", { name: days + " dagen", exact: true });
    const dates = () => periodPanel.locator("thead").innerText();
    const weekDates = await dates();
    for (const days of [28, 7, 28]) {
      await period(days).evaluate((link) => link.scrollIntoView({ block: "center" }));
      await period(days).click();
      await page.waitForURL((url) => url.searchParams.get("span") === String(days));
      await periodPanel
        .getByText("Vergelijking over " + days + " dagen")
        .waitFor({ state: "attached" });
      assert.equal(await period(days).getAttribute("aria-current"), "page");
      assert.equal((await dates()) === weekDates, days === 7);
    }
    await assertWidth();
    assert.ok((await page.locator('#compare a[href^="/workout/"]').count()) > 0);
    console.log("Mobile calendar, preview, move, undo, persistence and period links passed");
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
    const openMenu = async (name) => {
      const menu = page.locator("details.more-menu").filter({
        has: page.locator('summary[aria-label="Opties · ' + name + '"]'),
      });
      if (!(await menu.evaluate((el) => el.open))) await menu.locator("summary").click();
    };
    await shot("/routines/r1", "builder");
    await assertWidth();
    await openMenu("Borst & triceps");
    await tap("Borst & triceps · Omlaag", page);
    await page.getByText(/Verplaatsen niet bevestigd/).waitFor();
    assert.match(await page.locator("main section").first().innerText(), /Borst & triceps/);
    await openMenu("Borst & triceps");
    await tap("Borst & triceps · Omlaag", page);
    await page.getByText("Opgeslagen op plaats 2").first().waitFor();
    await page.reload({ waitUntil: "networkidle" });
    assert.match(await page.locator("main section").first().innerText(), /Rug & biceps/);
    const top = page.locator("main section").first();
    await top.getByRole("button", { name: /^Barbell Bench Press \d/ }).click();
    await tap("Barbell Bench Press · Omlaag", top);
    await top.getByText("Opgeslagen op plaats 2").first().waitFor();
    await page.reload({ waitUntil: "networkidle" });
    assert.match(
      await top.locator("form:has(button[aria-expanded])").first().innerText(),
      /Incline Dumbbell Press/,
    );
    async function verifyRotation(label, next) {
      const button = page.getByRole("button", { name: label, exact: true });
      await button.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
      const [saved] = await Promise.all([
        page.waitForResponse(
          (res) => res.url().includes("/rest/v1/routines?") && res.request().method() === "PATCH",
        ),
        button.click(),
      ]);
      assert.equal(saved.ok(), true);
      assert.equal(saved.request().postDataJSON().rotate_days, next === "Gebruik weekdagen");
      await page.getByRole("button", { name: next, exact: true }).waitFor();
    }
    await verifyRotation("Volg vaste volgorde", "Gebruik weekdagen");
    await verifyRotation("Gebruik weekdagen", "Volg vaste volgorde");
    await page.reload({ waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Volg vaste volgorde", exact: true }).waitFor();
    console.log("Builder move, rollback, rotation toggle and reload passed");
    await shot("/goals", "targets");
    await assertWidth();
    const targetForm = page.locator('form:has(select[name="kind"])');
    await targetForm.locator("select[name=kind]").selectOption("load_reps");
    await targetForm.locator("select[name=exercise_id]").selectOption("ex0");
    await targetForm.locator("input[name=target]").fill("85");
    const goalSaved = page.waitForResponse(
      (res) => res.url() === url + "/goals" && res.request().method() === "POST",
    );
    await targetForm.locator("button[type=submit]").click();
    assert.equal((await goalSaved).ok(), true);
    await page.getByText("Doel opgeslagen.").waitFor();
    assert.equal(await targetForm.locator("select[name=kind]").inputValue(), "weekly");
    assert.equal(await targetForm.locator("input[name=target]").inputValue(), "3");
    assert.equal(await targetForm.locator("input[name=target_reps]").count(), 0);
    await page.getByText("Barbell Bench Press · ≥ 8 reps").waitFor();
    await page.getByText("80 kg / 85 kg").waitFor();
    console.log("Actual working-set targets passed");
    await shot("/settings", "switch");
    await page
      .locator("label")
      .filter({ has: page.locator('input[value="lb"]') })
      .click();
    page.once("dialog", (dialog) => dialog.accept());
    await tap("Opslaan", page);
    await page.getByText("Profiel opgeslagen.").waitFor();
    await ctx.clearCookies();
    await ctx.addCookies([
      {
        name: "sb-127-auth-token",
        value: "base64-" + Buffer.from(JSON.stringify(session)).toString("base64url"),
        url,
      },
    ]);
    await page.evaluate(() => localStorage.clear());
    await fetch("http://127.0.0.1:55321/reset-test");
    await shot("/workout/live", "lb");
    await field("weight-0-0", "176.37");
    await page.locator("#reps-0-0").fill("11");
    await tap("Set afvinken 1");
    await page.locator("#weight-0-1").fill("175");
    await tap("Set afvinken 2");
    await tap("Afronden", page);
    await tap("Opslaan", page.locator("dialog[open]"));
    await page.waitForURL(/workout\/live\/done/);
    await page
      .getByText(/176,(37|4) lb/)
      .first()
      .waitFor();
    await assertWidth();
    const uploaded = (await (await fetch("http://127.0.0.1:55321/synced")).json()).find(
      (s) => s.p_session === "live",
    );
    assert.equal(uploaded.p_sets[0].weight, 80);
    assert.equal(uploaded.p_sets[1].input_unit, "lb");
    assert.ok(Math.abs(uploaded.p_sets[1].weight - 79.37866475) < 1e-8);
    await page.getByText("Maak een schema van deze training").click();
    await page.locator('input[name="sets0"]').fill("4");
    await tap("Schema aanmaken", page);
    await page.waitForURL(/routines\//);
    const plan = await (await fetch("http://127.0.0.1:55321/planned")).json();
    assert.deepEqual(plan.p_items, [{ id: "ex0", sets: 4, reps: 11, position: 0 }]);
    await shot("/body", "metrics");
    await page.getByText("Evolutie van je metingen").waitFor();
    await assertWidth();
    console.log("Unit switch, original kg preserved, lb upload, routine copy and trends passed");
    const unavailable = await ctx.request.get(
      url + "/api/progress-photo/10000000-0000-0000-0000-000000000001",
    );
    assert.equal(unavailable.status(), 404);
    assert.ok(unavailable.headers()["cache-control"].includes("no-store"));
    const photoPicker = page.locator('input[type="file"]');
    const uploadPhoto = page.getByRole("button", { name: "Foto toevoegen" });
    await photoPicker.setInputFiles({
      name: "broken.jpg",
      mimeType: "image/jpeg",
      buffer: Buffer.from("invalid"),
    });
    await page.getByText(/Kan dit bestand niet openen/).waitFor();
    assert.equal(await uploadPhoto.isDisabled(), true);
    const png = await page.evaluate(
      () => document.createElement("canvas").toDataURL().split(",")[1],
    );
    await photoPicker.setInputFiles({
      name: "private.png",
      mimeType: "image/png",
      buffer: Buffer.concat([
        Buffer.from(png, "base64"),
        Buffer.alloc(5 * 1024 * 1024),
        Buffer.from("test-private-marker"),
      ]),
    });
    await page.getByText("Kopie klaar om te uploaden.").waitFor();
    await uploadPhoto.click();
    await page.getByText("Foto opgeslagen.").waitFor();
    await page.locator('img[src*="/api/progress-photo/"]').first().waitFor({ state: "attached" });
    const { lastPhoto, progressPhotos } = await (
      await fetch("http://127.0.0.1:55321/photo-check")
    ).json();
    assert.ok(lastPhoto.bytes > 0 && lastPhoto.bytes < 4000000);
    assert.ok(lastPhoto.jpeg && !lastPhoto.original);
    assert.equal(progressPhotos[0].shared_with_coach, false);
    assert.equal(progressPhotos[0].url, "/api/progress-photo/" + progressPhotos[0].id);
    console.log("Invalid file, local photo conversion and private upload passed");
    await photoPicker.setInputFiles({
      name: "second.png",
      mimeType: "image/png",
      buffer: Buffer.from(png, "base64"),
    });
    await page.getByText("Kopie klaar om te uploaden.").waitFor();
    await uploadPhoto.click();
    const compare = page.getByRole("button", { name: "Vergelijk twee foto’s" });
    await compare.click();
    await page.locator("#photo-pair img").first().scrollIntoViewIfNeeded();
    await page.waitForFunction(
      () =>
        document.querySelectorAll("#photo-pair img").length === 2 &&
        Array.from(document.querySelectorAll("#photo-pair img")).every(
          (x) => x.naturalWidth === 300,
        ),
    );
    assert.equal(await compare.getAttribute("aria-expanded"), "true");
    const pair = await page
      .locator("#photo-pair img")
      .evaluateAll((images) => images.map((img) => img.src));
    assert.equal(new Set(pair).size, 2);
    await compare.click();
    await page.locator("#photo-pair").waitFor({ state: "hidden" });
    console.log("Both private images loaded correctly in compare mode");
    assert.deepEqual(issues, []);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

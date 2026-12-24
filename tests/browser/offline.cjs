const { chromium } = require("playwright");
const assert = require("node:assert/strict");
(async () => {
  const url = "http://127.0.0.1:3112";
  // A browser may apply its offline emulation to tabs but leave the service
  // worker online. Cut the actual loopback connection for both as well.
  const net = require("node:net");
  let disconnected = false;
  let stalled = false;
  const clients = new Set();
  const link = net.createServer((socket) => {
    if (disconnected) {
      socket.destroy();
      return;
    }
    clients.add(socket);
    if (stalled) {
      // Verbonden, maar er komt nooit een antwoord.
      socket.on("close", () => clients.delete(socket));
      socket.on("error", () => socket.destroy());
      return;
    }
    const upstream = net.connect(3111, "127.0.0.1");
    socket.on("close", () => {
      clients.delete(socket);
      upstream.destroy();
    });
    socket.on("error", () => socket.destroy());
    upstream.on("error", () => socket.destroy());
    upstream.on("close", () => socket.destroy());
    socket.pipe(upstream).pipe(socket);
  });
  await new Promise((resolve) => link.listen(3112, "127.0.0.1", resolve));
  const browser = await chromium.launch({
    executablePath: process.env.GYM_CHROMIUM_PATH,
    args: ["--no-sandbox"],
  });
  try {
    const ctx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      serviceWorkers: "allow",
      locale: "nl-BE",
    });
    const offline = async (enabled) => {
      disconnected = enabled;
      if (enabled) for (const client of clients) client.destroy();
      await ctx.setOffline(enabled);
    };
    let page = await ctx.newPage();
    const errors = [];
    page.setDefaultTimeout(12000);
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
    const observe = () => {
      page.on("pageerror", (e) => errors.push(e.message));
    };
    observe();
    const get = () => fetch("http://127.0.0.1:55321/synced").then((r) => r.json());
    const until = async (n) => {
      for (let i = 0; i < 80; i++) {
        if ((await get()).length === n) return;
        await page.waitForTimeout(140);
      }
      throw Error("sync timed out");
    };
    const finish = async () => {
      await page.getByText("Afronden", { exact: true }).click();
      await page.locator("dialog").getByRole("button", { name: "Opslaan" }).click();
      await page.getByText("Op dit toestel bewaard", { exact: true }).waitFor();
    };
    const cold = async (path = "/dashboard") => {
      await page.close();
      page = await ctx.newPage();
      page.setDefaultTimeout(9000);
      observe();
      await page.goto(url + path, { waitUntil: "domcontentloaded" });
      await page.waitForURL(/\/offline(?:\?|$)/);
      await page.locator("#training-shell").waitFor({ state: "attached" });
      await page.waitForTimeout(700);
      console.log("COLD", page.url(), (await page.innerText("body")).slice(0, 225));
    };
    await page.goto(url + "/dashboard", { waitUntil: "networkidle" });
    console.log(
      await page.evaluate(async () => [
        document.cookie.includes("gym-owner="),
        Boolean(navigator.serviceWorker.controller),
        await caches.keys(),
        document.body.innerText.slice(0, 130),
      ]),
    );
    await page.getByText("Klaar voor offline trainen").waitFor();
    const assets = await page.evaluate(async () => {
      let keys = await caches.keys();
      return (
        await Promise.all(
          keys.map(async (k) =>
            (await (await caches.open(k)).keys()).map((q) => new URL(q.url).pathname),
          ),
        )
      ).flat();
    });
    assert.ok(
      !assets.some(
        (a) => a.includes("/api/") || a.includes("/dashboard") || a.startsWith("/workout/"),
      ),
    );
    console.log("No private pages in cache", assets.length);
    const jpeg = await page.evaluate(
      () => document.createElement("canvas").toDataURL("image/jpeg").split(",")[1],
    );
    let tries = 0;
    await page.route("https://raw.githubusercontent.com/**", (route) =>
      route.fulfill({
        status: ++tries === 2 ? 503 : 200,
        contentType: "image/jpeg",
        body: Buffer.from(jpeg, "base64"),
        headers: { "access-control-allow-origin": "*" },
      }),
    );
    await page.goto(url + "/offline", { waitUntil: "networkidle" });
    const downloadPhotos = page.getByText("Download foto’s van mijn schema");
    await page.getByText(/2 foto’s te downloaden/).waitFor();
    assert.equal(tries, 0);
    await downloadPhotos.click();
    await page.getByText(/Foto’s ongewijzigd/).waitFor();
    assert.equal(await page.getByText("Alleen foto’s wissen").count(), 0);
    await downloadPhotos.click();
    await page.getByText("Foto’s offline beschikbaar").waitFor();
    assert.equal(tries, 4);
    await offline(true);
    await cold();

    await page
      .getByRole("button", { name: /Push .*Borst/ })
      .first()
      .click();
    await page.locator("#lift-0").waitFor();
    await page.locator('#lift-1 img[src^="blob:"]').waitFor();
    await page.locator("#lift-1").getByTitle("Bekijk foto's en uitleg").click();
    await page.getByText("Schuin bankdrukken met halters").waitFor();
    assert.ok((await page.locator('img[src^="blob:"]').count()) >= 3);
    await page.getByRole("button", { name: "Sluiten", exact: true }).last().click();
    assert.equal(await page.locator("#weight-0-0").inputValue(), "80");
    await page.locator("#reps-0-0").fill("11");
    await page.locator('[aria-label="Set afvinken 1"]').first().click();
    await page.locator(".rest-strip").waitFor();
    await page.locator("textarea").fill("mid offline test");
    await page.waitForTimeout(250);
    await cold();
    await page.getByText("Hervatten").first().click();
    await page.locator(".rest-strip").waitFor();
    assert.match(await page.locator("#entry-0-0").innerText(), /80 kg × 11/);

    const firstLift = page.locator("#lift-0");
    await firstLift.getByRole("button", { name: "Setopties", exact: true }).click();
    await firstLift.getByLabel("Meetwijze").selectOption("time");
    await firstLift.getByRole("button", { name: "45 s", exact: true }).click();
    await firstLift.getByLabel("Set afvinken 2").click();
    await firstLift.getByLabel("Meetwijze").selectOption("distance");
    await firstLift.getByRole("button", { name: "500 m", exact: true }).click();
    await firstLift.getByLabel("Tijd (s), optioneel").fill("120");
    await firstLift.getByLabel("Set afvinken 3").click();
    await page.waitForTimeout(300);
    await cold();
    await page.getByText("Hervatten").first().click();
    await page.locator("#entry-0-2").getByText("500 m · 120 s").waitFor();
    await finish();

    await page.getByText("Alleen foto’s wissen").click();
    await page.getByText(/2 foto’s te downloaden/).waitFor();
    await page.getByText("Bekijk sets of maak een back-up").click();
    await page.getByText("mid offline test").waitFor();
    const download = page.waitForEvent("download");
    await page.getByText("Account en toestelopslag").click();
    assert.equal(
      await page.getByRole("button", { name: "Lokale download wissen" }).isDisabled(),
      true,
    );
    await page.getByText("Account en toestelopslag").click();
    await page.getByText("Back-up opslaan").click();
    const buffer = await require("node:fs/promises").readFile(await (await download).path());
    const data = JSON.parse(buffer);
    assert.equal(data.job.sets[0].reps, 11);
    assert.equal(data.job.sets[1].elapsed_s, 45);
    assert.equal(data.job.sets[2].distance_m, 500);
    const upload = async (content) =>
      page
        .locator('input[type="file"]')
        .setInputFiles({ name: "training.json", mimeType: "application/json", buffer: content });
    await upload(buffer);
    await page.getByText("Deze training staat al op dit toestel.").waitFor();
    await upload(
      Buffer.from(JSON.stringify({ ...data, job: { ...data.job, owner: "other-user" } })),
    );
    await page.getByText(/Herstellen mislukt/).waitFor();
    console.log("Offline plan, timer, notes, resume and finish verified");
    await page.getByText("Vrije training starten").click();
    await page.getByText("+ Oefening toevoegen", { exact: true }).first().click();
    await page.locator('[type="search"]').fill("rood toestel");
    await page.getByText("Rood toestel 8").waitFor();
    await page
      .locator('[role="dialog"]')
      .getByText("Cable Fly")
      .waitFor({ state: "detached", timeout: 5000 });
    await page.locator('[type="search"]').fill("bankdrukken");
    await page.locator('[role="dialog"]').getByText("Barbell Bench Press", { exact: true }).click();
    await page.locator("#weight-0-0").waitFor();
    await page.locator("#weight-0-0").fill("90");
    await page.locator("#reps-0-0").fill("7");
    await page.locator('[aria-label="Set afvinken 1"]').first().click();
    await finish();
    await cold();
    assert.deepEqual(await get(), []);
    const cookies = await ctx.cookies();
    await ctx.clearCookies();
    await cold("/offline");
    assert.doesNotMatch(await page.innerText("body"), /Barbell|Borst|630|880/);
    const alt = { ...session, user: { id: "other-user", role: "authenticated" } };
    await ctx.addCookies([
      {
        name: "sb-127-auth-token",
        value: "base64-" + Buffer.from(JSON.stringify(alt)).toString("base64url"),
        url,
      },
    ]);
    await cold("/offline");
    assert.doesNotMatch(await page.innerText("body"), /Barbell|Borst|630|880/);
    await ctx.clearCookies();
    await ctx.addCookies(cookies);
    await cold();
    console.log("Account isolation and logout ok");
    await offline(false);
    await until(2);
    await page.getByText("Training gesynchroniseerd").waitFor();
    const jobs = await get();
    assert.equal(jobs.find((j) => j.p_day === "push").p_notes, "mid offline test");
    assert.equal(jobs.find((j) => !j.p_day).p_sets[0].weight, 90);
    const tracked = jobs.find((j) => j.p_day === "push").p_sets;
    const plan = jobs.find((j) => j.p_day === "push").p_targets;
    assert.equal(plan.entries[0].original.sets, 3);
    assert.equal(plan.entries[0].exercise_id, "ex0");
    assert.equal(tracked[1].elapsed_s, 45);
    assert.equal(tracked[1].reps, null);
    assert.equal(tracked[2].elapsed_s, 120);
    assert.equal(tracked[2].distance_m, 500);
    assert.notEqual(jobs[0].p_session, jobs[1].p_session);
    // Restore the exported file once the original has reached the server.
    page.once("dialog", (dialog) => dialog.accept());
    await upload(buffer);
    await page.getByText("Teruggezet in de wachtrij.").waitFor();
    await page.getByText("Op dit toestel bewaard", { exact: true }).waitFor({ state: "hidden" });
    assert.equal((await get()).length, 2);
    await page.getByText("Account en toestelopslag").click();
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: "Lokale download wissen" }).click();
    await page.getByText("Naar Vandaag", { exact: true }).first().waitFor();
    await page.goto(url + "/dashboard", { waitUntil: "networkidle" });
    await page.getByText("Klaar voor offline trainen").waitFor();
    console.log("Download removal blocked while queued, then removed and refreshed");
    console.log("Backup, wrong account, duplicate and replay passed");
    console.log(
      "Two sessions auto-synced after cold start",
      jobs.map((j) => j.p_session),
    );
    await fetch("http://127.0.0.1:55321/reset-test");
    await page.goto(url + "/workout/live", { waitUntil: "networkidle" });
    await page.locator("#reps-0-0").fill("13");
    await page.locator('[aria-label="Set afvinken 1"]').first().click();
    await page.waitForTimeout(2100);
    await offline(true);
    await page.locator("textarea").fill("was online");
    await page.waitForTimeout(250);
    await cold("/workout/live");
    await page.locator("#entry-0-0").waitFor();
    assert.match(await page.locator("#entry-0-0").innerText(), /80 kg × 13/);
    await finish();
    await offline(false);
    await until(3);
    const last = (await get()).find((j) => j.p_session === "live");
    assert.equal(last.p_notes, "was online");
    assert.equal(last.p_new, false);
    // Een verbinding die hangt mag je training niet blokkeren.
    await page.goto(url + "/dashboard", { waitUntil: "networkidle" });
    await page.getByText("Klaar voor offline trainen").waitFor();
    stalled = true;
    for (const client of clients) client.destroy();
    const start = Date.now();
    await page.goto(url + "/dashboard", { waitUntil: "commit" });
    await page.waitForURL(/\/offline\?slow=1/);
    await page.getByText(/Je verbinding is traag/).waitFor();
    assert.ok(Date.now() - start >= 5500);
    stalled = false;
    for (const client of clients) client.destroy();
    await page.getByRole("link", { name: "Vandaag" }).click();
    await page.waitForURL(/\/dashboard\?wait=1/);
    console.log("Stalled connection opened the downloaded training");
    console.log("Online to offline to online with same session id passed");
    assert.deepEqual(errors, []);
  } finally {
    link.close();
    for (const client of clients) client.destroy();
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exit(1);
});

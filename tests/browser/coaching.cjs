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
    await fetch("http://127.0.0.1:55321/coach-mode");

    for (const path of [
      "/history",
      "/workout/live",
      "/workout/past/done",
      "/coach",
      "/coach/client",
      "/coach/review/completed",
    ]) {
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
    await shot("/workout/past/done");
    const file = await page.locator("a[download='GymApp.gymworkout']").getAttribute("href");
    const payload = JSON.parse(decodeURIComponent(file.split(",")[1]));
    assert.deepEqual(Object.keys(payload).sort(), ["id", "seconds", "start"]);
    assert.equal(payload.id, "past");
    assert.ok(payload.seconds > 0 && payload.start > 0);
    await tap("Te zwaar");
    await page.getByLabel("Optionele toelichting").fill("Rust nodig");
    await tap("Privé bewaren");
    await page.getByText("Privé bewaard").waitFor();
    await page.reload({ waitUntil: "networkidle" });
    await page.getByText("Rust nodig").waitFor();
    await page.locator("#evaluation").getByRole("button", { name: "Aanpassen" }).click();
    await page.getByLabel("Wie mag deze evaluatie lezen?").selectOption("mentor");
    await page.getByLabel("Feedback vragen").check();
    await tap("Delen met Milan");
    await page.getByText(/Gedeeld met Milan/).waitFor();
    await tap("Delen stoppen");
    await page.getByText("Privé bewaard").waitFor();
    await page.getByText("Videofeedback · Pilot").click();
    await page.getByLabel("Oefening voor video").selectOption("ex0");
    await page.getByLabel("Ontvanger van video").selectOption("mentor");
    const upload = page.getByLabel("Video kiezen");
    await upload.setInputFiles({
      name: "broken.mp4",
      mimeType: "video/mp4",
      buffer: Buffer.from("invalid"),
    });
    await page.getByText(/kan dit fragment niet afspelen/).waitFor();
    assert.ok(await page.getByRole("button", { name: "Video delen met Milan" }).isDisabled());
    await upload.setInputFiles(await require("./clip.cjs")(page));
    await page.getByLabel("Videovoorbeeld").waitFor();
    await tap("Video delen met Milan");
    await page.getByText("Video verwijderen", { exact: true }).waitFor({ state: "attached" });
    if (!(await page.getByText("Video verwijderen", { exact: true }).isVisible()))
      await page.getByText("Videofeedback · Pilot").click();
    await tap("Video bekijken");
    await page.waitForFunction(() => document.querySelector("video")?.videoWidth === 96);
    await tap("Video sluiten");
    await tap("Video verwijderen");
    await page.getByText("Video verwijderen", { exact: true }).waitFor({ state: "detached" });
    await width();
    await shot("/coach");
    await page.getByText("Wat ziet Milan?").click();
    await page.getByLabel("Lichaamsmetingen en bijbehorende notities").check();
    await tap("Delen bewaren");
    await page.getByText("Opgeslagen", { exact: true }).waitFor();
    await width();
    await page.reload({ waitUntil: "networkidle" });
    assert.equal(
      await page.getByLabel("Lichaamsmetingen en bijbehorende notities").isChecked(),
      true,
    );
    await page.getByText("Controleer mijn techniek").click();
    await page.waitForURL(/coach\/review\/completed/);
    const network = [];
    const note = (kind) => (r) => {
      const status = kind === "response" ? r.status() : r.method();
      if (/coach/.test(r.url())) network.push([Date.now(), kind, status, r.url()].join(" "));
    };
    const refreshed = [];
    page.on("response", async (r) => {
      if (/_rsc/.test(r.url())) refreshed.push(await r.text().catch(String));
    });
    for (const kind of ["request", "response", "requestfailed"]) page.on(kind, note(kind));
    await page.getByLabel("Oefening of set").selectOption("1");
    await page.getByLabel("Feedback", { exact: true }).fill("Controleer je startpositie");
    await tap("Feedback versturen");
    // The typed text is also in the textarea, so wait for the confirmation itself.
    await page.getByText("Feedback verstuurd", { exact: true }).waitFor();
    await page
      .getByText("Controleer je startpositie", { exact: true })
      .waitFor()
      .catch(async (err) => {
        const stored = await fetch(
          "http://127.0.0.1:55321/rest/v1/coach_feedback?session_id=eq.completed",
        ).then((r) => r.text());
        const has = () => page.getByText("Controleer je startpositie", { exact: true }).count();
        console.log(network.join("\n"), "\nstored", stored, "\nshown", await has());
        console.log(
          "refresh",
          refreshed.map((b) => b.includes("Controleer je startpositie")),
        );
        await page.reload({ waitUntil: "networkidle" });
        console.log("after reload", await has());
        throw err;
      });
    await width();
    await shot("/coach");
    await page.getByText(/Feedback nog niet gelezen/).waitFor();
    assert.equal(await page.getByText("Controleer mijn techniek").count(), 0);
    await shot("/workout/live");
    await page.getByText("Feedback van je coach", { exact: true }).first().click();
    await page.getByText("Houd je polsen recht").waitFor();
    await tap("Markeer als gelezen");
    await shot("/routines/r1");
    await page.getByText(/3 × 8 · 75 kg/).waitFor();
    await page.getByText(/3 × 8 · 80 kg/).waitFor();
    await width();
    assert.deepEqual(issues, []);
    console.log(
      "Coaching: private rating, sharing, video deletion, review tasks, set feedback and change history passed",
    );
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});

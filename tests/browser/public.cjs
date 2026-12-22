const { chromium } = require("playwright");
const assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.GYM_CHROMIUM_PATH,
    args: ["--no-sandbox"],
  });
  try {
    const ctx = await browser.newContext({
      viewport: { width: 320, height: 755 },
      locale: "nl-BE",
    });
    const page = await ctx.newPage();
    const failures = [],
      writes = [];
    page.on("pageerror", (e) => failures.push(e.message));
    ctx.on("request", (r) => {
      if (r.method() !== "GET") writes.push(r.url());
    });
    page.setDefaultTimeout(16000);
    const tap = (name) => page.getByRole("button", { name, exact: true }).click();
    const width = async () =>
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    const url = "http://127.0.0.1:3111/test";
    await page.goto(url, { waitUntil: "networkidle" });
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    await width();
    await tap("Begin de test");
    await tap("Start opdracht");
    await page.getByRole("button", { name: /Nog eens loggen.*40.*8/ }).click();
    await page.getByText(/Gelukt/).waitFor();
    await tap("Volgende opdracht");
    await tap("Start opdracht");
    await tap("Oefening wisselen");
    const picker = page.getByRole("dialog");
    await picker.waitFor();
    assert.equal(await picker.evaluate((el) => el.contains(document.activeElement)), true);
    await page.keyboard.press("Shift+Tab");
    assert.equal(await picker.evaluate((el) => el.contains(document.activeElement)), true);
    await picker.getByText("Chest press", { exact: true }).click();
    await tap("Volgende opdracht");
    await tap("Start opdracht");
    await page.getByText(/Klaar voor offline gebruik/).waitFor();
    await ctx.setOffline(true);
    await tap("Test heropenen");
    await tap("Training hervatten");
    await page.addStyleTag({ content: "html{font-size:20px!important}" });
    await width();
    await tap("Set afvinken 2");
    await page.getByText(/Offline hervat\./).waitFor();
    await ctx.setOffline(false);
    await tap("Volgende opdracht");
    await tap("Start opdracht");
    await page.locator("input[type=file]").setInputFiles(await require("./clip.cjs")(page));
    await page.waitForFunction(() => document.querySelector("video")?.videoWidth === 96);
    await tap("Video verwijderen");
    await tap("Bekijk resultaat");
    await page.getByText("Bekijk of kopieer tekst").click();
    const text = await page.getByLabel("Testresultaat").inputValue();
    assert.equal(text.match(/gelukt/g).length, 4);
    assert.ok(text.includes("offline"));
    assert.doesNotMatch(text, /webm|40 kg|@|blob:/);
    await width();
    page.once("dialog", (d) => d.accept());
    await tap("Wissen en opnieuw beginnen");
    await page.getByText("Begin de test").waitFor();
    assert.equal(await page.evaluate(() => sessionStorage.getItem("gym-public-trial-v1")), null);
    assert.deepEqual(writes, []);
    assert.deepEqual(failures, []);
    console.log(
      "Public trial passed: no login, no writes, focus, offline reload, video, local result, erasure",
    );
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});

// Een verlopen token moet vernieuwd en bewaard worden, ook zonder databasecode in de browser.
const assert = require("node:assert/strict");
const url = "http://127.0.0.1:3111";
const cookie = (seconds) =>
  "sb-127-auth-token=base64-" +
  Buffer.from(
    JSON.stringify({
      access_token: "local-test-only",
      refresh_token: "fixture",
      token_type: "bearer",
      expires_in: 3600,
      expires_at: Math.floor(Date.now() / 1000) + seconds,
      user: { id: "test-user", role: "authenticated" },
    }),
  ).toString("base64url");
(async () => {
  const get = (path, seconds) =>
    fetch(url + path, {
      redirect: "manual",
      headers: seconds == null ? {} : { cookie: cookie(seconds) },
    });
  const expired = await get("/dashboard", -60);
  assert.equal(expired.status, 200);
  assert.match(expired.headers.getSetCookie().join(";"), /sb-127-auth-token=base64-/);
  const valid = await get("/dashboard", 3600);
  assert.equal(valid.status, 200);
  assert.doesNotMatch(valid.headers.getSetCookie().join(";"), /auth-token/);
  assert.equal((await get("/login")).status, 200);
  const count = await get("/api/notifications/unread", 3600);
  assert.equal(typeof (await count.json()).count, "number");
  await fetch("http://127.0.0.1:55321/long-history");
  const first = await (await get("/history", 3600)).text();
  assert.match(first, /Training nr 29\./);
  assert.doesNotMatch(first, /Training nr 30\./);
  assert.match(first, /history\?n=60/);
  const all = await (await get("/history?n=60", 3600)).text();
  assert.match(all, /Training nr 34\./);
  assert.doesNotMatch(all, /history\?n=90/);
  // Zoeken kijkt in alles, niet alleen in het eerste deel.
  assert.match(await (await get("/history?q=nr+34", 3600)).text(), /Training nr 34\./);
  await fetch("http://127.0.0.1:55321/long-history?on=0");
  console.log("Expired login refreshed and kept, valid login left alone");
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});

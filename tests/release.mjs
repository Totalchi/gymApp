import assert from "node:assert/strict";
process.env.VERCEL_ENV = "production";
process.env.VERCEL_GIT_COMMIT_SHA = "a".repeat(40);
const run = (path) => ({
  path: ".github/workflows/" + path + ".yml",
  head_sha: process.env.VERCEL_GIT_COMMIT_SHA,
  head_branch: "main",
  event: "push",
  status: "completed",
  conclusion: "success",
});
const mobile = run("training");
globalThis.fetch = async () => Response.json({ workflow_runs: [run("ci"), mobile] });
await import("../scripts/verify-release.mjs?ok");
mobile.conclusion = "failure";
await assert.rejects(import("../scripts/verify-release.mjs?fail"), /blocked/);
process.env.VERCEL_GIT_COMMIT_SHA = "";
await assert.rejects(import("../scripts/verify-release.mjs?missing"), /Missing/);

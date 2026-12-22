// The public GitHub API requires no repository credentials. Never accept another SHA.
import { setTimeout as wait } from "node:timers/promises";
const sha = process.env.VERCEL_GIT_COMMIT_SHA;
if (process.env.VERCEL_ENV === "production") {
  if (!/^[a-f0-9]{40}$/.test(sha ?? "")) throw Error("Missing Git commit for production");
  const url =
    "https://api.github.com/repos/Totalchi/gymApp/actions/runs?head_sha=" + sha + "&event=push";
  const required = [".github/workflows/ci.yml", ".github/workflows/training.yml"];
  const until = Date.now() + 14 * 60 * 1000;
  let passed = false;
  while (Date.now() < until) {
    const response = await fetch(url, {
      headers: {
        "User-Agent": "GymApp-release",
        Accept: "application/vnd.github+json",
        "Cache-Control": "no-cache",
      },
      signal: AbortSignal.timeout(15000),
    }).catch(() => null);
    if (response?.ok) {
      const { workflow_runs: runs } = await response.json();
      const checks = required.map((path) =>
        runs.find(
          (r) =>
            r.path === path && r.head_sha === sha && r.event === "push" && r.head_branch === "main",
        ),
      );
      console.log(
        "Release checks",
        sha,
        checks.map((r) => r?.conclusion ?? r?.status ?? "waiting"),
      );
      if (checks.some((r) => r?.status === "completed" && r.conclusion !== "success"))
        throw Error("Production blocked by a failed GitHub check");
      if (checks.every((r) => r?.status === "completed" && r.conclusion === "success")) {
        passed = true;
        break;
      }
    } else console.warn("Could not verify release yet", response?.status);
    await wait(20000);
  }
  if (!passed) throw Error("No successful test results for this release");
}

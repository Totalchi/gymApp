// Run from the repository root with a recursive GitHub tree JSON file from
// yuhonas/free-exercise-db (git/trees/main?recursive=1) as the first argument.
import fs from "node:fs";
const { sha, truncated, tree } = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
if (truncated) throw Error("Incomplete tree");
const bytes = {};
for (const entry of tree) {
  const match = /^exercises\/(.+)\/([01])\.jpg$/.exec(entry.path);
  if (match) (bytes[match[1]] ??= [])[Number(match[2])] = entry.size;
}
if (!Object.keys(bytes).length) throw Error("Missing photo sizes");
fs.writeFileSync("src/lib/photoSizes.json", JSON.stringify({ sha, bytes }) + "\n");

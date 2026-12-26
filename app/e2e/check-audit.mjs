import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = process.argv[2];
if (!root) {
  console.error("usage: node check-audit.mjs <out folder>");
  process.exit(2);
}

const problems = [];
let files = 0;
for (const entry of readdirSync(root, { recursive: true })) {
  if (!String(entry).endsWith("audit.ndjson")) continue;
  files += 1;
  const lines = readFileSync(join(root, String(entry)), "utf8").split("\n");
  for (const line of lines.filter(Boolean)) {
    const row = JSON.parse(line);
    if (
      row.pageScrollsSideways ||
      row.small.length ||
      row.beyondViewport.length
    ) {
      problems.push(
        `${entry}: ${row.file}\n  ${JSON.stringify({ ...row, file: undefined })}`,
      );
    }
  }
}

if (files === 0) {
  console.error(`no audit.ndjson found under ${root}`);
  process.exit(1);
}
if (problems.length > 0) {
  console.error(`${problems.length} audit finding(s):\n${problems.join("\n")}`);
  process.exit(1);
}
console.log(`audit clean across ${files} device run(s)`);

// DoD 4 — CCR register coverage, both directions (SPD-C1 #9; qadi verify check 7).
// Every CCR-EL-NNN cited under spec/, .harness/, or PRD.md must appear in the
// Document History register (spec/README.md); every register entry must be
// cited somewhere outside the register. Fenced blocks and inline code spans
// are exempt — template examples teach syntax, they do not record change
// control. KNOWN_SKIPS budgets would live here when first needed.
import fs from "node:fs";
import path from "node:path";
import { walk, fenceMap, stripInlineCode, fail } from "./lib/gate.mjs";

const REGISTER = "spec/README.md";
const CCR = /CCR-EL-\d+/g;

const regText = fs.readFileSync(REGISTER, "utf8");
const registered = new Set(regText.match(CCR) ?? []);

const cited = new Map(); // id -> first citation site
for (const f of [...walk("spec", ".md"), ...walk(".harness", ".md"), "PRD.md"]) {
  if (path.resolve(f) === path.resolve(REGISTER)) continue;
  const lines = fs.readFileSync(f, "utf8").split("\n");
  const { inFence } = fenceMap(lines);
  lines.forEach((l, i) => {
    if (inFence[i]) return;
    for (const id of stripInlineCode(l).match(CCR) ?? []) if (!cited.has(id)) cited.set(id, `${f}:${i + 1}`);
  });
}

for (const [id, where] of cited) {
  if (!registered.has(id)) fail(`${where}: ${id} cited but not in the Document History register (${REGISTER})`);
}
for (const id of registered) {
  if (!cited.has(id)) fail(`${id} registered but never cited — empty records are ceremony, not history`);
}
console.log(`check-ccr: ${registered.size} registered, ${cited.size} cited, coverage OK`);

// DoD 2 — relative markdown links resolve in spec/ and .harness/ (SPD-C1 #3).
// Fenced blocks and inline code spans are exempt (they teach syntax, they do not navigate).
// A link is active only outside fences; gitignored targets fail the same as missing ones.
import fs from "node:fs";
import path from "node:path";
import { walk, fenceMap, stripInlineCode, fail } from "./lib/gate.mjs";

const ROOTS = ["spec", ".harness"];
let active = 0;
for (const root of ROOTS) {
  for (const f of walk(root, ".md")) {
    const lines = fs.readFileSync(f, "utf8").split("\n");
    const { inFence, unclosed } = fenceMap(lines);
    if (unclosed !== null) fail(`${f}: unclosed ${"`".repeat(unclosed)} fence`);
    lines.forEach((l, i) => {
      if (inFence[i]) return;
      for (const m of stripInlineCode(l).matchAll(/\[[^\]]*\]\((\.\.?\/[^)#\s]+)(#[^)]*)?\)/g)) {
        active++;
        const target = path.resolve(path.dirname(f), m[1]);
        if (!fs.existsSync(target)) fail(`${f}:${i + 1} broken link -> ${m[1]}`);
      }
    });
  }
}
console.log(`check-links: ${active} active links OK`);

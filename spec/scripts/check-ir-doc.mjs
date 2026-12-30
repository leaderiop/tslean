// DoD 12 — IR format spec <-> src/elir.ts node-kind bidirectionality (EL-COMP-002).
// Same discipline as DoD 10: the format document and the mechanism cannot drift.
import "../../scripts/lib/handed-over.mjs";
import fs from "node:fs";

const DOC = "spec/components/002-effect-ir-v1.md";
const SRC = "src/elir.ts";
let failures = 0;
const fail = (m) => { console.error(`check-ir-doc: ${m}`); failures++; };

const doc = fs.readFileSync(DOC, "utf8");
const src = fs.readFileSync(SRC, "utf8");

// forward: every node kind in the mechanism must have a doc row
const kinds = new Set([...src.matchAll(/\{ k: "([a-zA-Z]+)"/g)].map((m) => m[1]));
if (kinds.size === 0) fail("no node kinds found in src/elir.ts");
if (!/irVersion: "elir\/0"/.test(src)) fail(`src/elir.ts no longer tags irVersion "elir/0" — update EL-COMP-002 and this checker`);
if (!doc.includes("`elir/0`")) fail("format document does not state the elir/0 version tag");

// reverse: every Kind-cell token in the inventory tables (sections 3.1–3.3)
// must be a node kind in the mechanism. The tables are section-scoped so
// prose backticks elsewhere cannot false-positive.
const inventory = doc.slice(doc.indexOf("### 3.1"), doc.indexOf("\n## 4."));
const docKinds = new Set();
for (const line of inventory.split("\n")) {
  const m = /^\| ((?:`[^`]+`)(?: \/ `[^`]+`)*) \|/.exec(line);
  if (m === null) continue;
  for (const part of m[1].split(" / ")) docKinds.add(part.replaceAll("`", ""));
}

for (const k of kinds) if (!docKinds.has(k)) fail(`node kind "${k}" exists in src/elir.ts but has no row in ${DOC} §3`);
for (const k of docKinds) if (!kinds.has(k)) fail(`document §3 lists node kind "${k}" but src/elir.ts defines no such kind`);

if (failures > 0) process.exit(2);
console.log(`check-ir-doc: ${kinds.size} node kinds, bidirectional OK`);

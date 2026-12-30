// DoD 10 — subset rules <-> extractor diagnostics bidirectionality (MOD-EL-002 R-4).
// Heitmeyer discipline: the rule document and the mechanism cannot drift.
import "../../scripts/lib/handed-over.mjs";
import fs from "node:fs";

const DOC = "spec/subset/002-supported-subset-v1.md";
const SRC = "src/extract.ts";
let failures = 0;
const fail = (m) => { console.error(`check-subset-rules: ${m}`); failures++; };

const doc = fs.readFileSync(DOC, "utf8");
const src = fs.readFileSync(SRC, "utf8");

const adapterSrc = fs.readFileSync("src/effect-adapter.ts", "utf8");
const raised = new Set([...src.matchAll(/"(E0\d\d)"/g)].map((m) => m[1]));
// the adapter raises its gate code from inside a message template, not a bare string
for (const m of adapterSrc.matchAll(/\b(E0\d\d)\b/g)) raised.add(m[1]);
if (raised.size === 0) fail("no diagnostics found in src/extract.ts");

// `TSL-E0xx` codes (R-0 Type input) are EL-COMP-008 codes of the ts-lean
// front-end, not legacy extractor codes: they are outside this R-4 scan.
const docCodes = [...doc.matchAll(/(?<!TSL-)E0\d\d/g)].map((m) => m[0]);
const docSet = new Set(docCodes);
for (const code of raised) if (!docSet.has(code)) fail(`diagnostic ${code} is raised in src/extract.ts but has no rule row in ${DOC}`);
for (const code of docSet) if (!raised.has(code)) fail(`rule document names ${code} but src/extract.ts never raises it`);

const ruleIds = [...doc.matchAll(/SUB-R-\d{3}/g)].map((m) => m[0]);
const dup = ruleIds.filter((id, i) => ruleIds.indexOf(id) !== i);
if (dup.length > 0) fail(`duplicate rule IDs: ${[...new Set(dup)].join(", ")}`);
if (ruleIds.length === 0) fail("no SUB-R-xxx rules found in the document");

// DP-M02 adapter isolation: recognition comparisons must route through the
// adapter — no Effect-name literals in comparison position in extract.ts.
if (/(===|!==)\s*["']Effect\./.test(src)) fail("src/extract.ts compares against hardcoded Effect names — route through src/effect-adapter.ts (DP-M02)");

if (failures > 0) process.exit(2);
console.log(`check-subset-rules: ${ruleIds.length} rules, ${raised.size} diagnostics, bidirectional OK`);

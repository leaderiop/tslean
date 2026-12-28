// DoD 4 — CCR register coverage, both directions (SPD-C1 #9; qadi verify check 7).
// Every CCR-EL-NNN cited under spec/, .harness/, or PRD.md must be registered: by
// a record of its own (spec/changes/CCR-EL-NNN.md), by a row of the register as it
// was before the records (spec/changes/before-records.md), or, the first hundred, by
// the table in spec/README.md. Every registered
// change must be cited outside the register; a record cites itself, because it has
// to name a document. Fenced blocks and inline code spans are exempt — template
// examples teach syntax, they do not record change control. Whether each record is
// well formed and has its row is asked by scripts/spec-changes.mjs --check.
import fs from "node:fs";
import { hasHeader, OLD, parseOld, parseRecord, RECORDS, REGISTER, registered as registeredBy, TABLE } from "../../scripts/lib/spec-changes.mjs";
import { walk, fenceMap, stripInlineCode, fail } from "./lib/gate.mjs";

const CCR = /CCR-EL-\d+/g;

const read = (file) => fs.readFileSync(file, "utf8");
const old = read(OLD);
const records = [];
for (const file of walk("spec/changes", ".md").filter((name) => name !== OLD).sort()) {
  const record = parseRecord(file, read(file));
  if (typeof record === "string") fail(record);
  else records.push(record);
}
const registered = registeredBy(old, records, read(REGISTER));

const cited = new Map(); // id -> first citation site
const cite = (text, where) => {
  const lines = text.split("\n");
  const { inFence } = fenceMap(lines);
  lines.forEach((l, i) => {
    if (inFence[i]) return;
    for (const id of stripInlineCode(l).match(CCR) ?? []) if (!cited.has(id)) cited.set(id, where(i));
  });
};
for (const f of [...walk("spec", ".md"), ...walk(".harness", ".md"), "PRD.md"]) {
  if (f !== REGISTER && f !== TABLE && !f.startsWith(RECORDS)) cite(read(f), (i) => `${f}:${i + 1}`);
}
// The rows of the documents that had a history cite as they did there.
for (const { doc, lines } of parseOld(old)) if (doc !== REGISTER && hasHeader(doc) && doc.startsWith("spec/")) cite(lines.join("\n"), () => `${OLD} (${doc})`);
for (const { file, id, documents } of records) {
  if (!cited.has(id)) cited.set(id, file);
  for (const { text } of documents) cite(text, () => file);
}

for (const [id, where] of cited) {
  if (!registered.has(id)) fail(`${where}: ${id} cited but not registered: it has no record in ${RECORDS} and no row in ${OLD}`);
}
for (const id of registered.keys()) {
  if (!cited.has(id)) fail(`${id} registered but never cited — empty records are ceremony, not history`);
}
console.log(`check-ccr: ${registered.size} registered, ${cited.size} cited, coverage OK`);

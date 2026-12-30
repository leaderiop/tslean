// DoD 16 — contract layer integrity (DP-M09, §59): cited contracts exist,
// are well-formed contract/0, reviewed, and their consumers exist.
import "../../scripts/lib/handed-over.mjs";
import fs from "node:fs";
import path from "node:path";

let failures = 0;
const fail = (m) => { console.error(`check-contracts: ${m}`); failures++; };

const DIR = "Contracts";
const files = fs.readdirSync(DIR).filter((f) => f.endsWith(".json"));
if (files.length === 0) fail("no contracts found");

for (const f of files) {
  let c;
  try {
    c = JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8"));
  } catch (e) {
    fail(`${f}: invalid JSON — ${e.message}`);
    continue;
  }
  for (const field of ["contractVersion", "name", "version", "reviewed", "boundary", "operations", "verifiedSide", "consumers"]) {
    if (c[field] === undefined) fail(`${f}: missing field "${field}"`);
  }
  if (c.contractVersion !== "contract/0") fail(`${f}: unsupported contractVersion ${c.contractVersion}`);
  if (!c.reviewed?.by || !c.reviewed?.date) fail(`${f}: contract is not reviewed (who/date required)`);
  for (const consumer of c.consumers ?? []) {
    if (!fs.existsSync(consumer)) fail(`${f}: consumer does not exist: ${consumer}`);
    if (consumer.endsWith(".lean")) {
      const text = fs.readFileSync(consumer, "utf8");
      if (!text.includes(`${DIR}/${f}`)) fail(`${f}: consumer ${consumer} does not cite the contract path in its header`);
    }
  }
}

// every el-report/0 sample's externalContracts must resolve
const SAMPLES = ".reports/samples";
if (fs.existsSync(SAMPLES)) {
  for (const f of fs.readdirSync(SAMPLES).filter((f) => f.endsWith(".report.json"))) {
    const r = JSON.parse(fs.readFileSync(path.join(SAMPLES, f), "utf8"));
    for (const c of r.externalContracts ?? []) {
      if (!fs.existsSync(c.path)) fail(`${f}: cited contract missing on disk: ${c.path}`);
    }
  }
}

if (failures > 0) process.exit(2);
console.log(`check-contracts: ${files.length} contracts, citations resolve`);

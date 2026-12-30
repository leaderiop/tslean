// DoD 14 — source-map traceability (DP-M06): every committed map regenerates
// byte-identically, and every gated theorem's proofSpan resolves in its proof file.
import "../../scripts/lib/handed-over.mjs";
import { execFileSync } from "node:child_process";
import fs from "node:fs";

let failures = 0;
const fail = (m) => { console.error(`check-source-maps: ${m}`); failures++; };

const FIXTURES = ["payment-service", "ledger-service", "authorization-service", "service-port", "payment-port", "permission-key"];

// 1. determinism: regenerate + byte-compare against the committed goldens
for (const f of FIXTURES) {
  const out = execFileSync("node", ["--experimental-strip-types", "src/cli.ts", "map", `fixtures/apps/${f}.ts`], { encoding: "utf8" });
  const committed = fs.readFileSync(`fixtures/golden/${f}.map.json`, "utf8");
  if (out !== committed) fail(`source map drifted: fixtures/golden/${f}.map.json`);
}

// 2. traceability: every gated theorem's proofSpan names a line that states it
const LEGS = [
  ["proof/Proof/PaymentIdempotency.lean", ".reports/dpg1/el-check-payment.json"],
  ["proof/Proof/TransferSafety.lean", ".reports/dpg1/el-check-ledger-transfer.json"],
  ["proof/Proof/AuthorizationSafety.lean", ".reports/dpg1/el-check-authorization.json"],
  ["proof/Proof/LedgerAccounting.lean", ".reports/dpg1/el-check-ledger-accounting.json"],
];
for (const [proofFile, reportFile] of LEGS) {
  if (!fs.existsSync(reportFile)) { fail(`missing report ${reportFile} — run scripts/dpg1-pack.mjs`); continue; }
  const report = JSON.parse(fs.readFileSync(reportFile, "utf8"));
  const lines = fs.readFileSync(proofFile, "utf8").split("\n");
  for (const inv of report.invariants) {
    if (inv.proofSpan === undefined) { fail(`invariant ${inv.name} has no proofSpan (stale report — regenerate the pack)`); continue; }
    const [path, lineStr] = inv.proofSpan.split(":");
    const lineNo = Number(lineStr);
    if (path !== proofFile) { fail(`invariant ${inv.name} proofSpan path mismatch: ${path}`); continue; }
    const line = lines[lineNo - 1];
    if (line === undefined || !new RegExp(`\\btheorem ${inv.name}\\b`).test(line)) {
      fail(`invariant ${inv.name} proofSpan ${inv.proofSpan} does not state the theorem`);
    }
  }
}

if (failures > 0) process.exit(2);
console.log(`check-source-maps: ${FIXTURES.length} maps byte-identical, all proofSpans resolve`);

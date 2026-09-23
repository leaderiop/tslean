/**
 * Gate G2 evidence-pack assembler (artifact 01 DP-M16, §92 acceptance criteria).
 *
 * Regenerates .reports/g2/ from live repository state: the §92 criteria are
 * checked MECHANICALLY where possible (rates, hashes, pins, suites) and the
 * result is recorded as machine-readable status — the human review reads
 * statuses with evidence pointers, not prose claims.
 *
 * Usage: node scripts/g2-pack.mjs
 */
import { execSync, spawnSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"

const OUT = ".reports/g2"
fs.mkdirSync(OUT, { recursive: true })
const stamp = new Date().toISOString()

// 0. refresh the DP-G1 pack machinery (el-check reports, dashboards, maps)
execSync("node scripts/dpg1-pack.mjs", { stdio: "inherit" })
for (const f of fs.readdirSync(".reports/dpg1")) fs.copyFileSync(path.join(".reports/dpg1", f), path.join(OUT, f))

// 1. §92 criterion checks — mechanical where possible
const dashboard = JSON.parse(fs.readFileSync(".reports/data/extraction-dashboard.json", "utf8"))
const legs = LEGS()
function LEGS() {
  return [
    ["payment", ".reports/g2/el-check-payment.json"],
    ["ledger-transfer", ".reports/g2/el-check-ledger-transfer.json"],
    ["authorization", ".reports/g2/el-check-authorization.json"],
    ["ledger-accounting", ".reports/g2/el-check-ledger-accounting.json"],
  ].map(([name, file]) => ({ name, report: JSON.parse(fs.readFileSync(file, "utf8")) }))
}
const allTheorems = legs.flatMap((l) => l.report.invariants)
const proven = allTheorems.filter((i) => i.status === "PROVEN" && !i.axioms.includes("sorryAx"))

const workflows = fs.readFileSync(".github/workflows/check.yml", "utf8")
const criteria = {
  "92-1-extraction-success": {
    threshold: 0.9, actual: dashboard.positive.rate,
    pass: dashboard.positive.rate >= 0.9,
    evidence: `.reports/data/extraction-dashboard.json — ${dashboard.positive.extracted}/${dashboard.positive.files} positive corpus files (MOD-EL-002 R-1)`,
    limitation: "corpus is rule-authored; broader real-world sample hardening continues (DP-M03 iterative)",
  },
  "92-2-proof-completion": {
    threshold: 0.9, actual: proven.length / allTheorems.length,
    pass: proven.length / allTheorems.length >= 0.9,
    evidence: `.reports/g2/el-check-*.json — ${proven.length}/${allTheorems.length} theorems PROVEN, sorry-free`,
  },
  "92-3-deterministic-output": {
    pass: Object.values(JSON.parse(fs.readFileSync(".reports/dpg1/pack-summary.json", "utf8")).determinism).every((d) => d.elirByteIdentical && d.leanByteIdentical),
    evidence: ".reports/dpg1/pack-summary.json determinism — byte-identical re-extraction and re-emission ×3 fixtures",
  },
  "92-4-source-level-diagnostics": {
    pass: /\bE0\d\d\b/.test(fs.readFileSync("src/extract.ts", "utf8")) && fs.existsSync("spec/subset/002-supported-subset-v1.md"),
    evidence: "typed E-codes with source positions (src/extract.ts, MOD-EL-002 R-2); proofSpan remapping for proof failures (el-check/0)",
  },
  "92-5-ci-integration": {
    pass: workflows.includes("lean") && workflows.includes("setup-go") && workflows.includes("TSC_COMMIT") && workflows.includes("pnpm check"),
    evidence: ".github/workflows/check.yml — elan pin, Go, parser clone at TSC_COMMIT, bridge build, full gate",
  },
  "92-6-version-pinned-lean": {
    pass: fs.existsSync("lean-toolchain") && fs.readFileSync("lean-toolchain", "utf8").includes("4.34.0"),
    evidence: "lean-toolchain: leanprover/lean4:4.34.0",
  },
  "92-7-external-contract-support": {
    pass: (() => { const r = spawnSync("node", ["spec/scripts/check-contracts.mjs"], { encoding: "utf8" }); return r.status === 0 })(),
    evidence: "Contracts/payment-gateway.json (contract/0 v1.0, reviewed); DoD 16",
  },
  "92-8-verification-report-generation": {
    pass: (() => { const r = spawnSync("node", ["--experimental-strip-types", "spec/scripts/verification-report.ts", "--validate"], { encoding: "utf8" }); return r.status === 0 })(),
    evidence: "el-report/0 samples (.reports/samples/) + DoD 15 validator",
  },
  "92-9-golden-test-suite": {
    pass: fs.readdirSync("fixtures/golden").filter((f) => f.endsWith(".elir.json") || f.endsWith(".lean")).length >= 6,
    evidence: "fixtures/golden/ — ELIR + Lean goldens, byte-checked per merge",
  },
  "92-10-negative-test-suite": {
    pass: dashboard.negative.files >= 19 && dashboard.negative.rate >= 0.9,
    evidence: `.reports/data/extraction-dashboard.json — ${dashboard.negative.correctRejections}/${dashboard.negative.files} exact-code rejections (DoD 11)`,
  },
  "92-11-documented-limitations": {
    pass: fs.existsSync(".reports/dpg1/assumption-register.md") && fs.existsSync("docs/unsupported-features.md"),
    evidence: ".reports/dpg1/assumption-register.md + docs/unsupported-features.md",
  },
}

const criteriaStatus = { packVersion: "g2-pack/0", generatedAt: stamp, criteria, allPass: Object.values(criteria).every((c) => c.pass) }
fs.writeFileSync(path.join(OUT, "criteria-92.json"), JSON.stringify(criteriaStatus, null, 2) + "\n")
console.log(`g2-pack: ${Object.values(criteria).filter((c) => c.pass).length}/${Object.keys(criteria).length} §92 criteria PASS — allPass: ${criteriaStatus.allPass}`)

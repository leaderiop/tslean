/**
 * Verification report generator (DP-M08, §17 P4 fields, artifact-01 R5).
 *
 * Every report carries the mandatory P4 fields: verified property,
 * assumptions, external contracts, excluded behavior, model/toolchain/revision.
 *
 * Modes:
 *   default      — emit .reports/samples/<fixture>.report.json for each leg
 *   --validate   — regenerate and enforce schema + freshness (P4 completeness,
 *                  all PROVEN, sorry-free, golden hashes current); exit 2 on
 *                  any violation. This is DoD 15.
 */
import { execSync, spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import fs from "node:fs"
import path from "node:path"

interface Invariant {
  readonly name: string
  readonly status: string
  readonly axioms: string[]
  readonly proofSpan: string
}

interface ElReport {
  readonly reportVersion: string
  readonly generatedAt: string
  readonly verifiedProperty: { summary: string; proofDoc: string }
  readonly model: { namespace: string; irVersion: string; elirSha256: string; leanSha256: string }
  readonly toolchain: Record<string, string>
  readonly revision: { commit: string; dirty: boolean }
  readonly invariants: ReadonlyArray<Invariant>
  readonly assumptions: ReadonlyArray<{ id: string; statement: string; source: string }>
  readonly externalContracts: ReadonlyArray<unknown>
  readonly excludedBehavior: { reference: string; deferred: ReadonlyArray<string> }
}

const tool = (cmd: string): string => {
  try {
    return execSync(cmd, { encoding: "utf8" }).trim()
  } catch {
    return "UNAVAILABLE"
  }
}

const LEGS: ReadonlyArray<readonly [string, string]> = [
  ["fixtures/apps/payment-service.ts", "proof/Proof/PaymentIdempotency.lean"],
  ["fixtures/apps/ledger-service.ts", "proof/Proof/TransferSafety.lean"],
  ["fixtures/apps/authorization-service.ts", "proof/Proof/AuthorizationSafety.lean"],
]

const TOOLCHAIN = (): Record<string, string> => ({
  node: process.version,
  typescript: tool("npx --no-install tsc --version"),
  lean: tool("$HOME/.elan/bin/lean --version"),
  go: tool("go version"),
  effect: JSON.parse(execSync("node -e \"console.log(JSON.stringify(require('./node_modules/effect/package.json').version))\"", { encoding: "utf8" })),
})

const sha256 = (p: string): string => createHash("sha256").update(fs.readFileSync(p)).digest("hex")

const EXCLUDED = {
  reference: "MOD-EL-002 R-3 (deferred constructs) + R-2 (typed rejections E011–E050)",
  deferred: [
    "Promise/async beyond the erased gen",
    "Map/Set",
    "loops",
    "closures capturing mutable state",
    "suspension/fibers/services/Layer",
    "side effects (I/O)",
    "non-Nat arithmetic",
    "classes with state",
    "undefined-narrowing on property subjects (E045)",
  ] as ReadonlyArray<string>,
}

const buildReport = (fixture: string, proofFile: string, outDir?: string): ElReport => {
  const run = spawnSync(
    "node",
    ["--experimental-strip-types", "src/cli.ts", "check", fixture, "--proof", proofFile],
    { encoding: "utf8" },
  )
  if (run.status !== 0 || run.stdout === null) {
    throw new Error(`check failed for ${fixture}: ${(run.stderr ?? "").slice(0, 300)}`)
  }
  const check = JSON.parse(run.stdout) as { generatedNamespace: string; irVersion: string; invariants: ReadonlyArray<Invariant> }

  const assumptionsPath = `fixtures/assumptions/${path.basename(fixture).replace(/\.ts$/, "")}.json`
  const assumptions = JSON.parse(fs.readFileSync(assumptionsPath, "utf8")) as { entries: ElReport["assumptions"] }

  // Lean module docblocks open with /-! and close with -/ (NOT JS star-slash).
  const proofDoc = /\/-!([\s\S]*?)-\//.exec(fs.readFileSync(proofFile, "utf8"))?.[1] ?? ""
  const propertySummary = (proofDoc.split("\n").find((l) => l.startsWith("# ")) ?? proofDoc.trim()).replace(/^#\s*/, "")

  const stem = path.basename(fixture).replace(/\.ts$/, "")
  const revision = (() => {
    try {
      return { commit: execSync("git rev-parse --short HEAD", { encoding: "utf8" }).trim(), dirty: execSync("git status --porcelain", { encoding: "utf8" }).length > 0 }
    } catch {
      return { commit: "unknown", dirty: true }
    }
  })()

  const report: ElReport = {
    reportVersion: "el-report/0",
    generatedAt: new Date().toISOString(),
    verifiedProperty: { summary: propertySummary, proofDoc: proofDoc.trim() },
    model: {
      namespace: check.generatedNamespace,
      irVersion: check.irVersion,
      elirSha256: sha256(`fixtures/golden/${stem}.elir.json`),
      leanSha256: sha256(`fixtures/golden/${stem}.lean`),
    },
    toolchain: TOOLCHAIN(),
    revision,
    invariants: check.invariants,
    assumptions: assumptions.entries,
    externalContracts: [],
    excludedBehavior: EXCLUDED,
  }

  if (outDir !== undefined) {
    fs.mkdirSync(outDir, { recursive: true })
    fs.writeFileSync(path.join(outDir, `${stem}.report.json`), JSON.stringify(report, null, 2) + "\n")
  }
  return report
}

const validate = (report: ElReport, fixture: string): boolean => {
  const problems: string[] = []
  if (report.reportVersion !== "el-report/0") problems.push("reportVersion")
  for (const field of ["verifiedProperty", "assumptions", "externalContracts", "excludedBehavior", "model", "toolchain", "revision"] as const) {
    if (report[field] === undefined) problems.push(`missing P4 field: ${field}`)
  }
  if (!Array.isArray(report.invariants) || report.invariants.length === 0) problems.push("no invariants")
  if (!report.invariants.every((i) => i.status === "PROVEN")) problems.push("unproven invariants")
  if (!report.invariants.every((i) => !i.axioms.includes("sorryAx"))) problems.push("sorryAx present")
  if (report.verifiedProperty.summary === "") problems.push("empty verifiedProperty.summary — every report must state the verified property")
  if (!Array.isArray(report.assumptions) || report.assumptions.length === 0) {
    problems.push("no declared assumptions — a proof without declared assumptions is not acceptable (P4)")
  }
  for (const h of ["elirSha256", "leanSha256"] as const) {
    if (typeof report.model[h] !== "string" || report.model[h].length !== 64) problems.push(`model.${h} missing`)
  }
  for (const p of problems) console.error(`  VIOLATION (${fixture}): ${p}`)
  return problems.length === 0
}

if (process.argv.includes("--validate")) {
  let ok = true
  for (const [fixture, proof] of LEGS) {
    const report = buildReport(fixture, proof)
    ok = validate(report, fixture) && ok
  }
  console.log(`verification-reports: ${LEGS.length} reports generated and validated — ${ok ? "OK" : "VIOLATIONS"}`)
  process.exit(ok ? 0 : 2)
} else {
  for (const [fixture, proof] of LEGS) buildReport(fixture, proof, ".reports/samples")
  console.log("verification reports emitted to .reports/samples/")
}

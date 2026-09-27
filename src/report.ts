/**
 * Verification report builder (DP-M08) — shared by the `effect-lean report`
 * subcommand and the DoD 15 validator. Emits `el-report/0` documents carrying
 * the §17 P4 fields: verified property, assumptions, external contracts,
 * excluded behavior, model/toolchain/revision.
 */
import { execSync, spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import fs from "node:fs"
import path from "node:path"

export interface ContractRef {
  readonly name: string
  readonly version: string
  readonly path: string
}

export interface Invariant {
  readonly name: string
  readonly status: string
  readonly axioms: string[]
  readonly proofSpan: string
}

export interface ElReport {
  readonly reportVersion: string
  readonly generatedAt: string
  readonly verifiedProperty: { summary: string; proofDoc: string }
  readonly model: { namespace: string; irVersion: string; elirSha256: string; leanSha256: string }
  readonly toolchain: Record<string, string>
  readonly revision: { commit: string; dirty: boolean }
  readonly invariants: ReadonlyArray<Invariant>
  readonly assumptions: ReadonlyArray<{ id: string; statement: string; source: string }>
  readonly externalContracts: ReadonlyArray<ContractRef>
  readonly excludedBehavior: { reference: string; deferred: ReadonlyArray<string> }
}

/** The external contracts a corpus model's reports must cite (DP-M09).
 *  Keyed by fixture stem; a fixture absent from the map cites none. */
export const CONTRACT_INDEX: Readonly<Record<string, readonly ContractRef[]>> = {
  "payment-service": [{ name: "payment-gateway", version: "1.1", path: "Contracts/payment-gateway.json" }],
  "payment-port": [{ name: "payment-gateway", version: "1.1", path: "Contracts/payment-gateway.json" }],
  "service-port": [
    { name: "database-port", version: "1.0", path: "Contracts/database-port.json" },
    { name: "audit-port", version: "1.0", path: "Contracts/audit-port.json" },
  ],
}

export const EXCLUDED = {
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

const tool = (cmd: string): string => {
  try {
    return execSync(cmd, { encoding: "utf8" }).trim()
  } catch {
    return "UNAVAILABLE"
  }
}

export const TOOLCHAIN = (): Record<string, string> => ({
  node: process.version,
  typescript: tool("npx --no-install tsc --version"),
  lean: tool("$HOME/.elan/bin/lean --version"),
  go: tool("go version"),
  effect: JSON.parse(execSync("node -e \"console.log(JSON.stringify(require('./node_modules/effect/package.json').version))\"", { encoding: "utf8" })),
})

export const sha256 = (p: string): string => createHash("sha256").update(fs.readFileSync(p)).digest("hex")

export const buildReport = (fixture: string, proofFile: string): ElReport => {
  const run = spawnSync(
    "node",
    ["--experimental-strip-types", "src/cli.ts", "check", fixture, "--proof", proofFile],
    { encoding: "utf8" },
  )
  if (run.status !== 0 || run.stdout === null) {
    throw new Error(`check failed for ${fixture}: ${(run.stderr ?? "").slice(0, 300)}`)
  }
  const check = JSON.parse(run.stdout) as { generatedNamespace: string; irVersion: string; invariants: ReadonlyArray<Invariant> }

  const stem = path.basename(fixture).replace(/\.ts$/, "")
  const assumptionsPath = `fixtures/assumptions/${stem}.json`
  const assumptions = JSON.parse(fs.readFileSync(assumptionsPath, "utf8")) as { entries: ElReport["assumptions"] }

  const proofDoc = /\/-!([\s\S]*?)-\//.exec(fs.readFileSync(proofFile, "utf8"))?.[1] ?? ""
  const propertySummary = (proofDoc.split("\n").find((l) => l.startsWith("# ")) ?? proofDoc.trim()).replace(/^#\s*/, "")

  const revision = (() => {
    try {
      return { commit: execSync("git rev-parse --short HEAD", { encoding: "utf8" }).trim(), dirty: execSync("git status --porcelain", { encoding: "utf8" }).length > 0 }
    } catch {
      return { commit: "unknown", dirty: true }
    }
  })()

  return {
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
    externalContracts: CONTRACT_INDEX[stem] ?? [],
    excludedBehavior: EXCLUDED,
  }
}

export const validateReport = (report: ElReport, fixture: string): boolean => {
  const problems: string[] = []
  if (report.reportVersion !== "el-report/0") problems.push("reportVersion")
  for (const field of ["verifiedProperty", "assumptions", "externalContracts", "excludedBehavior", "model", "toolchain", "revision"] as const) {
    if (report[field] === undefined) problems.push(`missing P4 field: ${field}`)
  }
  if (report.verifiedProperty.summary === "") problems.push("empty verifiedProperty.summary — every report must state the verified property")
  if (!Array.isArray(report.invariants) || report.invariants.length === 0) problems.push("no invariants")
  if (!report.invariants.every((i) => i.status === "PROVEN")) problems.push("unproven invariants")
  if (!report.invariants.every((i) => !i.axioms.includes("sorryAx"))) problems.push("sorryAx present")
  if (!Array.isArray(report.assumptions) || report.assumptions.length === 0) {
    problems.push("no declared assumptions — a proof without declared assumptions is not acceptable (P4)")
  }
  // The number → Nat erasure is a declared assumption, not a silent model
  // (SUB-R-018, CCR-EL-110): whenever the verified golden actually lowers
  // number to Nat, the report must carry ASM-NUM-NAT or the claim's scope
  // is understated (EV-04). Golden presence is the truth, not the source,
  // so the gate cannot be dodged by comment text in the fixture.
  const stem = path.basename(fixture).replace(/\.ts$/, "")
  const modelIsNat = fs.readFileSync(`fixtures/golden/${stem}.lean`, "utf8").includes("Nat")
  if (modelIsNat && !report.assumptions.some((a) => a.id === "ASM-NUM-NAT")) {
    problems.push("number → Nat model in play without a declared ASM-NUM-NAT assumption (SUB-R-018, CCR-EL-110)")
  }
  for (const h of ["elirSha256", "leanSha256"] as const) {
    if (typeof report.model[h] !== "string" || report.model[h].length !== 64) problems.push(`model.${h} missing`)
  }
  for (const c of report.externalContracts) {
    if (!fs.existsSync(c.path)) problems.push(`cited contract missing on disk: ${c.path}`)
  }
  for (const p of problems) console.error(`  VIOLATION (${fixture}): ${p}`)
  return problems.length === 0
}

export const runForAllLegs = (outDir?: string): { fixture: string; report: ElReport }[] => {
  const LEGS: ReadonlyArray<readonly [string, string]> = [
    ["fixtures/apps/payment-service.ts", "proof/Proof/PaymentIdempotency.lean"],
    ["fixtures/apps/ledger-service.ts", "proof/Proof/TransferSafety.lean"],
    ["fixtures/apps/authorization-service.ts", "proof/Proof/AuthorizationSafety.lean"],
  ]
  return LEGS.map(([fixture, proof]) => {
    const report = buildReport(fixture, proof)
    const stem = path.basename(fixture).replace(/\.ts$/, "")
    // The validation output must show what each report declares: ASM-NUM-NAT's
    // presence on Nat-modelled legs — and its deliberate absence on number-free
    // ones — stays observable instead of buried in the JSON (DoD 15 review).
    console.log(`  ${stem}: assumptions ${report.assumptions.map((a) => a.id).join(", ")}`)
    if (outDir !== undefined) {
      fs.mkdirSync(outDir, { recursive: true })
      fs.writeFileSync(path.join(outDir, `${stem}.report.json`), JSON.stringify(report, null, 2) + "\n")
    }
    return { fixture, report }
  })
}

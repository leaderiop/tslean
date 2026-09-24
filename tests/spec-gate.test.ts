/**
 * CCR-EL-045 spec non-vacuity — the witness gate: a contract predicate
 * (`def <Svc>.Spec`) in a proof file MUST carry a proven witness theorem
 * (`*<svc>*_spec`), else every theorem consuming it proves anything
 * (Leino: an unsatisfiable spec proves anything).
 *
 * Rows:
 * 1. an unwitnessed contract → gate blocks with the spec-gate diagnostic
 * 2. the same file WITH a witness theorem → gate passes
 * 3. a proof file with no contract declarations → gate unaffected
 *
 * Runs the real CLI against a temp proof over the service-port golden.
 */
import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { describe, expect, it } from "vitest"

const CLI = ["--experimental-strip-types", "src/cli.ts"]
const FIXTURE = "fixtures/apps/service-port.ts"
const GOLDEN_PROOF = fs.readFileSync("proof/Proof/ServicePort.lean", "utf8")

interface CheckReport {
  readonly status: string
  readonly gate: string
  readonly contracts: ReadonlyArray<{ name: string; witness: string | null; witnessed: boolean }>
  readonly diagnostics: ReadonlyArray<string>
}

const checkWith = (proofText: string): { code: number; report?: CheckReport; stderr: string } => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "spec-gate-"))
  const proofPath = path.join(dir, "Probe.lean")
  fs.writeFileSync(proofPath, proofText)
  try {
    const stdout = execFileSync("node", [...CLI, "check", FIXTURE, "--proof", proofPath], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    })
    return { code: 0, report: JSON.parse(stdout) as CheckReport, stderr: "" }
  } catch (e) {
    const err = e as { status?: number; stdout?: string; stderr?: string }
    const stdout = err.stdout ?? ""
    const report = stdout.trim().startsWith("{") ? (JSON.parse(stdout) as CheckReport) : undefined
    return { code: err.status ?? 1, report, stderr: err.stderr ?? "" }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}

describe("CCR-EL-045 spec non-vacuity witness gate", () => {
  it("blocks an unwitnessed contract with the spec-gate diagnostic", () => {
    const proof = GOLDEN_PROOF.replace(/theorem stubDatabase_spec[\s\S]*$/, "")
    const { code, report, stderr } = checkWith(proof)
    expect(code).toBe(2)
    expect(report?.gate).toBe("block")
    expect(report?.contracts).toEqual([
      { name: "Database.Spec", witness: null, witnessed: false },
    ])
    expect(stderr).toContain("spec-gate: Database.Spec has no proven witness")
  })

  it("passes the same contract with a proven witness theorem", () => {
    const { code, report } = checkWith(GOLDEN_PROOF)
    expect(code).toBe(0)
    expect(report?.gate).toBe("pass")
    expect(report?.contracts).toEqual([
      { name: "Database.Spec", witness: "stubDatabase_spec", witnessed: true },
    ])
  })

  it("leaves proofs without contract declarations unaffected", () => {
    // A synthetic contract-free proof over the same golden: no Spec defs, no
    // witness duties — the gate is vacuously satisfied.
    const proof = `open EL.ServicePort

/-- Probe: a theorem over the generated model with no contract in sight. -/
theorem probe_structure (u : User) : u.id = u.id := rfl
`
    const { code, report } = checkWith(proof)
    expect(code).toBe(0)
    expect(report?.contracts).toEqual([])
    expect(report?.gate).toBe("pass")
  })
})

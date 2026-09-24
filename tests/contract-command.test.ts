/**
 * el-contract/0 — the `effect-lean contract` gate (DP-M09, CCR-EL-046):
 * ports <-> indexed contract artifacts, cross-checked.
 *
 * Rows:
 * 1. payment-port: artifact covers the Gateway port, witness resolves — pass
 * 2. mutated fixture (charge renamed): uncontracted operation — block
 * 3. mutated fixture (iface renamed): no artifact matches the port — block
 * 4. payment-service: no ports — vacuous pass
 *
 * Mutation rows copy the real fixture to a temp dir with the SAME basename,
 * so the stem-based CONTRACT_INDEX still resolves — the mutation is the
 * only variable.
 */
import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { describe, expect, it } from "vitest"

const CLI = ["--experimental-strip-types", "src/cli.ts"]

interface ContractReport {
  readonly reportVersion: string
  readonly gate: string
  readonly ports: ReadonlyArray<{
    tag: string
    iface: string
    ops: ReadonlyArray<{ op: string; arity: number; contracted: boolean }>
    witnesses: ReadonlyArray<{ present: boolean }>
    linked: boolean
  }>
}

const contractOn = (fixture: string): { code: number; report?: ContractReport } => {
  try {
    const stdout = execFileSync("node", [...CLI, "contract", fixture], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] })
    return { code: 0, report: JSON.parse(stdout) as ContractReport }
  } catch (e) {
    const err = e as { status?: number; stdout?: string }
    return { code: err.status ?? 1, report: err.stdout ? (JSON.parse(err.stdout) as ContractReport) : undefined }
  }
}

const mutatedCopy = (mutation: (t: string) => string): string => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "contract-mut-"))
  const fixturePath = path.join(dir, "payment-port.ts")
  const source = mutation(fs.readFileSync("fixtures/apps/payment-port.ts", "utf8"))
  fs.writeFileSync(fixturePath, source)
  return fixturePath
}

describe("CCR-EL-046 contract gate: ports <-> indexed artifacts", () => {
  it("payment-port passes: artifact covers the port, witness resolves", () => {
    const { code, report } = contractOn("fixtures/apps/payment-port.ts")
    expect(code).toBe(0)
    expect(report?.gate).toBe("pass")
    expect(report?.ports).toHaveLength(1)
    expect(report?.ports[0]?.tag).toBe("Gateway")
    expect(report?.ports[0]?.ops).toEqual([{ op: "charge", arity: 2, contracted: true }])
    expect(report?.ports[0]?.witnesses[0]?.present).toBe(true)
  })

  it("renamed op is an uncontracted operation — block", () => {
    const fixture = mutatedCopy((t) => t.replace("charge(paymentId: string, amount: number)", "pay(paymentId: string, amount: number)").replace("gw.charge(id, amount)", "gw.pay(id, amount)"))
    const { code, report } = contractOn(fixture)
    expect(code).toBe(2)
    expect(report?.gate).toBe("block")
    expect(report?.diagnostics.some((d) => d.includes('uncontracted operation'))).toBe(true)
  })

  it("renamed iface matches no artifact — block", () => {
    const fixture = mutatedCopy((t) => t.replaceAll("GatewayService", "LedgerService"))
    const { code, report } = contractOn(fixture)
    expect(code).toBe(2)
    expect(report?.gate).toBe("block")
    expect(report?.diagnostics.some((d) => d.includes("uncontracted port"))).toBe(true)
  })

  it("a fixture abstracting the boundary without the port dialect passes unlinked", () => {
    const { code, report } = contractOn("fixtures/apps/payment-service.ts")
    expect(code).toBe(0)
    expect(report?.gate).toBe("pass")
    expect(report?.ports).toEqual([
      { name: "payment-gateway", version: "1.1", artifact: "Contracts/payment-gateway.json", tag: "Gateway", iface: "GatewayService", ops: [], witnesses: [], reviewed: { by: "Mohammad Al Mechkor", role: "client stakeholder / product risk owner", date: "2026-09-24" }, linked: false },
    ])
  })
})

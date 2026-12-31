import { join, resolve } from "node:path"
import { describe, expect, it } from "vitest"
import { combineClaims } from "../packages/cli/src/claims.ts"
import { assembleReport } from "../packages/cli/src/commands/verify.ts"
import { readTsirGoldens } from "../packages/cli/src/corpus.ts"
import { outsideDrift, type DrtReport, type FunctionReport } from "../packages/drt/src/report.ts"
import { programNames } from "../scripts/lib/census-generality.mjs"

/* T-TRK-47 (C05.3): the callers that read ids of documents from outside (a report, a pin, a list of outcomes) go through
 * `idModule`/`idName`, which have no module for a malformed id. What each does with such an id is stated here. */

const REPO = resolve(import.meta.dirname, "..")
const H = (c: string) => c.repeat(64)

describe("combineClaims: the module of a declaration row that states none", () => {
  const moduleOf = (id: string, row: Record<string, unknown> = {}): string | undefined => {
    const inputs = { smt: { modules: [] }, drt: { modules: [], profile: "pr", seed: 1 } }
    const doc = combineClaims({ declarations: [{ id, ...row }] } as never, {} as never, {} as never, null, inputs as never)
    return doc.declarations.find((d) => d.id === id)?.module
  }

  it("is the module its id names", () => {
    expect(moduleOf("v:src/a.ts#f")).toBe("src/a.ts")
    expect(moduleOf("t:src/a.ts#R")).toBe("src/a.ts")
  })
  it("is the text after the kind when the id has no `#`", () => {
    expect(moduleOf("v:src/a.ts")).toBe("src/a.ts")
  })
  it("is the module the row states, when it states one", () => {
    expect(moduleOf("v:src/a.ts#f", { module: "src/b.ts" })).toBe("src/b.ts")
  })
})

describe("outsideDrift: a declaration key that names no module", () => {
  const fr = (key: string, unsupported: number): FunctionReport =>
    ({ key, seed: 1, cases: 10, distinctInputs: 10, ok: 10 - unsupported, throw: 0, outOfModel: unsupported, outside: { "fail:unsupported": unsupported }, outOfModelRatio: unsupported / 10, divergences: 0, harness: 0 })
  const report = (key: string, unsupported: number): DrtReport =>
    ({ format: "tsl-drt-report/2", modules: [{ path: "a.ts", tsirHash: H("a") }], profile: "pr", seed: 7, casesPerFunction: 10, timeoutMs: 5000, functions: [fr(key, unsupported)] }) as unknown as DrtReport

  it("is unpinned, never compared; a well-formed key is compared", () => {
    expect(outsideDrift(report("v:a.ts#f", 0), report("v:a.ts#f", 3))).toMatchObject({ compared: 1, rises: [{ key: "v:a.ts#f" }], unpinned: [] })
    for (const key of ["v:a.ts", "a.ts#f", "v:a.ts#f#2"]) {
      expect(outsideDrift(report(key, 0), report(key, 3)), key).toMatchObject({ compared: 0, rises: [], unpinned: [{ key, why: "its module's TSIR changed since the pin" }] })
    }
  })
})

describe("programNames: an outcome id that is no declaration id", () => {
  it("names nothing", () => {
    const names = programNames(["v:src/a.ts#f", "t:src/a.ts#C", "v:src/a.ts#D.m", "v:noHash", "f", "x:pkg#ext"].map((decl) => ({ decl, status: "extracted" })))
    expect([...names].sort()).toEqual(["C", "D", "f"])
  })
})

describe("verify: the register entry of a schema input domain", () => {
  it("names the function by its source name and keeps the declaration's path in the entry's id", () => {
    const { manifest, modules } = readTsirGoldens(join(REPO, "fixtures/golden/tsir"))
    const steps = (["extract", "translate", "build", "audit", "theorems"] as const).map((step) => ({ step, status: "pass", detail: "", failures: [] }))
    const report = assembleReport(
      { root: REPO, lakeRoot: REPO, proofs: "TsLeanProofs", manifest, modules, maps: [], leanModules: new Map(), intro: null, drt: null } as unknown as Parameters<typeof assembleReport>[0],
      steps as unknown as Parameters<typeof assembleReport>[1],
    ) as { readonly assumptions: readonly { readonly id: string; readonly statement: string }[] }
    const entry = report.assumptions.find((a) => a.id === "s:apps/schema-alias-widening.ts#describeRole.role")
    expect(entry?.statement).toMatch(/^the argument role of describeRole is a value of the Effect schema apps\/schema-alias-widening\.ts#RoleName: /)
  })
})

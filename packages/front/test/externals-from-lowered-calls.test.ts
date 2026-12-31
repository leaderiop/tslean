import { readFileSync, readdirSync } from "node:fs"
import { join } from "node:path"
import { beforeEach, describe, expect, it } from "vitest"
import { SCHEMA_VERSION, decodeTsirModule } from "@ts-lean/tsir"
import type { TsirExpr, TsirModule, TsirProgram, TsirStmt } from "@ts-lean/tsir"
import { extractProgram } from "../src/extract.ts"
import { extractProgram as lowerProgram } from "../src/lower/module.ts"
import { assertWellScoped, scopeViolations } from "../src/tsir-scope.ts"
import { memoInTests, type Extraction } from "./support/extract-cache.ts"
import { OPAQUE_EXTERNAL } from "../../../tests/support/opaque-call.ts"

// T-P0-57: every `extCall` of a module names an external that module declares
// (`TsirModule.externals`), and the TSIR scope check (EL-COMP-005 §5.1)
// enforces it on every extraction.

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const FIXTURE = "packages/front/test/fixtures/externals-from-lowered-calls"

function extCallIds(value: unknown, out = new Set<string>()): Set<string> {
  if (Array.isArray(value)) for (const item of value) extCallIds(item, out)
  else if (value !== null && typeof value === "object") {
    const node = value as Record<string, unknown>
    if (node["k"] === "extCall" && typeof node["ext"] === "string") out.add(node["ext"])
    for (const key of Object.keys(node)) extCallIds(node[key], out)
  }
  return out
}

const SPAN = { file: "p.ts", start: 0, end: 0, line: 1, column: 1 }
const NUM = { k: "num" } as const
const ORIGIN = { k: "lib", name: "es/Math#hypot" } as const
const external = (id: string) => ({ id, origin: ORIGIN, params: [], result: NUM, throws: null })
const ext = (id: string, args: readonly TsirExpr[] = [], receiver?: TsirExpr): TsirExpr =>
  ({ k: "extCall", ext: id, args, ...(receiver === undefined ? {} : { receiver }), type: NUM, span: SPAN }) as unknown as TsirExpr
const lit = { k: "lit", value: { k: "num", value: 1 }, type: NUM, span: SPAN } as unknown as TsirExpr
const ret = (value: TsirExpr): TsirStmt => ({ k: "return", value }) as TsirStmt

function module(path: string, body: readonly TsirStmt[], externals: readonly string[], constants: readonly TsirExpr[] = []): TsirModule {
  const f = { id: `v:${path}#f`, name: "f", exported: true, typeParams: [], params: [], result: NUM, throws: null, effects: { throws: false, mutatesParams: [], mutatesCaptures: false, async: false, libEffects: [] }, ownership: null, body, span: SPAN, specs: null }
  const cs = constants.map((value, i) => ({ id: `v:${path}#c${i}`, name: `c${i}`, exported: true, type: NUM, value, span: SPAN }))
  return { path, types: [], functions: [f], constants: cs, externals: externals.map(external), assumptions: [] } as unknown as TsirModule
}

function program(...modules: TsirModule[]): TsirProgram {
  return { schemaVersion: SCHEMA_VERSION, project: { tsconfig: "t", compilerOptions: {}, typescriptVersion: "7" }, dependencies: {}, modules, diagnostics: [], contentHash: "0".repeat(64) } as unknown as TsirProgram
}

describe("T-P0-57 the scope check: an extCall names an external its module declares", () => {
  const refs = (p: TsirProgram) => scopeViolations(p).map((violation) => violation.ref)

  it("accepts an extCall whose external the module declares", () => {
    expect(scopeViolations(program(module("p.ts", [ret(ext("x:es/Math#hypot"))], ["x:es/Math#hypot"])))).toEqual([])
  })

  it("rejects an extCall to an undeclared external, in a body, in an argument, in a receiver, and in a constant", () => {
    const p = program(module("p.ts", [ret(ext("x:a", [ext("x:b")], ext("x:c")))], [], [ext("x:d")]))
    expect(refs(p).sort()).toEqual(["x:a", "x:b", "x:c", "x:d"])
    expect(scopeViolations(p)[0]).toMatchObject({ decl: "v:p.ts#f", why: expect.stringMatching(/not an external its module declares/) })
  })

  it("rejects an extCall in a spec expression whose external the module does not declare", () => {
    const m = module("p.ts", [ret(lit)], [])
    ;(m.functions[0] as unknown as { specs: unknown }).specs = { requires: [ext("x:spec")], ensures: [] }
    expect(refs(program(m))).toEqual(["x:spec"])
  })

  it("is per module: another module's declaration of the external does not cover it", () => {
    const p = program(module("p.ts", [ret(ext("x:shared"))], []), module("q.ts", [ret(ext("x:shared"))], ["x:shared"]))
    expect(scopeViolations(p)).toMatchObject([{ decl: "v:p.ts#f", ref: "x:shared" }])
  })

  it("fails loudly through assertWellScoped", () => {
    expect(() => assertWellScoped(program(module("p.ts", [ret(ext("x:gone"))], [])))).toThrow(/^ts-lean internal error: ill-scoped TSIR[\s\S]*v:p\.ts#f: x:gone is not an external its module declares/)
  })
})

describe("T-P0-57 the lowering declares the externals of the calls it emitted", () => {
  const load = memoInTests(() => extractProgram(`${FIXTURE}/tsconfig.json`, { repoRoot: repositoryRoot() }))
  let lowered!: Extraction["program"], outcomes!: Extraction["outcomes"]
  let input!: Extraction["program"]["modules"][number] | undefined
  beforeEach(async () => {
    ;({ program: lowered, outcomes } = await load())
    input = lowered.modules.find((m) => m.path === `${FIXTURE}/input.ts`)
  })

  it("lists the opaque external a modelled entry falls back to, and every other emitted one", () => {
    expect(input).toBeDefined()
    const emitted = extCallIds([input?.functions, input?.constants])
    expect(emitted).toEqual(new Set(["x:es/ReadonlyArray#prototype.map", OPAQUE_EXTERNAL, "x:es/String#prototype.slice"]))
    expect(new Set(input?.externals.map((e) => e.id))).toEqual(emitted)
    expect(scopeViolations(lowered)).toEqual([])
  })

  it("refuses the same call with a function value of unknown body as its callback (T-P3-10, TSL-E309: map hands it the receiver)", () => {
    expect(outcomes.find((o) => o.decl.endsWith("#mapWithThisValue"))).toMatchObject({ status: "refused", codes: ["TSL-E309"] })
    expect(outcomes.find((o) => o.decl.endsWith("#mapWithThis"))).toMatchObject({ status: "extracted", codes: [] })
  })

  it("an extraction whose module drops a declared external fails (the check runs on every extraction)", async () => {
    const run = lowerProgram(`${FIXTURE}/tsconfig.json`, {
      repoRoot: repositoryRoot(),
      annotate: (p) => {
        const m = p.modules.find((candidate) => candidate.path === `${FIXTURE}/input.ts`)!
        ;(m as unknown as { externals: unknown[] }).externals = m.externals.filter((e) => e.id !== "x:es/ReadonlyArray#prototype.map")
      },
    })
    await expect(run).rejects.toThrow(/ts-lean internal error: ill-scoped TSIR[\s\S]*mapWithThis: x:es\/ReadonlyArray#prototype\.map is not an external its module declares/)
  })
})

describe("T-P0-57 the golden corpus", () => {
  it("every module's extCalls name externals it declares", () => {
    const dir = join(repositoryRoot(), "fixtures/golden/tsir")
    const manifest = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8")) as { schemaVersion?: unknown }
    const modules = readdirSync(dir)
      .filter((name) => name.endsWith(".tsir.json"))
      .map((name) => decodeTsirModule(manifest.schemaVersion, JSON.parse(readFileSync(join(dir, name), "utf8"))))
    expect(modules.length).toBeGreaterThan(0)
    const violations = scopeViolations(program(...modules)).filter((violation) => violation.ref.startsWith("x:"))
    expect(violations).toEqual([])
  })
})

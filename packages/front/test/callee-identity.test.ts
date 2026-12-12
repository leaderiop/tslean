import { beforeEach, describe, expect, it } from "vitest"
import type { TsirExpr, TsirFunction } from "@ts-lean/tsir"
import { extractProgram } from "../src/extract.ts"
import { memoInTests, type Extraction } from "./support/extract-cache.ts"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const DIR = "packages/front/test/fixtures/callee-identity"

/** Imported callees and identifiers resolve by symbol identity (T-P0-26). The
 * fixture has TWO modules exporting `f` (a.ts sorts first, b.ts last) and a
 * generic `pick` in one module with a plain `pick` in another. */
describe("callee identity (T-P0-26)", () => {
  const load = memoInTests(() => extractProgram(`${DIR}/tsconfig.json`, { repoRoot: repositoryRoot() }))
  let program!: Extraction["program"], outcomes!: Extraction["outcomes"]
  beforeEach(async () => {
    ;({ program, outcomes } = await load())
  })
  const fn = (file: string, name: string): TsirFunction => {
    const found = program.modules.find((m) => m.path.endsWith(`/${file}`))?.functions.find((f) => f.name === name)
    expect(found, `${file}#${name} was lowered`).toBeDefined()
    return found as TsirFunction
  }
  const returned = (f: TsirFunction): TsirExpr => (f.body.find((s) => s.k === "return") as unknown as { value: TsirExpr }).value
  const A = `v:${DIR}/a.ts#f`
  const B = `v:${DIR}/b.ts#f`

  it("binds the declaration the import names, not the last module exporting the name", () => {
    // The importer of the FIRST module in sort order: last-writer-wins bound it to b.ts.
    expect(returned(fn("use.ts", "useFirst"))).toMatchObject({ k: "call", callee: A })
  })

  it("resolves an aliased import (`import { f as g }`)", () => {
    expect(returned(fn("use.ts", "useAliased"))).toMatchObject({ k: "call", callee: B })
  })

  it("resolves through a renamed re-export chain", () => {
    expect(returned(fn("use.ts", "useReexported"))).toMatchObject({ k: "call", callee: A })
  })

  it("resolves an imported function passed as a value", () => {
    expect(returned(fn("use.ts", "passFirst"))).toMatchObject({ k: "var", ref: A })
    expect(returned(fn("use.ts", "passAliased"))).toMatchObject({ k: "var", ref: B })
  })

  it("keeps a parameter of the same name ahead of every import", () => {
    expect(returned(fn("use.ts", "shadowed"))).toMatchObject({ k: "call", callee: "l:f" })
  })

  it("refuses what it cannot map to a collected declaration instead of guessing", () => {
    // `NsA.f(x)` is a member call on a namespace import: not resolved by v0.
    const outcome = outcomes.find((o) => (o.decl as string).endsWith("use.ts#viaNamespace"))
    expect(outcome?.status).toBe("refused")
    expect(outcome?.codes.map(String)).toEqual(["TSL-E213"])
    expect(program.modules.find((m) => m.path.endsWith("/use.ts"))?.functions.some((f) => f.name === "viaNamespace")).toBe(false)
  })

  it("a generic in one module does not hide a plain declaration of the same name in another", () => {
    expect(returned(fn("plain.ts", "plainUser"))).toMatchObject({ k: "call", callee: `v:${DIR}/plain.ts#pick` })
    const instance = returned(fn("generic.ts", "genericUser")) as { k: string; callee: string }
    expect(instance.k).toBe("call")
    expect(instance.callee).toMatch(new RegExp(`^v:${DIR}/generic\\.ts#pick__`))
  })

  it("resolves a default import to the declaration's own name (the symbol is named `default`)", () => {
    expect(returned(fn("shadow.ts", "useDefault"))).toMatchObject({ k: "call", callee: `v:${DIR}/dflt.ts#dflt` })
  })

  it("resolves through `export *`", () => {
    expect(returned(fn("shadow.ts", "useStar"))).toMatchObject({ k: "call", callee: A })
  })

  it("a local in a nested block or lambda shadows the import only inside that scope", () => {
    const callees = (f: TsirFunction): string[] => JSON.stringify(f.body).match(/"callee":"[^"]*"/g)?.map((c) => c.slice(10, -1)) ?? []
    expect(callees(fn("shadow.ts", "blockShadow"))).toEqual(["l:f", A])
    expect(callees(fn("shadow.ts", "lambdaShadow"))).toEqual(["l:f", "l:h", A])
  })
})

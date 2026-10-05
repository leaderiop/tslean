import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { describe, expect, it } from "vitest"
import { decodeTsirModule, idModule, idName } from "@ts-lean/tsir"
import { extractProgram } from "../src/extract.ts"

// T-CHK-08 (C09.6): spec 005 §2, an external's `params` are the checker-resolved
// parameter types of its signature at the call, one per declared parameter.

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

describe("externals record their resolved parameter types (T-CHK-08, C09.6)", () => {
  it("lists one resolved parameter per signature parameter, opaque when unmapped", async () => {
    const { program } = await extractProgram("packages/front/test/fixtures/externals-params/tsconfig.json", { repoRoot: repositoryRoot() })
    const module = program.modules.find((m) => m.path.endsWith("input.ts"))
    expect(module).toBeDefined()
    const byId = new Map((module?.externals ?? []).map((e) => [e.id as string, e]))
    const kinds = (id: string): string[] => (byId.get(id)?.params ?? []).map((p) => p.k)
    expect(kinds("x:es/String#prototype.slice")).toEqual(["option", "option"])
    expect(kinds("x:es/NumberConstructor#isInteger")).toEqual(["opaque"])
    const isInteger = byId.get("x:es/NumberConstructor#isInteger")
    expect(isInteger?.params[0]).toEqual({ k: "opaque", origin: isInteger?.origin })
    // a rest parameter is one list-typed entry
    expect(kinds("x:es/String#prototype.concat")).toEqual(["array"])
    // a generic callee: the callback is a function type over the instantiated element type
    expect(kinds("x:es/ReadonlyArray#prototype.map")[0]).toBe("fn")
    expect(kinds("x:es/ReadonlyArray#prototype.map")).toEqual(["fn", "opaque"])
    // a package call (`expect.assertions(n: number)`): its origin is the package, the parameter is `num`
    const pkg = [...byId.values()].find((e) => e.origin.k === "package" && e.origin.export === "assertions")
    expect(pkg?.params).toEqual([{ k: "num" }])
  })

  it("the golden corpus records at least one parameter for every external", () => {
    const dir = join(repositoryRoot(), "fixtures/golden/tsir")
    const manifest = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8")) as { schemaVersion?: unknown }
    let seen = 0
    for (const name of readdirSync(dir).filter((n) => n.endsWith(".tsir.json"))) {
      const module = decodeTsirModule(manifest.schemaVersion, JSON.parse(readFileSync(join(dir, name), "utf8")))
      for (const external of module.externals) {
        seen++
        expect({ name, id: external.id, empty: external.params.length === 0 }).toEqual({ name, id: external.id, empty: false })
      }
    }
    expect(seen).toBeGreaterThan(0)
  })
})

// T-CHK-17 (C09.15): shapes the one source fixture cannot reach.
describe("externals record every parameter shape (T-CHK-17, C09.15)", () => {
  const fixtures = join(repositoryRoot(), "packages/front/test/fixtures/externals-params")

  it("a rest parameter after fixed parameters is the LAST entry, as a mutable array", async () => {
    const { program } = await extractProgram("packages/front/test/fixtures/externals-params/tsconfig.json", { repoRoot: repositoryRoot() })
    const module = program.modules.find((m) => m.path.endsWith("input.ts"))
    const raw = (module?.externals ?? []).find((e) => e.id === "x:es/StringConstructor#raw")
    expect(raw?.params.map((p) => p.k)).toEqual(["opaque", "array"])
    expect(raw?.params[1]).toMatchObject({ k: "array", readonly: false, elem: { k: "opaque" } })
  })

  it("package declaration shapes: tuple rest, `this`, destructured, optional and default parameters", async () => {
    const dir = mkdtempSync(join(tmpdir(), "tsl-ext-params-"))
    try {
      const pkg = join(dir, "node_modules/tsl-shapes")
      mkdirSync(pkg, { recursive: true })
      for (const name of ["package.json", "index.d.ts"]) writeFileSync(join(pkg, name), readFileSync(join(fixtures, "pkg-src", name), "utf8"))
      writeFileSync(join(dir, "input.ts"), readFileSync(join(fixtures, "pkg-input.ts"), "utf8"))
      writeFileSync(join(dir, "tsconfig.json"), readFileSync(join(fixtures, "tsconfig.json"), "utf8"))
      const { program } = await extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir })
      const module = program.modules.find((m) => m.path.endsWith("input.ts"))
      const params = (name: string): unknown => (module?.externals ?? []).find((e) => e.origin.k === "package" && e.origin.export === name)?.params
      const num = { k: "num" }
      const str = { k: "str" }
      const maybeStr = { k: "option", some: str, none: "undef" }
      const names = ["fixedThenRest", "tupleRest", "leadingThenTupleRest", "optionalTupleRest", "tupleWithRest", "tick", "destructured", "optionalParam", "defaultParam"]
      const probe = Object.fromEntries(names.map((n) => [n, params(n)]))
      expect(probe).toEqual({
        // fixed parameters, then the rest list last
        fixedThenRest: [num, str, { k: "array", elem: { k: "bool" }, readonly: false }],
        // a tuple rest is expanded to its positional elements (the checker answers
        // only the first element at the rest index; recording `array<num>` was wrong)
        tupleRest: [num, str],
        leadingThenTupleRest: [{ k: "bool" }, num, str],
        optionalTupleRest: [num, maybeStr],
        // a rest element inside the tuple is the trailing list
        tupleWithRest: [num, { k: "array", elem: str, readonly: false }],
        // a `this` parameter is not a parameter of the signature
        tick: [num],
        // a destructured parameter is its one declared type, a synthesized record
        destructured: [{ k: "ref", decl: "t:input.ts#RecordAB" }],
        // an optional parameter and a defaulted one (a declaration cannot say `= 1`) are options
        optionalParam: [{ k: "option", some: num, none: "undef" }],
        defaultParam: [{ k: "option", some: num, none: "undef" }, maybeStr],
      })
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

// T-CHK-18 (C09.15): the rest shapes T-CHK-17 left on the array fallback, and the
// id of a synthesized parameter record.
describe("external rest shapes and synthesized parameter ids (T-CHK-18, C09.15)", () => {
  const fixtures = join(repositoryRoot(), "packages/front/test/fixtures/externals-params")
  const num = { k: "num" }
  const str = { k: "str" }

  /** One temporary project: the package declaration at `dts` (relative to the package), the importing module at `input`. */
  async function externalsOf(layout: { dts: string; input: string }): Promise<Map<string, { params: unknown; origin: unknown }>> {
    const dir = mkdtempSync(join(tmpdir(), "tsl-ext-rest-"))
    try {
      const pkg = join(dir, "node_modules/tsl-shapes")
      mkdirSync(dirname(join(pkg, layout.dts)), { recursive: true })
      writeFileSync(join(pkg, "package.json"), JSON.stringify({ name: "tsl-shapes", version: "1.0.0", types: layout.dts, main: "index.js" }))
      writeFileSync(join(pkg, layout.dts), readFileSync(join(fixtures, "pkg-src", "index.d.ts"), "utf8"))
      mkdirSync(dirname(join(dir, layout.input)), { recursive: true })
      writeFileSync(join(dir, layout.input), readFileSync(join(fixtures, "pkg-input.ts"), "utf8"))
      const tsconfig = JSON.parse(readFileSync(join(fixtures, "tsconfig.json"), "utf8")) as { files: string[] }
      tsconfig.files = [layout.input]
      writeFileSync(join(dir, "tsconfig.json"), JSON.stringify(tsconfig))
      const { program } = await extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir })
      const module = program.modules.find((m) => m.path === layout.input)
      expect(module).toBeDefined()
      const out = new Map<string, { params: unknown; origin: unknown }>()
      for (const e of module?.externals ?? []) if (e.origin.k === "package") out.set(e.origin.export, { params: e.params, origin: e.origin })
      return out
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }

  it("an empty tuple rest has arity 0; a union of tuples is one explicit array of opaque; a variadic-generic rest is the resolved tuple", async () => {
    const externals = await externalsOf({ dts: "index.d.ts", input: "input.ts" })
    const params = (name: string): unknown => externals.get(name)?.params
    // `...a: []` records NO entry (it used to record `[array<opaque>]`)
    expect(params("emptyRest")).toEqual([])
    // `...a: [number] | [string, boolean]` is not one positional list: ONE array of opaque,
    // never the first member's list (`[num]`)
    const origin = externals.get("unionRest")?.origin
    expect(params("unionRest")).toEqual([{ k: "array", elem: { k: "opaque", origin }, readonly: false }])
    // `...a: [...T, string]` at `T = [number, boolean]`: the resolved signature is an ordinary tuple, expanded
    expect(params("variadicRest")).toEqual([num, { k: "bool" }, str])
    // `...a: T` at the call's arguments: the resolved tuple, expanded
    expect(params("genericRest")).toEqual([num, str, { k: "bool" }])
  })

  it("a synthesized parameter record is `t:<module>#<Name>`: the same package declaration at any location records the same id", async () => {
    const destructuredOf = async (layout: { dts: string; input: string }): Promise<unknown> => (await externalsOf(layout)).get("destructured")?.params
    const base = await destructuredOf({ dts: "index.d.ts", input: "input.ts" })
    expect(base).toEqual([{ k: "ref", decl: "t:input.ts#RecordAB" }])
    // the declaration file moves (another name, another directory): the id does not
    expect(await destructuredOf({ dts: "dist/types/other-name.d.ts", input: "input.ts" })).toEqual(base)
    // the importing module moves: only the module slot (the owner, repository-relative) follows it;
    // the name is the shape's, and no declaring-file or temporary-directory path enters the id
    const moved = (await destructuredOf({ dts: "dist/types/other-name.d.ts", input: "src/nested/renamed.ts" })) as { decl: string }[]
    const id = moved[0]?.decl as string
    expect(idModule(id)).toBe("src/nested/renamed.ts")
    expect(idName(id)).toBe("RecordAB")
    expect(id).not.toMatch(/node_modules|other-name|tsl-ext-rest|\.d\.ts/)
  })
})

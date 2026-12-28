import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { describe, expect, it } from "vitest"
import { decodeTsirModule, idModule, idName, UNKNOWN_TYPE } from "@ts-lean/tsir"
import type { TsirModule } from "@ts-lean/tsir"
import { extractProgram } from "../src/extract.ts"
import { programConfig } from "./support/program-config.ts"
import { shareChecker } from "./support/kept-checker.ts"

shareChecker()

// T-CHK-08 (C09.6): spec 005 §2, an external's `params` are the checker-resolved
// parameter types of its signature at the call, one per declared parameter.

/** The lowered program, nothing refused after the lowering: these tests read what the lowering records of an external, and
 * extraction refuses a package function whose result nothing fixes (T-P6-89). */
const RAW = (repoRoot: string) => ({ repoRoot, reportOwnershipOnly: true })

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

/** The golden corpus' modules, plus this test's fixture module: since T-P2-26 interpreted `Number.is*`, the golden corpus
 * has no external, so the fixture keeps the per-external checks below non-vacuous. */
async function modulesWithExternals(): Promise<{ readonly name: string; readonly module: TsirModule }[]> {
  const dir = join(repositoryRoot(), "fixtures/golden/tsir")
  const manifest = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8")) as { schemaVersion?: unknown }
  const golden = readdirSync(dir)
    .filter((n) => n.endsWith(".tsir.json"))
    .map((name) => ({ name, module: decodeTsirModule(manifest.schemaVersion, JSON.parse(readFileSync(join(dir, name), "utf8"))) }))
  const { program } = await extractProgram("packages/front/test/fixtures/externals-params/tsconfig.json", RAW(repositoryRoot()))
  return [...golden, ...program.modules.map((module) => ({ name: module.path, module }))]
}

describe("externals record their resolved parameter types (T-CHK-08, C09.6)", () => {
  it("lists one resolved parameter per signature parameter, opaque when unmapped", async () => {
    const { program } = await extractProgram("packages/front/test/fixtures/externals-params/tsconfig.json", RAW(repositoryRoot()))
    const module = program.modules.find((m) => m.path.endsWith("input.ts"))
    expect(module).toBeDefined()
    const byId = new Map((module?.externals ?? []).map((e) => [e.id as string, e]))
    const kinds = (id: string): string[] => (byId.get(id)?.params ?? []).map((p) => p.k)
    expect(kinds("x:es/String#prototype.slice")).toEqual(["option", "option"])
    // `isSafeInteger(number: unknown)`: the parameter is the `unknown` carrier (T-P0-45), no longer unmapped.
    expect(kinds("x:es/NumberConstructor#isSafeInteger")).toEqual(["opaque"])
    expect(byId.get("x:es/NumberConstructor#isSafeInteger")?.params[0]).toEqual(UNKNOWN_TYPE)
    // a rest parameter is one list-typed entry
    expect(kinds("x:es/String#prototype.concat")).toEqual(["array"])
    // a generic callee: the callback is a function type over the instantiated element type
    expect(kinds("x:es/ReadonlyArray#prototype.map")[0]).toBe("fn")
    expect(kinds("x:es/ReadonlyArray#prototype.map")).toEqual(["fn", "opaque"])
    // a package call (`expect.assertions(n: number)`): its origin is the package, the parameter is `num`
    const pkg = [...byId.values()].find((e) => e.origin.k === "package" && e.origin.export === "assertions")
    expect(pkg?.params).toEqual([{ k: "num" }])
  })

  it("the golden corpus (and the fixture) records at least one parameter for every external", async () => {
    // A member that takes no parameter records none: `Array#pop` and `Array#shift` (the taking calls of a local builder,
    // `const frame = stack.pop()`, T-P0-79).
    const NO_PARAMETER = new Set(["x:es/Array#prototype.pop", "x:es/Array#prototype.shift"])
    let seen = 0
    for (const { name, module } of await modulesWithExternals()) {
      for (const external of module.externals) {
        seen++
        if (NO_PARAMETER.has(external.id)) {
          expect({ name, id: external.id, params: external.params }).toEqual({ name, id: external.id, params: [] })
          continue
        }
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
    const { program } = await extractProgram("packages/front/test/fixtures/externals-params/tsconfig.json", RAW(repositoryRoot()))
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
      const { program } = await extractProgram(join(dir, "tsconfig.json"), RAW(dir))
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
        destructured: [{ k: "ref", decl: expect.stringMatching(/^t:input\.ts#RecordAB-[0-9a-f]{12}$/) }],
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
      const tsconfig = JSON.parse(readFileSync(join(fixtures, "tsconfig.json"), "utf8")) as { compilerOptions: object; files: string[] }
      tsconfig.files = [layout.input]
      writeFileSync(join(dir, "tsconfig.json"), programConfig(tsconfig))
      const { program } = await extractProgram(join(dir, "tsconfig.json"), RAW(dir))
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
    expect(base).toEqual([{ k: "ref", decl: expect.stringMatching(/^t:input\.ts#RecordAB-[0-9a-f]{12}$/) }])
    // the declaration file moves (another name, another directory): the id does not
    expect(await destructuredOf({ dts: "dist/types/other-name.d.ts", input: "input.ts" })).toEqual(base)
    // the importing module moves: only the module slot (the owner, repository-relative) follows it;
    // the name is the shape's, and no declaring-file or temporary-directory path enters the id
    const moved = (await destructuredOf({ dts: "dist/types/other-name.d.ts", input: "src/nested/renamed.ts" })) as { decl: string }[]
    const id = moved[0]?.decl as string
    expect(idModule(id)).toBe("src/nested/renamed.ts")
    expect(idName(id)).toMatch(/^RecordAB-[0-9a-f]{12}$/)
    expect(id).not.toMatch(/node_modules|other-name|tsl-ext-rest|\.d\.ts/)
  })
})

// T-CHK-19 (C09.16, C09.17): rest shapes that are not a bare tuple to the adapter, a union branch the
// array fallback cannot imitate, and one id listed by several declarations.
describe("external rest exactness and one entry per id (T-CHK-19, C09.16, C09.17)", () => {
  const fixtures = join(repositoryRoot(), "packages/front/test/fixtures/externals-params")
  const num = { k: "num" }
  const str = { k: "str" }

  interface Probed {
    readonly externals: readonly { id: string; params: unknown; result: unknown; origin: unknown }[]
    readonly diagnostics: readonly { code: string; message: string; file: string; line: number }[]
    readonly outcomes: ReadonlyMap<string, string>
  }

  async function probeRests(): Promise<Probed> {
    const dir = mkdtempSync(join(tmpdir(), "tsl-ext-rests-"))
    try {
      const pkg = join(dir, "node_modules/tsl-shapes")
      mkdirSync(pkg, { recursive: true })
      for (const name of ["package.json", "index.d.ts"]) writeFileSync(join(pkg, name), readFileSync(join(fixtures, "pkg-src", name), "utf8"))
      writeFileSync(join(dir, "input.ts"), readFileSync(join(fixtures, "pkg-input-rests.ts"), "utf8"))
      writeFileSync(join(dir, "tsconfig.json"), readFileSync(join(fixtures, "tsconfig.json"), "utf8"))
      const { program, outcomes: declared } = await extractProgram(join(dir, "tsconfig.json"), RAW(dir))
      const module = program.modules.find((m) => m.path === "input.ts")
      expect(module).toBeDefined()
      const outcomes = new Map<string, string>()
      for (const outcome of declared) outcomes.set(outcome.decl.replace(/^v:input\.ts#/, ""), outcome.status)
      return {
        externals: (module?.externals ?? []).map((e) => ({ id: e.id as string, params: e.params, result: e.result, origin: e.origin })),
        diagnostics: program.diagnostics.map((d) => ({ code: d.code, message: d.message, file: d.span.file, line: d.span.line })),
        outcomes,
      }
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }

  it("a tuple behind readonly, an alias, a brand or an object is decoded through its tuple: exact positions, never `[array<num>]`", async () => {
    const { externals } = await probeRests()
    const params = (name: string): unknown => externals.find((e) => (e.origin as { export?: string }).export === name)?.params
    const maybeStr = { k: "option", some: str, none: "undef" }
    for (const name of ["roTupleRest", "tupleObjRest", "tupleEmptyRest", "brandedRest", "sameTuplesRest", "aliasRest", "aliasBrandedRest", "roAliasRest"]) {
      expect({ name, params: params(name) }).toEqual({ name, params: [num, str] })
    }
    // an optional member stays its option; the empty tuple behind a brand is arity 0
    expect(params("optionalObjRest")).toEqual([num, maybeStr])
    expect(params("emptyBrandedRest")).toEqual([])
    // an array stays one list of its element type, with or without the object part or `readonly`
    for (const name of ["arrayObjRest", "roArrayRest", "roArrayObjRest"]) {
      expect({ name, params: params(name) }).toEqual({ name, params: [{ k: "array", elem: num, readonly: false }] })
    }
  })

  it("a union with a tuple member is one array of opaque, and the array fallback would differ", async () => {
    const { externals } = await probeRests()
    const entry = (name: string) => externals.find((e) => (e.origin as { export?: string }).export === name)
    const opaqueList = (name: string): unknown => [{ k: "array", elem: { k: "opaque", origin: entry(name)?.origin }, readonly: false }]
    // `[number] | [number, number]`: every member is a number list; the fallback's element type is `number`,
    // so `array<num>` would claim a one-or-two-number list is any number of numbers, and `[number, string] | number[]`
    // used to record `array<num>`, hiding the string
    for (const name of ["unionSameElemRest", "unionMixedRest", "unionBrandedRest"]) {
      expect({ name, params: entry(name)?.params }).toEqual({ name, params: opaqueList(name) })
    }
    // a union of plain arrays has no tuple member: the fallback is the exact answer, the list of the union of the element
    // types (`number[] | string[]` lists `string | number`, a union of primitive members since T-P6-08; it was opaque while
    // that union had no TSIR type)
    expect(entry("unionArraysRest")?.params).toEqual([{ k: "array", elem: { k: "ref", decl: "t:input.ts#StringOrNumber" }, readonly: false }])
    expect(entry("unionArrayRoRest")?.params).toEqual([{ k: "array", elem: num, readonly: false }])
  })

  it("two tuples, or a tuple and an array, are refused TSL-E214 at the call; the other declarations still lower", async () => {
    const { diagnostics, externals, outcomes } = await probeRests()
    const refused = diagnostics.filter((d) => d.message.includes("external rest parameter"))
    // the third refusal is `secondCallRefused` (a refusing second call of one id, tested below)
    expect(refused.map((d) => d.code)).toEqual(["TSL-E214", "TSL-E214", "TSL-E214"])
    expect(refused.every((d) => d.file === "input.ts" && d.line > 0)).toBe(true)
    expect(refused[0]?.message).toContain("[number, ...string[]] & [number, string]")
    expect(refused[1]?.message).toContain("[number, string] & readonly string[]")
    expect(refused[2]?.message).toContain("[number, ...string[]] & [number, string]")
    expect(outcomes.get("call_tuplesRest")).toBe("refused")
    expect(outcomes.get("call_tupleRoArrayRest")).toBe("refused")
    expect(outcomes.get("call_tupleObjRest")).toBe("extracted")
    expect(outcomes.get("call_unionMixedRest")).toBe("extracted")
    // a refused call registers no external
    expect(externals.some((e) => ["tuplesRest", "tupleRoArrayRest"].includes((e.origin as { export?: string }).export ?? ""))).toBe(false)
  })

  it("a module lists an id once: instantiations are widened, equal ones stay", async () => {
    const { externals } = await probeRests()
    const ids = externals.map((e) => e.id)
    expect(new Set(ids).size).toBe(ids.length)
    const entry = (name: string) => externals.find((e) => (e.origin as { export?: string }).export === name)
    const origin = entry("genericRest")?.origin
    const opaque = { k: "opaque", origin }
    // `genericRest(1, "x")`, `genericRest(true)`, `genericRest(2, true)`: arities differ, so one array of opaque
    expect(entry("genericRest")?.params).toEqual([{ k: "array", elem: opaque, readonly: false }])
    // `tupleRest` from two declarations with the same shape: unchanged, one entry
    expect(entry("tupleRest")?.params).toEqual([num, str])
    // `constrainedRest(1, "x")` and `(2, "y")` infer different literal types per position: opaque per position
    const constrained = { k: "opaque", origin: entry("constrainedRest")?.origin }
    expect(entry("constrainedRest")?.params).toEqual([constrained, constrained])
    expect(entry("constrainedRest")?.result).toEqual({ k: "void" })
    // `pickRest(1)` returns the literal `1`, `pickRest("a")` the literal "a": the list position and the result both widen
    const picked = { k: "opaque", origin: entry("pickRest")?.origin }
    expect(entry("pickRest")?.params).toEqual([picked])
    expect(entry("pickRest")?.result).toEqual(picked)
  })

  it("two calls of one id inside ONE function widen, in both orders and at different arities", async () => {
    const { externals } = await probeRests()
    const entry = (name: string) => externals.find((e) => (e.origin as { export?: string }).export === name)
    // `ident(y: string)` then `ident(x: number)`: the record is the widening, never the first call (`[str] -> str`)
    const ident = entry("ident")
    const opaque = { k: "opaque", origin: ident?.origin }
    expect(externals.filter((e) => (e.origin as { export?: string }).export === "ident")).toHaveLength(1)
    expect(ident?.params).toEqual([opaque])
    expect(ident?.result).toEqual(opaque)
    // `genArr(x)` and `genArr(y, y)` inside one function: arity 1 and 2, so one list of opaque, in either order
    const genArr = entry("genArr")
    expect(genArr?.params).toEqual([{ k: "array", elem: { k: "opaque", origin: genArr?.origin }, readonly: false }])
  })

  it("the same one-function calls widen in either order: each order alone records the same entry", async () => {
    const dir = mkdtempSync(join(tmpdir(), "tsl-ext-order-"))
    try {
      const pkg = join(dir, "node_modules/tsl-shapes")
      mkdirSync(pkg, { recursive: true })
      for (const name of ["package.json", "index.d.ts"]) writeFileSync(join(pkg, name), readFileSync(join(fixtures, "pkg-src", name), "utf8"))
      writeFileSync(join(dir, "tsconfig.json"), readFileSync(join(fixtures, "tsconfig.json"), "utf8"))
      const bodies: Record<string, string> = {
        strNum: "s.ident(y); s.ident(x)",
        numStr: "s.ident(x); s.ident(y)",
        shortLong: "s.genArr(x); s.genArr(y, y)",
        longShort: "s.genArr(y, y); s.genArr(x)",
      }
      const recorded: Record<string, unknown> = {}
      for (const [key, body] of Object.entries(bodies)) {
        writeFileSync(join(dir, "input.ts"), `import * as s from "tsl-shapes"\nexport function f(x: number, y: string): void { ${body} }\n`)
        const { program } = await extractProgram(join(dir, "tsconfig.json"), RAW(dir))
        const e = program.modules.find((m) => m.path === "input.ts")?.externals ?? []
        expect(e).toHaveLength(1)
        recorded[key] = { params: e[0]?.params, result: e[0]?.result }
      }
      expect(recorded.strNum).toEqual(recorded.numStr)
      expect(recorded.shortLong).toEqual(recorded.longShort)
      expect((recorded.strNum as { params: { k: string }[] }).params).toEqual([{ k: "opaque", origin: expect.anything() }])
      expect((recorded.shortLong as { params: { k: string }[] }).params).toEqual([{ k: "array", elem: { k: "opaque", origin: expect.anything() }, readonly: false }])
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it("the SECOND call of an id is examined for the refusal: a refusing second overload refuses the declaration", async () => {
    const { diagnostics, outcomes, externals } = await probeRests()
    const refused = diagnostics.filter((d) => d.message.includes("external rest parameter") && d.message.includes("[number, ...string[]] & [number, string]"))
    expect(refused.map((d) => d.code)).toEqual(["TSL-E214", "TSL-E214"])
    expect(outcomes.get("secondCallRefused")).toBe("refused")
    expect(externals.some((e) => (e.origin as { export?: string }).export === "refusedLater")).toBe(false)
  })

  it("no module of the golden corpus (or the fixture) lists an external id twice", async () => {
    let seen = 0
    for (const { name, module } of await modulesWithExternals()) {
      const ids = module.externals.map((e) => e.id)
      seen += ids.length
      expect({ name, duplicated: ids.filter((id, i) => ids.indexOf(id) !== i) }).toEqual({ name, duplicated: [] })
    }
    expect(seen).toBeGreaterThan(0)
  })
})

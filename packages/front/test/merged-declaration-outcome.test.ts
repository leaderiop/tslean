import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { extractProgram } from "../src/extract.ts"
import { assertUniqueOutcomeIds, type DeclarationOutcome } from "../src/lower/module.ts"
import { extractCached } from "./support/extract-cache.ts"

/** T-P6-38: TypeScript merges several statements into one declaration (`var v` twice, interface and enum merging, a
 * function or class with a namespace or an interface of its name), and the lowering emitted one outcome row per
 * statement, so legal code gave several rows with one id: `v:<rel>#f` was both `extracted` and `refused`, and every pass
 * that finds a row by id acted on whichever came first. Statements that are not one declaration shared an id too: every
 * re-export of a module was `v:<rel>#reexport` (also the id of a declaration named `reexport`), and two module-level
 * statements on one line share `v:<rel>#top-level@<line>`.
 *
 * The rule (documented on `oneRowPerDeclaration`): the rows of one id become ONE row. It is `refused` when any part is
 * refused, otherwise `extracted` when any part is, else `typeOnly`, else `reexport`; its codes are the union of the
 * parts' codes. The span runs from the first part's start (its line and column) to the end of
 * the last part, so every diagnostic of a part lies inside its row. The TSIR follows the row: a refused row's function or
 * constant leaves the program, and its users are refused TSL-E217. A re-export declares nothing and is named by its
 * position, `v:<rel>#reexport@<line>:<column>`. Extraction then checks that no two rows of the program share an id (an
 * internal error). */

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const DIR = "packages/front/test/fixtures/merged-declaration-outcome"
const input = (name: string, kind = "v"): string => `${kind}:${DIR}/input.ts#${name}`
const reexport = (name: string): string => `v:${DIR}/reexport.ts#${name}`

async function extracted() {
  return extractCached(`${DIR}/tsconfig.json`, repositoryRoot())
}

function rowsOf(outcomes: readonly DeclarationOutcome[], decl: string): readonly DeclarationOutcome[] {
  return outcomes.filter((o) => o.decl === decl)
}

function row(outcomes: readonly DeclarationOutcome[], decl: string): [string, readonly string[]] {
  const rows = rowsOf(outcomes, decl)
  expect(rows, decl).toHaveLength(1)
  return [rows[0]!.status, rows[0]!.codes]
}

describe("one outcome row per declaration id (T-P6-38)", () => {
  it("no two outcome rows of the program share an id", async () => {
    const { outcomes } = await extracted()
    const decls = outcomes.map((o) => o.decl)
    expect(decls.filter((d, i) => decls.indexOf(d) !== i)).toEqual([])
  })

  it("a merged declaration has one row: refused when any part is refused, with the union of the parts' codes", async () => {
    const { outcomes } = await extracted()
    expect(row(outcomes, input("v"))).toEqual(["refused", ["TSL-E231"]])
    expect(row(outcomes, input("I", "t"))).toEqual(["typeOnly", []])
    expect(row(outcomes, input("E", "t"))).toEqual(["refused", ["TSL-E114"]])
    expect(row(outcomes, input("f"))).toEqual(["refused", ["TSL-E242"]])
    expect(row(outcomes, input("C", "t"))).toEqual(["refused", ["TSL-E121"]])
    expect(row(outcomes, input("N"))).toEqual(["refused", ["TSL-E242"]])
    expect(row(outcomes, input("T", "t"))).toEqual(["typeOnly", []])
    // The type collection refuses the merged interface at each part; the row is refused with it.
    expect(row(outcomes, input("J", "t"))).toEqual(["refused", ["TSL-E104"]])
  })

  it("two module-level statements on one line have one row", async () => {
    const { outcomes } = await extracted()
    expect(row(outcomes, input("top-level@19"))).toEqual(["refused", ["TSL-E242"]])
  })

  it("a re-export is named by its position, and a declaration named `reexport` keeps its own row", async () => {
    const { outcomes } = await extracted()
    expect(outcomes.filter((o) => o.status === "reexport").map((o) => o.decl)).toEqual([
      input("reexport@17:1"),
      input("reexport@18:1"),
      reexport("reexport@3:1"),
      reexport("reexport@4:1"),
    ])
    expect(row(outcomes, reexport("reexport"))).toEqual(["extracted", []])
    expect(row(outcomes, reexport("readReexport"))).toEqual(["extracted", []])
  })

  it("the TSIR follows the row: the refused function f leaves the program, and its user is refused TSL-E217", async () => {
    const { program, outcomes } = await extracted()
    const module = program.modules.find((m) => m.path === `${DIR}/input.ts`)!
    const values = new Set<string>([...module.functions.map((fn) => fn.id), ...module.constants.map((c) => c.id)])
    expect(values.has(input("f"))).toBe(false)
    expect(row(outcomes, input("useF"))).toEqual(["refused", ["TSL-E217"]])
    expect(program.diagnostics.some((d) => d.code === "TSL-E217" && d.message.includes(input("f")))).toBe(true)
    // Every value row of the program agrees with the TSIR: extracted is in it, refused is not.
    const all = new Set(program.modules.flatMap((m) => [...m.functions.map((fn) => fn.id as string), ...m.constants.map((c) => c.id as string)]))
    for (const o of outcomes.filter((o) => o.decl.startsWith("v:"))) {
      if (o.status === "extracted") expect(all.has(o.decl), o.decl).toBe(true)
      if (o.status === "refused") expect(all.has(o.decl), o.decl).toBe(false)
    }
    expect(row(outcomes, input("useI"))).toEqual(["extracted", []])
    expect(row(outcomes, input("a"))).toEqual(["extracted", []])
  })

  it("a refused merged function takes the external only it calls out of its module", async () => {
    const { program, outcomes } = await extracted()
    const module = program.modules.find((m) => m.path === `${DIR}/external.ts`)!
    expect(row(outcomes, `v:${DIR}/external.ts#g`)).toEqual(["refused", ["TSL-E242"]])
    expect(module.functions.map((fn) => fn.id)).toEqual([`v:${DIR}/external.ts#h`])
    expect(module.externals.map((e) => e.id)).toEqual(["x:es/Math#atan2"])
  })

  it("a merged row spans its parts: it starts at the first, ends at the last, and holds every part's diagnostic", async () => {
    const { program, outcomes } = await extracted()
    const text = readFileSync(`${repositoryRoot()}/${DIR}/input.ts`, "utf8")
    const at = (needle: string, nth = 0): number => {
      let index = -1
      for (let k = 0; k <= nth; k++) index = text.indexOf(needle, index + 1)
      return index
    }
    const f = rowsOf(outcomes, input("f"))[0]!.span!
    expect([f.start, f.line, f.column]).toEqual([at("export function f("), 7, 1])
    expect(f.end).toBe(at("export namespace f") + "export namespace f { export const k = 1 }".length)
    const v = rowsOf(outcomes, input("v"))[0]!.span!
    expect([v.start, v.end]).toEqual([at("var v"), at("var v", 1) + "var v = 2".length])
    for (const d of program.diagnostics.filter((d) => d.category === "error" && d.span.file === `${DIR}/input.ts`)) {
      const owner = outcomes.find((o) => o.status === "refused" && o.span !== undefined && o.span.start <= d.span.start && d.span.start < o.span.end)
      expect(owner, `${d.code} at line ${d.span.line}`).toBeDefined()
    }
  })

  it("the rows are the same on a second extraction", async () => {
    const first = (await extracted()).outcomes
    const second = (await extractProgram(`${DIR}/tsconfig.json`, { repoRoot: repositoryRoot() })).outcomes
    expect(second).toEqual(first)
  })
})

describe("extraction checks that outcome ids are unique program-wide (T-P6-38)", () => {
  const span = { file: "a.ts", start: 0, end: 1, line: 1, column: 1 } as never

  it("two rows with one id are an internal error naming the id", () => {
    const rows: DeclarationOutcome[] = [
      { decl: "v:a.ts#x", status: "extracted", codes: [], span },
      { decl: "v:b.ts#x", status: "refused", codes: [], span },
      { decl: "v:a.ts#x", status: "refused", codes: [], span },
    ]
    expect(() => assertUniqueOutcomeIds(rows)).toThrow(/internal error: the outcome id v:a\.ts#x names two rows/)
  })

  it("distinct ids pass", () => {
    expect(() => assertUniqueOutcomeIds([{ decl: "v:a.ts#x", status: "extracted", codes: [] }, { decl: "t:a.ts#x", status: "typeOnly", codes: [] }])).not.toThrow()
  })

  it("buildProgram runs the check on every outcome row before any pass keys a table by id", () => {
    // The lowering now gives one row per id, so no input reaches the throw; this pins the call (removing it is a mutation
    // a fixture cannot kill).
    const source = readFileSync(new URL("../src/lower/module.ts", import.meta.url), "utf8")
    const body = source.slice(source.indexOf("export function buildProgram("), source.indexOf("\n}\n", source.indexOf("export function buildProgram(")))
    const check = body.indexOf("assertUniqueOutcomeIds(outcomes)")
    expect(check).toBeGreaterThan(-1)
    expect(check).toBeLessThan(body.indexOf("closeOverRefusedDependencies("))
  })
})

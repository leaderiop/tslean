// T-P6-632 (EL-COMP-009 §1, §8.8): `Date` and `null` cross between Node and the model. Real `tsc`, real Lean.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { compareProjectWithNode, hasOneValue } from "../src/pipeline/against-node.ts"
import type { ProjectAgainstNode } from "../src/pipeline/against-node.ts"
import { typeTable, valueCodec } from "@ts-lean/tsir"
import type { TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { buildProgramOracle } from "../src/pipeline/oracle-build.ts"
import { processToolchain, resolveLake } from "../src/lean/index.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("TsLean")

const REPO = resolve(import.meta.dirname, "../../..")
const dirs: string[] = []
const fresh = (): string => {
  const dir = mkdtempSync(join(tmpdir(), "tsl-dates-against-node-"))
  dirs.push(dir)
  return dir
}
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
})

const SOURCE = `export interface Span { readonly start: Date; readonly end: Date | null }
export const isBefore = (a: Date, b: Date): boolean => a.getTime() < b.getTime()
export const isValid = (d: Date): boolean => !Number.isNaN(d.getTime())
export const later = (d: Date, days: number): Date => new Date(d.getTime() + days * 86400000)
export const monthOf = (d: Date): number => d.getUTCMonth()
export const endOf = (s: Span): Date => (s.end === null ? s.start : s.end)
export const closed = (s: Span): Span => ({ start: s.start, end: s.end ?? s.start })
export const firstOf = (ds: readonly Date[]): Date | null => (ds.length === 0 ? null : ds[0]!)
export const orNull = (n: number): number | null => (n > 0 ? n : null)
export const orUndefined = (n: number | null): number | undefined => (n === null ? undefined : n)
export const nothing = (): null => null
export const timeOf = (x: string | Date): number => (typeof x === "string" ? x.length : x.getTime())
`

/** The project of {@link SOURCE} against Node; with `mistake`, the Lean oracle is built after that text was replaced in an emitted file. */
async function compare(mistake?: { readonly file?: string; readonly after: string; readonly from: string; readonly to: string }): Promise<ProjectAgainstNode> {
  const dir = fresh()
  mkdirSync(join(dir, "src"))
  writeFileSync(join(dir, "src/dates.ts"), SOURCE)
  const tsconfig = join(dir, "tsconfig.json")
  writeFileSync(tsconfig, JSON.stringify({ compilerOptions: { strict: true, target: "esnext", module: "esnext", moduleResolution: "bundler", noEmit: true, types: [] }, include: ["src"] }))
  const real = processToolchain(resolveLake())
  return compareProjectWithNode({
    tsconfig, repository: REPO, work: fresh(), seed: 0x5eed0632, casesPerFunction: 200, timeoutMs: 8000,
    buildOracle: async (program, at) => buildProgramOracle({
      id: real.id,
      elaborate: (workspace, p) => real.elaborate(workspace, p),
      inspect: (workspace, p, options) => real.inspect(workspace, p, options),
      version: (workspace) => real.version(workspace),
      build: (workspace, targets) => {
        const file = join(workspace, mistake?.file ?? "TsLeanProject/Src/Dates.lean")
        const text = readFileSync(file, "utf8")
        if (mistake !== undefined) {
          const start = text.indexOf(mistake.from, text.indexOf(mistake.after))
          if (start < 0) throw new Error(`no ${mistake.from} after ${mistake.after} in\n${text}`)
          writeFileSync(file, text.slice(0, start) + mistake.to + text.slice(start + mistake.from.length))
        }
        return real.build(workspace, targets)
      },
    }, program, at),
  })
}
const verdicts = (r: ProjectAgainstNode): Record<string, string> => Object.fromEntries(r.declarations.map((d) => [d.id.replace(/.*#/, ""), d.verdict]))

describe("`Date` and `null` against Node", () => {
  it("every function that takes or gives one is compared, and no value differs", { timeout: 600000 }, async () => {
    const r = await compare()
    expect(r.trouble).toEqual([])
    expect(verdicts(r)).toEqual(Object.fromEntries(["closed", "endOf", "firstOf", "isBefore", "isValid", "later", "monthOf", "nothing", "orNull", "orUndefined", "timeOf"].map((name) => [name, "equal"])))
    // `nothing` has no parameter and one value; the others gave more than one answer.
    expect(r.declarations.filter((d) => d.oneValued === true).map((d) => d.id)).toEqual([expect.stringMatching(/#nothing$/)])
    for (const d of r.declarations) expect(d.answers, d.id).toBe(/#(?:isBefore|isValid)$/.test(d.id) ? 2 : d.oneValued === true ? 1 : d.answers)
    for (const d of r.declarations) if (d.oneValued !== true) expect(d.answers, d.id).toBeGreaterThan(1)
    const counts = Object.fromEntries(r.declarations.map((d) => [d.id.replace(/.*#/, ""), d.returned]))
    for (const [name, returned] of Object.entries(counts)) if (name !== "nothing" && name !== "later") expect(returned, name).toBeGreaterThan(150)
  })

  it("an answer `undefined` for `null`, and `null` for `undefined`, and a model that takes the invalid date for a valid one, are found", { timeout: 600000 }, async () => {
    const oracle = "TsLeanProject/Src/Dates/Oracle.lean"
    expect(verdicts(await compare({ file: oracle, after: "dates.ts#orNull", from: "encNullable", to: "encOption" }))).toMatchObject({ orNull: "different", orUndefined: "equal" })
    expect(verdicts(await compare({ file: oracle, after: "dates.ts#orUndefined", from: "encOption", to: "encNullable" }))).toMatchObject({ orNull: "equal", orUndefined: "different" })
    expect(verdicts(await compare({ after: "def later ", from: "TsLean.JsDate.ofTime", to: "(fun t => TsLean.JsDate.ofTime (if t == .nan then .int 0 else t))" }))).toMatchObject({ later: "different" })
  })

  it("a model that gives `null` where Node gives a value, and one that is a millisecond off, are found", { timeout: 600000 }, async () => {
    const nil = await compare({ after: "def orNull ", from: "(TsLean.JsNum.int 0)", to: "(TsLean.JsNum.int 1)" })
    expect(verdicts(nil)).toMatchObject({ orNull: "different", orUndefined: "equal" })
    const off = await compare({ after: "def later ", from: "86400000", to: "86400001" })
    expect(verdicts(off)).toMatchObject({ later: "different", isBefore: "equal" })
  })
})

describe("a type with one value", () => {
  it("is `null`, `undefined`, one literal, or a record or a tuple of such parts; any other has more", () => {
    const record = (name: string, fields: readonly (readonly [string, TsirType, boolean?])[]) => ({ k: "record", id: `t:m.ts#${name}`, name, exact: true, fields: fields.map(([field, type, optional = false]) => ({ name: field, type, optional })) })
    const ref = (name: string) => ({ k: "ref", decl: `t:m.ts#${name}` }) as unknown as TsirType
    const lit = (value: string | number | boolean) => ({ k: "lit", value }) as unknown as TsirType
    const NULL: TsirType = { k: "null" }
    const codec = valueCodec(typeTable([
      record("Nothing", [["status", lit("valid")], ["value", NULL]]),
      record("Some", [["status", lit("valid")], ["value", { k: "num" }]]),
      record("Maybe", [["value", NULL, true]]),
      record("Outer", [["inner", ref("Nothing")], ["other", ref("Nothing")]]),
    ] as unknown as TsirTypeDecl[]))
    const tuple = (...elems: TsirType[]) => ({ k: "tuple", elems }) as unknown as TsirType
    for (const type of [NULL, { k: "undef" } as unknown as TsirType, lit("a"), lit(0), lit(true), ref("Nothing"), ref("Outer"), tuple(NULL, lit(1))]) expect(hasOneValue(type, codec), JSON.stringify(type)).toBe(true)
    for (const type of [{ k: "num" }, { k: "bool" }, { k: "option", some: NULL, none: "undef" }, ref("Some"), ref("Maybe"), tuple(NULL, { k: "bool" })] as unknown as TsirType[]) expect(hasOneValue(type, codec), JSON.stringify(type)).toBe(false)
  })
})

import { describe, expect, it } from "vitest"
import { LEAN_IDENT_TOKENS } from "@ts-lean/translate"
import { ALL, GOOD, each, everyStepRuns, failed, levels, program } from "./support/every-step.ts"
import { removeScratch } from "./support/verify-run.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("TsLean", "TsLeanJudge")

/* T-P6-635, the second half of `proven-needs-every-step.test.ts`: an annotation that is not read, and to which theorems it belongs, by the
 * names of the program. */

removeScratch()
const verify = everyStepRuns()

describe("a theorem beside a step that failed (T-P6-635)", { timeout: 900_000 }, () => {
  const REACHING = ["double_two", "quad_two", "renamed_two", "given_two", "by_the_way", "by_a_lemma"]
  it("an annotation that is not read: its function, whatever reaches it by a call, by another name or only in a proof; the others stay PROVEN", () => {
    const said = verify(program("//@ ensures __result >\n"), GOOD)
    expect(failed(said)).toEqual(["extract fail"])
    expect(levels(said)).toEqual({ ...each(REACHING, "UNPROVEN"), ...each(["other_two", "plain"], "PROVEN") })
    expect(said.level["quad_two"]![1]).toBe("nothing is established: the step extract failed for v:index.ts#double, which this reaches")
    expect(said.level["plain"]![1]).toBe("the run as a whole failed: the step extract failed for v:index.ts#double")
  })

  it("the same beside a proof with `sorry`, which the separate runs of Lean find: both are said", () => {
    const said = verify(program("//@ ensures nobody(n)\n"), `${GOOD}\ntheorem open_ : other (ε := Empty) (JsNum.int 2) = pure (JsNum.int 4) := by sorry\n`)
    expect(failed(said)).toEqual(["extract fail", "audit fail", "theorems fail"])
    expect(levels(said)).toEqual({ ...each([...REACHING, "open_"], "UNPROVEN"), ...each(["other_two", "plain"], "PROVEN") })
    expect(said.level["plain"]![1]).toBe("the run as a whole failed: the step extract failed for v:index.ts#double; the step audit failed for P.open_; the step theorems failed for P.open_")
  })

  it("of functions that call each other, each one reaches the other, though Lean's `down` does not name `up`", () => {
    const source = (annotation: string): string => `${annotation}export function up(n: number): number {
  return n >= 3 ? n : down(n + 1)
}
export function down(n: number): number {
  return up(n + 1)
}
export function other(n: number): number {
  return n + 1
}
`
    const proofs = "theorem down_ : down (ε := Empty) = down := rfl\ntheorem part : @down.mutual = @down.mutual := rfl\ntheorem other_ : other (ε := Empty) = other := rfl"
    const said = verify(source("//@ ensures __result >\n"), proofs)
    expect(failed(said)).toEqual(["extract fail"])
    expect(levels(said)).toEqual({ down_: "UNPROVEN", part: "UNPROVEN", other_: "PROVEN" })
    expect(said.level["down_"]![1]).toBe("nothing is established: the step extract failed for v:index.ts#up, which this reaches")
  })

  it("a function whose name is a word of Lean, or no plain name there: its annotation, its theorem and those of its callers belong to it", () => {
    const source = (annotation: string): string => `${annotation}export function end(n: number): number {
  return n * 2
}
export function where$(n: number): number {
  return end(n)
}
export function other(n: number): number {
  return n + 1
}
`
    const proofs = "theorem end_ : «end» (ε := Empty) = «end» := rfl\ntheorem where_ : «where$» (ε := Empty) = «where$» := rfl\ntheorem other_ : other (ε := Empty) = other := rfl"
    const said = verify(source("//@ ensures __result >\n"), proofs)
    expect(failed(said)).toEqual(["extract fail"])
    expect(levels(said)).toEqual({ end_: "UNPROVEN", where_: "UNPROVEN", other_: "PROVEN" })
    expect(new Set(["end_", "where_"].map((name) => said.level[name]![1]))).toEqual(new Set(["nothing is established: the step extract failed for v:index.ts#end, which this reaches"]))
    // What each is about, with all that hangs on it, and the places where the model may stop.
    const about = said.report.theorems.map((t) => [t.name, t.about, t.boundaries.includes("not-compared"), t.boundaries.includes("model-fault")])
    expect(about).toEqual([["P.end_", ["v:index.ts#end"], true, true], ["P.other_", ["v:index.ts#other"], true, true], ["P.where_", ["v:index.ts#where$"], true, true]])
    const rows = said.report.declarations as unknown as readonly { readonly id: string; readonly deps: readonly string[]; readonly stops: readonly { readonly operation: string; readonly line: number | null; readonly through: string | null }[] }[]
    const caller = rows.find((d) => d.id === "v:index.ts#where$")!
    expect([caller.deps, caller.stops.map((s) => [s.operation, s.line, s.through])]).toEqual([["v:index.ts#end"], [["end", 6, "v:index.ts#end"]]])
  })

  it("every word that the translator quotes, as a function and as a member of a class: the theorem is about it, and nothing of it is unknown", () => {
    const names = [...LEAN_IDENT_TOKENS].filter((word) => {
      try {
        return /^[\w$]+$/.test(word) && new Function(`"use strict"; const ${word} = 1; return ${word}`)() === 1
      } catch {
        return false
      }
    })
    expect(names.length).toBeGreaterThan(150)
    const source = `${names.map((word) => `export function ${word}(n: number): number { return n }`).join("\n")}
export class Zone { readonly n: number; constructor(n: number) { this.n = n } static end(): number { return 1 } static from(n: number): number { return n } }
export function useZone(n: number): number { return Zone.end() + Zone.from(n) }
`
    const all = [...names, "Zone.end", "Zone.from", "useZone"]
    const said = verify(source, all.map((name, i) => `theorem t${i} : @TsLeanProject.Index.«${name}» = @TsLeanProject.Index.«${name}» := rfl`).join("\n"))
    expect(failed(said)).toEqual([])
    const about = new Map(said.report.theorems.map((t) => [t.name, t]))
    expect(all.map((_, i) => [about.get(`P.t${i}`)!.status, about.get(`P.t${i}`)!.about])).toEqual(all.map((name) => ["PROVEN", [`v:index.ts#${name}`]]))
    const rows = said.report.declarations as unknown as readonly { readonly id: string; readonly deps: readonly string[] }[]
    expect(rows.find((d) => d.id === "v:index.ts#useZone")!.deps).toEqual(["v:index.ts#Zone.end", "v:index.ts#Zone.from"])
  })

  it("an annotation that is attached to no function: nobody can say whom it is about, so no theorem keeps the word", () => {
    const said = verify(`${program()}//@ ensures true\nexport const seven = 7\n`, GOOD)
    expect(failed(said)).toEqual(["extract fail"])
    expect(said.level).toEqual(Object.fromEntries(ALL.map((name) => [name, ["UNPROVEN", "nothing is established: the step extract failed"]])))
  })
})

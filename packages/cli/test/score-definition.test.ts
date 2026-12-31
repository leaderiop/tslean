import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { extractTypeValid } from "@ts-lean/front"
import { decodeGoldens } from "@ts-lean/tsir"
import { tsirGoldenFiles } from "../src/corpus.ts"
import type { Level } from "../src/levels.ts"
import { combineScores, notValid, outcomeDeclarations, runningScore, runningScoreLine, validityLine, type C3Declaration, type WrittenMembers } from "../src/tsl-c3.ts"
import { REPO, removeScratch, tsProject } from "./support/verify-run.ts"

/* T-P6-320 (D-32): the score counts the code that runs, at level L3, and is not valid while a false statement is open. */

removeScratch()

const row = (id: string, extraction: C3Declaration["extraction"] = "extracted", over: Partial<C3Declaration> = {}): C3Declaration => ({ id, extraction, translation: "translated", build: "built", ...over })
const at = (levels: Readonly<Record<string, Level>>) => (id: string): Level | undefined => levels[id]

describe("what counts, and when", () => {
  const rows = [row("v:a.ts#f"), row("v:a.ts#g"), row("v:a.ts#h"), row("v:a.ts#k"), row("v:a.ts#p"), row("v:a.ts#x", "refused"), row("t:a.ts#T", "typeOnly"), row("v:b.ts#reexport@1:1", "reexport")]
  const levels = { "v:a.ts#f": "L1", "v:a.ts#g": "L2", "v:a.ts#h": "L3", "v:a.ts#k": "L4", "v:a.ts#p": "L5", "t:a.ts#T": "L5", "v:b.ts#reexport@1:1": "L5" } as const
  it("a function or constant counts from L3 on; a type and a re-export are no rows, and one without a level is at L0", () => {
    const s = runningScore(rows, [], at(levels), true)
    expect(s).toEqual({ definition: "D-32", rows: 6, members: 0, tested: 3, rate: 0.5, levels: { L0: 1, L1: 1, L2: 1, L3: 1, L4: 1, L5: 1 }, comparedWithNode: true })
    expect(runningScoreLine(s)).toBe("TSL-C3 (D-32): 3/6 functions, constants and own class members at level L3 or above (50.00 %): Lean accepted it, it reaches no built-in without a model, and Node gave the answers of the model; L0 1, L1 1, L2 1, L3 1, L4 1, L5 1; 0 of them are class members")
  })
  it("says that nothing was compared with Node, and what counts under the condition of the keyed reads", () => {
    expect(runningScoreLine(runningScore(rows, [], at({}), false))).toMatch(/; nothing was compared with Node in this run, so none can be at L3$/)
    const under = (id: string) => ({ ...row(id), underKeyedReads: true })
    const s = runningScore([under("v:a.ts#f"), under("v:a.ts#h"), row("v:a.ts#k")], [], at(levels), true)
    expect(s.underKeyedReads).toBe(1)
    expect(runningScoreLine(s)).toMatch(/; 1 of them only under the condition of the keyed reads \(a:keyed-reads\), 1\/3 \(33\.33 %\) without it$/)
  })
  it("the members of a refused class are rows at L0, and those of an accepted one have the level of the member", () => {
    const classes: readonly WrittenMembers[] = [{ decl: "t:a.ts#C", members: [{ id: "v:a.ts#C.m" }, { id: "v:a.ts#C.held", within: "v:a.ts#C.constructor" }] }]
    const refused = runningScore([row("t:a.ts#C", "refused")], classes, at({}), true)
    expect(refused).toMatchObject({ rows: 2, members: 2, tested: 0 })
    // Accepted: a row for each function of the class, with an inherited one and a constructor that nobody wrote.
    const accepted = runningScore([row("t:a.ts#C"), row("v:a.ts#C.m"), row("v:a.ts#C.inherited"), row("v:a.ts#C.constructor")], classes, at({ "v:a.ts#C.m": "L2", "v:a.ts#C.inherited": "L3", "v:a.ts#C.constructor": "L3" }), true)
    expect(accepted).toMatchObject({ rows: 2, members: 2, tested: 1, levels: { L2: 1, L3: 1 } })
  })
  it("sums rows over libraries and does not average their rates; one that was not compared with Node makes the sum so", () => {
    const one = runningScore([row("v:a.ts#h")], [], at(levels), true)
    const none = runningScore([1, 2, 3].map((n) => row(`v:c.ts#r${n}`, "refused")), [{ decl: "t:c.ts#C", members: [{ id: "v:c.ts#C.m" }] }], at({}), false)
    expect(combineScores([one, none])).toEqual({ definition: "D-32", rows: 5, members: 1, tested: 1, rate: 0.2, levels: { L0: 4, L1: 0, L2: 0, L3: 1, L4: 0, L5: 0 }, comparedWithNode: false })
  })
  it("a row that is there twice is an error", () => {
    expect(() => runningScore([row("v:a.ts#f"), row("v:a.ts#f")], [], at({}), true)).toThrow(/counted twice/)
  })
})

describe("whether the score is valid", () => {
  it("a program that a suite of false statements expects to fail, or an open task, makes it not valid", () => {
    expect(notValid({}, [])).toBeNull()
    expect(notValid({ "T-P6-1": [] }, null)).toBeNull()
    expect(notValid({ "T-P6-1": ["a.ts#f", "a.ts#g"] }, null)).toBe("programs with a false statement that the suites expect to fail (T-P6-1: a.ts#f, a.ts#g)")
    expect(notValid({}, ["T-P6-3", "T-P6-2"])).toBe("open tasks about a false statement (T-P6-2, T-P6-3)")
    expect(notValid({ "T-P6-1": ["a.ts#f"] }, ["T-P6-2"])).toMatch(/ and open tasks /)
  })
  it("never says valid where the plan, or the list, was not read", () => {
    expect(validityLine({}, [])).toMatch(/^the score is valid: /)
    expect(validityLine({}, null)).toMatch(/still not valid while a task about one is open/)
    expect(validityLine(null, [])).toMatch(/is not known here/)
    expect(validityLine({ "T-P6-1": ["a.ts#f"] }, null)).toMatch(/^the score is NOT VALID: /)
  })
})

/** The rows of a real extraction, and the classes of its manifest as a reader decodes them. */
async function counted(source: string) {
  const dir = tsProject({ "src/m.ts": source })
  const result = await extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
  const { files, manifest } = tsirGoldenFiles(result, { prefix: "", source: "", scope: "" })
  const { classMembers = [] } = decodeGoldens({ list: () => Object.keys(files), read: (name) => files[name]! }).manifest
  expect(classMembers).toEqual(manifest.classMembers ?? [])
  const status = new Map(result.outcomes.map((o) => [o.decl, o.status]))
  return { status, members: classMembers.flatMap((c) => c.members), score: runningScore(outcomeDeclarations(result.outcomes, []), classMembers, at({}), true) }
}

const BASE = `
export class Base {
  readonly n: number
  constructor(n: number) { this.n = n }
  twice(): number { return this.n * 2 }
  get next(): number { return this.n + 1 }
  static zero(): number { return 0 }
}
`

describe("the rows of the classes of a program", () => {
  it("a subclass adds its own members and none that it inherits", async () => {
    const base = await counted(BASE)
    expect(base.status.get("t:src/m.ts#Base")).toBe("extracted")
    expect(base.members.map((m) => m.id)).toEqual(["constructor", "twice", "next", "zero"].map((n) => `v:src/m.ts#Base.${n}`))
    const plain = await counted(`${BASE}export class Sub extends Base {}\n`)
    // The front end lowers the inherited members again for the subclass.
    expect([...plain.status.keys()]).toContain("v:src/m.ts#Sub.twice")
    expect(plain.score.rows).toBe(base.score.rows)
    const more = await counted(`${BASE}export class Sub extends Base {\n  thrice(): number { return this.n * 3 }\n}\n`)
    expect(more.score.rows).toBe(base.score.rows + 1)
  })
  it("a class has the same rows when it is refused", async () => {
    const refused = await counted(BASE.replace("readonly n", "n"))
    expect(refused.status.get("t:src/m.ts#Base")).toBe("refused")
    expect(refused.score).toMatchObject({ rows: 4, members: 4 })
  })
  it("a member is a row when it has code: no signature, no data field and no `declare`d class", async () => {
    const { members } = await counted(`
export abstract class A {
  data = 1
  held = (n: number): number => n
  static made = (function (): number { return 1 })
  #hidden(): number { return this.data }
  abstract later(): number
  over(x: number): number
  over(x: string): number
  over(_x: number | string): number { return this.#hidden() }
  get both(): number { return this.data }
  set both(n: number) { this.data = n }
  set only(n: number) { this.data = n }
  [Symbol.toPrimitive](): number { return 1 }
  same(): number { return 1 }
  static same(): number { return 2 }
}
export declare class Outside { method(): number }
`)
    expect(members).toEqual([
      { id: "v:src/m.ts#A.held", within: "v:src/m.ts#A.constructor" },
      ...["made", "#hidden", "over", "both", "only", "[Symbol.toPrimitive]", "same", "same (static)"].map((n) => ({ id: `v:src/m.ts#A.${n}` })),
    ])
  })
})

describe("the committed census", () => {
  it("has 557 rows, 262 of them class members: the 558 of the study without the one that it counted twice", () => {
    const { summary } = JSON.parse(readFileSync(join(REPO, ".reports/tsl/census/generality/census.json"), "utf8")) as { summary: { score: unknown } }
    expect(summary.score).toMatchObject({ definition: "D-32", rows: 557, members: 262, comparedWithNode: true })
  })
})

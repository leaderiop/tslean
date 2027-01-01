import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { GENERALITY_GROUPS, censusViolations } from "../scripts/lib/census-generality.mjs"
import { COMPARED_WITH_NODE, againstNodeLine, againstNodeOf, againstNodeViolations, renderAgainstNode } from "../scripts/lib/census-against-node.mjs"

/** T-P6-314 (EL-COMP-009 §8.8): how much of the end-to-end number was compared with Node, and the guard that it cannot fall unseen. */

const outcome = (decl: string, status = "extracted") => ({ decl, status, codes: [], span: { file: "a.ts", start: 0, end: 1 } })
const row = (id: string, build = "built") => ({ id, extraction: { status: "extracted" }, translation: { status: "translated" }, build })
const compared = (id: string, kind: string, verdict: string, over: object = {}) => ({ id, kind, verdict, cases: 40, returned: 0, threw: 0, answers: 2, outside: {}, differing: 0, ...over })

const LIB = {
  outcomes: ["f", "few", "same", "g", "thrower", "out", "none", "K", "lost", "unbuilt"].map((n) => outcome(`v:a.ts#${n}`)).concat(outcome("t:a.ts#T", "typeOnly")),
  verify: { declarations: [...["f", "few", "same", "g", "thrower", "out", "none", "K", "lost"].map((n) => row(`v:a.ts#${n}`)), row("v:a.ts#unbuilt", "not-built"), row("t:a.ts#T")] },
  translation: [{ id: "v:a.ts#lost", kind: "function", status: "emitted" }],
  againstNode: {
    seed: 1,
    casesPerFunction: 4,
    tests: { files: 3, unread: ["b_test.ts"], standIns: ["vitest"], stopped: 2 },
    readsLocalTime: false,
    zones: [] as { name: string; trouble: string[]; declarations: object[] }[],
    trouble: [] as string[],
    declarations: [
      compared("v:a.ts#f", "function", "equal", { returned: 30, threw: 7, own: { cases: 2, returned: 1, same: 5, left: { "a value holds itself": 3, "too large | wide": 1 } }, outside: { "none:external": 3 } }),
      compared("v:a.ts#few", "function", "equal", { returned: 29, threw: 11 }),
      compared("v:a.ts#same", "function", "equal", { returned: 40, answers: 1 }),
      compared("v:a.ts#g", "function", "different", { returned: 39, differing: 1, reason: "smallest input found: [0]" }),
      compared("v:a.ts#thrower", "function", "threw", { threw: 40 }),
      compared("v:a.ts#out", "function", "outside", { outside: { "clock-read": 40 } }),
      compared("v:a.ts#none", "function", "not-run", { cases: 0, reason: "no oracle: a `Date`" }),
      compared("v:a.ts#K", "constant", "equal", { cases: 1, returned: 1 }),
      // It does not go end to end, so it is in no count.
      compared("v:a.ts#unbuilt", "function", "equal", { returned: 40 }),
    ],
  },
}
const censusOf = (lib: object, name = "l@1") => ({ censusVersion: "x", groups: { scored: [name] }, libraries: [{ name, problem: null, tslC3: { endToEnd: 7 }, ...againstNodeOf(lib) }] })

describe("the end-to-end values compared with Node", () => {
  it("counts functions apart from constants, over the values that go end to end, and one that is missing is not run", () => {
    const { againstNode } = againstNodeOf(LIB)
    expect(againstNode!.functions).toEqual({ endToEnd: 8, equal: 1, weak: 2, onlyThrew: 1, different: 1, outside: 1, notRun: 2 })
    expect(againstNode!.constants).toEqual({ endToEnd: 1, equal: 1, weak: 0, onlyThrew: 0, different: 0, outside: 0, notRun: 0 })
    expect(againstNode!.declarations.map((d: { id: string }) => d.id)).not.toContain("v:a.ts#unbuilt")
    expect(againstNode!.declarations.find((d: { id: string }) => d.id === "v:a.ts#lost")).toMatchObject({ kind: "function", verdict: "not-run", reason: "the comparison has no entry for it" })
  })

  it("the line and the page give the counts, the cases of each function, and each reason", () => {
    const census = censusOf(LIB)
    expect(againstNodeLine(census)).toBe("compared with Node: 2 of the 9 values end to end (1 of 8 functions, 1 of 1 constants); of the 40 cases of these functions in UTC, 30 gave an equal value, in 7 both sides threw the same, and 3 are outside the model; 2 weakly compared (fewer than 30 equal values, or one answer in all of them), 1 differ, 1 only threw, 1 ran with every case outside the model, 2 were not run; 4 calls of the libraries' own tests were not compared (the table says why)")
    const page = renderAgainstNode(census)
    expect(page).toContain("| l@1 | 8 | 1 | 2 | 1 | 1 | 1 | 2 | 1 | 1 | 0 | 0 | 0 | 0 | 0 |")
    expect(page).toContain("| `a.ts#f` | equal | 40 | 30 | 2 | 1 of 2; 5 equal to another case; 3 left out: a value holds itself; 1 left out: too large \\| wide | 7 | 0 | none:external: 3 |")
    expect(page).toContain("| `a.ts#few` | weak | 40 | 29 |")
    expect(page).toContain("| `a.ts#same` | weak | 40 | 40 | 1 |")
    expect(page).toContain("| l@1 | UTC | 1 | 40 | 30 | 7 | 3 |")
    expect(page).toContain("It reads no local time.")
    expect(page).toContain("| `a.ts#g` | different | 40 | 39 | 2 | none | 0 | 1 | 0 |")
    expect(page).toContain("the calls of 3 test files of the library.")
    expect(page).toContain("Test files that could not be loaded to their end: `b_test.ts`.")
    expect(page).toContain("the tests got a stand-in, and a call that holds it is no call of a user: `vitest`. Functions handed to the test framework that ended with an error, some as the test wants it: 2.")
    expect(page).not.toContain("Equal on drawn values only")
    expect(page).toContain("Compared on the fewest values: `a.ts#f` (30 of 40).")
    expect(page).toContain("Constants, one case each: `a.ts#K`.")
    expect(page).toContain("- **1**, no oracle: a `Date`: `a.ts#none`")
    const own = (over: object | undefined) => renderAgainstNode(censusOf({ ...LIB, againstNode: { ...LIB.againstNode, declarations: [compared("v:a.ts#f", "function", "equal", { returned: 40, ...(over === undefined ? {} : { own: { cases: 0, returned: 0, ...over } }) })] } }))
    expect(own({ left: { "a symbol": 3 } })).toContain("Equal on drawn values only, since no call of the library's own tests could be compared: `a.ts#f` (every call was left out).")
    expect(own(undefined)).toContain("`a.ts#f` (no test calls it).")
    expect(own({ same: 1, inexact: 1 })).toContain("0 of 0; 1 equal to another case; 1 of these compared on a copy that is not exactly the input |")
    expect(own({ same: 1 })).not.toContain("Equal on drawn values only")
  })
})

describe("a library that reads local time", () => {
  const f = (verdict: string, over: object) => compared("v:a.ts#f", "function", verdict, over)
  const inZone = (d: object | undefined, trouble: string[] = []) => ({ ...LIB, againstNode: { ...LIB.againstNode, readsLocalTime: true, declarations: [f("equal", { returned: 40 }), compared("v:a.ts#now", "function", "equal", { cases: 1, returned: 1 })], zones: [{ name: "Europe/Paris", trouble, declarations: d === undefined ? [] : [d] }] } })
  const got = (lib: object) => againstNodeOf(lib).againstNode!.declarations.find((d: { id: string }) => d.id === "v:a.ts#f")

  it("a function is compared only when it is in every zone, and the worst zone decides", () => {
    expect(got(inZone(f("equal", { returned: 35, threw: 5 })))).toMatchObject({ verdict: "equal", returned: 40, inZones: { "Europe/Paris": { returned: 35, threw: 5 } } })
    expect(got(inZone(f("equal", { returned: 29, threw: 11 })))).toMatchObject({ verdict: "weak" })
    expect(got(inZone(f("equal", { returned: 40, answers: 1 })))).toMatchObject({ verdict: "weak" })
    expect(got({ ...LIB, againstNode: { ...LIB.againstNode, declarations: [f("equal", { returned: 40, answers: 1, oneValued: true })] } })).toMatchObject({ verdict: "equal" })
    expect(got({ ...LIB, againstNode: { ...LIB.againstNode, declarations: [f("equal", { returned: 40, answers: undefined })] } })).toMatchObject({ verdict: "weak" })
    expect(got(inZone(f("threw", { threw: 40 })))).toMatchObject({ verdict: "threw" })
    expect(got(inZone(f("different", { returned: 39, differing: 1, reason: "smallest input found: [0]" })))).toMatchObject({ verdict: "different", reason: "in Europe/Paris: smallest input found: [0]" })
    expect(got(inZone(undefined))).toMatchObject({ verdict: "not-run" })
  })

  it("a difference, a failure and a case that is not told in one zone are violations that name it, and the page has the zones", () => {
    const violations = (lib: object) => againstNodeViolations(censusOf(lib), {})
    expect(violations(inZone(f("different", { returned: 39, differing: 1, reason: "smallest input found: [0]" })))).toEqual(["l@1: v:a.ts#f differs from Node in 0 of 40 cases in UTC, 1 of 40 cases in Europe/Paris; in Europe/Paris: smallest input found: [0]"])
    expect(violations(inZone(f("equal", { returned: 40 }), ["the harness failed"]))).toEqual(["l@1: compared with Node: in Europe/Paris: the harness failed"])
    expect(violations(inZone(f("equal", { returned: 39 })))).toEqual(["l@1: v:a.ts#f: the 40 cases in Europe/Paris are not all told"])
    const page = renderAgainstNode(censusOf(inZone(f("equal", { returned: 35, threw: 5 }))))
    expect(page).toContain("It reads local time: run in UTC, Europe/Paris.")
    expect(page).toContain("| l@1 | Europe/Paris | 1 | 40 | 35 | 5 | 0 |")
    expect(page).toContain("Outside the model | Equal values in Europe/Paris | Different answers there |")
    expect(page).toContain("| 0 | 35 of 40 | 2 |")
  })
})

describe("the guard", () => {
  const violations = (lib: object, expected: Readonly<Record<string, { readonly functions: number; readonly constants: number }>>) => againstNodeViolations(censusOf(lib), expected)
  const equal = { ...LIB, againstNode: { ...LIB.againstNode, declarations: LIB.againstNode.declarations.filter((d) => d.verdict !== "different") } }

  it("the numbers as written are no violation; one less, or one more, of either kind is", () => {
    expect(violations(equal, { "l@1": { functions: 1, constants: 1 } })).toEqual([])
    expect(violations(equal, { "l@1": { functions: 2, constants: 1 } })).toEqual([expect.stringMatching(/^l@1: 1 functions compared with Node and equal, and it was 2/)])
    expect(violations(equal, { "l@1": { functions: 1, constants: 2 } })).toEqual([expect.stringMatching(/^l@1: 1 constants .* it was 2/)])
    expect(violations(equal, { "l@1": { functions: 0, constants: 1 } })).toEqual([expect.stringMatching(/raise COMPARED_WITH_NODE from 0/)])
    expect(violations(equal, { "l@1": { functions: 1, constants: 0 } })).toEqual([expect.stringMatching(/raise COMPARED_WITH_NODE from 0/)])
  })

  it("a difference, a failure of the harness and a comparison that did not run are violations", () => {
    expect(violations(LIB, {})).toEqual(["l@1: v:a.ts#g differs from Node in 1 of 40 cases in UTC; smallest input found: [0]"])
    expect(violations({ ...equal, againstNode: { ...equal.againstNode, trouble: ["v:a.ts#f: the harness failed"] } }, {})).toEqual(["l@1: compared with Node: v:a.ts#f: the harness failed"])
    expect(violations({ ...equal, againstNode: null }, {})).toEqual([expect.stringMatching(/^l@1: not compared with Node/)])
  })

  it("the committed census: each scored library has its numbers, and the census fails when one is not kept", () => {
    expect(Object.keys(COMPARED_WITH_NODE).sort()).toEqual([...GENERALITY_GROUPS.scored].sort())
    const committed = JSON.parse(readFileSync(".reports/tsl/census/generality/census.json", "utf8"))
    expect(readFileSync(".reports/tsl/census/generality/report.md", "utf8")).toContain(againstNodeLine(committed))
    expect(readFileSync(".reports/tsl/census/generality/against-node.md", "utf8")).toBe(renderAgainstNode(committed))
    expect(censusViolations(committed)).toEqual([])
    const [first, ...others] = committed.libraries
    const fewer = { ...first, againstNode: { ...first.againstNode, functions: { ...first.againstNode.functions, equal: first.againstNode.functions.equal - 1 } } }
    expect(censusViolations({ ...committed, libraries: [fewer, ...others] })).toEqual([expect.stringMatching(/functions compared with Node and equal, and it was/)])
  })

  it("a scored library that is refused, or that the census does not have, has no compared value, and that is red", () => {
    const committed = JSON.parse(readFileSync(".reports/tsl/census/generality/census.json", "utf8"))
    const [first, ...others] = committed.libraries
    const lost = [expect.stringMatching(/: 0 functions compared with Node and equal, and it was/), expect.stringMatching(/: 0 constants compared with Node and equal, and it was/)]
    expect(censusViolations({ ...committed, libraries: [{ name: first.name, project: first.project, problem: "refused: TSL-E001" }, ...others] })).toEqual(lost)
    expect(censusViolations({ ...committed, libraries: others })).toEqual(lost)
  })
})

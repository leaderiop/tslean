import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { GENERALITY_GROUPS, censusViolations } from "../scripts/lib/census-generality.mjs"
import { COMPARED_WITH_NODE, againstNodeLine, againstNodeOf, againstNodeViolations, renderAgainstNode } from "../scripts/lib/census-against-node.mjs"

/** T-P6-314 (EL-COMP-009 §8.8): how much of the end-to-end number was compared with Node, and the guard that it cannot fall unseen. */

const outcome = (decl: string, status = "extracted") => ({ decl, status, codes: [], span: { file: "a.ts", start: 0, end: 1 } })
const row = (id: string, build = "built") => ({ id, extraction: { status: "extracted" }, translation: { status: "translated" }, build })
const compared = (id: string, kind: string, verdict: string, over: object = {}) => ({ id, kind, verdict, cases: 4, returned: 0, threw: 0, outside: {}, differing: 0, ...over })

const LIB = {
  outcomes: ["f", "g", "thrower", "out", "none", "K", "lost", "unbuilt"].map((n) => outcome(`v:a.ts#${n}`)).concat(outcome("t:a.ts#T", "typeOnly")),
  verify: { declarations: [...["f", "g", "thrower", "out", "none", "K", "lost"].map((n) => row(`v:a.ts#${n}`)), row("v:a.ts#unbuilt", "not-built"), row("t:a.ts#T")] },
  translation: [{ id: "v:a.ts#lost", kind: "function", status: "emitted" }],
  againstNode: {
    seed: 1,
    casesPerFunction: 4,
    tests: { files: 3, unread: ["b_test.ts"] },
    trouble: [] as string[],
    declarations: [
      compared("v:a.ts#f", "function", "equal", { returned: 1, threw: 2, own: { cases: 2, returned: 1 }, outside: { "none:external": 1 } }),
      compared("v:a.ts#g", "function", "different", { returned: 3, differing: 1, reason: "smallest input found: [0]" }),
      compared("v:a.ts#thrower", "function", "threw", { threw: 4 }),
      compared("v:a.ts#out", "function", "outside", { outside: { "clock-read": 4 } }),
      compared("v:a.ts#none", "function", "not-run", { cases: 0, reason: "no oracle: a `Date`" }),
      compared("v:a.ts#K", "constant", "equal", { cases: 1, returned: 1 }),
      // It does not go end to end, so it is in no count.
      compared("v:a.ts#unbuilt", "function", "equal", { returned: 4 }),
    ],
  },
}
const censusOf = (lib: object, name = "l@1") => ({ censusVersion: "x", groups: { scored: [name] }, libraries: [{ name, problem: null, tslC3: { endToEnd: 7 }, ...againstNodeOf(lib) }] })

describe("the end-to-end values compared with Node", () => {
  it("counts functions apart from constants, over the values that go end to end, and one that is missing is not run", () => {
    const { againstNode } = againstNodeOf(LIB)
    expect(againstNode!.functions).toEqual({ endToEnd: 6, equal: 1, onlyThrew: 1, different: 1, outside: 1, notRun: 2 })
    expect(againstNode!.constants).toEqual({ endToEnd: 1, equal: 1, onlyThrew: 0, different: 0, outside: 0, notRun: 0 })
    expect(againstNode!.declarations.map((d: { id: string }) => d.id)).not.toContain("v:a.ts#unbuilt")
    expect(againstNode!.declarations.find((d: { id: string }) => d.id === "v:a.ts#lost")).toMatchObject({ kind: "function", verdict: "not-run", reason: "the comparison has no entry for it" })
  })

  it("the line and the page give the counts, the cases of each function, and each reason", () => {
    const census = censusOf(LIB)
    expect(againstNodeLine(census)).toBe("compared with Node: 2 of the 7 values end to end (1 of 6 functions, 1 of 1 constants); the functions among them gave an equal value in 1 of 4 cases; 1 differ, 1 only threw, 1 ran with every case outside the model, 2 were not run")
    const page = renderAgainstNode(census)
    expect(page).toContain("| l@1 | 6 | 1 | 1 | 1 | 1 | 2 | 1 | 1 | 0 | 0 | 0 | 0 |")
    expect(page).toContain("| `a.ts#f` | equal | 4 | 1 | 1 of 2 | 2 | 0 | none:external: 1 |")
    expect(page).toContain("| `a.ts#g` | different | 4 | 3 | none | 0 | 1 | 0 |")
    expect(page).toContain("the calls of 3 test files of the library.")
    expect(page).toContain("Test files that could not be loaded to their end: `b_test.ts`.")
    expect(page).toContain("Compared on the fewest values: `a.ts#f` (1 of 4).")
    expect(page).toContain("Constants, one case each: `a.ts#K`.")
    expect(page).toContain("- **1**, no oracle: a `Date`: `a.ts#none`")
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
    expect(violations(LIB, {})).toEqual(["l@1: v:a.ts#g differs from Node in 1 of 4 cases; smallest input found: [0]"])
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

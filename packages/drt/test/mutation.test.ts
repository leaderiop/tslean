import { readdirSync, readFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { describe, expect, it } from "vitest"

import { enumerateFile, enumerateModel, MODEL_MUTANTS, MUTANT_LEAN, reachers } from "../../../scripts/drt-mutation.mjs"

/* T-P4-07: the mutant enumeration of `scripts/drt-mutation.mjs` (the run
 * itself rebuilds the oracle per mutant and is the P4-EXIT measurement, not
 * a unit test). */

const REPO = resolve(import.meta.dirname, "../../..")
const APPS = "lean/TsLeanCorpus/Apps"
const files = readdirSync(join(REPO, APPS)).filter((f) => f.endsWith(".lean")).sort().map((f) => ({ file: `${APPS}/${f}`, text: readFileSync(join(REPO, APPS, f), "utf8") }))

const SAMPLE = `import TsLean
import TsLeanCorpus.Shapes

namespace TsLeanCorpus.Apps.Demo
-- generated from apps/demo.ts — do not edit
def pick {ε : Type} (a : TsLean.JsNum) (b : TsLean.JsNum) (s : TsLean.JsString) : TsLean.JsResult ε Bool :=
  do
    if (s == (TsLean.JsString.ofUtf16 "x")) then
      return true
    let lt_1 ← TsLean.JsNum.lt a (TsLean.JsNum.int 3)
    let eq_2 ← TsLean.JsNum.strictEq a b
    return (lt_1 && (s == (TsLean.JsString.ofUtf16 "y")))
end TsLeanCorpus.Apps.Demo
`

describe("drt-mutation: translator mutants (T-P4-07)", () => {
  const mutants = enumerateFile(SAMPLE, "lean/TsLeanCorpus/Apps/Demo.lean")
  const byOp = (op: string) => mutants.filter((m) => m.op === op)

  it("names each mutant by module, declaration, operator and occurrence", () => {
    expect(mutants.map((m) => m.id)).toEqual(expect.arrayContaining([
      "apps/demo.ts#pick:rel-flip:lt->le:0",
      "apps/demo.ts#pick:rel-swap:lt->gt:0",
      "apps/demo.ts#pick:const+1:0",
      "apps/demo.ts#pick:const-1:0",
      "apps/demo.ts#pick:if-negate:0",
      "apps/demo.ts#pick:eq-negate:0",
      "apps/demo.ts#pick:str-eq-negate:0",
      "apps/demo.ts#pick:drop-left-and:0",
      "apps/demo.ts#pick:drop-right-and:0",
    ]))
    expect(new Set(mutants.map((m) => m.id)).size).toBe(mutants.length)
  })

  it("rewrites exactly one site", () => {
    expect(byOp("rel-flip:lt->le")[0]!.mutated).toBe("    let lt_1 ← TsLean.JsNum.le a (TsLean.JsNum.int 3)")
    expect(byOp("const+1")[0]!.mutated).toBe("    let lt_1 ← TsLean.JsNum.lt a (TsLean.JsNum.int 4)")
    expect(byOp("const-1")[0]!.mutated).toBe("    let lt_1 ← TsLean.JsNum.lt a (TsLean.JsNum.int 2)")
    expect(byOp("if-negate")[0]!.mutated).toBe("    if ¬((s == (TsLean.JsString.ofUtf16 \"x\"))) then")
    expect(byOp("eq-negate")[0]!.mutated).toBe("    let eq_2 ← TsLeanCorpus.Mutant.strictNe a b")
    expect(byOp("drop-left-and")[0]!.mutated).toBe("    return ((s == (TsLean.JsString.ofUtf16 \"y\")))")
    expect(byOp("drop-right-and")[0]!.mutated).toBe("    return (lt_1)")
    // a string `==` inside an `if` condition is covered by if-negate, not str-eq-negate
    expect(byOp("str-eq-negate")).toHaveLength(1)
    expect(byOp("str-eq-negate")[0]!.mutated).toContain("(s != (TsLean.JsString.ofUtf16 \"y\"))")
  })

  it("enumerates the reviewer-seeded corpus flip (PredicateTree.evalTree `lt` → `le`)", () => {
    const tree = files.find((f) => f.file.endsWith("/PredicateTree.lean"))!
    const flip = enumerateFile(tree.text, tree.file).find((m) => m.id === "apps/predicate-tree.ts#evalTree:rel-flip:lt->le:0")
    expect(flip?.mutated).toMatch(/TsLean\.JsNum\.le field self\.bound/)
  })

  it("covers every relational site of the corpus with its strict/non-strict sibling", () => {
    const all = files.flatMap((f) => enumerateFile(f.text, f.file))
    const sites = files.reduce((n, f) => n + [...f.text.matchAll(/TsLean\.JsNum\.(lt|le|gt|ge)\b/g)].length, 0)
    expect(all.filter((m) => m.op.startsWith("rel-flip:")).length).toBe(sites)
    expect(sites).toBeGreaterThan(0)
  })
})

describe("drt-mutation: model mutants and reachability (T-P4-07)", () => {
  it("redirects every corpus reference of the definition, and is unreachable without one", () => {
    const model = enumerateModel([{ file: "lean/TsLeanCorpus/Apps/Demo.lean", text: SAMPLE }])
    const ne = model.find((m) => m.op === "nat-sub")!
    expect(ne.edits).toEqual([])
    const withSub = enumerateModel([{ file: "x.lean", text: "let a ← TsLean.JsNum.sub x y\nlet b ← TsLean.JsNum.sub y x\nTsLean.JsNum.subtle" }])
    const sub = withSub.find((m) => m.op === "nat-sub")!
    expect(sub.edits[0]!.hits).toBe(2)
    expect(sub.edits[0]!.text).toContain("TsLeanCorpus.Mutant.natSub x y")
    expect(sub.edits[0]!.text).toContain("TsLean.JsNum.subtle")
  })

  it("defines every replacement in the scratch mutant module", () => {
    for (const m of MODEL_MUTANTS) expect(MUTANT_LEAN).toContain(`def ${m.replacement.split(".").at(-1)}`)
    expect(MUTANT_LEAN).toContain("def strictNe")
  })

  it("runs a mutated module's declarations and every corpus module importing it", () => {
    const reach = reachers([
      { file: "lean/TsLeanCorpus/Apps/A.lean", text: "import TsLean\n-- generated from apps/a.ts\n" },
      { file: "lean/TsLeanCorpus/Apps/B.lean", text: "import TsLeanCorpus.Apps.A\n-- generated from apps/b.ts\n" },
      { file: "lean/TsLeanCorpus/Apps/C.lean", text: "import TsLeanCorpus.Apps.B\n-- generated from apps/c.ts\n" },
      { file: "lean/TsLeanCorpus/Apps/D.lean", text: "import TsLean\n-- generated from apps/d.ts\n" },
    ])
    expect(reach("lean/TsLeanCorpus/Apps/A.lean")).toEqual(["apps/a.ts", "apps/b.ts", "apps/c.ts"])
    expect(reach("lean/TsLeanCorpus/Apps/D.lean")).toEqual(["apps/d.ts"])
  })
})

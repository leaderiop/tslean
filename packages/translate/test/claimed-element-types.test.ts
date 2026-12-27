import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { extractTypeValid } from "../../front/src/extract.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import * as input from "./fixtures/claimed-element-types/input.ts"

/** T-P6-301: `Array.from<number>({ length: 1 }).every((x) => typeof x === "number")` was emitted with the test as the constant `true`, so
 * "this function never answers `false`" was a theorem, and Node answers `false`. The program is refused; where the element type is
 * a fact the theorem holds, and where it says `undefined` the same proof does not elaborate. */

const DIR = "packages/translate/test/fixtures/claimed-element-types"
const REL = `${DIR}/input.ts`
const CLAIMED = ["claimed", "claimedContext", "claimedMapped", "claimedDepth", "claimedDepthLeftOut", "claimedPosition"] as const

/** The header with the externals of this module in the place of those of the corpus. */
function header(mod: TsirModule): string {
  const corpus = HEADER([mod]).split("\n").filter((l) => !/^(opaque |\/-- `x:|namespace TsLeanCorpus.External|end TsLeanCorpus.External)/.test(l))
  const own = translate([mod]).files["TsLeanCorpus/External.lean"]!.split("\n").filter((l) => l.startsWith("opaque "))
  return [...corpus, "namespace TsLeanCorpus.External", ...own, "end TsLeanCorpus.External"].join("\n")
}

/** "`call` never answers `false`", whatever list the external gives: proved where the test of an element is a constant. */
const neverFalse = (name: string, binders: string, call: string, external: string): string =>
  [
    `theorem ${name}_never_false ${binders} : (${call} : TsLean.JsResult TsLean.TslValue Bool).run ≠ some (.ok false) := by`,
    `  unfold ${name}`,
    `  have all : ∀ l, TsLean.Array.everyM (fun _ => (pure true : TsLean.JsResult TsLean.TslValue Bool)) (l : List TsLean.JsNum) = pure true := by`,
    `    intro l; induction l with`,
    `    | nil => rfl`,
    `    | cons a l ih => simp only [TsLean.Array.everyM]; exact ih`,
    `  cases h : (TsLeanCorpus.External.${external} : TsLean.JsResult TsLean.TslValue _).run with`,
    `  | none => simp_all [bind, ExceptT.bind, ExceptT.mk, ExceptT.run, ExceptT.bindCont]`,
    `  | some r => cases r <;> simp_all [bind, ExceptT.bind, ExceptT.mk, ExceptT.run, ExceptT.bindCont, pure, ExceptT.pure]`,
  ].join("\n")

describe("a test of an element that only the library's declaration types (T-P6-301)", () => {
  it("is not emitted as a constant: the program is refused, and no theorem speaks of it", { timeout: 900000 }, async () => {
    for (const name of CLAIMED) expect(input[name](), name).toBe(false)
    const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
    const own = outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`))
    expect(own.filter((o) => o.status !== "extracted").map((o) => [o.decl.split("#")[1], o.codes.map(String)])).toEqual([...CLAIMED, "lastAdded", "flattened"].map((name) => [name, ["TSL-E214"]]))
    const mod = program.modules.find((m) => m.path === REL) as TsirModule
    expect([...translate([mod]).declarations].filter(([, d]) => d.status !== "emitted")).toEqual([])
    const body = moduleText(mod).join("\n")
    for (const name of CLAIMED) expect(body).not.toContain(`def ${name} `)

    const text = [header(mod), body, `open ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}`].join("\n")
    const externalOf = (name: string): string => /TsLeanCorpus\.External\.(ext_es_ArrayConstructor_from_\w+)([^\n]*)/.exec(body.slice(body.indexOf(`def ${name} `)))!.slice(1).join("")
    // Where the elements are those of a list, the test is a constant and the theorem holds: the module elaborates with it.
    const fact = await lean([text, neverFalse("given", "(xs : List TsLean.JsNum)", "given xs", externalOf("given"))].join("\n"), { name: "ClaimedElementFact", runTimeoutMs: 600000 })
    expect(fact.output).not.toContain("error")
    expect(fact.status).toBe(0)
    // The same proof does not elaborate where the element may be `undefined`, as Node says.
    expect(input.maybe()).toBe(false)
    const open = await lean([text, neverFalse("maybe", "", "maybe", externalOf("maybe"))].join("\n"), { name: "ClaimedElementMaybe", runTimeoutMs: 600000 })
    expect(open.output).toContain("error")
    expectRejected(open, FALSE_GUARD)
  })
})

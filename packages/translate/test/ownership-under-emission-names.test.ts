import { describe, expect, it } from "vitest"
import type { OwnershipFacts, TsirFunction, TsirModule, TsirStmt } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, isEmitterVocabulary } from "../src/lean-names.ts"
import { withEmissionNames } from "../src/scoped-names.ts"
import { translate } from "../src/translation.ts"
import type { DeclarationOutcome, Translation } from "../src/translation.ts"
import { MODULE, REL, NUM, attempt, e, fn, lambda, let_, lit, local, when } from "./support/backward-module.ts"
import { declarationLines } from "./support/translate-one.ts"

/** T-P6-246: the renaming for emission renames the ownership facts with the bindings they are about.
 *
 * A parameter spelled like a word of the emitter (`some`) is emitted under another id (`l:some#0`). The facts stayed at
 * the old one, so a uniquely owned parameter was refused as "not proven uniquely owned", and an escaping one for the
 * wrong reason.
 *
 * 1. Through `translate()`: every function of the backward-mode module means the same when its locals are spelled like
 *    words of the emitter.
 * 2. The lists themselves. The front end lists every binding of the body (nested ones too), and two bindings of sibling
 *    scopes can share an emitted name: such a name is owned when all of them are, and escapes when one does. */

const isVocabulary = (name: string): boolean => isEmitterVocabulary(name, DEFAULT_LEAN_ROOT)

/** `MODULE` with its locals respelled (ids and names), all at once. */
function respelled(to: Readonly<Record<string, string>>): TsirModule {
  const visit = (value: unknown): unknown => {
    if (typeof value === "string") return value.startsWith("l:") ? `l:${to[value.slice(2)] ?? value.slice(2)}` : value
    if (Array.isArray(value)) return value.map(visit)
    if (value === null || typeof value !== "object") return value
    const node = Object.fromEntries(Object.entries(value).map(([key, child]) => [key, visit(child)]))
    // A binding (`let`, a parameter) spells its name next to its id.
    if (typeof node["id"] === "string" && node["id"].startsWith("l:")) node["name"] = node["id"].slice(2)
    return node
  }
  return { ...MODULE, functions: MODULE.functions.map((f) => visit(f) as TsirFunction) }
}

const outcomeIn = (t: Translation, name: string): DeclarationOutcome => t.declarations.get(`v:${REL}#${name}`)!
const textIn = (t: Translation, name: string): string => declarationLines(t, outcomeIn(t, name) as never, t.files[t.modules.get(REL)!.file]!).join("\n")

describe("a parameter spelled like a word of the emitter keeps its ownership facts", () => {
  const renamed = translate([respelled({ c: "some" })])

  it("an owned one is emitted in backward mode, and so is its caller", () => {
    expect(outcomeIn(renamed, "bump")).toMatchObject({ status: "emitted", backward: { mutated: ["l:some#0"] } })
    expect(outcomeIn(renamed, "useBump").status).toBe("emitted")
    expect(textIn(renamed, "bump")).toContain("return ((«some#0»).n, «some#0»)")
  })

  it("an escaping one is refused because it escapes, one that is not owned because it is not", () => {
    expect(outcomeIn(renamed, "bumpEscaping")).toMatchObject({ status: "refused", code: "TSL-E501", detail: expect.stringContaining("(l:some#0), which escapes") as string })
    expect(outcomeIn(renamed, "bumpShared")).toMatchObject({ status: "refused", code: "TSL-E501", detail: expect.stringContaining("(l:some#0), which is not proven uniquely owned") as string })
  })

  it("two parameters, of which one is renamed: each keeps its own facts, in parameter order", () => {
    const first = translate([respelled({ a: "some" })])
    const second = translate([respelled({ b: "some" })])
    const both = translate([respelled({ a: "some", b: "none" })])
    expect(outcomeIn(first, "setBoth")).toMatchObject({ status: "emitted", backward: { mutated: ["l:some#0", "l:b"] } })
    expect(outcomeIn(second, "setBoth")).toMatchObject({ status: "emitted", backward: { mutated: ["l:a", "l:some#0"] } })
    expect(outcomeIn(both, "setBoth")).toMatchObject({ status: "emitted", backward: { mutated: ["l:some#0", "l:none#0"] } })
  })

  it("every function of the module has the outcome and the text it has under a plain spelling", () => {
    const words = { c: "some", o: "none", a: "pure", b: "throwJs" }
    // The plain twin of a word sorts where the word does: the state of a loop is ordered by name.
    const twins = Object.fromEntries(Object.entries(words).map(([name, word]) => [name, `${word}_`]))
    const plain = translate([respelled(twins)])
    for (const word of Object.values(words)) expect([isVocabulary(word), isVocabulary(`${word}_`)], word).toEqual([true, false])
    // A quoted name is parenthesised in a projection (`((«some#0»).n)` for `some_.n`): both texts are read without parentheses.
    const bare = (text: string): string => text.replace(/[()]/g, "")
    const back = (text: string): string => Object.values(words).reduce((t, word) => t.replaceAll(`«${word}#0»`, `${word}_`).replaceAll(`${word}#0`, `${word}_`).replace(new RegExp(`\`${word}(?!\\w)`, "g"), `\`${word}_`), text)
    const all = translate([respelled(words)])
    let backward = 0
    for (const { name } of MODULE.functions) {
      const before = outcomeIn(plain, name)
      const after = outcomeIn(all, name)
      expect(after.status, name).toBe(before.status)
      if (before.status === "refused" && after.status === "refused") expect([after.code, back(after.detail)], name).toEqual([before.code, before.detail])
      if (before.status !== "emitted" || after.status !== "emitted") continue
      expect(bare(back(textIn(all, name))), name).toBe(bare(textIn(plain, name)))
      if ("backward" in before) backward++
    }
    expect(backward).toBeGreaterThan(10)
  })
})

describe("the ownership lists under the emission names", () => {
  const id = (name: string): TsirStmt => let_(name, NUM, lit(1))
  const facts = (params: readonly string[], body: readonly TsirStmt[], ownership: Partial<OwnershipFacts>): OwnershipFacts | null =>
    withEmissionNames({ ...fn("f", params.map((p) => [p, NUM] as const), NUM, body), ownership: { ownedLocals: [], borrowedLocals: [], escapingLocals: [], ...ownership } }, isVocabulary).ownership

  it("renames each of the three lists, for parameters and for locals of the body", () => {
    expect(facts(["some", "x", "none"], [id("pure"), id("y"), id("x#2")], { ownedLocals: ["l:some", "l:pure", "l:x#2"], borrowedLocals: ["l:none"], escapingLocals: ["l:x", "l:y"] })).toEqual({
      ownedLocals: ["l:some#0", "l:pure#0", "l:x#2"],
      borrowedLocals: ["l:none#0"],
      escapingLocals: ["l:x", "l:y"],
    })
  })

  it("follows every form of binding: a nested `let`, a `for…of`, a catch binding, a lambda's parameter and local", () => {
    const forOf: TsirStmt = { k: "forOf", binding: "l:none", iterable: local("xs", NUM), body: [id("some")], label: null }
    const fun = e("lambda", NUM, { ...lambda([], [id("ok")], []), params: [{ id: "l:error", name: "error", type: NUM }] })
    const words = ["none", "some", "pure", "throwJs"] as const
    const body = [forOf, attempt([id("pure")], "throwJs", []), let_("g", NUM, fun)]
    expect(facts(["xs"], body, { ownedLocals: words.map((w) => `l:${w}` as const) })!.ownedLocals).toEqual(words.map((w) => `l:${w}#0`))
    const inLambda = facts(["xs", "ok", "error"], body, { escapingLocals: ["l:ok"] })!.escapingLocals
    expect(inLambda).toHaveLength(2)
    expect(inLambda).toContain("l:ok")
  })

  // `if (…) { const x = … } else { const x = … }`: `l:x` and `l:x#2`, both emitted `x`.
  const siblings = [when(lit(true), [id("x")], [id("x#2")])]

  it("a name of two sibling bindings is owned when both are", () => {
    expect(facts([], siblings, { ownedLocals: ["l:x", "l:x#2"] })).toEqual({ ownedLocals: ["l:x"], borrowedLocals: [], escapingLocals: [] })
  })

  it("a name of two sibling bindings is not owned when one is not, and escapes when one does", () => {
    for (const [owned, other] of [["l:x", "l:x#2"], ["l:x#2", "l:x"]] as const) {
      expect(facts([], siblings, { ownedLocals: [owned] }), owned).toEqual({ ownedLocals: [], borrowedLocals: [], escapingLocals: [] })
      expect(facts([], siblings, { borrowedLocals: [owned] }), owned).toEqual({ ownedLocals: [], borrowedLocals: [], escapingLocals: [] })
      expect(facts([], siblings, { ownedLocals: [owned], escapingLocals: [other] }), owned).toEqual({ ownedLocals: [], borrowedLocals: [], escapingLocals: ["l:x"] })
    }
  })

  it("a fact of a repeated id (an earlier spelling) is a fact of each of its bindings", () => {
    expect(facts(["x"], [id("x")], { ownedLocals: ["l:x"] })!.ownedLocals).toEqual(["l:x", "l:x#0"])
  })

  it("a fact of an id that nothing binds is no fact of the binding emitted under that name", () => {
    expect(facts(["some"], [], { ownedLocals: ["l:some#0"] })!.ownedLocals).toEqual([])
  })

  it("no facts stay no facts", () => {
    expect(withEmissionNames(fn("f", [["some", NUM]], NUM, [], { owned: null }), isVocabulary).ownership).toBe(null)
  })
})

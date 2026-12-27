import { describe, expect, it } from "vitest"
import type { TsirFunction, TsirStmt, TsirType } from "@ts-lean/tsir"
import { elaborationDepth, errorTypeOf, flatLadderCost, isPureBody } from "../src/funs.ts"
import { translate } from "../src/translation.ts"
import { C, COUNTER, NUM, REL, TYPES, VOID, bumpCounter, call, cn, fn, lambda, local, let_, lit, ret, run } from "./support/backward-module.ts"
import { moduleOf } from "./support/translate-one.ts"

/** In-process coverage of function emission (`src/funs.ts`) for the Stryker run (T-P2-74). Rules:
 * - `errorTypeOf` (T-P2-55, T-OUT-11) and `isPureBody` (T-P2-04);
 * - the elaboration-depth estimate (T-OUT-21) reads each element by its leading word: `else`, `|` and `)` cost 0, `if`
 *   2 (1 before a plain `else`), a tuple `let (` 5 (7 as a bind), a bind 2, anything else 1; a `match` arm sits
 *   `MATCH_ARM_STEP`·k below its `match`; multi-line elements are split and blank lines ignored;
 * - the flat-ladder compile cost (T-OUT-26) counts the physical, non-blank lines of each arm;
 * - `emitFunction`: an empty forward body is `pure ()`; a body that emits no line is a `do` of `pure ()`; a backward
 *   function's post type parenthesises a mutated parameter's type that has spaces, and its void body completes with
 *   `((), post)`; a forward function passing its parameter to a backward callee, even from a lambda, is TSL-E501. */

const fnFacts = (effects: Partial<{ throws: boolean; libEffects: readonly string[] }>, throws: TsirType | null = null): TsirFunction =>
  ({ throws, effects: { throws: false, mutatesParams: [], mutatesCaptures: false, async: false, libEffects: [], ...effects } }) as unknown as TsirFunction

describe("errorTypeOf and isPureBody", () => {
  it("a function that never throws is generic unless the program fixes its error type; meeting a field is opaque", () => {
    expect(errorTypeOf(fnFacts({}), false)).toBe("generic")
    expect(errorTypeOf(fnFacts({}), true)).toBe("opaque")
    expect(errorTypeOf(fnFacts({}), false, true)).toBe("opaque")
  })

  it("a pure body: no declared thrown type, no throwing effect, no library effect", () => {
    expect(isPureBody(fnFacts({}))).toBe(true)
    expect(isPureBody(fnFacts({}, NUM))).toBe(false)
    expect(isPureBody(fnFacts({ throws: true }))).toBe(false)
    expect(isPureBody(fnFacts({ libEffects: ["lib:x"] }))).toBe(false)
  })
})

describe("elaborationDepth: each element is read by its leading word", () => {
  it("a word inside an element (`if`, `else`, `let (`, `match`) is not its leading word", () => {
    expect(elaborationDepth(["let x := if c then a else b", "pure x"])).toBe(2)
    expect(elaborationDepth(["f (let (a, b) := p; a)", "pure 1"])).toBe(2)
    expect(elaborationDepth(["g x |>.match", "pure 1"])).toBe(2)
  })

  it("the leading words cost what the estimate says", () => {
    expect(elaborationDepth(["let (a, b) := p", "pure a"])).toBe(6)
    expect(elaborationDepth(["let (a, b) ← p", "pure a"])).toBe(8)
    expect(elaborationDepth(["let a ← p", "pure a"])).toBe(3)
    expect(elaborationDepth(["if c then", "  pure 1", "pure 2"])).toBe(8)
  })

  it("an `if` followed by a plain `else` (at any indent) costs 1, so the elements after it sit higher; a line that only contains `else` is no `else`", () => {
    const tail = ["  pure 3", "  pure 4", "  pure 5", "  pure 6", "  pure 7", "  pure 8", "  pure 9"]
    expect(elaborationDepth(["do", "  if c then", "    pure 1", "  else", "    pure 2", ...tail])).toBe(14)
    expect(elaborationDepth(["do", "  if c then", "    pure 1", ...tail])).toBe(15)
    expect(elaborationDepth(["if c then", "  pure 1", "let w := something else", "pure 2"])).toBe(8)
    expect(elaborationDepth(["if c then", "  pure 1", "else", "  pure 2", "pure 3"])).toBe(7)
  })

  it("a `match` arm sits below the `match` it belongs to, wherever the `match` is in the block", () => {
    const arms = Array.from({ length: 10 }, (_, k) => `| ${k} => pure ${k}`)
    expect(elaborationDepth(["let a := 1", "let b := 2", "match x with", ...arms])).toBe(2 + Math.ceil((4 / 7) * 10))
  })

  it("a plain `else` after an `else if` chain sits below the last rung; text with `else` inside is not a rung", () => {
    const chain = ["if a then", "  pure 1", "else if b then", "  pure 2", "else", "  pure 3"]
    expect(elaborationDepth(chain)).toBe(13)
    expect(elaborationDepth(["if a then", "  pure 1", "x else if b", "  pure 2"])).toBe(elaborationDepth(["if a then", "  pure 1", "x y z b", "  pure 2"]))
    expect(elaborationDepth(["if a then", "  pure 1", "x else", "  pure 3"])).toBe(elaborationDepth(["if a then", "  pure 1", "x y", "  pure 3"]))
  })

  it("a multi-line element is split into its lines; blank lines are no elements", () => {
    expect(elaborationDepth(["let a := 1\nlet b := 2", "pure a"])).toBe(3)
    expect(elaborationDepth(["pure 1", "", "   "])).toBe(1)
  })
})

describe("flatLadderCost", () => {
  it("counts the physical, non-blank lines of each arm", () => {
    expect(flatLadderCost([["a\nb"]])).toBe((1 + 200) * (1 + 2))
    expect(flatLadderCost([["a", "", "  "]])).toBe((1 + 200) * (1 + 1))
    expect(flatLadderCost([["if c then", "  pure 1", "else if d then"]])).toBe((1 + 200) * (1 + 3 + 2 * 2))
  })
})

describe("emitFunction", () => {
  const P = "TsLeanCorpus.Packages.Translate.Test.Fixtures.Backward.Probes"
  const declOf = (functions: readonly TsirFunction[], name: string): readonly string[] | string => {
    const t = translate([moduleOf(REL, { types: TYPES, functions })])
    const o = t.declarations.get(`v:${REL}#${name}`)!
    if (o.status === "refused") return `${o.code}: ${o.detail}`
    const lines = t.files[t.modules.get(REL)!.file]!.split("\n")
    const start = o.leanLine - 1
    let end = start + 1
    while (end < lines.length && lines[end]!.startsWith(" ")) end++
    return lines.slice(start, end).map((l) => l.split(P).join("P"))
  }

  it("an empty forward body is `pure ()`; a body that emits no line is a `do` of `pure ()`", () => {
    expect(declOf([fn("empty", [], VOID, [])], "empty")).toEqual(["def empty {ε : Type} : TsLean.JsResult ε Unit :=", "  pure ()"])
    const silent = { k: "switch", scrutinee: lit(1), cases: [], default: null } as unknown as TsirStmt
    expect(declOf([fn("silent", [], VOID, [silent])], "silent")).toEqual(["def silent {ε : Type} : TsLean.JsResult ε Unit :=", "  do", "    pure ()"])
  })

  it("an empty backward body still rebinds its parameter and completes with the post-state", () => {
    expect(declOf([fn("touch", C, VOID, [], { mutates: ["c"] })], "touch")).toEqual([
      "def touch {ε : Type} (c : P.Record_Counter) : TsLean.JsResult (ε × P.Record_Counter) (Unit × P.Record_Counter) :=",
      "  do",
      "    let mut c := c",
      "    pure ((), c)",
    ])
  })

  it("a backward body that gives a `void` on one way completes on the other one (T-P6-262)", () => {
    const VOIDS: TsirType = { k: "void" }
    const body = { k: "if", cond: lit(true), then: [{ k: "return", value: local("x", VOIDS) }], else: [] } as unknown as TsirStmt
    const lines = declOf([fn("touch", [...C, ["x", VOIDS] as const], VOIDS, [body], { mutates: ["c"] })], "touch")
    expect(lines[0]).toContain("(TsLean.JsVoid × P.Record_Counter)")
    expect(lines.at(-1)).toBe("    pure ((), c)")
  })

  it("a mutated parameter whose type has spaces is parenthesised in the post type", () => {
    const nums: TsirType = { k: "array", elem: NUM, readonly: false } as TsirType
    expect(declOf([fn("keep", [["xs", nums]], VOID, [run(lit(0))], { mutates: ["xs"] })], "keep")[0]).toBe(
      "def keep {ε : Type} (xs : (List TsLean.JsNum)) : TsLean.JsResult (ε × ((List TsLean.JsNum))) (Unit × ((List TsLean.JsNum))) :=",
    )
  })

  it("a backward function returning a value that can fall off its end fails the model there", () => {
    const lines = declOf([fn("noEnd", C, NUM, [bumpCounter("c")], { mutates: ["c"] })], "noEnd")
    expect(lines.at(-1)).toBe("    TsLean.failModel TsLean.ModelError.unsupported")
  })

  it("a forward function that passes its parameter to a backward callee from a lambda is TSL-E501", () => {
    const bump = fn("bump", C, NUM, [bumpCounter("c"), ret(cn("c"))], { mutates: ["c"] })
    const FN: TsirType = { k: "fn", params: [], result: NUM, throws: null } as TsirType
    const viaLambda = fn("viaLambda", C, NUM, [let_("g", FN, lambda([], [ret(call("bump", [local("c", COUNTER)], NUM))], ["c"])), ret(lit(0))])
    expect(declOf([bump, viaLambda], "viaLambda")).toBe(
      "TSL-E501: passes its parameter `c` (l:c) at a mutated position of a backward function, but is not itself a backward function over it: the update would not reach its caller (spec 007 §4)",
    )
  })
})

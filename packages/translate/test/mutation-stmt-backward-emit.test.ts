import { describe, expect, it } from "vitest"
import { translate } from "../src/translation.ts"
import type { DeclarationOutcome } from "../src/translation.ts"
import { moduleOf } from "./support/translate-one.ts"
import { C, namespacePrefix, FUNCTIONS, MODULE, NUM, REL, TYPES, bumpCounter, cn, fn, lit, ret } from "./support/backward-module.ts"

/** In-process coverage of backward-mode emission (`src/funs.ts`, `src/stmt.ts`, `src/backward-mode.ts`) for the Stryker run
 * (T-P2-74). The text assertions are `backward-mode.test.ts`'s, which also runs Node and the Lean compiler and is a
 * SPAWNING_TESTS file the mutation run leaves out; the Node and Lean checks stay there. Rules: T-OUT-03, D-10 §9,
 * ADR-EL-012; spec 007 §4 R-UniqueParam, §8 R-ThrowPath. */


const translation = translate([MODULE])
const outcome = (name: string): DeclarationOutcome => translation.declarations.get(`v:${REL}#${name}`)!
const emitted = (name: string): Extract<DeclarationOutcome, { readonly status: "emitted" }> => {
  const o = outcome(name)
  if (o.status !== "emitted") throw new Error(`${name} is refused: ${o.code} ${o.detail}`)
  return o
}
const refusal = (name: string): { readonly code: string; readonly detail: string } => {
  const o = outcome(name)
  if (o.status !== "refused") throw new Error(`${name} is emitted`)
  return o
}
const file = translation.files[translation.modules.get(REL)!.file]!
/** The Lean text of one declaration, from its `def` line to the next top-level `def` / `end`. */
const declText = (name: string): string => {
  const lines = file.split("\n")
  const start = lines.findIndex((l) => l.startsWith(`def ${name} `) || l === `def ${name}`)
  if (start < 0) throw new Error(`no def ${name}`)
  let end = start + 1
  while (end < lines.length && (lines[end]!.startsWith(" ") || lines[end]!.startsWith("partial_fixpoint"))) end++
  return lines.slice(start, end).join("\n")
}

describe("backward mode: which functions, and what is emitted", () => {
  it("emits a function whose written parameters are all proven uniquely owned, and records it in the outcome", () => {
    expect(emitted("bump").backward).toEqual({ mutated: ["l:c"] })
    expect(emitted("setBoth").backward).toEqual({ mutated: ["l:a", "l:b"] })
    expect(emitted("outer").backward).toEqual({ mutated: ["l:c"] })
    // A forward function has no `backward` field at all.
    expect("backward" in emitted("useBump")).toBe(false)
    expect("backward" in emitted("fail")).toBe(false)
  })

  it("the signature returns the result with the mutated parameters, on the throw channel too; each is rebound `let mut`", () => {
    const bump = declText("bump")
    expect(bump).toMatch(/^def bump \{ε : Type\} \(c : [\w.]*Record_Counter\) : TsLean\.JsResult \(ε × [\w.]*Record_Counter\) \(TsLean\.JsNum × [\w.]*Record_Counter\) :=$/m)
    expect(bump).toContain("let mut c := c")
    expect(bump).toContain("return (c.n, c)")
    // Two parameters: the tuple is in parameter order.
    expect(declText("setBoth")).toMatch(/JsResult \(ε × \(?[\w.]*Record_Counter\)? × \(?[\w.]*Record_Counter\)?\) \(TsLean\.JsNum × /)
    expect(declText("setBoth")).toContain("return ((TsLean.JsNum.int 0), (a, b))")
    // A void body completes with `((), post)`; a throw carries the post-state; a thrower's error type is the opaque carrier.
    expect(declText("setInner")).toContain("pure ((), o)")
    expect(declText("bumpThenThrow")).toMatch(/JsResult \(TsLean\.TslValue × /)
    expect(declText("bumpThenThrow")).toMatch(/throwJs \(.*, c\)/)
  })

  it("every name of a backward function comes from the one speller (the `LeanNames` site name, qualified for callers)", () => {
    expect(declText("bump")).toMatch(/^def bump /m)
    expect(emitted("bump").lean).toBe(`${namespacePrefix(REL)}.bump`)
    expect(file).toContain(`TsLean.Backward.settle (${namespacePrefix(REL)}.bump `)
    // no per-function thrown-type name (the deleted emitter spelled one, non-injectively)
    expect(file).not.toMatch(/\bThrown\x5f/)
  })

  it("a caller settles the call, writes each place argument back, and continues with the result", () => {
    const text = declText("useBump")
    expect(text).toMatch(/let out_\d+ ← TsLean\.Backward\.settle \([\w.]*bump c\)/)
    expect(text).toMatch(/\| \.ok \(res_\d+, post_\d+\) => do\n\s+c := post_\d+\n\s+pure res_\d+/)
    // The error arm writes back too, and then rethrows (a forward caller: the error alone).
    expect(text).toMatch(/\| \.error \(err_\d+, post_\d+\) => do\n\s+c := post_\d+\n\s+throwJs err_\d+/)
    // The TSIR `let c` is `mutable: false`; Lean needs it `let mut`.
    expect(text).toMatch(/let mut c := /)
    // A write below a field chain is a record update of the root.
    expect(declText("useSetV")).toMatch(/o := \{ o with inner := post_\d+ \}/)
    // Row 2 (the argument is the whole local): the local itself is rebound.
    expect(declText("useSetInner")).toMatch(/o := post_\d+/)
    // Row 3: both places, in parameter order.
    expect(declText("useSetBoth")).toMatch(/\| \.ok \(res_\d+, \(post_(\d+), post_(\d+)\)\) => do\n\s+a := post_\1\n\s+b := post_\2/)
  })

  it("an argument that is not a place is not written back (a fresh allocation: row 4)", () => {
    const text = declText("useFresh")
    expect(text).toMatch(/\| \.ok \(res_\d+, _\) => do\n\s+pure res_\d+/)
    expect(text).not.toMatch(/post_\d+ =>|:= post_/)
  })

  it("a backward caller rethrows with its own post-state, and a forward call that can throw is lifted with it", () => {
    expect(declText("outer")).toMatch(/\| \.error \(err_\d+, post_(\d+)\) => do\n\s+c := post_\1\n\s+throwJs \(err_\d+, c\)/)
    expect(declText("bumpThenFail")).toMatch(/TsLean\.Backward\.lift \([\w.]*fail\) c/)
    // A forward callee that cannot throw is called as it is.
    expect(declText("twice")).not.toContain("lift")
  })

  it("a loop and a try inside a backward function carry the post-state: returns leave with the pair", () => {
    const loopText = declText("returnFromLoop")
    expect(loopText).toMatch(/Loop\.run \(ε := \(ε × [\w.]*Record_Counter\)\) \(ρ := \(TsLean\.JsNum × [\w.]*Record_Counter\)\)/)
    expect(loopText).toMatch(/\(\.ret \(c\.n, c\)\)/)
    const tryText = declText("guarded")
    expect(tryText).toMatch(/fun \(e, _\) => do/)
    expect(tryText).toMatch(/Ctl\.ret \(\(TsLean\.JsNum\.int 9\), c\)/)
    expect(tryText).toMatch(/lift \([\w.]*fail\) c/)
  })

  it("a lambda inside a backward function: its `return` is its own, its `throw` carries the post-state at its creation (row 18)", () => {
    const text = declText("lambdaThrow")
    expect(text).toMatch(/let f : \(Unit → TsLean\.JsResult \(TsLean\.TslValue × \S+\.Record_Counter\) TsLean\.JsNum\) := \(fun \(\) => do\n\s+throwJs \(\(TsLean\.Oracle\.encStr \(TsLean\.JsString\.ofUtf16 "z"\)\), c\)\)/)
    expect(text).toMatch(/return \(f_\d+, c\)|let f_\d+ ← f \(\)/)
  })

  it("a recursive backward function is a `partial_fixpoint` whose recursive call is settled", () => {
    const text = declText("countdown")
    expect(text).toContain("TsLean.Backward.settle")
    expect(text.trimEnd().endsWith("partial_fixpoint")).toBe(true)
    expect(emitted("countdown").recursive).toBe(true)
  })

  it("the oracle answers a real entry for a backward function: its post-state travels with the answer (T-RUN-06)", () => {
    const entry = translation.oracle.find((o) => o.key === `v:${REL}#bump`)!
    expect(entry.refused).toBeNull()
    expect(entry.post).toEqual([0])
    expect(translation.oracle.find((o) => o.key === `v:${REL}#setBoth`)!.post).toEqual([0, 1])
    expect(translation.oracle.find((o) => o.key === `v:${REL}#mix`)!.post).toEqual([0, 2])
    expect(translation.oracle.find((o) => o.key === `v:${REL}#useBump`)!.post).toEqual([])
    expect(translation.oracle.find((o) => o.key === `v:${REL}#useBump`)!.refused).toBeNull()
    const oracleFile = Object.entries(translation.files).find(([path]) => path.endsWith("/Oracle.lean") && path.split("/").length > 2)![1]
    expect(oracleFile).not.toContain("answers no post-state")
    expect(oracleFile).toContain("TsLean.Oracle.observeBackward")
    // A function the translator refused (not a backward function) is still a refused entry.
    expect(translation.oracle.find((o) => o.key === `v:${REL}#bumpShared`)!.refused).toMatch(/^the translator refused it \(TSL-E501/)
  })

  it("is deterministic", () => {
    expect(translate([MODULE]).files).toEqual(translation.files)
  })
})

describe("backward mode: what stays refused", () => {
  it("row 9: a written parameter that is not proven uniquely owned is TSL-E501, naming the parameter and the rule", () => {
    const r = refusal("bumpShared")
    expect(r.code).toBe("TSL-E501")
    expect(r.detail).toContain("`c`")
    expect(r.detail).toContain("not proven uniquely owned at every call site (spec 007 §4 R-UniqueParam)")
  })

  it("row 9 (variant): a function with no ownership facts at all is refused the same way", () => {
    const m = moduleOf(REL, { types: TYPES, functions: [fn("bump", C, NUM, [bumpCounter("c"), ret(cn("c"))], { mutates: ["c"], owned: null })] })
    const o = translate([m]).declarations.get(`v:${REL}#bump`)!
    expect(o.status === "refused" && o.code).toBe("TSL-E501")
  })

  it("row 10: a written parameter that escapes is TSL-E501, naming the parameter and spec 007 §3", () => {
    const r = refusal("bumpEscaping")
    expect(r.code).toBe("TSL-E501")
    expect(r.detail).toContain("`c`")
    expect(r.detail).toContain("escapes (spec 007 §3)")
  })

  it("row 11: a write into an element of a mutated array parameter is TSL-E500 (unchanged)", () => {
    expect(refusal("setElement").code).toBe("TSL-E500")
    expect(refusal("setElement").detail).toContain("`xs[i] = v`")
  })

  it("row 12: the write-back target declared outside an enclosing try is TSL-E505", () => {
    const r = refusal("useTry")
    expect(r.code).toBe("TSL-E505")
    expect(r.detail).toContain("`c`")
  })

  it("row 16: a forward function that passes its own parameter at a mutated position is TSL-E501 (its update would not reach its caller)", () => {
    const r = refusal("passThrough")
    expect(r.code).toBe("TSL-E501")
    expect(r.detail).toContain("not itself a backward function over it")
  })

  it("row 19: a call of a backward function inside a lambda would write back to the enclosing scope: TSL-E500", () => {
    const r = refusal("lambdaWriteBack")
    expect(r.code).toBe("TSL-E500")
    expect(r.detail).toContain("inside a lambda")
    expect(r.detail).toContain("`c`")
  })

  it("row 19 (variant): a call of a backward function inside a lambda that writes back to the lambda's own parameter is TSL-E500 too", () => {
    const r = refusal("lamParamBump")
    expect(r.code).toBe("TSL-E500")
    expect(r.detail).toContain("a parameter of the lambda")
    expect(r.detail).toContain("`x`")
  })

  it("row 20: a mutated argument that is an array element has no write-back: TSL-E500", () => {
    const r = refusal("bumpElement")
    expect(r.code).toBe("TSL-E500")
    expect(r.detail).toContain("array element")
  })

  it("row 21: a lambda that can throw, built before a write to a mutated parameter, is TSL-E500 (it would carry the creation-time post-state)", () => {
    for (const name of ["lamLate", "lamLate2", "lamLoop", "lamCarry", "lamInside", "lamBackward", "lamBranchThen", "lamBranchElse", "lamSwitch"]) {
      const r = refusal(name)
      expect(r.code, name).toBe("TSL-E500")
      expect(r.detail, name).toContain("a lambda that can throw is built inside a backward function before a write to its mutated parameter `c`")
    }
  })

  it("row 21 (limits): a lambda that cannot throw, or one built after the last write, is not refused", () => {
    for (const name of ["lamPureLate", "lamAfter", "lamIfAfter", "lambdaThrow", "lambdaRet"]) expect(outcome(name).status, name).toBe("emitted")
  })

  it("row 28: a call passing the same local, or a place inside another, at two mutated positions is TSL-E500; disjoint places are not", () => {
    for (const name of ["alias", "nested", "alias3"]) {
      const r = refusal(name)
      expect(r.code, name).toBe("TSL-E500")
      expect(r.detail, name).toContain("overlapping places")
    }
    expect(refusal("alias").detail).toContain("`c` and `c`")
    expect(refusal("nested").detail).toContain("`o` and `o.inner`")
    // The callee itself is a perfectly good backward function; only the call site is refused (and so is its user: TSL-E507 is for users of a refused callee).
    expect(outcome("twoWrites").status).toBe("emitted")
    expect(outcome("usePair").status).toBe("emitted")
  })

  it("row 31: a lambda that can throw, built before a CALL of a backward function that writes the mutated parameter back, is TSL-E500 (review)", () => {
    const r = refusal("lamBumpLate")
    expect(r.code).toBe("TSL-E500")
    expect(r.detail).toContain("a lambda that can throw is built inside a backward function before a write to its mutated parameter `c`")
  })

  it("row 33: a mutated argument read through an optional chain has no write-back: TSL-E500 (review)", () => {
    const r = refusal("setVOpt")
    expect(r.code).toBe("TSL-E500")
    expect(r.detail).toContain("optional chain")
  })

  it("row 29: an effect summary that writes something that is not a parameter is TSL-E501", () => {
    const m = moduleOf(REL, { types: TYPES, functions: [fn("stray", C, NUM, [ret(lit(0))], { mutates: ["zz"], owned: ["zz"] })] })
    const o = translate([m]).declarations.get(`v:${REL}#stray`)!
    expect(o.status === "refused" && o.code).toBe("TSL-E501")
    expect(o.status === "refused" && o.detail).toContain("which is not a parameter")
  })

  it("a user of a refused backward function is refused with it (TSL-E507), never emitted against a forward shape", () => {
    const m = moduleOf(REL, {
      types: TYPES,
      functions: [fn("bump", C, NUM, [bumpCounter("c"), ret(cn("c"))], { mutates: ["c"], owned: [] }), FUNCTIONS.find((f) => f.name === "useBump")!],
    })
    const o = translate([m]).declarations.get(`v:${REL}#useBump`)!
    expect(o.status).toBe("refused")
    expect(o.status === "refused" && o.code).toBe("TSL-E507")
  })
})

describe("backward mode: the emitted declaration, line by line (T-P2-74)", () => {
  const P = namespacePrefix(REL)
  const lines = (name: string): readonly string[] => declText(name).split(P).join("P").split("\n")

  it("a mutated parameter is rebound first, then a reassigned one; a void body completes with the post-state", () => {
    // fresh names (`add_159`) are numbered per module: compared as `add_N`
    expect(lines("onlyB").map((l) => l.replace(/\b([a-z]+)_\d+\b/g, "$1_N"))).toEqual([
      "def onlyB {ε : Type} (a : P.Record_Counter) (b : P.Record_Counter) : TsLean.JsResult (ε × P.Record_Counter) (Unit × P.Record_Counter) :=",
      "  do",
      "    let mut b := b",
      "    let mut a := a",
      "    let add_N ← TsLean.JsNum.add a.n (TsLean.JsNum.int 0)",
      "    a := { a with n := add_N }",
      "    b := { b with n := (TsLean.JsNum.int 99) }",
      "    pure ((), b)",
    ])
  })

  it("several mutated parameters: the post type is their product in parameter order, a non-mutated one between them is left out", () => {
    expect(lines("mix")[0]).toBe(
      "def mix {ε : Type} (a : P.Record_Counter) (x : TsLean.JsNum) (b : P.Record_Counter) : TsLean.JsResult (ε × P.Record_Counter × P.Record_Counter) (TsLean.JsNum × P.Record_Counter × P.Record_Counter) :=",
    )
    expect(lines("mix").slice(1, 4)).toEqual(["  do", "    let mut a := a", "    let mut b := b"])
    expect(lines("mix").at(-1)).toBe("    return ((TsLean.JsNum.int 7), (a, b))")
  })

  it("an option result is paired as an option, and `return` with no value leaves with `none`", () => {
    expect(lines("optRet")[0]).toBe("def optRet {ε : Type} (c : P.Record_Counter) : TsLean.JsResult (ε × P.Record_Counter) ((Option TsLean.JsNum) × P.Record_Counter) :=")
    expect(lines("optRet").at(-1)).toBe("    return (none, c)")
  })

  it("a thrower has no `ε` binder: its error base is the opaque carrier, paired with the post-state", () => {
    expect(lines("bumpThenThrow")[0]).toBe("def bumpThenThrow (c : P.Record_Counter) : TsLean.JsResult (TsLean.TslValue × P.Record_Counter) (Unit × P.Record_Counter) :=")
    expect(lines("bumpThenThrow").at(-1)).toBe("    throwJs ((TsLean.Oracle.encStr (TsLean.JsString.ofUtf16 \"x\")), c)")
    expect(lines("fail")).toEqual(["def fail : TsLean.JsResult TsLean.TslValue TsLean.JsNum :=", "  do", "    throwJs (TsLean.Oracle.encStr (TsLean.JsString.ofUtf16 \"y\"))"])
  })

  it("a loop in a backward function runs at the paired error type, its state rebinds the carried locals, and the locals are rebound after it", () => {
    const text = lines("loopThrow")
    expect(text).toContain("    let (_, loop_44_st) ← TsLean.Loop.run (ε := (TsLean.TslValue × P.Record_Counter)) (ρ := (Unit × P.Record_Counter)) (fun (loop_44 : type_of% (c, i)) => do".replace(/loop_44/g, /loop_\d+/.exec(declText("loopThrow"))![0]))
    const base = /loop_\d+/.exec(declText("loopThrow"))![0]
    expect(text).toContain(`        let mut c := ${base}.1`)
    expect(text).toContain(`        let mut i := ${base}.2`)
    expect(text).toContain(`        if !${/lt_\d+/.exec(declText("loopThrow"))![0]} then`)
    expect(text).toContain(`          return (TsLean.Loop.Step.done .normal (c, i))`)
    expect(text).toContain(`        pure (TsLean.Loop.Step.next (c, i))`)
    expect(text).toContain(`      ) (c, i)`)
    expect(text.slice(-3)).toEqual([`    c := ${base}_st.1`, `    i := ${base}_st.2`, "    pure ((), c)"])
  })

  it("a `return` from a loop of a backward function leaves with the pair and is dispatched after the loop", () => {
    const text = lines("returnFromLoop")
    const base = /loop_\d+/.exec(declText("returnFromLoop"))![0]
    expect(text).toContain(`    let (${base}_ctl, ${base}_st) ← TsLean.Loop.run (ε := (ε × P.Record_Counter)) (ρ := (TsLean.JsNum × P.Record_Counter)) (fun (${base} : type_of% c) => do`)
    expect(text).toContain(`        let mut c := ${base}`)
    expect(text).toContain(`          return (TsLean.Loop.Step.done (.ret (c.n, c)) c)`)
    expect(text).toContain(`    c := ${base}_st`)
    expect(text).toContain(`    match ${base}_ctl with`)
    expect(text.join("\n")).toMatch(/\| \.ret (ret_\d+) =>\n {8}return \1\n {4}\| _ => pure \(\)/)
  })

  it("a `try` in a backward function binds the caught value with `_` for the post-state, and its `return` is dispatched", () => {
    const text = lines("guarded").join("\n")
    expect(text).toMatch(/let (try_\d+) : TsLean\.Loop\.Ctl \(TsLean\.JsNum × P\.Record_Counter\) ← TsLean\.tryCatch\n {8}\(do\n {12}let _ ← TsLean\.Backward\.lift \(P\.fail\) c\n {12}pure \(TsLean\.Loop\.Ctl\.normal : TsLean\.Loop\.Ctl \(TsLean\.JsNum × P\.Record_Counter\)\)\n {10}\)\n {8}\(fun \(e, _\) => do\n {12}return \(TsLean\.Loop\.Ctl\.ret \(\(TsLean\.JsNum\.int 9\), c\)\)\n {10}\)\n {4}match \1 with/)
  })
})

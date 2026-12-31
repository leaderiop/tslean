import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { programTypeTable, type TsirModule } from "@ts-lean/tsir"
import { externalOperands, type ExternalCall } from "@ts-lean/tsir/builtins"
import { extractTypeValid } from "../../front/src/extract.ts"
import { collectExternalSignatures, externalSignature, type ExternalSignature } from "../src/externals.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { checkedOperands } from "../src/external-operands.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { numberTerm, optionTerm, stringTerm } from "./support/scalar-terms.ts"

/** T-P6-293 (EL-COMP-013 §3): an external is one Lean constant applied to encoded operands, and an encoding drops details
 * the member may read (which fraction, the key order of an object, what a callback does outside the
 * model). Two such calls were equal in Lean and gave two results in Node. A detail the call fixes is now in the constant's
 * name; one only the run has ends the run in a model fault. */

const DIR = "packages/translate/test/fixtures/external-lossy-arguments"
const REL = `${DIR}/input.ts`

interface Emitted {
  readonly mod: TsirModule
  readonly text: string
}

async function fixture(): Promise<Emitted> {
  const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
  const mod = program.modules.find((m) => m.path === REL) as TsirModule
  return { mod, text: moduleText(mod).join("\n") }
}
const node = async (): Promise<Record<string, (...args: readonly unknown[]) => unknown>> => (await import(pathToFileURL(join(REPO, REL)).href)) as never

const header = (mod: TsirModule): string => HEADER([mod]).split("\n").filter((l) => !l.startsWith("opaque ") && !l.startsWith("/-- `x:")).join("\n")
const probe = (e: Emitted, external: (sig: ExternalSignature) => string, rest: readonly string[], text = e.text): string =>
  [header(e.mod), "namespace TsLeanCorpus.External", ...collectExternalSignatures([e.mod]).map(external), "end TsLeanCorpus.External", text, `open ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}`, ...rest].join("\n")

/** The body of one emitted definition. */
const bodyOf = (text: string, name: string): string => text.slice(text.indexOf(`def ${name} `)).split(/\n(?=def |end |abbrev )/)[0]!
const constantsOf = (text: string, name: string): string[] => bodyOf(text, name).match(/\bext_\w+/g) ?? []

/** Two calls that give two results in Node, on operands the model has as one. */
const DIFFERENT = ["sameFixed", "sameText", "sameJoin", "sameJson", "sameOrder", "sameNil", "sameAngle", "sameTag", "sameTagOrder", "sameHeldTag", "sameOnlyTag", "sameOwnTag", "sameMergedTag"]
/** Two calls whose operands differ in what only their types say, moved to a place of one type and read there. */
const MOVED = ["movedPair", "movedWrittenPair", "movedOne", "movedList", "movedValues", "movedEntries", "movedLists", "movedDeep", "movedNil", "movedAliasedNil", "movedCounted", "movedLiteral", "movedFunctions"]
/** The same, where the member takes a callback too. */
const MOVED_WITH = ["movedGroup", "movedToCallback", "movedByIndex"]
/** The ones that compare the results: `===` of two numbers is no `true` for two NaN, and `sameMergedTag` reads a field. */
const PROVABLE = [...DIFFERENT.filter((name) => name !== "sameAngle" && name !== "sameMergedTag"), ...MOVED, ...MOVED_WITH]

/** "Whenever the function answers, it answers `true`", for any value of the external: it holds when both calls are one
 * constant at one operand, and it does not elaborate otherwise. */
const TWICE = `theorem twice {ε α : Type} [BEq α] [ReflBEq α] (m : TsLean.JsResult ε α) (r : Bool)
    (h : (do let x ← m; let y ← m; return (x == y) : TsLean.JsResult ε Bool).run = some (.ok r)) : r = true := by
  match m, h with
  | none, h => nomatch h
  | some (.error _), h => nomatch h
  | some (.ok v), h =>
    have h : some (Except.ok (ε := TsLean.JsFault ε) (v == v)) = some (.ok r) := h
    simpa using h.symm
theorem twiceRead {ε α β : Type} [BEq β] [ReflBEq β] (m : TsLean.JsResult ε α) (k : α → TsLean.JsResult ε β) (r : Bool)
    (h : (do let x ← m; let s ← k x; let y ← m; let t ← k y; return (s == t) : TsLean.JsResult ε Bool).run = some (.ok r)) : r = true := by
  match m, h with
  | none, h => nomatch h
  | some (.error _), h => nomatch h
  | some (.ok v), h => exact twice (k v) r h
theorem twiceWith {ε α β δ : Type} [BEq β] [ReflBEq β] (c c' : TsLean.JsResult ε δ) (f : δ) (hc : c = pure f) (hc' : c' = pure f)
    (m : δ → TsLean.JsResult ε α) (k : α → TsLean.JsResult ε β) (r : Bool)
    (h : (do let g ← c; let x ← m g; let s ← k x; let g' ← c'; let y ← m g'; let t ← k y; return (s == t) : TsLean.JsResult ε Bool).run = some (.ok r)) : r = true := by
  subst hc hc'
  exact twiceRead (m f) k r h`
/** A function that throws nothing by itself is generic in its error type. */
const errorType = (e: Pick<Emitted, "text">, fn: string): string => (new RegExp(`def ${fn} \\{ε : Type\\}`).test(e.text) ? " (ε := Empty)" : "")
const claim = (e: Emitted) => (name: string): string => {
  const proof = MOVED.includes(name) ? "twiceRead _ _ r h" : MOVED_WITH.includes(name) ? "twiceWith _ _ _ rfl rfl _ _ r h" : "twice _ r h"
  const [binder, applied] = name === "movedFunctions" ? [" (fs)", `(${name}${errorType(e, name)} fs)`] : ["", `(${name}${errorType(e, name)})`]
  return `theorem ${name}_true${binder} (r : Bool) (h : ${applied}.run = some (.ok r)) : r = true := ${proof}`
}

type Fault = "nonIntegral"
/** A function of the fixture, two arguments the encoding has as one, the fault of the call there, and one it has whole. */
const GUARDED: readonly (readonly [fn: string, a: number, b: number, fault: Fault, whole: number])[] = [
  ...["fixed", "chained", "list", "written", "tuples", "lastOfTuple", "nullables", "nilables", "unions", "record", "writtenRecord", "hasKey", "fromPairs", "variants", "recordOrNull", "locale", "localeOfList"].map((fn) => [fn, 0.25, 0.75, "nonIntegral", 2] as const),
  ...["found", "foundAt", "foundIn", "foundConstant", "mapped", "mappedWide", "mappedText", "mappedSet", "mappedMap", "mappedPair", "sorted", "grouped", "groupedKey", "folded", "reduced", "reducedRight", "indexed", "indexedConstant", "indexedAbsent", "indexedDefault", "indexedValue", "indexedWhole", "indexedLiteral", "indexedLiteralBeside", "indexedLiteralUpTo", "indexedFlag", "mappedUnlike", "mappedRest", "mappedRestUnread", "sortedRest", "jsonScalar", "jsonConstant"].map((fn) => [fn, 0.25, 0.75, "nonIntegral", 2] as const),
  // The `length` of an object read by index counts the calls.
  ["counted", 2.5, 3.5, "nonIntegral", 3],
  // The answer of a comparator is read by its sign, which a fraction does not have in the model.
  ["sortedAlways", 0.25, -0.75, "nonIntegral", 2],
]
/** Functions of a number and a text, each with a text whose search matches where the callback reads the number. */
const REPLACED: readonly (readonly [fn: string, text: string])[] = [["replaced", "abc"], ["replacedAll", "abc"], ["replacedAt", "abc"], ["replacedAllAt", "ab"], ["replacedPadded", "abc"], ["replacedRest", "abc"]]
const FAULT = { nonIntegral: ".nonIntegral" }
const guard = (e: Emitted, fn: string, x: number, arm: string, more = ""): string => {
  const at = fn === "chained" ? `(some ${numberTerm(x)})` : numberTerm(x)
  return `-- ${fn}(${Object.is(x, -0) ? "-0" : x})\n#guard (match (${fn}${errorType(e, fn)} ${at}${more}).run with | ${arm} => true | _ => false)`
}
const FAILS = (fault: Fault): string => `some (.error (.model ${FAULT[fault]}))`

/** An external that answers one value: a run that reaches it succeeds. */
function answering(sig: ExternalSignature): string {
  const result = sig.decl.slice(sig.decl.lastIndexOf(" : TsLean.JsResult ε ") + " : TsLean.JsResult ε ".length).replace(/ \/- type:.* -\/$/, "")
  // A merged record: any type, so no value of it can be written. No run of this file needs one.
  if (/^α\d+$/.test(result)) return sig.decl
  const value = result === "TsLean.JsString" ? stringTerm("ok") : result === "TsLean.JsNum" ? numberTerm(1) : result === "Bool" ? "true" : result.startsWith("(List") ? "[]" : result.startsWith("(Option") ? optionTerm(undefined) : "TsLean.JsMap.empty"
  return `${sig.decl.replace(/^opaque /, "def ")} := pure ${value}`
}

/** Where Node calls the replacer of `s.replace(pattern, f)`, or of `replaceAll` (`every`). */
function placesInNode(every: boolean, s: string, pattern: string): number[] {
  const places: number[] = []
  const record = (_: string, at: number): string => (places.push(at), "")
  if (every) s.replaceAll(pattern, record)
  else s.replace(pattern, record)
  return places
}
const SEARCHES: readonly (readonly [every: boolean, s: string, pattern: string])[] = [true, false].flatMap((every) => ([["abcabc", "bc"], ["aaaaa", "aa"], ["ab", ""], ["", ""], ["", "a"], ["ab", "abc"], ["abc", "d"]] as const).map(([s, pattern]) => [every, s, pattern] as const))

describe("an external over an operand whose encoding dropped what the member reads (T-P6-293)", () => {
  it("the module elaborates against the externals as they are declared, and equal calls are provably equal", { timeout: 900000 }, async () => {
    const e = await fixture()
    const outcome = await lean(probe(e, (sig) => sig.decl, [TWICE, claim(e)("equalFixed")]), { name: "LossyExternalsDeclared" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("a number that a constant of the module holds is in the name of the external that is called, and in that of the one declared (T-P6-407)", async () => {
    const { mod } = await fixture()
    const fn = mod.functions.find((f) => f.name === "sameFixed")!
    const [quarter, ...rest] = fn.body
    if (quarter?.k !== "let" || quarter.init === null) throw new Error("sameFixed starts with `const a = 0.25`")
    // `const a = 0.25` moved out of the function.
    const id = `v:${REL}#QUARTER`
    const body = JSON.parse(JSON.stringify(rest).replaceAll(JSON.stringify(String(quarter.id)), JSON.stringify(id))) as typeof rest
    const constant = { ...mod.constants[0], id, name: "QUARTER", type: quarter.type, value: quarter.init, span: quarter.init.span } as unknown as TsirModule["constants"][number]
    const namesOf = (module: TsirModule): readonly (readonly string[])[] => [
      constantsOf(moduleText(module).join("\n"), "sameFixed"),
      collectExternalSignatures([module]).map((sig) => sig.name).filter((name) => name.includes("toFixed")).sort(),
    ]
    const [called, declared] = namesOf({ ...mod, constants: [], functions: [fn] })
    expect(new Set(called)).toEqual(new Set(declared))
    expect(called).toHaveLength(2)
    expect(namesOf({ ...mod, constants: [constant], functions: [{ ...fn, body }] })).toEqual([called, declared])
  })

  it("no two calls with different results are provably equal: each false theorem fails, and holds once the two constants are made one", { timeout: 900000 }, async () => {
    const [e, js] = [await fixture(), await node()]
    for (const name of new Set([...DIFFERENT, ...PROVABLE])) {
      expect(js[name]!([(u: { readonly k: string }) => u.k]), name).toBe(false)
      const [first, second] = constantsOf(e.text, name)
      expect(first, name).toMatch(/^ext_es_/)
      // The model has 0 and -0 apart, so the two calls of `sameAngle` are one constant at two operands (T-P6-683).
      if (name === "sameAngle") expect([second, /negZero|JsNum\.neg/.test(bodyOf(e.text, name))]).toEqual([first, true])
      else expect(second, name).not.toBe(first)
    }
    // Negative control: with the constant of the first call in the second, as before the task, each theorem is proved. Two different fractions
    // are two operands besides (T-P6-680), so there the operand of the first call goes into the second too.
    const mergedAt = (numbers: boolean): string => PROVABLE.reduce((text, name) => {
      const body = bodyOf(text, name)
      const [first, second] = constantsOf(text, name)
      return text.replace(body, (numbers ? body.replaceAll(numberTerm(0.75), numberTerm(0.25)) : body).replace(second!, first!))
    }, e.text)
    const merged = mergedAt(true)
    const ofFractions = PROVABLE.filter((name) => bodyOf(e.text, name).includes(numberTerm(0.75)))
    expect(ofFractions).toEqual(["sameFixed", "sameText", "sameJoin", "sameJson"])
    const apart = await lean(probe(e, (sig) => sig.decl, [TWICE, ...ofFractions.map(claim(e))], mergedAt(false)), { name: "LossyExternalsFractions" })
    expect(apart.output.match(/: error: .*mismatch/g)).toHaveLength(ofFractions.length)
    const before = await lean(probe(e, (sig) => sig.decl, [TWICE, ...PROVABLE.map(claim(e))], merged), { name: "LossyExternalsMerged" })
    expect(before.output).not.toContain("error")
    const after = await lean(probe(e, (sig) => sig.decl, [TWICE, ...PROVABLE.map(claim(e))]), { name: "LossyExternalsApart", limit: true })
    expect(after.output.match(/: error: (?:.*mismatch|\(deterministic\) timeout at `(?:isDefEq|whnf)`)/g)).toHaveLength(PROVABLE.length)
  })

  it("a run stops at an operand its encoding does not hold whole, where Node gives two results, and at no other", { timeout: 900000 }, async () => {
    const [e, js] = [await fixture(), await node()]
    for (const [fn, a, b] of GUARDED) expect(js[fn]!(a), `${fn}: ${a} and ${b}`).not.toEqual(js[fn]!(b))
    for (const [fn, text] of REPLACED) expect(js[fn]!(0.25, text), fn).not.toEqual(js[fn]!(0.75, text))
    expect([0.25, 0.75].map((x) => js.subset!(x, new Set([0.25])))).toEqual([true, false])
    for (const fn of ["sortedMaybe", "mappedMaybe"]) expect(js[fn]!(0.25, true)).not.toEqual(js[fn]!(0.75, true))
    const text = (value: string): string => ` ${stringTerm(value)}`
    const guards = [
      ...GUARDED.flatMap(([fn, a, b, fault, whole]) => [guard(e, fn, a, FAILS(fault)), guard(e, fn, b, FAILS(fault)), guard(e, fn, whole, "some (.ok _)")]),
      ...REPLACED.flatMap(([fn, value]) => [guard(e, fn, 0.25, FAILS("nonIntegral"), text(value)), guard(e, fn, 2, "some (.ok _)", text(value))]),
      // No match, no call.
      ...["replaced", "replacedAll", "replacedAt"].map((fn) => guard(e, fn, 0.25, "some (.ok _)", text("xyz"))),
      ...["sortedMaybe", "mappedMaybe"].flatMap((fn) => [guard(e, fn, 0.25, FAILS("nonIntegral"), " true"), guard(e, fn, 0.25, "some (.ok _)", " false"), guard(e, fn, 2, "some (.ok _)", " true")]),
      guard(e, "subset", 2, FAILS("nonIntegral"), " (TsLean.JsSet.ofValues [.num (.frac .oneHalf)])"),
      guard(e, "subset", 0.25, FAILS("nonIntegral"), " TsLean.JsSet.empty"),
      ...[2, -0].map((x) => guard(e, "subset", x, "some (.ok _)", " (TsLean.JsSet.ofValues [.num (.int 0)])")),
      // The key of a lookup is read by its value, whatever keys the map has.
      ...[0.5, 1].map(numberTerm).map((key) => `#guard (match (fromKeys${errorType(e, "fromKeys")} (TsLean.JsMap.ofEntries [(.num ${key}, ${numberTerm(0)})])).run with | ${key.includes("frac") ? FAILS("nonIntegral") : "some (.ok _)"} => true | _ => false)`),
      // The model of `has` compares a fraction with a whole key, and answers as Node does (T-P6-328).
      guard(e, "lookup", 0.25, `some (.ok ${String(js.lookup!(0.25))})`),
      guard(e, "lookup", 2, "some (.ok _)"),
      ...["fromMap", "fromWritten"].map((fn) => guard(e, fn, 0, "some (.ok _)")),
      // No zero stops the model, which has both; nor do moved elements and a callback that is never called.
      ...["fixed", "list", "record", "found", "locale", "localeOfList", "angle"].map((fn) => guard(e, fn, -0, "some (.ok _)")),
      ...["moved", "neverCalled", "neverIndexed", "neverMatched", "fromMap", "fromWritten"].map((fn) => guard(e, fn, 0.25, "some (.ok _)")),
    ]
    const outcome = await lean(probe(e, answering, guards), { name: "LossyExternalsRun" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("a callback is run on a constant of the type of an object read by index: two that differ there only are two values", { timeout: 900000 }, async () => {
    const [e, js] = [await fixture(), await node()]
    // The external gives the answers of the callback it gets for the constant, for the second one, and past both.
    const running = (sig: ExternalSignature): string => (bodyOf(e.text, "firstOfLiterals").includes(sig.name)
      ? `${sig.decl.replace(/^opaque /, "def ")} := do return [← p1 (some (TsLean.JsString.ofUtf16 "a")), ← p1 (some (TsLean.JsString.ofUtf16 "b")), ← p1 none]`
      : sig.decl)
    const guards = (["firstOfLiterals", "secondOfLiterals"] as const).map((fn) =>
      `#guard (match (${fn} (TsLean.JsNum.int 3)).run with | some (.ok xs) => decide (xs = [${(js[fn]!(3) as number[]).map(numberTerm).join(", ")}]) | _ => false)`)
    expect(js.firstOfLiterals!(3)).not.toEqual(js.secondOfLiterals!(3))
    const outcome = await lean(probe(e, running, guards), { name: "LossyExternalsConstants" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("the library runs a callback on the calls a member makes, in their order", { timeout: 900000 }, async () => {
    const [ok, stop, none] = ["some (.ok _)", "some (.error (.model .unsupported))", "TsLean.failModel .unsupported"]
    const run = (term: string, arm: string): string => `#guard (match (${term} : TsLean.JsResult Empty _).run with | ${arm} => true | _ => false)`
    const n = numberTerm
    /** A callback that answers `next` on the arguments listed and leaves the model on any other. */
    const only = (params: number, ...calls: readonly (readonly [args: readonly number[], next: string])[]): string =>
      `(fun ${Array.from({ length: params }, (_, i) => `x${i}`).join(" ")} => ${calls.map(([args, next]) => `if ${args.map((a, i) => `x${i} = ${n(a)}`).join(" ∧ ")} then pure ${next} else `).join("")}${none})`
    const [ten, acc] = [`[${n(10)}, ${n(20)}]`, n(5)]
    const E = "TsLean.External"
    const [frac, fault] = [n(0.5), "some (.error (.model .nonIntegral))"]
    const [never, neverNum] = [`((${none}) : TsLean.JsResult Empty Bool)`, `((${none}) : TsLean.JsResult Empty TsLean.JsNum)`]
    const thrown = (term: string): string => `#guard (match (${term}).run with | ${ok} => true | _ => false)`
    const all = "(fun f x i => f x i)"
    const text = stringTerm
    const positions = (every: boolean, s: string, pattern: string, ...at: number[]): string => `#guard decide (${E}.positions ${every} ${text(s)} ${text(pattern)} = [${at.map(n).join(", ")}])`
    const indices = (length: string, given: string, arm: string): string => `#guard (match (${E}.indices ${length} ${given} none : TsLean.JsResult Empty (List (Option Nat))).run with | ${arm} => true | _ => false)`
    const guards = [
      run(`${E}.called ${ten} ${only(2, [[10, 0], "true"], [[20, 1], "true"])} ${all}`, ok),
      run(`${E}.called ${ten} ${only(1, [[10], "true"])} (fun f x _ => f x)`, stop),
      run(`${E}.called ([] : List TsLean.JsNum) () (fun _ _ _ => ${never})`, ok),
      run(`${E}.called ${ten} () (fun _ _ _ => ${never})`, stop),
      // A member that reads the answers checks each of them.
      run(`${E}.called ${ten} ${only(2, [[10, 0], n(1)], [[20, 1], frac])} ${all} ${E}.whole`, fault),
      run(`${E}.called ${ten} () (fun _ x _ => pure x) ${E}.whole`, ok),
      run(`${E}.called ${ten} () (fun _ _ _ => pure ${frac})`, ok),
      run(`${E}.calledOnce ${only(1, [[10], "true"])} (fun f => f ${n(10)})`, ok),
      run(`${E}.calledOnce () (fun _ => ${never})`, stop),
      run(`${E}.calledOnce () (fun _ => pure ${frac}) ${E}.whole`, fault),
      run(`${E}.folded false ${ten} ${acc} ${only(3, [[5, 10, 0], n(6)], [[6, 20, 1], n(7)])} (fun f a x i => f a x i)`, ok),
      run(`${E}.folded true ${ten} ${acc} ${only(3, [[5, 20, 1], n(6)], [[6, 10, 0], n(7)])} (fun f a x i => f a x i)`, ok),
      run(`${E}.folded true ${ten} ${acc} ${only(3, [[5, 10, 0], n(6)], [[6, 20, 1], n(7)])} (fun f a x i => f a x i)`, stop),
      run(`${E}.reduced false ${ten} ${only(3, [[10, 20, 1], n(6)])} (fun f a x i => f a x i)`, ok),
      run(`${E}.reduced true ${ten} ${only(3, [[20, 10, 0], n(6)])} (fun f a x i => f a x i)`, ok),
      run(`${E}.reduced false [${n(10)}] () (fun _ _ _ _ => ${neverNum})`, ok),
      run(`${E}.reduced false ${ten} () (fun _ _ _ _ => ${neverNum})`, stop),
      run(`${E}.compared ${ten} () (fun _ x y => if x = ${n(20)} ∧ y = ${n(10)} then ${none} else pure ${acc})`, stop),
      run(`${E}.compared ${ten} () (fun _ x y => if x = ${n(10)} ∧ y = ${n(20)} then pure ${frac} else pure ${acc})`, fault),
      run(`${E}.compared ${ten} () (fun _ _ _ => pure ${acc})`, ok),
      run(`${E}.compared ${ten} () (fun _ _ _ => none)`, stop),
      thrown(`${E}.compared ${ten} () (fun _ _ _ => (TsLean.throwJs 0 : TsLean.JsResult Nat TsLean.JsNum))`),
      // A thrown exception is an answer; a call without one is no answer, and ends the member's own.
      thrown(`${E}.called [${n(1)}] () (fun _ _ _ => (TsLean.throwJs 0 : TsLean.JsResult Nat Bool))`),
      thrown(`${E}.folded false ${ten} ${acc} () (fun _ _ _ _ => (TsLean.throwJs 0 : TsLean.JsResult Nat TsLean.JsNum))`),
      run(`${E}.called [${n(1)}] () (fun _ _ _ => (none : TsLean.JsResult Empty Bool))`, stop),
      run(`${E}.folded false ${ten} ${acc} () (fun _ _ _ _ => (none : TsLean.JsResult Empty TsLean.JsNum))`, stop),
      // The values of an object read by index: ToLength of its `length`, and what it has at each index below.
      indices(n(3), "[(1, some 7), (4, some 8)]", "some (.ok [none, some 7, none])"),
      indices(frac, "[]", fault),
      ...[0, -1, NaN, Infinity, -Infinity, 2 ** 32].map(n).map((length) => indices(length, "[(0, some 7)]", "some (.ok [])")),
      // Where `replace` and `replaceAll` find a text, as `indexOf` from the end of the last match does.
      ...SEARCHES.map(([every, s, pattern]) => positions(every, s, pattern, ...placesInNode(every, s, pattern))),
    ]
    const outcome = await lean(["import TsLean", ...guards].join("\n"), { name: "LossyExternalsLibrary" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("a fixed detail is a comment of its parameter, whatever it holds, and no detail leaves the declaration as it was", () => {
    const [num, str] = [{ k: "num" }, { k: "str" }] as const
    const plain = externalSignature("x:es/Math#max", [num, num], num)
    expect(externalSignature("x:es/Math#max", [num, num], num, undefined, { args: [undefined, ""] })).toEqual(plain)
    const marked = externalSignature("x:es/Math#max", [num, num], num, undefined, { args: ["-0", '{"a-/ /-\n{b}":}'] })
    expect(marked.decl).toContain('(p0 : TsLean.JsNum /- -0 -/) (p1 : TsLean.JsNum /- {"a-\\u002f\\u0020\\u002f-\\u000a{b}":} -/)')
    expect(marked.name).not.toBe(plain.name)
    // The backslash is escaped too, so a key that spells an escape is not the key it spells.
    expect(externalSignature("x:es/Math#max", [num], num, undefined, { args: ["\\u002f"] }).name).not.toBe(externalSignature("x:es/Math#max", [num], num, undefined, { args: ["/"] }).name)
    const method = externalSignature("x:es/String#prototype.at", [num], str, str, { receiver: "r", args: ["a"] })
    expect(method.decl).toContain("(p0 : TsLean.JsString /- r -/) (p1 : TsLean.JsNum /- a -/)")
  })

  it("the answer of a replacer of a string pattern is checked too", () => {
    // The checker admits a `string` there only, which needs none, so the call is written here.
    const span = { file: "a.ts", start: 0, end: 0, line: 1, col: 1 } as never
    const [str, num] = [{ k: "str" }, { k: "num" }] as never[]
    const variable = (ref: string, type: never) => ({ k: "var", ref, type, span })
    const call = { k: "extCall", ext: "x:es/String#prototype.replace", receiver: variable("l:s", str!), args: [variable("l:p", str!), variable("l:f", { k: "fn", params: [str], result: num, throws: null } as never)], type: str, span } as unknown as ExternalCall
    const { bindings, args } = checkedOperands(call, externalOperands(call, programTypeTable([]), () => undefined), { receiver: "s", args: ["p", "f"] }, { names: { fresh: (base: string) => base } } as never)
    expect({ bindings, args }).toEqual({ bindings: ["let callback ← TsLean.External.called (TsLean.External.positions false s p) f (fun f _ _ => f p) TsLean.External.whole"], args: ["p", "callback"] })
  })

  it("an element is not handed over at a type with a key it may have unseen", async () => {
    // `o` may hold a `b` its type does not say, which the function would read as absent.
    const dir = mkdtempSync(join(tmpdir(), "tsl-lossy-"))
    try {
      writeFileSync(join(dir, "tsconfig.json"), JSON.stringify({ compilerOptions: { target: "esnext", module: "esnext", moduleResolution: "bundler", strict: true, noUncheckedIndexedAccess: true, exactOptionalPropertyTypes: true, noEmit: true, types: [] }, files: ["input.ts"] }))
      writeFileSync(join(dir, "input.ts"), "export const excess = (o: { a: number }): number[] => Array.from({ length: 1, 0: o }, (x: { a: number; b?: number }) => x.b ?? x.a)\n")
      const { program } = await extractTypeValid("tsconfig.json", { repoRoot: dir })
      expect(translate(program.modules).declarations.get("v:input.ts#excess")).toMatchObject({ status: "refused", code: "TSL-E512" })
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it("a lost operand has no emission either: a program that did not come from the front end is refused TSL-E500", () => {
    const span = { file: "a.ts", start: 0, end: 0, line: 1, col: 1 } as never
    const fn = { k: "fn", params: [], result: { k: "num" } } as never
    const call = { k: "extCall", ext: "x:es/Array#prototype.join", receiver: { k: "var", ref: "l:fs", type: { k: "array", elem: fn, readonly: false }, span }, args: [], type: { k: "str" }, span } as unknown as ExternalCall
    const operands = externalOperands(call, programTypeTable([]), () => undefined)
    expect(operands).toEqual({ receiver: { lost: "code" }, args: [] })
    expect(() => checkedOperands(call, operands, { receiver: "fs", args: [] }, {} as never)).toThrow(/`x:es\/Array#prototype\.join` has no emission: it may read the text of a function/)
    // Nor has one whose result is of a type nothing is known of.
    const from = { ...call, receiver: undefined, ext: "x:es/Array#of", type: { k: "ref", decl: "t:a.ts#Missing" } } as unknown as ExternalCall
    expect(() => checkedOperands(from, externalOperands(from, programTypeTable([]), () => undefined), { receiver: null, args: [] }, {} as never)).toThrow(/`x:es\/Array#of` has no emission: it may read a value the model does not look into/)
  })
})

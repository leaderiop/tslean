import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { programTypeTable, type TsirModule } from "@ts-lean/tsir"
import { externalOperands, type ExternalCall } from "@ts-lean/tsir/builtins"
import { extractTypeValid } from "../../front/src/extract.ts"
import { collectExternalSignatures, externalSignature, type ExternalSignature } from "../src/externals.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { checkedOperands } from "../src/external-operands.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"

/** T-P6-293 (EL-COMP-013 §3): an external is one Lean constant applied to encoded operands, and an encoding drops details
 * the member may read (which fraction, the sign of a zero, the key order of an object, what a callback does outside the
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
/** The ones that compare the results: `===` of two numbers is no `true` for two NaN, and `sameMergedTag` reads a field. */
const PROVABLE = DIFFERENT.filter((name) => name !== "sameAngle" && name !== "sameMergedTag")

/** "Whenever the function answers, it answers `true`", for any value of the external: it holds when both calls are one
 * constant at one operand, and it does not elaborate otherwise. */
const TWICE = `theorem twice {ε α : Type} [BEq α] [ReflBEq α] (m : TsLean.JsResult ε α) (r : Bool)
    (h : (do let x ← m; let y ← m; return (x == y) : TsLean.JsResult ε Bool).run = some (.ok r)) : r = true := by
  match m, h with
  | none, h => nomatch h
  | some (.error _), h => nomatch h
  | some (.ok v), h =>
    have h : some (Except.ok (ε := TsLean.JsFault ε) (v == v)) = some (.ok r) := h
    simpa using h.symm`
const claim = (name: string): string => `theorem ${name}_true (r : Bool) (h : ${name}.run = some (.ok r)) : r = true := twice _ r h`

type Fault = "nonIntegral" | "signOfZero"
/** A function of the fixture, two arguments the encoding has as one, the fault of the call there, and one it has whole. */
const GUARDED: readonly (readonly [fn: string, a: number, b: number, fault: Fault, whole: number])[] = [
  ...["fixed", "chained", "list", "written", "tuples", "lastOfTuple", "nullables", "nilables", "unions", "record", "writtenRecord", "hasKey", "fromPairs", "variants", "recordOrNull", "locale", "localeOfList"].map((fn) => [fn, 0.25, 0.75, "nonIntegral", 2] as const),
  ...["found", "foundAt", "foundIn", "foundConstant", "mapped", "mappedWide", "mappedText", "mappedSet", "mappedMap", "mappedPair", "sorted", "grouped", "groupedKey", "folded", "reduced", "reducedRight"].map((fn) => [fn, 0.25, 0.75, "nonIntegral", 2] as const),
  // The answer of a comparator is read by its sign, which a fraction does not have in the model.
  ["sortedAlways", 0.25, -0.75, "nonIntegral", 2],
  ...["locale", "localeOfList", "angle"].map((fn) => [fn, 0, -0, "signOfZero", 2] as const),
]
const FAULT = { nonIntegral: ".nonIntegral", signOfZero: ".signOfZero" }
const numberTerm = (x: number): string => (Number.isInteger(x) ? `(TsLean.JsNum.int (${x === 0 ? 0 : x}))` : "TsLean.JsNum.frac")
const guard = (e: Emitted, fn: string, x: number, arm: string, more = ""): string => {
  const at = fn === "chained" ? `(some ${numberTerm(x)})` : numberTerm(x)
  return `-- ${fn}(${Object.is(x, -0) ? "-0" : x})\n#guard (match (${fn} ${e.text.includes(`def ${fn} {ε : Type}`) ? "(ε := Empty) " : ""}${at}${more}).run with | ${arm} => true | _ => false)`
}
const FAILS = (fault: Fault): string => `some (.error (.model ${FAULT[fault]}))`

/** An external that answers one value: a run that reaches it succeeds. */
function answering(sig: ExternalSignature): string {
  const result = sig.decl.slice(sig.decl.lastIndexOf("TsLean.JsResult ε ") + "TsLean.JsResult ε ".length)
  // A merged record: any type, so no value of it can be written. No run of this file needs one.
  if (/^α\d+$/.test(result)) return sig.decl
  const value = result === "TsLean.JsString" ? '(TsLean.JsString.ofUtf16 "ok")' : result === "TsLean.JsNum" ? "(.int 1)" : result === "Bool" ? "true" : result.startsWith("(List") ? "[]" : result.startsWith("(Option") ? "none" : "TsLean.JsMap.empty"
  return `${sig.decl.replace(/^opaque /, "def ")} := pure ${value}`
}

describe("an external over an operand whose encoding dropped what the member reads (T-P6-293)", () => {
  it("the module elaborates against the externals as they are declared, and equal calls are provably equal", { timeout: 900000 }, async () => {
    const e = await fixture()
    const outcome = await lean(probe(e, (sig) => sig.decl, [TWICE, claim("equalFixed")]), { name: "LossyExternalsDeclared" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("no two calls with different results are provably equal: each false theorem fails, and holds once the two constants are made one", { timeout: 900000 }, async () => {
    const [e, js] = [await fixture(), await node()]
    for (const name of DIFFERENT) {
      expect(js[name]!(), name).toBe(false)
      const [first, second] = constantsOf(e.text, name)
      expect(first, name).toMatch(/^ext_es_/)
      expect(second, name).not.toBe(first)
    }
    // Negative control: with the constant of the first call in the second, as before the task, each theorem is proved.
    const merged = PROVABLE.reduce((text, name) => {
      const body = bodyOf(text, name)
      const [first, second] = constantsOf(text, name)
      return text.replace(body, body.replace(second!, first!))
    }, e.text)
    const before = await lean(probe(e, (sig) => sig.decl, [TWICE, ...PROVABLE.map(claim)], merged), { name: "LossyExternalsMerged" })
    expect(before.output).not.toContain("error")
    const after = await lean(probe(e, (sig) => sig.decl, [TWICE, ...PROVABLE.map(claim)]), { name: "LossyExternalsApart" })
    expect(after.output.match(/: error: .*mismatch/g)).toHaveLength(PROVABLE.length)
  })

  it("a run stops at an operand its encoding does not hold whole, where Node gives two results, and at no other", { timeout: 900000 }, async () => {
    const [e, js] = [await fixture(), await node()]
    for (const [fn, a, b] of GUARDED) expect(js[fn]!(a), `${fn}: ${a} and ${b}`).not.toEqual(js[fn]!(b))
    for (const fn of ["replaced", "replacedAll"]) expect(js[fn]!(0.25, "abc")).not.toEqual(js[fn]!(0.75, "abc"))
    expect([0.25, 0.75].map((x) => js.subset!(x, new Set([0.25])))).toEqual([true, false])
    expect(js.sortedMaybe!(0.25, true)).not.toEqual(js.sortedMaybe!(0.75, true))
    const text = ' (TsLean.JsString.ofUtf16 "abc")'
    const guards = [
      ...GUARDED.flatMap(([fn, a, b, fault, whole]) => [guard(e, fn, a, FAILS(fault)), guard(e, fn, b, FAILS(fault)), guard(e, fn, whole, "some (.ok _)")]),
      ...["replaced", "replacedAll"].flatMap((fn) => [guard(e, fn, 0.25, FAILS("nonIntegral"), text), guard(e, fn, 2, "some (.ok _)", text)]),
      guard(e, "sortedMaybe", 0.25, FAILS("nonIntegral"), " true"),
      ...[[0.25, "false"], [2, "true"]].map(([x, by]) => guard(e, "sortedMaybe", x as number, "some (.ok _)", ` ${by}`)),
      guard(e, "subset", 2, FAILS("nonIntegral"), " (TsLean.JsSet.ofValues [.num .frac])"),
      guard(e, "subset", 0.25, FAILS("nonIntegral"), " TsLean.JsSet.empty"),
      ...[2, -0].map((x) => guard(e, "subset", x, "some (.ok _)", " (TsLean.JsSet.ofValues [.num (.int 0)])")),
      // The key of a lookup is read by its value, whatever keys the map has.
      ...["TsLean.JsNum.frac", "(TsLean.JsNum.int 1)"].map((key) => `#guard (match (fromKeys (TsLean.JsMap.ofEntries [(.num ${key}, ${numberTerm(0)})])).run with | ${key.endsWith("frac") ? FAILS("nonIntegral") : "some (.ok _)"} => true | _ => false)`),
      guard(e, "lookup", 0.25, FAILS("nonIntegral")),
      guard(e, "lookup", 2, "some (.ok _)"),
      ...["fromMap", "fromWritten"].map((fn) => guard(e, fn, 0, "some (.ok _)")),
      // Both zeros print and compare alike; moved elements and a callback that is never called stop nothing.
      ...["fixed", "list", "record", "found"].map((fn) => guard(e, fn, -0, "some (.ok _)")),
      ...["moved", "neverCalled", "fromMap", "fromWritten"].map((fn) => guard(e, fn, 0.25, "some (.ok _)")),
    ]
    const outcome = await lean(probe(e, answering, guards), { name: "LossyExternalsRun" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("the library runs a callback on the calls a member makes, in their order", { timeout: 900000 }, async () => {
    const [ok, stop, none] = ["some (.ok _)", "some (.error (.model .unsupported))", "TsLean.failModel .unsupported"]
    const run = (term: string, arm: string): string => `#guard (match (${term} : TsLean.JsResult Empty _).run with | ${arm} => true | _ => false)`
    const n = (x: number): string => `(TsLean.JsNum.int ${x})`
    /** A callback that answers `next` on the arguments listed and leaves the model on any other. */
    const only = (params: number, ...calls: readonly (readonly [args: readonly number[], next: string])[]): string =>
      `(fun ${Array.from({ length: params }, (_, i) => `x${i}`).join(" ")} => ${calls.map(([args, next]) => `if ${args.map((a, i) => `x${i} = ${n(a)}`).join(" ∧ ")} then pure ${next} else `).join("")}${none})`
    const [ten, acc] = [`[${n(10)}, ${n(20)}]`, n(5)]
    const E = "TsLean.External"
    const guards = [
      run(`${E}.called2 ${ten} ${only(2, [[10, 0], "true"], [[20, 1], "true"])}`, ok),
      run(`${E}.called1 ${ten} ${only(1, [[10], "true"])}`, stop),
      run(`${E}.called3 ${ten} (fun _ _ xs => if xs = ${ten} then pure true else ${none})`, ok),
      run(`${E}.called0 ([] : List TsLean.JsNum) (fun _ => (${none} : TsLean.JsResult Empty Bool))`, ok),
      run(`${E}.called0 ${ten} (fun _ => (${none} : TsLean.JsResult Empty Bool))`, stop),
      // A member that reads the answers checks each of them.
      ...["_", "_", "_ _", "_ _ _"].map((params, i) => run(`${E}.called${i} ${ten} (fun ${params} => pure TsLean.JsNum.frac) ${E}.whole`, "some (.error (.model .nonIntegral))")),
      ...[0, 1].map((i) => run(`${E}.calledOn${i} ${n(10)} (fun _ => pure TsLean.JsNum.frac) ${E}.whole`, "some (.error (.model .nonIntegral))")),
      run(`${E}.called1 ${ten} (fun x => pure x) ${E}.whole`, ok),
      run(`${E}.called1 ${ten} (fun _ => pure TsLean.JsNum.frac)`, ok),
      run(`${E}.calledOn1 ${n(10)} ${only(1, [[10], "true"])}`, ok),
      run(`${E}.calledOn0 ${n(10)} (fun _ => (${none} : TsLean.JsResult Empty Bool))`, stop),
      run(`${E}.folded3 false ${ten} ${acc} ${only(3, [[5, 10, 0], n(6)], [[6, 20, 1], n(7)])}`, ok),
      run(`${E}.folded3 true ${ten} ${acc} ${only(3, [[5, 20, 1], n(6)], [[6, 10, 0], n(7)])}`, ok),
      run(`${E}.folded3 true ${ten} ${acc} ${only(3, [[5, 10, 0], n(6)], [[6, 20, 1], n(7)])}`, stop),
      run(`${E}.folded4 false ${ten} ${acc} (fun _ _ _ xs => if xs = ${ten} then pure ${acc} else ${none})`, ok),
      run(`${E}.folded2 false ${ten} ${acc} ${only(2, [[5, 10], n(6)], [[6, 20], n(7)])}`, ok),
      run(`${E}.folded1 false ${ten} ${acc} ${only(1, [[5], n(6)], [[6], n(7)])}`, ok),
      run(`${E}.folded0 false ${ten} ${acc} (fun _ => (${none} : TsLean.JsResult Empty TsLean.JsNum))`, stop),
      run(`${E}.reduced3 false ${ten} ${only(3, [[10, 20, 1], n(6)])}`, ok),
      run(`${E}.reduced3 true ${ten} ${only(3, [[20, 10, 0], n(6)])}`, ok),
      run(`${E}.reduced4 true ${ten} (fun _ _ _ xs => if xs = ${ten} then pure ${acc} else ${none})`, ok),
      run(`${E}.reduced2 false ${ten} ${only(2, [[10, 20], n(6)])}`, ok),
      run(`${E}.reduced1 false ${ten} ${only(1, [[10], n(6)])}`, ok),
      run(`${E}.reduced0 false [${n(10)}] (fun _ => (${none} : TsLean.JsResult Empty TsLean.JsNum))`, ok),
      run(`${E}.reduced0 false ${ten} (fun _ => (${none} : TsLean.JsResult Empty TsLean.JsNum))`, stop),
      run(`${E}.compared2 ${ten} (fun x y => if x = ${n(20)} ∧ y = ${n(10)} then ${none} else pure ${acc})`, stop),
      run(`${E}.compared2 ${ten} (fun x y => if x = ${n(10)} ∧ y = ${n(20)} then pure .frac else pure ${acc})`, "some (.error (.model .nonIntegral))"),
      run(`${E}.compared1 ${ten} (fun _ => pure ${acc})`, ok),
      run(`${E}.compared2 ${ten} (fun _ _ => none)`, stop),
      `#guard (match (${E}.compared0 ${ten} (fun _ => (TsLean.throwJs 0 : TsLean.JsResult Nat TsLean.JsNum))).run with | ${ok} => true | _ => false)`,
      // A thrown exception is an answer; a call without one is no answer, and ends the member's own.
      `#guard (match (${E}.called1 [${n(1)}] (fun _ => (TsLean.throwJs 0 : TsLean.JsResult Nat Bool))).run with | ${ok} => true | _ => false)`,
      `#guard (match (${E}.folded1 false ${ten} ${acc} (fun _ => (TsLean.throwJs 0 : TsLean.JsResult Nat TsLean.JsNum))).run with | ${ok} => true | _ => false)`,
      run(`${E}.called1 [${n(1)}] (fun _ => (none : TsLean.JsResult Empty Bool))`, stop),
      run(`${E}.folded1 false ${ten} ${acc} (fun _ => (none : TsLean.JsResult Empty TsLean.JsNum))`, stop),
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
    const { bindings, args } = checkedOperands(call, externalOperands(call, programTypeTable([])), { receiver: "s", args: ["p", "f"] }, { names: { fresh: (base: string) => base } } as never)
    expect({ bindings, args }).toEqual({ bindings: ["let callback ← TsLean.External.calledOn1 p f TsLean.External.whole"], args: ["p", "callback"] })
  })

  it("a lost operand has no emission either: a program that did not come from the front end is refused TSL-E500", () => {
    const span = { file: "a.ts", start: 0, end: 0, line: 1, col: 1 } as never
    const fn = { k: "fn", params: [], result: { k: "num" } } as never
    const call = { k: "extCall", ext: "x:es/Array#prototype.join", receiver: { k: "var", ref: "l:fs", type: { k: "array", elem: fn, readonly: false }, span }, args: [], type: { k: "str" }, span } as unknown as ExternalCall
    const operands = externalOperands(call, programTypeTable([]))
    expect(operands).toEqual({ receiver: { lost: "code" }, args: [] })
    expect(() => checkedOperands(call, operands, { receiver: "fs", args: [] }, {} as never)).toThrow(/`x:es\/Array#prototype\.join` has no emission: it may read the text of a function/)
  })
})

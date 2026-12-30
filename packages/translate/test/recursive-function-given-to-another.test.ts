import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it, vi } from "vitest"
import type { TsirExpr, TsirFunction, TsirModule, TsirStmt, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { callsMade } from "../../front/test/support/calls-made.ts"
import { withoutDeadFunctions } from "../src/dead-functions.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { indexProgram } from "../src/program.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { numberTerm } from "./support/scalar-terms.ts"
import { ENDS, endGuard, resultGuard, throwGuard } from "./support/value-printer.ts"

const recorded = recordings(import.meta.url)

/** T-P6-358: a recursive function that is given to another function of the program. Lean accepts one (`partial_fixpoint`) only where
 * it can prove the body monotone in the calls, and a function of the program that takes a callback had no such lemma: the module was
 * rejected. The function that takes it now states the lemma (`tsl_monotone`, `lean/TsLean/Monotone.lean`), where one is needed; what
 * has no monotone meaning is refused with the use. Each row runs a function of the fixture in Node and becomes a `#guard` on the
 * emitted Lean, through the real compiler. */

const DIR = "packages/translate/test/fixtures/recursive-function-given-to-another"
/** In the order Lean needs them. */
const FILES = ["takers.ts", "input.ts", "refused.ts", "effects.ts", "failing.ts"] as const

const FUNCTIONS = [
  "down", "inLambda", "isEven", "isOdd", "other", "self", "changing", "inTurn", "loops", "finallyDone", "locals", "record", "switched", "library", "list",
  "two", "named", "chosen", "kept", "carried", "replaced", "step", "counted", "deeper", "first", "second", "third", "fourth", "oneOf", "oneOfToo", "partly", "odd", "picked", "both", "swap", "turns", "tried", "greek", "plain",
  "truth", "negated", "kind", "kindText", "present", "askedInside", "guarded", "orElse", "chained", "chainedNamed", "inLoop", "absent", "never", "neverSet", "setAgain", "inTurnOnly", "besideIt", "eitherAsked",
  "matchedAside", "matchedStep", "matchedInTurn", "matchedInTurnToo", "setOnEveryWay", "setAtOnce", "askedByName", "askedOnTheRight", "matchedList", "setInEveryCase", "setInside", "matchedTyped", "setAfterSteps",
  "attempted", "boundFirst", "otherFirst", "returnedFirst", "thrownFirst", "thrownWithin", "mappedFirst", "localFirst", "givenFirst", "askedFirst",
  "loopedFirst", "otherCalled", "setByAStep", "setOrThrown", "looped", "countedOff", "chosenNever", "unreadInLoop", "unreadInSwitch", "unreadInTry",
  "unreadInLambda", "calledThenSet", "calledThenChosen", "readOnOneWay", "deadStore", "continuedFirst", "unreadLists", "kindOfBoth", "stillThrown", "stillCaught", "stillChosen", "setInHead",
  "brokenInSwitch", "continuedInSwitch", "continuedOuter", "continuedNext", "thrownRead", "brokenThroughFinally", "thrownThroughFinally", "brokenRead", "returnedRead", "unreadKinds",
  "besideRead", "unwrapped", "madeFirst", "localThrew", "givenThrew", "stillThrownLater", "givenOn", "unreadGiven", "handledWithin",
  "mapThrew", "askedInList", "askedInRecord", "castUnread", "keptAsIs", "replacedWhole", "leftWithin",
  "afterWhile", "afterFor", "optionReplaced", "nullReplaced", "tupleReplaced", "elementUnread", "onEveryWayOut", "continuedToFinally",
]
const ROWS: readonly (readonly [string, number])[] = [
  ...FUNCTIONS.flatMap((name) => [0, 1, 2, 3].map((n) => [name, n] as const)),
  ...["thrower", "throwsThrough", "visited", "indexStays"].flatMap((name) => [-1, 0, 1, 2, 3, 4].map((n) => [name, n] as const)),
]

const REFUSED: Readonly<Record<string, string>> = {
  tupleOfMap: "it is kept in a list",
  listed: "it is kept in a list",
  absent: "it is given to `optional` as a value that is not a function in its type",
  returned: "it is given to `adder`, where it is returned",
  assigned: "it is given to `same`, where it is held by a variable that is assigned",
  sums: "it is given to `sums`, which is defined together with it",
  unmodelled: "it is given to `prototype.findIndex`, which the library does not model",
  givenAway: "it is given to `passed`, where it is given to `g`, which is a value itself",
  beside: "it is given to `viaListed`, which is recursive: `g` of `viaListed` is kept in a list",
  sibling: "it is given to `viaSibling`, which is recursive: `g` of `keeps` is kept in a list",
  boxed: "it is given in a record to `viaBox`",
  rest: "it is kept in a list",
  pushed: "it is given to `prototype.push`, which the library does not model",
  maybe: "it is held by a local that may be no function",
  oneOfTwo: "it is kept in one of two records",
  curried: "it is returned",
  names: "it is kept in a list",
  calls: "it is kept in a list",
  tests: "it is kept in a list",
  throws: "it is kept in a list",
  replaced: "it is assigned",
  refilled: "it is held by a variable that is assigned",
  start: "it is given to `prototype.reduce`",
  inCallback: "it is called in an Effect value",
  inGenerator: "it is called in an Effect value",
  wrapped: "it is given to `twice`, where it is returned",
  atLast: "it is held by a variable that is assigned",
  choice: "it is one of two values a step chooses from",
  setOnOneWay: "it is held by a variable that is assigned",
  inOption: "it is used as a value",
  askedMaybe: "it is used as a value",
  askedWhenSet: "it is held by a local that may be no function",
  chosenByList: "it is kept in a list",
  longChain: "it is one of two values a step chooses from",
  setInOneCase: "it is held by a variable that is assigned",
  askedHeld: "it is held by a local that may be no function",
  eitherHeld: "it is held by a local that may be no function",
  askedAfter: "it is assigned",
  parsedFirst: "it is held by a variable that is assigned",
  brokenOff: "it is assigned",
  testedFirst: "it is held by a variable that is assigned",
}

/** What Node threw. */
class Thrown {
  readonly value: unknown
  constructor(value: unknown) {
    this.value = value
  }
}
const fixture = async (): Promise<readonly TsirModule[]> => {
  const { modules } = (await recorded(`${DIR}/tsconfig.json`)).program
  return FILES.map((file) => modules.find((m) => m.path === `${DIR}/${file}`)!)
}
/** The namespace blocks of the modules, one after the other. */
const emitted = (modules: readonly TsirModule[]): string => {
  const { files, modules: outcomes } = translate(modules)
  return modules.map((m) => files[outcomes.get(m.path)!.file]!.split("\n").filter((line) => !line.startsWith("import ")).join("\n")).join("\n")
}
const probe = (modules: readonly TsirModule[], text: string, guards: readonly string[]): string =>
  `${HEADER(modules)}\n${text}\nopen ${namespacePrefix(`${DIR}/input.ts`, DEFAULT_LEAN_ROOT)}\n${guards.join("\n")}\n`

const callOf = (text: string, name: string, arg: number): string => `${name} ${new RegExp(`\\bdef ${name} \\{ε`).test(text) ? "(ε := Empty) " : ""}${numberTerm(arg)}`
/** `modules`: the one of the function, by `file`. */
function guard(modules: readonly TsirModule[], text: string, name: string, arg: number, node: unknown, file: (typeof FILES)[number] = "input.ts"): string {
  const mod = modules.find((m) => m.path === `${DIR}/${file}`)!
  const { result, throws } = mod.functions.find((f) => f.name === name)!
  return node instanceof Thrown ? throwGuard(callOf(text, name, arg), node.value, throws, mod) : resultGuard(callOf(text, name, arg), node, result, mod)
}

describe("a recursive function given to another function (T-P6-358)", () => {
  it("every row agrees with Node in the real Lean compiler, and the module with the refused functions elaborates", { timeout: 600000 }, async () => {
    const modules = await fixture()
    const node = (await import(pathToFileURL(join(REPO, DIR, "input.ts")).href)) as Record<string, (arg: number) => unknown>
    const answers = ROWS.map(([name, arg]) => {
      try {
        return node[name]!(arg)
      } catch (thrown) {
        return new Thrown(thrown)
      }
    })
    expect(Object.keys(node).filter((name) => !ROWS.some(([row]) => row === name))).toEqual([])
    expect(answers.filter((a) => a instanceof Thrown)).toHaveLength(14)
    const text = emitted(modules)
    const outcome = await lean(probe(modules, text, ROWS.map(([name, arg], i) => guard(modules, text, name, arg, answers[i]))), { name: "RecursiveGiven", runTimeoutMs: 400000 })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
    // The guards tell the answers apart.
    const control = await lean(probe(modules, text, [guard(modules, text, "down", 3, node["down"]!(2)), guard(modules, text, "down", 3, 3)]), { name: "RecursiveGivenControl", runTimeoutMs: 400000 })
    expect(control.output.match(/did not evaluate to `true`/g)).toHaveLength(1)
  })

  it("a value that nothing uses still fails where making it fails: a member of what is not there", { timeout: 600000 }, async () => {
    const modules = await fixture()
    const node = (await import(pathToFileURL(join(REPO, DIR, "failing.ts")).href)) as Record<string, (n: number) => number>
    const text = emitted(modules)
    const rows = Object.entries(node).flatMap(([name, f]) => {
      expect(text).toContain(`def ${name} `)
      return [0, 1, 2, 3].map((n) => {
        if (n < 2) return guard(modules, text, name, n, f(n), "failing.ts")
        // In Node a `TypeError`, which `assertedCaught` answers itself. The model has no value for either.
        if (name === "assertedCaught") expect(f(n)).toBe(n * 2)
        else expect(() => f(n)).toThrow(TypeError)
        return endGuard(callOf(text, name, n), ENDS.modelFails("unsupported"))
      })
    })
    const outcome = await lean(`${probe(modules, text, []).replace(/open [^\n]*Input\n/, (line) => line.replace("Input", "Failing"))}${rows.join("\n")}\n`, { name: "RecursiveFailing", runTimeoutMs: 400000 })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("Lean rejects the same modules without the lemmas", { timeout: 600000 }, async () => {
    const modules = await fixture()
    const text = emitted(modules)
    const bare = text.replaceAll(/^tsl_monotone .*\n/gm, "").replaceAll(" monotonicity by tsl_mono", "")
    const { output } = await lean(probe(modules, bare, []), { name: "RecursiveGivenBare", runTimeoutMs: 400000 })
    const rejected = [...output.matchAll(/Could not prove '[^']*\.(\w+)' to be monotone/g)].map((m) => m[1]).sort()
    // `plain` gives a function that calls nothing recursive; a group is reported at one member; the rest needs no lemma of the program.
    // Then those that use the function as a value where the text does not have it, which Lean has always accepted: a rule that refuses one
    // of them takes something away.
    const needless = ["plain", "continuedToFinally", "indexStays", "elementUnread", "nullReplaced", "onEveryWayOut", "optionReplaced", "tupleReplaced", "isOdd", "step", "replaced", "truth", "negated", "kind", "kindText", "present", "askedInside", "never", "neverSet", "setAgain", "inTurnOnly", "eitherAsked", "matchedStep", "matchedInTurnToo", "setOnEveryWay", "setAtOnce", "askedByName", "askedOnTheRight", "setInEveryCase", "setInside", "setAfterSteps",
      "attempted", "boundFirst", "otherFirst", "returnedFirst", "thrownFirst", "thrownWithin", "mappedFirst", "localFirst", "givenFirst", "askedFirst", "loopedFirst", "otherCalled", "setByAStep", "setOrThrown",
      "looped", "countedOff", "chosenNever", "unreadInLoop", "unreadInTry", "unreadInLambda", "deadStore", "continuedFirst", "unreadLists", "kindOfBoth", "stillThrown", "stillCaught", "stillChosen", "setInHead", "handledWithin",
      "besideRead", "brokenInSwitch", "brokenRead", "brokenThroughFinally", "continuedInSwitch", "continuedNext", "continuedOuter", "givenOn", "givenThrew", "localThrew", "madeFirst", "returnedRead", "stillThrownLater", "thrownRead", "thrownThroughFinally", "unreadKinds", "unwrapped", "mapThrew", "askedInList", "askedInRecord", "castUnread", "keptAsIs", "replacedWhole"]
    expect(new Set(rejected)).toEqual(new Set(["withStep", "visit", "thrower", "throwsThrough", "leftWithin", ...FUNCTIONS.filter((name) => !needless.includes(name))]))
  })

  it("a statement about such a function is proved with `tsl_vcgen`, by induction and the body of the function it is given to", { timeout: 600000 }, async () => {
    const modules = await fixture()
    const takers = namespacePrefix(`${DIR}/takers.ts`, DEFAULT_LEAN_ROOT)
    const proof = `
open TsLean Std.Do in
theorem down_spec {ε : Type} (k : Nat) (h : JsNum.safeInt k) :
    ∀ m : Int, m = k → ⦃⌜True⌝⦄ down (ε := ε) (JsNum.int m) ⦃⇓ r => ⌜r = JsNum.int m⌝⦄ := by
  induction k with
  | zero => intro m hm; unfold down; tsl_vcgen <;> simp_all
  | succ k ih =>
    intro m hm
    simp only [JsNum.safeInt, JsNum.MAX_SAFE] at h ih
    have ih := ih (by omega)
    unfold down
    tsl_vcgen [${takers}.app, ih]
    case vc6.succ.isFalse.success hr => subst hr; tsl_vcgen <;> simp_all [JsNum.safeInt, JsNum.MAX_SAFE] <;> omega
    all_goals simp_all [JsNum.safeInt, JsNum.MAX_SAFE] <;> omega
#print axioms down_spec`
    const outcome = await lean(probe(modules, emitted(modules), [proof]), { name: "RecursiveGivenProof", runTimeoutMs: 400000 })
    expect(outcome.output).not.toContain("error")
    expect(outcome.output).not.toContain("sorryAx")
    expect(outcome.output).toContain("down_spec' depends on axioms")
    expect(outcome.status).toBe(0)
  })

  it("the lemma is stated for the functions and the parameters a recursive function is given to, and for no other", async () => {
    const lines = emitted(await fixture()).split("\n")
    expect(lines.filter((line) => line.startsWith("tsl_monotone "))).toEqual([
      "tsl_monotone app {ε} (f _)", "tsl_monotone each {ε} (_ f)", "tsl_monotone givesOne {ε} (f _)", "tsl_monotone inner {ε} (f _)", "tsl_monotone listed {ε} (_ f)",
      "tsl_monotone several {ε} (_ f f)", "tsl_monotone viaAbsent {ε} (f _)", "tsl_monotone viaBoth {ε} (f _ f)", "tsl_monotone viaCarried {ε} (f _)", "tsl_monotone viaChanging {ε} (f _ _)",
      "tsl_monotone viaEither {ε} (f f _)", "tsl_monotone viaEven {ε} (f _)", "tsl_monotone viaOdd {ε} (_ f _)", "tsl_monotone viaFinally {ε} (f _)",
      "tsl_monotone viaFirst {ε} (f f _)", "tsl_monotone viaFourth {ε} (f f _)", "tsl_monotone viaFourthToo {ε} (f _)", "tsl_monotone viaInner {ε} (f _)",
      "tsl_monotone viaLibrary {ε} (f _)", "tsl_monotone viaLocals {ε} (f _)", "tsl_monotone viaLoops {ε} (f _)", "tsl_monotone viaOther {ε} (f _)",
      "tsl_monotone viaPartly {ε} (f _ _)", "tsl_monotone viaRecord (f _)", "tsl_monotone viaSecond {ε} (f _)", "tsl_monotone viaSelf {ε} (f _ _)",
      "tsl_monotone viaSwap {ε} (f f _)", "tsl_monotone viaSwitch {ε} (f _)", "tsl_monotone viaTruth {ε} (f _)", "tsl_monotone viaTry {ε} (f _)", "tsl_monotone viaTurns {ε} (_ f)", "tsl_monotone viaTypeof {ε} (f _)", "tsl_monotone viaUnread {ε} (f _)",
      "tsl_monotone ε' {ε} (f _ f _ _)",
    ])
    const owner = (at: number): string | undefined => lines.slice(0, at).reverse().find((line) => line.trimStart().startsWith("def "))?.trimStart().split(" ")[1]
    expect(lines.flatMap((line, i) => (line.trimStart() === "partial_fixpoint monotonicity by tsl_mono" ? [owner(i)] : []))).toEqual(["afterFor", "afterWhile", "besideIt", "besideRead", "brokenRead", "brokenThroughFinally", "calledThenChosen", "calledThenSet", "chained", "chainedNamed", "chosen", "continuedOuter", "continuedToFinally", "inLoop", "kept", "kindOfBoth", "leftWithin", "matchedAside", "matchedInTurn", "matchedInTurnToo", "matchedList", "matchedTyped", "named", "orElse", "picked", "readOnOneWay", "unreadInSwitch", "assertedInside"])
  })

  it("a use that has no monotone meaning is refused with what it is", async () => {
    const refused = [...translate(await fixture()).declarations].flatMap(([id, d]) => (d.status === "refused" ? [[id.split("#")[1]!, d] as const] : []))
    expect(Object.fromEntries(refused.map(([name, d]) => [name, d.code]))).toEqual({ ...Object.fromEntries(Object.keys(REFUSED).map((name) => [name, "TSL-E500"])), uses: "TSL-E507", asked: "TSL-E512", unsetRead: "TSL-E508" })
    for (const [name, d] of refused) if (d.code === "TSL-E500") expect(d.detail, name).toContain(`is recursive and is used as a value: ${REFUSED[name]}. Lean defines`)
  })

  it("a parameter the caller reads back keeps what it is given, on every way out", async () => {
    const modules = await fixture()
    // `box.step = …` of `refilled`, in a function that is given the box and returns it (the front end admits none yet: `backward-mode.test.ts`).
    const refilled = modules.flatMap((m) => m.functions).find((f) => f.name === "refilled")!
    const [box, write] = refilled.body as readonly [Extract<TsirStmt, { readonly k: "let" }>, TsirStmt]
    const program = indexProgram(modules)
    const { span } = refilled
    const leave: TsirStmt = { k: "return", value: null, span } as TsirStmt
    const raise = { k: "throw", value: box.init, span } as TsirStmt
    const attempt = (body: readonly TsirStmt[]): TsirStmt => ({ k: "try", body, catchBinding: null, handler: null, finalizer: [], span }) as unknown as TsirStmt
    const again = { ...write, target: { k: "local", local: box.id }, value: box.init } as unknown as TsirStmt
    const returned = { ...attempt([attempt([write, leave])]) } as unknown as Extract<TsirStmt, { readonly k: "try" }>
    for (const body of [[{ ...returned, handler: [], finalizer: null }, again], [write], [write, leave], [write, raise], [attempt([write, leave])], [attempt([write, raise])]]) {
      const fn = { ...refilled, params: [{ id: box.id, name: box.name, type: box.type }], body, effects: { ...refilled.effects, mutatesParams: [box.id] }, ownership: { ownedLocals: [box.id], escapingLocals: [] } } as unknown as TsirFunction
      expect(withoutDeadFunctions(fn, program)).toBe(fn)
      // Nobody reads the parameter of a function that does not return it.
      expect(withoutDeadFunctions({ ...fn, effects: refilled.effects }, program).body).not.toEqual(body)
      // Nor of one whose type is an alias of it.
      const alias = { k: "alias", id: "t:alias.ts#Named", name: "Named", target: box.type } as unknown as TsirTypeDecl
      const named = indexProgram(modules.map((m, i) => (i === 0 ? { ...m, types: [...m.types, alias] } : m)))
      const params = [{ id: box.id, name: box.name, type: { k: "ref", decl: alias.id } as TsirType }]
      expect(withoutDeadFunctions({ ...fn, params, effects: refilled.effects }, named).body).not.toEqual(body)
    }
  })

  it("a body keeps its text where no recursive function is, and an unread choice leaves only its test", async () => {
    const modules = await fixture()
    const text = emitted(modules)
    const body = (name: string): string => new RegExp(`^def ${name} [^]*?(?=^(?:def|partial_fixpoint|end|mutual|tsl_monotone)\\b)`, "m").exec(text)![0]
    expect(body("keptAsIs")).toContain("(TsLean.JsNum.int 41)")
    expect(body("unreadLists")).toContain("let _ ← TsLean.JsNum.gt n (TsLean.JsNum.int 1)")
  })

  it("lists of functions that go from local to local against the order of the statements: four times as many take four times the steps", async () => {
    const span = { file: "m.ts", start: 0, end: 0, line: 1, column: 1 }
    const NUM: TsirType = { k: "num" }
    const LIST: TsirType = { k: "array", elem: { k: "fn", params: [NUM], result: NUM, throws: null }, readonly: true }
    const list = (ref: `l:${string}`): TsirExpr => ({ k: "var", ref, type: LIST, span })
    /** `let a0: F[] = []; …; a0 = a1; …; an = g; return f(a0)`: what `g` holds is told of one more local by each statement before. */
    const steps = async (n: number): Promise<{ readonly calls: number; readonly compared: number }> => {
      const body: TsirStmt[] = [
        ...Array.from({ length: n }, (_, i): TsirStmt => ({ k: "let", id: `l:a${i}`, name: `a${i}`, mutable: true, type: LIST, init: { k: "array", items: [], type: LIST, span } })),
        ...Array.from({ length: n }, (_, i): TsirStmt => ({ k: "assign", target: { k: "local", local: `l:a${i}` }, value: list(i === n - 1 ? "l:g" : `l:a${i + 1}`) })),
        { k: "return", value: { k: "call", callee: "v:m.ts#f", args: [list("l:a0")], type: NUM, span } },
      ]
      const fn = { id: "v:m.ts#f", name: "f", exported: true, typeParams: [], params: [{ id: "l:g", name: "g", type: LIST }], result: NUM, throws: null, effects: { throws: false, mutatesParams: [], mutatesCaptures: false, async: false, libEffects: [] }, ownership: null, specs: null, span, body } as unknown as TsirFunction
      const program = indexProgram([{ path: "m.ts", types: [], functions: [fn], constants: [], externals: [], assumptions: [] }])
      const compared = vi.spyOn(Set.prototype, "isDisjointFrom")
      try {
        const calls = await callsMade(() => withoutDeadFunctions(fn, program))
        return { calls, compared: compared.mock.calls.length }
      } finally {
        compared.mockRestore()
      }
    }
    const [few, many] = [await steps(100), await steps(400)]
    expect(few.calls).toBeGreaterThan(400)
    expect(many.calls / few.calls).toBeLessThan(5)
    expect(many.compared).toBeLessThanOrEqual(5 * few.compared)
  })

  it("a function that is given on along many ways is read once", { timeout: 60000 }, async () => {
    const LEVELS = 32
    const level = (i: number): string => (i === LEVELS ? "f(n)" : `a${i + 1}(f, n) + b${i + 1}(f, n)`)
    const pairs = Array.from({ length: LEVELS }, (_, i) => ["a", "b"].map((name) => `export const ${name}${i + 1} = (f: (n: number) => number, n: number): number => ${level(i + 1)}\n`).join(""))
    const root = mkdtempSync(join(tmpdir(), "many-ways-"))
    try {
      mkdirSync(join(root, "gen"))
      writeFileSync(join(root, "gen/input.ts"), `${pairs.join("")}export const down = (n: number): number => (n <= 0 ? 0 : a1(down, n - 1))\n`)
      writeFileSync(join(root, "gen/tsconfig.json"), JSON.stringify({ ...JSON.parse(readFileSync(join(REPO, DIR, "tsconfig.json"), "utf8")), files: ["input.ts"] }))
      const { modules } = (await recorded("gen/tsconfig.json", { root })).program
      const { files, declarations } = translate(modules)
      expect([...declarations.values()].every((d) => d.status === "emitted")).toBe(true)
      expect(Object.values(files).join("\n").match(/^tsl_monotone [ab]\d+ \{ε\} \(f _\)$/gm)).toHaveLength(2 * LEVELS - 1)
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })
})

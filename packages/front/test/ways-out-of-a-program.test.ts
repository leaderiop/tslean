import { beforeEach, describe, expect, it } from "vitest"
import type { TsirExpr, TsirFunction, TsirModule, TsirStmt } from "@ts-lean/tsir"
import { EFFECT_APPLICATIONS } from "../src/adapters/effect.ts"
import { foreignWriteAssumptions, UNWRITTEN_PREFIX } from "../src/foreign-writes.ts"
import { extractCached, memoInTests, type Extraction } from "./support/extract-cache.ts"

/** T-P6-302 (EL-COMP-007 §9): an object the program can write counts as given to code outside unless every use of it keeps it. The
 * fixture has one object for each way out, `gone…`, and one for each use that keeps it, `kept…`: a new kind of use belongs there. */
const ROOT = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const FIXTURE = "packages/front/test/fixtures/ways-out-of-a-program/tsconfig.json"

const hands = (by: string): string => `\`${by}\` hands it to a function the program does not show`
const gives = (by: string): string => `\`${by}\` gives it to code the program does not show`

/** Object → how the note says code outside gets it. The first way found is named, the one with the fewest steps. */
const GONE: Readonly<Record<string, string>> = {
  goneByHelper: hands("u1"),
  goneByTwo: hands("u2"),
  goneByAsync: hands("u3"),
  gonePart: hands("u4"),
  goneByThunk: hands("u5"),
  goneByLocal: hands("u6"),
  goneThrown: "`fail` throws it",
  goneLater: gives("u8"),
  goneAtOnce: gives("u9"),
  goneWrapped: gives("u10"),
  goneByRecursion: hands("u11"),
  goneByHandedLiteral: hands("u12"),
  goneByRelay: hands("u13"),
  goneInConstant: hands("u14"),
  holding: hands("u14"),
  goneChosen: gives("u15"),
  goneByRest: gives("u16"),
  goneForward: hands("u17"),
  goneFromHelper: hands("u18"),
  goneIntoRest: hands("u19"),
  goneByChosen: hands("u20"),
  goneToField: hands("u21"),
  goneReassigned: hands("handLast"),
  goneEchoed: gives("u23"),
  goneFiltered: hands("b1"),
  goneFilteredIn: hands("b2"),
  goneReduced: hands("b3"),
  goneEach: hands("b4"),
  goneOfMap: hands("b5"),
  goneCounted: hands("b6"),
  goneMapped: gives("b7"),
  goneByCallback: hands("b8"),
  goneAccumulated: gives("b9"),
  gonePushed: gives("b10"),
  goneSecond: hands("b11"),
  goneInMap: gives("b12"),
  goneInEffect: gives("e1"),
  goneTapped: gives("e2"),
  goneByOr: gives("s1"),
  goneByLoop: hands("s2"),
  goneAssigned: gives("s3"),
  goneSpread: gives("s5"),
  goneCopied: gives("s6"),
  goneCaught: hands("s7"),
  goneInSwitch: gives("s8"),
  goneAsVoid: hands("s9"),
  goneInFunctions: gives("s11"),
  held: gives("s10"),
  goneHolder: gives("s10"),
  goneAtTwo: hands("p1"),
  goneAtThree: hands("p2"),
  goneAtTwoByHelper: hands("p3"),
  goneInFinally: hands("p4"),
  goneMerged: gives("p6"),
}
const KEPT = [
  "keptAnswered", "keptAtTwo", "keptBeside", "keptByHelper", "keptByInnerLiteral", "keptByKnown", "keptByNamed", "keptByRecursion", "keptByRelay", "keptCompared", "keptCopied",
  "keptDate", "keptExtra", "keptFromHelper",
  "keptFiltered", "keptFolded", "keptInMap", "keptInSlot", "keptLater", "keptMapped", "keptRead", "keptTimes", "keptWrapped",
]

const LATE = /^the local `c` is read here after the function was made, which other code can call at any later time/
/** Two names of the declaration can be read: what it builds, and what it was given in its place or hands on. */
const BOTH: Readonly<Record<string, readonly RegExp[]>> = {
  builtInOr: [/^the local `c` is read/, /^the parameter `o` is read/],
  builtByOne: [/^the local `c` is read/, /^the local `a` is read/],
  builtByDefault: [/^the local `c` is read/, /^the parameter `c` is read/],
  builtToEach: [/^the parameter `x` of the function literal is read/, /^the local `c` is read here after `f`, whose body the program does not show, has run/],
}
/** Declaration → what its one entry says; `undefined`: it has none. */
const OWN: Readonly<Record<string, RegExp | undefined>> = {
  ownLater: LATE,
  ownWrapped: LATE,
  ownHandedLater: /^the local `c` is read here after `f`, whose body the program does not show, has run/,
  ownInClosure: LATE,
  ownBoth: /^the local `c` is read here after `f`, whose body the program does not show, has run/,
  ownKept: undefined,
  ownKeptBeside: undefined,
  gotByLiteral: /^the result of `g` \(line \d+\) is read here after `g` has run code the program does not show/,
  gotOnce: undefined,
  builtInLoop: /^the local `c` is read here after the function was made/,
  builtInLoopByCall: /^the local `c` is read here after the function was made/,
  builtInLoopKept: undefined,
  builtInPart: /^the local `pat'` is read here after the function was made/,
  builtInTuple: /^the local `pat'` is read here after the function was made/,
  builtInReduce: /^the local `c` is read here after the function was made/,
  builtInFind: /^the local `c` is read here after the function was made/,
  builtInMap: /^the local `cs` is read here after the function was made/,
  builtLater: /^the local `c` is read here after the function was made/,
  builtForCallback: /^the parameter `c` of the function literal is read here after the function was made/,
  madeByLiteral: undefined,
  madeByLiteralGone: /^the local `c` is read here after the function was made/,
  madeByLiteralKept: /^the local `c` is read here after `f`, whose body the program does not show, has run/,
  gotGone: /^the result of `g` \(line \d+\) is read here after the function was made/,
  ranGone: /^the value this `yield\*` answers \(line \d+\) is read here after the function was made/,
  builtInLoopAfter: undefined,
  madeThenGone: /^the local `d` is read here after the function was made/,
  onlyElse: /^the parameter `o` is read here after `f`, whose body the program does not show, has run/,
}

describe("the ways an object leaves a program (T-P6-302)", () => {
  let program!: Extraction["program"]
  let outcomes!: Extraction["outcomes"]
  let module!: TsirModule
  const extracted = memoInTests(() => extractCached(FIXTURE, ROOT))
  beforeEach(async () => {
    ;({ program, outcomes } = await extracted())
    module = program.modules[0]!
  })
  const notesOf = (assumptions: TsirModule["assumptions"], name: string): readonly string[] =>
    assumptions.filter((a) => a.id.startsWith(`${UNWRITTEN_PREFIX}${name}.`)).map((a) => a.note.replace("no write from outside (EL-COMP-007 §9, ASSUMED): ", ""))

  it("every value of the fixture is extracted, and every constant is in one of the two lists", () => {
    expect(outcomes.filter((o) => o.decl.startsWith("v:") && o.status !== "extracted")).toEqual([])
    expect(module.constants.map((c) => c.name).sort()).toEqual([...Object.keys(GONE), ...KEPT].sort())
  })
  it.each(Object.entries(GONE))("%s leaves", (name, how) => {
    expect(notesOf(module.assumptions, name)).toEqual([expect.stringContaining(`the module constant \`${name}\` is an object that can be written, and ${how}: no code outside`)])
  })
  it.each(KEPT)("%s stays", (name) => {
    expect(notesOf(module.assumptions, name)).toEqual([])
  })
  it.each(Object.entries(OWN))("%s", (name, says) => {
    expect(notesOf(module.assumptions, name)).toEqual(says === undefined ? [] : [expect.stringMatching(says)])
  })

  it.each(Object.entries(BOTH))("%s", (name, says) => {
    expect(notesOf(module.assumptions, name)).toEqual(says.map((one) => expect.stringMatching(one)))
  })

  /** Uses that the front end refuses today, or gives to no program: `X` is a constant of the module, `l:o` and `l:f` parameters. */
  describe("in a body the front end does not build", () => {
    let at = 0
    const span = () => ({ file: "a.ts", start: ++at * 10, end: at * 10 + 5, line: 1, column: 1 })
    const NUM = { k: "num" }
    const OBJECT = { k: "opaque", reason: "an object" }
    const node = (k: string, rest: object, type: object = OBJECT): TsirExpr => ({ k, type, span: span(), ...rest }) as unknown as TsirExpr
    const stmt = (k: string, rest: object): TsirStmt => ({ k, span: span(), ...rest }) as unknown as TsirStmt
    const local = (id: string): TsirExpr => node("var", { ref: id })
    const X = (): TsirExpr => node("var", { ref: "v:a.ts#X" })
    const made = (...values: TsirExpr[]): TsirExpr => node("array", { items: values.map((value) => ({ k: "item", value })) }, { k: "array", elem: OBJECT, readonly: false })
    const bind = (id: string, init: TsirExpr): TsirStmt => stmt("let", { id, name: id.slice(2), type: OBJECT, mutable: false, init })
    const place = (id: string): object => ({ k: "field", base: { k: "local", local: id }, name: "p" })
    const write = (id: string, value: TsirExpr): TsirStmt => stmt("assign", { target: place(id), value })
    const got = (...args: TsirExpr[]): TsirExpr => node("extCall", { ext: "x:other/get", args })
    const number = (): TsirExpr => node("lit", { value: 1 }, NUM)
    const run = (expr: TsirExpr): TsirStmt => stmt("expr", { expr })
    const answers = (value: TsirExpr): TsirStmt => stmt("return", { value })
    const leaves = (...given: readonly [readonly TsirFunction[], ...TsirStmt[]] | TsirStmt[]): string | undefined => {
      const [helpers, body] = (Array.isArray(given[0]) ? [given[0], given.slice(1)] : [[], given]) as [readonly TsirFunction[], TsirStmt[]]
      const fn = { ...module.functions[0]!, id: "v:a.ts#g", name: "g", params: ["o", "f"].map((name) => ({ id: `l:${name}`, name, type: OBJECT })), body } as unknown as TsirFunction
      const constant = { ...module.constants[0]!, id: "v:a.ts#X", name: "X", type: OBJECT, value: made() } as unknown as TsirModule["constants"][number]
      const one = { ...program, modules: [{ ...module, functions: [...helpers, fn], constants: [constant] }] }
      const found = [...foreignWriteAssumptions(one, EFFECT_APPLICATIONS, (decl) => (decl.name === "g" ? "by name" : undefined), () => ({ writers: [], whole: true })).values()].flat()
      return notesOf(found, "X").map((note) => /can be written, and (.*?): no code/.exec(note)![1]!)[0]
    }
    const WRITTEN = "`g` writes it into an object that another name can reach"

    it("written into an object of the function: it goes where that object goes, by any of its names", () => {
      expect(leaves(bind("l:r", made()), write("l:r", X()), answers(local("l:r")))).toBe(gives("g"))
      expect(leaves(bind("l:r", made()), bind("l:s", local("l:r")), write("l:s", X()), answers(local("l:r")))).toBe(gives("g"))
      expect(leaves(bind("l:r", made()), bind("l:s", made(local("l:r"))), write("l:s", X()), answers(local("l:r")))).toBe(gives("g"))
      expect(leaves(bind("l:r", made()), write("l:r", X()), answers(node("lit", { value: 1 }, NUM)))).toBeUndefined()
    })
    it("written into an object that code outside has", () => {
      expect(leaves(write("l:o", X()))).toBe(WRITTEN)
      expect(leaves(bind("l:r", local("l:o")), write("l:r", X()))).toBe(WRITTEN)
      expect(leaves(bind("l:r", got()), write("l:r", X()))).toBe(WRITTEN)
      expect(leaves(stmt("try", { body: [], catchBinding: "l:e", handler: [write("l:e", X())], finalizer: null }))).toBe(WRITTEN)
      expect(leaves(bind("l:r", node("call", { callee: "l:f", args: [] })), write("l:r", X()))).toBe(WRITTEN)
    })
    it("written into what a name outside this module answers, a library constant or a `yield*`", () => {
      expect(leaves(bind("l:r", node("call", { callee: "v:b.ts#other", args: [] })), write("l:r", X()))).toBe(WRITTEN)
      expect(leaves(bind("l:r", node("libConst", { model: "m" })), write("l:r", X()))).toBe(WRITTEN)
      expect(leaves(bind("l:r", node("yieldStar", { arg: number() })), write("l:r", X()))).toBe(WRITTEN)
    })
    it("given to a function value with no source", () => {
      const nobody = node("lit", { value: null }, { k: "fn", params: [OBJECT], result: NUM, throws: null })
      expect(leaves(bind("l:n", nobody), stmt("expr", { expr: node("call", { callee: "l:n", args: [X()] }, NUM) }))).toBe(hands("g"))
    })

    it("handed to a function that is called without the function it calls", () => {
      const helper = module.functions.find((f) => f.name === "hand")!
      const id = "v:a.ts#hand"
      expect(leaves([{ ...helper, id } as unknown as TsirFunction], stmt("expr", { expr: node("call", { callee: id, args: [X()] }, { k: "void" }) }))).toBe(hands("g"))
    })

    /** Every place an expression can be in: there `f(X)` runs. */
    const PLACES: Readonly<Record<string, (e: TsirExpr) => TsirStmt>> = {
      "the test of an if": (e) => stmt("if", { cond: e, then: [], else: [] }),
      "a then": (e) => stmt("if", { cond: number(), then: [run(e)], else: [] }),
      "an else": (e) => stmt("if", { cond: number(), then: [], else: [run(e)] }),
      "a scrutinee": (e) => stmt("switch", { scrutinee: e, cases: [], default: null }),
      "a case": (e) => stmt("switch", { scrutinee: number(), cases: [{ match: { k: "literal", values: [1] }, body: [run(e)], fallsThrough: false }], default: null }),
      "a default": (e) => stmt("switch", { scrutinee: number(), cases: [], default: [run(e)] }),
      "an iterable": (e) => stmt("forOf", { binding: "l:i", iterable: e, body: [], label: null }),
      "a for-of body": (e) => stmt("forOf", { binding: "l:i", iterable: number(), body: [run(e)], label: null }),
      "the start of a loop": (e) => stmt("loop", { kind: "for", init: [run(e)], cond: null, update: [], body: [], label: null }),
      "the test of a loop": (e) => stmt("loop", { kind: "for", init: [], cond: e, update: [], body: [], label: null }),
      "the step of a loop": (e) => stmt("loop", { kind: "for", init: [], cond: null, update: [run(e)], body: [], label: null }),
      "the body of a loop": (e) => stmt("loop", { kind: "for", init: [], cond: null, update: [], body: [run(e)], label: null }),
      "a try": (e) => stmt("try", { body: [run(e)], catchBinding: null, handler: [], finalizer: null }),
      "a catch": (e) => stmt("try", { body: [], catchBinding: null, handler: [run(e)], finalizer: null }),
      "a finally": (e) => stmt("try", { body: [], catchBinding: null, handler: null, finalizer: [run(e)] }),
      "a generator": (e) => stmt("genBlock", { lib: "m", body: [run(e)] }),
      "a thrown value": (e) => stmt("throw", { value: e }),
      "an index": (e) => run(node("index", { arr: made(), index: e })),
      "arithmetic": (e) => run(node("num", { op: "neg", args: [e] }, NUM)),
      "a template": (e) => run(node("strConcat", { parts: [e] }, { k: "str" })),
      "a comparison": (e) => run(node("eq", { strict: true, negate: false, l: number(), r: e }, { k: "bool" })),
      "an order": (e) => run(node("rel", { op: "lt", l: e, r: number() }, { k: "bool" })),
      "a negation": (e) => run(node("not", { arg: e }, { k: "bool" })),
      "a type test": (e) => run(node("typeTest", { op: "typeof", arg: e, value: "number" }, { k: "bool" })),
      "a condition": (e) => run(node("cond", { test: e, then: number(), else: number() })),
      "a list of numbers": (e) => run(node("array", { items: [{ k: "item", value: e }] }, { k: "array", elem: NUM, readonly: false })),
    }
    it.each(Object.entries(PLACES))("given away in %s", (_, place) => {
      expect(leaves(place(node("call", { callee: "l:f", args: [X()] }, NUM)))).toBe(hands("g"))
      expect(leaves(place(number()))).toBeUndefined()
    })

    /** Every expression whose value is, or holds, one of its operands. */
    const VALUES: Readonly<Record<string, (e: TsirExpr) => TsirExpr>> = {
      "a field": (e) => node("field", { obj: e, name: "p", optionalChain: false }),
      "an element": (e) => node("index", { arr: e, index: number() }),
      "the left of ??": (e) => node("logic", { op: "nullish", l: e, r: number() }),
      "the right of ??": (e) => node("logic", { op: "nullish", l: number(), r: e }),
      "one answer of a condition": (e) => node("cond", { test: number(), then: e, else: number() }),
      "the other answer of a condition": (e) => node("cond", { test: number(), then: number(), else: e }),
      "a value claimed void": (e) => node("cond", { test: number(), then: e, else: number() }, { k: "void" }),
      "a value claimed a number by a cast": (e) => node("assumeCast", { arg: e, to: NUM, assumption: "a:cast.1" }, NUM),
      "a new record": (e) => node("object", { decl: "t:a.ts#T", fields: [{ name: "p", value: e }] }),
      "a computation that is run": (e) => node("yieldStar", { arg: e }),
    }
    it.each(Object.entries(VALUES))("answered as %s", (_, value) => {
      expect(leaves(answers(value(X())))).toBe(gives("g"))
      expect(leaves(answers(number()), run(value(X())))).toBeUndefined()
    })

    it("given to a library that nothing says about", () => {
      expect(leaves(stmt("expr", { expr: got(X()) }))).toBe("`g` hands it to code the program does not show")
    })
    it("used in the index of a place", () => {
      const index = node("call", { callee: "l:f", args: [X()] }, NUM)
      expect(leaves(stmt("assign", { target: { k: "index", base: { k: "local", local: "l:r" }, index }, value: node("lit", { value: 1 }, NUM) }))).toBe(hands("g"))
    })
  })
})

import { readFileSync } from "node:fs"
import { beforeEach, describe, expect, it } from "vitest"
import type { Assumption, TsirExpr, TsirFunction, TsirStmt } from "@ts-lean/tsir"
import { EFFECT_APPLICATIONS } from "../src/adapters/effect.ts"
import { foreignWriteAssumptions, UNWRITTEN_PREFIX } from "../src/foreign-writes.ts"
import { extractCached, type Extraction } from "./support/extract-cache.ts"

/** T-P6-302 (EL-COMP-007 §9): the model holds a value as the function got it, and code the program does not show can write it before it
 * is read again. Each such value has one located `external` entry, `a:unwritten.<declaration>.<n>`, and so has each module constant
 * that code outside can write; what a declaration owns, has read before, or that nobody can write, has none. */
const ROOT = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const DIR = "packages/front/test/fixtures/reads-across-foreign-code"

const param = (name: string): string => `the parameter \`${name}\``
const ran = (name: string): string => `\`${name}\`, whose body the program does not show, has run`
const ranBy = (name: string): string => `\`${name}\` has run code the program does not show`
const AWAIT = "an `await`, during which any other code can run"
const LATER = "the function was made, which other code can call at any later time"
const COMPUTED = "the computation was made, which code outside runs when it wants"
const HELD = "the computation that holds it was made, which can be run at any later time"
const MAPPED = "`ReadonlyArray#map` has called a function whose body the program does not show"

/** Declaration → what each of its entries is located at, what is read there, and after what. */
const READS: Readonly<Record<string, readonly (readonly [at: string, value: string, after: string])[]>> = {
  alias: [["c", param("o"), ran("f")]],
  answered: [["o", param("o"), ran("f")]],
  answersIt: [["o", param("o"), "its promise was settled, whose value is read in a later job"]],
  appliesLate: [["c", "the parameter `c` of the function literal", ran("f")]],
  argOrder: [["o", param("o"), ran("f")]],
  atLast: [["o", param("o"), ran("f")]],
  both: [["o", param("o"), AWAIT]],
  "Box.late": [["this", "the object `this`", ran("f")]],
  "Box.lateIn": [["self", param("self"), ran("f")]],
  boxedField: [["b", param("o"), ran("f")]],
  builtOrGiven: [["c", "the local `c`", LATER], ["c", param("o"), LATER]],
  byLambda: [["o", param("o"), ranBy("g")]],
  capturedByMap: [["xs", param("xs"), ran("f")], ["o", param("o"), ran("f")]],
  caught: [["o", param("o"), ran("f")]],
  chosen: [["o", param("o"), ran("f")]],
  chosenOf: [["o", param("o"), ran("f")]],
  computed: [["o", param("o"), COMPUTED]],
  continues: [["o", param("o"), ran("f")]],
  copiedDeep: [["c", param("o"), ran("f")]],
  copiedList: [["ys", param("xs"), ran("f")]],
  copiedMapOf: [["q", param("m"), ran("f")]],
  countsOther: [["o", param("o"), ranBy("countdown")]],
  date: [["d", param("d"), ran("f")]],
  dateList: [["ds", param("d"), ran("f")]],
  destrDeep: [["i", "the parameter that a pattern takes apart", ran("f")]],
  each: [["xs", param("xs"), AWAIT]],
  eitherKept: [["c", "the local `c`", LATER]],
  fold: [["xs", param("xs"), ran("f")]],
  foldsOther: [["o", param("o"), ranBy("fold")]],
  gap: [["o", param("o"), AWAIT]],
  getsMany: [["xs", param("xs"), ran("f")], ["cs", "the result of the library call (line L)", ran("g")]],
  getter: [["o", param("o"), LATER]],
  givesBoxed: [["r", "the local `r`", LATER]],
  givesMixed: [["r", "the local `r`", LATER], ["r", param("o"), LATER]],
  gotOf: [["c", param("m"), ran("f")]],
  gotThen: [["c", "the result of `f` (line L)", ran("g")]],
  gotTwice: [["c", "the result of `f` (line L)", ran("f")]],
  group: [["xs", param("xs"), ran("f")]],
  held: [["o", param("o"), LATER]],
  indexOwn: [["o", param("o"), ran("f")]],
  inLambda: [["o", param("o"), ran("f")]],
  inLoop: [["o", param("o"), ran("f")]],
  kept: [["o", param("o"), LATER]],
  keptAlias: [["c", param("o"), LATER]],
  keptIn: [["o", param("o"), LATER]],
  lambdaArgs: [["o", param("o"), LATER]],
  last: [["c", "the result of `last` (line L)", ran("f")], ["c", param("o"), ran("f")]],
  madeInSwitch: [["o", param("o"), HELD]],
  madeInTry: [["o", param("o"), HELD]],
  madeKept: [["c", "the local `c`", LATER]],
  map: [["m", param("m"), AWAIT]],
  mapAll: [["xs", param("xs"), MAPPED]],
  mapped: [["xs", param("xs"), MAPPED]],
  mappedThen: [["xs", param("xs"), MAPPED], ["o", param("o"), MAPPED]],
  maybe: [["o", param("o"), ran("f")]],
  maybeMapped: [["xs", param("xs"), ran("f")], ["o", param("o"), ran("f")]],
  narrowed: [["o", param("o"), AWAIT]],
  nested: [["o", param("o"), ran("f")]],
  oneWay: [["o", param("o"), ran("f")]],
  orElse: [["o", param("o"), ran("f")]],
  outOfOrder: [["o", param("o"), ran("f")]],
  overList: [["xs", param("xs"), ran("f")]],
  ownKept: [["c", "the local `c`", LATER]],
  ownTwoGetters: [["c", "the local `c`", LATER]],
  pair: [["p", param("p"), ran("f")]],
  passedOn: [["o", param("o"), ran("f")]],
  pushes: [["xs", param("o"), ran("f")]],
  readAfter: [["o", param("o"), AWAIT]],
  readonlyField: [["o", param("o"), ran("f")]],
  readonlyList: [["xs", param("xs"), ran("f")]],
  reassigned: [["c", param("o"), ran("f")], ["c", "the result of `f` (line L)", ran("f")]],
  recursive: [["o", param("o"), ran("f")]],
  rest: [["os", param("os"), ran("f")]],
  runsHere: [["o", param("o"), COMPUTED]],
  runsTwice: [["c", "the value this `yield*` answers (line L)", "a `yield*`, which runs code the program does not show"]],
  saves: [["o", param("o"), "a `yield*`, which runs code the program does not show"]],
  savesFor: [["o", param("o"), HELD]],
  sorted: [["ys", param("xs"), ran("f")]],
  succeeds: [["o", param("o"), HELD]],
  succeedsOne: [["o", param("o"), HELD]],
  swaps: [["c", "the result of `f` (line L)", ran("f")], ["c", "the result of `f` (line L)", ran("f")]],
  tag: [["o", param("o"), ran("f")]],
  tagField: [["o", param("o"), ran("f")]],
  tagInCond: [["o", param("o"), ran("f")]],
  tagInSwitch: [["o", param("o"), ran("f")]],
  tagNamed: [["o", param("o"), ran("f")]],
  through: [["o", param("o"), ranBy("run")]],
  throughHeld: [["o", param("o"), ranBy("runHeld")]],
  throughMap: [["o", param("o"), ranBy("mapAll")]],
  throughMaybe: [["o", param("o"), ranBy("runMaybe")]],
  throughOther: [["o", param("o"), ranBy("run")]],
  throughOtherRun: [["o", param("o"), ranBy("runOther")]],
  throughSave: [["o", param("o"), ranBy("savesFor")]],
  throughTwo: [["o", param("o"), ranBy("foldTwice")]],
  throwsIt: [["o", param("o"), "its promise was settled, whose value is read in a later job"]],
  twice: [["o", param("o"), ran("f")]],
  viaEither: [["c", "the result of `either` (line L)", ran("f")], ["c", param("o"), ran("f")]],
  viaLocal: [["c", param("o"), ran("f")], ["c", "the parameter `c` of the function literal", ran("f")]],
  viaPicked: [["c", param("o"), ran("f")], ["c", param("p"), ran("f")]],
  viaRecord: [["o", param("o"), LATER]],
  whichTag: [["o", param("o"), ran("f")]],
  whileRead: [["o", param("o"), ran("f")]],
}

const IMPORTED = "another module can import it"
const gives = (name: string): string => `\`${name}\` gives it to code the program does not show`

/** Module constant → how code outside reaches it. */
const WRITTEN: Readonly<Record<string, string>> = {
  cfg: IMPORTED,
  list: IMPORTED,
  fixedOfOpen: IMPORTED,
  readonlyRecord: IMPORTED,
  frozenOutside: IMPORTED,
  leaked: gives("leak"),
  leakedInside: gives("leakInside"),
  leakedByInner: gives("outer"),
  passed: "`passes` hands it to a function the program does not show",
  thrown: gives("holder"),
  holder: IMPORTED,
  named: IMPORTED,
  byFunction: gives("givesFunction"),
  byLiteral: gives("givesLiteral"),
  succeeded: gives("effectLeak"),
  generated: gives("genLeak"),
  listed: gives("lists"),
  byDefault: IMPORTED,
  lost: "code of its module that is refused uses it",
  inScript: "every other script of the project can name it",
  roTuple: IMPORTED,
  fixedTuple: IMPORTED,
  frozenList: IMPORTED,
  assignedTo: IMPORTED,
  tossed: "`tosses` throws it",
  byClass: gives("Keeper.give"),
  saved: "`savesConst` hands it to code the program does not show",
}

/** Every other declaration: what it reads too late is its own, or nothing that anyone can write. */
const NONE = [
  "add", "afterMade", "answersFromInner", "answersIts", "answersNumber", "applies", "before", "bornAfter", "bornThenGiven", "bothLeave",
  "bothRefs", "Box.constructor", "Box.now", "byHidden", "calledHere", "callsGen", "callsGen0", "copied", "copiedMap", "copiedPair", "countdown",
  "countsDown", "destr", "effectLeak", "either", "fixedList", "fixedLists", "folds", "foldsTwice", "foldTwice", "frozen", "frozenNums",
  "genLeak", "getterOfCopy", "givesCounted", "givesFunction", "givesLiteral", "givesNumber", "got", "gotDirect", "handed", "handedThen",
  "Hidden.constructor", "Hidden.give", "inner", "inOrder", "keep", "Keeper.constructor", "Keeper.give", "keepIn", "leak", "leakInside",
  "lists", "make", "makeNamed", "makesCalling", "mappedKnown", "mappedOwn", "mapsLater", "mixed", "numberOf", "ofEnum", "onlyWhich",
  "outer", "own", "own1", "ownAfter", "ownGetter", "ownThrough", "ownThroughBlock", "parsed", "passes", "picked", "primitive", "quiet",
  "quietRun", "read", "readBefore", "readCfg", "readLost", "readOwn", "readScript", "readUnread", "run", "runHeld", "runMaybe",
  "runOther", "runs", "runsKept", "sameA", "sameB", "savesConst", "savesOwn", "seven", "spreadPair", "succeedsNumber", "tern",
  "throughKnown", "throughMapKnown", "throughQuiet", "throughSafe", "tick", "tosses", "unread", "viaMade", "viaNamed", "wayOut",
  "whichKind",
]

describe("values that code the program does not show can write (T-P6-302)", () => {
  let program!: Extraction["program"]
  let outcomes!: Extraction["outcomes"]
  beforeEach(async () => {
    ;({ program, outcomes } = await extractCached(`${DIR}/tsconfig.json`, ROOT))
  })
  const entries = (name: string): readonly Assumption[] =>
    program.modules.flatMap((m) => m.assumptions).filter((a) => a.id.startsWith(`${UNWRITTEN_PREFIX}${name}.`) && /^\d+$/.test(a.id.slice(UNWRITTEN_PREFIX.length + name.length + 1)))
  const line = (a: Assumption): string => a.note.replaceAll(/\(line \d+\)/g, "(line L)")

  it("every value of the fixture is extracted and listed in this file, but the refused one", () => {
    const values = outcomes.filter((o) => o.decl.startsWith("v:") && o.status !== "typeOnly" && !o.decl.includes("#reexport@"))
    expect(values.filter((o) => o.status !== "extracted").map((o) => o.decl.split("#")[1])).toEqual(["refused"])
    expect(program.modules.flatMap((m) => [...m.functions, ...m.constants]).map((d) => d.name).sort()).toEqual([...Object.keys(READS), ...Object.keys(WRITTEN), ...NONE].sort())
  })

  it.each(Object.entries(READS))("%s: one entry per value, where it is first read too late", (name, expected) => {
    const found = entries(name)
    expect(found.map((a) => [a.id, a.k])).toEqual(expected.map((_, i) => [`${UNWRITTEN_PREFIX}${name}.${i + 1}`, "external"]))
    found.forEach((a, i) => {
      const [at, value, after] = expected[i]!
      expect(readFileSync(`${ROOT}/${a.span.file}`, "utf8").slice(a.span.start, a.span.end)).toBe(at)
      expect(line(a)).toBe(`no write from outside (EL-COMP-007 §9, ASSUMED): ${value} is read here after ${after} (line L); it is assumed to be as it was: no code outside this declaration writes it, or an object it holds, before the declaration has read it for the last time; one write (\`o.v = 5\`, \`xs.push(x)\`) breaks every claim about this declaration`)
    })
  })

  it.each(Object.entries(WRITTEN))("%s: one entry at the constant, which says how it is reached", (name, how) => {
    const constant = program.modules.flatMap((m) => m.constants).find((c) => c.name === name)!
    const inProgram = ["no code that is not verified writes what it is given"]
    expect(entries(name)).toEqual([{ id: `${UNWRITTEN_PREFIX}${name}.1`, k: "external", span: constant.span, note: `no write from outside (EL-COMP-007 §9, ASSUMED): the module constant \`${name}\` is an object that can be written, and ${how}: no code outside the program is assumed to write it, or an object it holds, at any time. In the program, ${inProgram.join("; ")}. One write (\`o.v = 5\`, \`xs.push(x)\`) breaks every claim about a declaration that reads it` }])
  })

  it.each(NONE)("%s: no entry", (name) => {
    expect(entries(name)).toEqual([])
  })

  /** Nodes that the front end gives to no program of today, put in the body of `twice(o, f)`: each is a place of its own. */
  describe("in a body the front end does not build", () => {
    let at = 0
    const span = () => ({ file: "a.ts", start: ++at * 10, end: at * 10 + 5, line: 1, column: 1 })
    const NUM = { k: "num" }
    const OBJECT = { k: "opaque", reason: "an object" }
    const node = (k: string, type: object, rest: object): TsirExpr => ({ k, type, span: span(), ...rest }) as unknown as TsirExpr
    const held = (id: string): TsirExpr => node("var", OBJECT, { ref: id })
    const runs = (): TsirStmt => ({ k: "expr", expr: node("call", NUM, { callee: "l:f", args: [] }), span: span() }) as unknown as TsirStmt
    const stmt = (k: string, rest: object): TsirStmt => ({ k, span: span(), ...rest }) as unknown as TsirStmt
    const answers = (value: TsirExpr): TsirStmt => stmt("return", { value })
    const labels = (...body: TsirStmt[]): readonly string[] => {
      const module = program.modules.find((m) => m.functions.some((f) => f.name === "twice"))!
      const twice = module.functions.find((f) => f.name === "twice")!
      const one = { ...program, modules: [{ ...module, constants: [], functions: [{ ...twice, body } as TsirFunction] }] }
      return [...foreignWriteAssumptions(one, EFFECT_APPLICATIONS, () => undefined, () => ({ writers: [], whole: true })).values()].flat().map((a) => /ASSUMED\): (.*?) is read here/.exec(a.note)![1]!)
    }

    it("an index of the place a value is written to runs before the value", () => {
      const written = (index: TsirExpr): TsirStmt => stmt("assign", { target: { k: "index", base: { k: "local", local: "l:xs" }, index }, value: node("lit", NUM, { value: 1 }) })
      expect(labels(written(node("call", NUM, { callee: "l:f", args: [] })), answers(held("l:o")))).toEqual(["the parameter `o`"])
      expect(labels(written(node("lit", NUM, { value: 0 })), answers(held("l:o")))).toEqual([])
    })

    it("a caught value is as it was where it is caught, and no later", () => {
      const caught = (...handler: TsirStmt[]): readonly string[] => labels(stmt("try", { body: [runs()], catchBinding: "l:e", handler, finalizer: null }))
      expect(caught(answers(held("l:e")))).toEqual([])
      expect(caught(runs(), answers(held("l:e")))).toEqual(["the caught value `e`"])
    })

    it("what an external answers can be held by other code too", () => {
      const got = stmt("let", { id: "l:c", name: "c", type: OBJECT, mutable: false, init: node("extCall", OBJECT, { ext: "x:other/get", args: [] }) })
      expect(labels(got, answers(held("l:c")))).toEqual([])
      expect(labels(got, runs(), answers(held("l:c")))).toEqual(["the result of the library call (line 1)"])
    })
  })
})

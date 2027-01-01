import { readFileSync } from "node:fs"
import { beforeEach, describe, expect, it } from "vitest"
import { FUNCTION_INPUT_CLAUSES } from "@ts-lean/tsir"
import type { Assumption, TsirProgram, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { EFFECT_APPLICATIONS } from "../src/adapters/effect.ts"
import { functionInputAssumptions } from "../src/external-reads.ts"
import { extractCached, type Extraction } from "./support/extract-cache.ts"

/** T-P6-91 (EL-COMP-013 §3): a theorem quantifies over the functions a declaration is given as Lean functions, which
 * answer equal calls equally; a JavaScript function need not (`viaFn(Math.random)`). Each call of a given function is a
 * located `external` assumption `a:function-input.<declaration>.<n>`; a function of the program has none. */
const ROOT = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const DIR = "packages/front/test/fixtures/function-parameter-determinism"
const FILE = `${DIR}/input.ts`
const source = readFileSync(`${ROOT}/${FILE}`, "utf8")

const fn = (name: string): string => `the function value \`${name}\`, whose body the program does not show, answers equal calls equally`
const calledBy = (name: string, by: string): string => `the function value \`${name}\`, which \`${by}\` calls and whose body the program does not show, answers equal calls equally`
const port = (name: string): string => `the handler bound to the port operation \`${name}\` answers equal calls equally (any Effect it returns has the same outcome on each run)`
const runBy = (value: string, by: string): string => `the Effect value${value}, which ${by} runs and the program does not build, has the same outcome on each run`
const answeredBy = (by: string): string => `an Effect value the program does not build, answered by the function \`${by}\` calls and run by it, has the same outcome on each run`

/** Declaration → the source text and the statement of each of its entries, in order. */
const RELIES: Readonly<Record<string, readonly (readonly [at: string, statement: string])[]>> = {
  viaFn: [["f()", fn("f")], ["f()", fn("f")]],
  viaField: [["now()", fn("now")]],
  viaPattern: [["now()", fn("now")]],
  viaElement: [["g()", fn("g")]],
  viaLambda: [["f()", fn("f")]],
  viaOptional: [["f?.()", fn("f")]],
  viaAnswer: [["f()", fn("f")], ["g()", fn("g")]],
  viaChoice: [["g()", fn("g")]],
  viaOtherChoice: [["g()", fn("g")]],
  viaFallback: [["g()", fn("g")]],
  viaSecond: [["g()", fn("g")]],
  viaShadowed: [["g()", fn("g")]],
  keeps: [["h()", fn("h")]],
  bindsGiven: [["Effect.flatMap(Effect.succeed(1), k)", calledBy("k", "Effect.flatMap")]],
  bindsNamed: [["Effect.flatMap(Effect.succeed(1), a.k)", calledBy("k", "Effect.flatMap")]],
  reducesGiven: [["yield* es.reduce((a, b) => b, e)", runBy("", "this `yield*`")]],
  viaAssigned: [["g()", fn("g")]],
  viaPicked: [["g()", fn("g")]],
  viaPassed: [["g()", fn("g")]],
  viaLocal: [["g()", fn("g")]],
  countdown: [["f()", fn("f")]],
  viaReassigned: [["f()", fn("f")], ["f()", fn("f")]],
  viaReassignedDeclaration: [["f()", fn("f")]],
  viaReassignedLoop: [["g()", fn("g")]],
  viaOrAssigned: [["f()", fn("f")]],
  viaReplaced: [["g()", fn("g")]],
  viaCast: [["g()", fn("g")]],
  viaEitherMaker: [["g()", fn("g")]],
  viaPickedLate: [["g()", fn("g")]],
  viaSameLocal: [["g()", fn("g")]],
  viaReassignedSort: [["[...xs].sort(by)", calledBy("by", "Array#sort")]],
  viaSort: [["[...xs].sort(by)", calledBy("by", "Array#sort")]],
  viaOptionalSort: [["[...xs].sort(by)", calledBy("by", "Array#sort")]],
  viaReplace: [['s.replace("a", f)', calledBy("f", "String#replace")]],
  portTwice: [["c.read()", port("read")], ["c.read()", port("read")]],
  portEffect: [["c.now()", port("now")]],
  portValue: [["now()", fn("now")]],
  portField: [["yield* c.tick", runBy(" `tick`", "this `yield*`")]],
  portAnswer: [["c.getter()", port("getter")], ["g()", fn("g")]],
  runsGiven: [["yield* e", runBy(" `e`", "this `yield*`")]],
  mapsGiven: [["Effect.map(e, f)", runBy(" `e`", "`Effect.map`")], ["Effect.map(e, f)", calledBy("f", "Effect.map")]],
  mapsReassigned: [["Effect.map(e, (n) => n)", runBy(" `e`", "`Effect.map`")]],
  allGiven: [["Effect.all([Effect.succeed(1), e])", runBy(" `e`", "`Effect.all`")]],
  callbackGiven: [["Effect.flatMap(Effect.succeed(1), () => e)", answeredBy("Effect.flatMap")]],
  eitherCallbackGiven: [["Effect.flatMap(Effect.succeed(1), k)", answeredBy("Effect.flatMap")]],
  callbackGivenLate: [["Effect.flatMap(Effect.succeed(1), () => { if (c) { return Effect.succeed(1) } return e })", answeredBy("Effect.flatMap")]],
  runsSame: [["yield* same(e)", runBy("", "this `yield*`")]],
  runsLocal: [["yield* h()", runBy("", "this `yield*`")]],
}
/** Every other value of the fixture: it calls no given function itself. */
const RELIES_NOT = [
  "caller", "callsReassigned", "knownLate", "pick", "pickLate", "makeG", "pass", "stores", "storesTwo", "one", "constant", "nested", "PICKED", "knownLambda", "knownDeclaration", "knownAnswer", "knownLocalAnswer", "knownAssigned",
  "knownOptional", "knownNull", "knownCast", "knownCycle", "knownOuter", "listsGiven", "failsGiven", "knownMap", "knownConstant", "knownCallback", "knownArgument", "same", "holdsGiven", "returnsGiven", "knownEffect", "knownRun",
]

describe("functions a declaration is given (T-P6-91)", () => {
  let program!: Extraction["program"]
  let outcomes!: Extraction["outcomes"]
  beforeEach(async () => {
    ;({ program, outcomes } = await extractCached(`${DIR}/tsconfig.json`, ROOT))
  })
  const entries = (): readonly Assumption[] => program.modules.flatMap((m) => (m.path === FILE ? m.assumptions : [])).filter((a) => a.id.startsWith("a:function-input."))

  it("every value of the fixture is extracted and listed in this file", () => {
    const values = outcomes.filter((o) => o.decl.startsWith(`v:${FILE}#`) && o.status !== "typeOnly")
    expect(values.filter((o) => o.status !== "extracted")).toEqual([])
    expect(values.map((o) => o.decl.split("#")[1]).sort()).toEqual([...Object.keys(RELIES), ...RELIES_NOT].sort())
  })

  it.each(Object.entries(RELIES))("%s: one located entry per call", (name, expected) => {
    const own = entries().filter((a) => a.id.startsWith(`a:function-input.${name}.`))
    expect(own.map((a) => [a.id, a.k, source.slice(a.span.start, a.span.end)])).toEqual(expected.map(([at], i) => [`a:function-input.${name}.${i + 1}`, "external", at]))
    own.forEach((a, i) => {
      expect(a.note).toContain(expected[i]![1])
      expect(a.note).toMatch(/^function input \(EL-COMP-013 §3, ASSUMED\): .*; one that reads a clock, randomness or state it keeps, or that tells apart values the model holds as one \(the order of the keys, [^;]*, the text of a function, [^;]*, as two bigints\), breaks every claim about this call(; its type shows [^;]*)?(; it is also assumed that [^;]* ends with [^;]*; never with [^;]*)?$/)
      // T-P6-303: `s.replace("a", f)` gives `f` the match, its position and the text.
      expect(a.note.includes("; its type shows 1 parameter and the call may give more: it is assumed to read none of the arguments past them")).toBe(name === "viaReplace")
    })
  })

  it("an entry says how a computation ends that the program does not build (T-P6-804), and no other entry does", () => {
    const ending = entries().filter((a) => a.note.includes(FUNCTION_INPUT_CLAUSES.ends))
    expect(ending.map((a) => a.id.slice("a:function-input.".length)).sort()).toEqual([
      "allGiven.1", "bindsGiven.1", "bindsNamed.1", "callbackGiven.1", "callbackGivenLate.1", "eitherCallbackGiven.1", "mapsGiven.1", "mapsReassigned.1", "portEffect.1", "portField.1", "portValue.1", "reducesGiven.1", "runsGiven.1", "runsLocal.1", "runsSame.1",
    ])
    const subject = (id: string): string | undefined => /assumed that (.*) ends with/.exec(ending.find((a) => a.id === `a:function-input.${id}`)!.note)?.[1]
    expect([subject("portEffect.1"), subject("portValue.1"), subject("runsGiven.1")]).toEqual(["a port operation", "an Effect that the program does not build", "an Effect that the program does not build"])
  })

  it("two calls of one function are two entries at two places", () => {
    const [first, second] = entries().filter((a) => a.id.startsWith("a:function-input.viaFn."))
    expect(second!.span.start).toBeGreaterThan(first!.span.end)
  })

  it("nothing else has an entry: a known function, a caller that passes one on, an operand that is only held", () => {
    const names = new Set(entries().map((a) => a.id.replace(/^a:function-input\.(.+)\.\d+$/, "$1")))
    expect([...names].sort()).toEqual(Object.keys(RELIES).sort())
  })
  it("an operand whose type is a reference is read through it, and one that does not resolve is taken for a function", () => {
    // The mapper writes a function type out, so the references are put in: the comparator of `viaSort` typed by each.
    const sorted = (decls: readonly TsirTypeDecl[], ref: string): readonly string[] => {
      const type = { k: "ref", decl: ref } as TsirType
      const retyped = (value: unknown): unknown =>
        Array.isArray(value) ? value.map(retyped)
        : value === null || typeof value !== "object" ? value
        : Object.fromEntries(Object.entries(value).map(([key, v]) => [key, key === "type" && (value as { ref?: string }).ref === "l:by" ? type : retyped(v)]))
      const modules = program.modules.map((m) => ({ ...m, types: [...m.types, ...decls], functions: m.functions.filter((f) => f.name === "viaSort").map(retyped), constants: [] }))
      return [...functionInputAssumptions({ ...program, modules } as TsirProgram, EFFECT_APPLICATIONS).values()].flat().map((a) => a.id)
    }
    const alias = (id: string, target: TsirType): TsirTypeDecl => ({ k: "alias", id, name: "A", target }) as TsirTypeDecl
    const entry = ["a:function-input.viaSort.1"]
    expect(sorted([alias("t:x.ts#A", { k: "fn", params: [], result: { k: "num" } } as unknown as TsirType)], "t:x.ts#A")).toEqual(entry)
    expect(sorted([alias("t:x.ts#A", { k: "num" })], "t:x.ts#A")).toEqual([])
    expect(sorted([], "t:x.ts#Box")).toEqual(entry)
    expect(sorted([{ k: "record", id: "t:x.ts#R", name: "R", fields: [], exact: false } as TsirTypeDecl], "t:x.ts#R")).toEqual([])
  })
})

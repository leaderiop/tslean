import { resolve } from "node:path"
import { describe, expect, it } from "vitest"
import type { Diagnostic, TsirModule, TsirType } from "@ts-lean/tsir"
import { extractTypeValid } from "../src/extract.ts"
import { memoInTests } from "./support/extract-cache.ts"

/* T-P6-47: a class type used from ANOTHER module of the program maps to what the class's own module decides for it (the
 * class lowering's verdict, `recordClassShape` then its record): a reference to the record `t:<file>#<Class>` that module
 * declares, or TSL-E107 naming the code that module refuses the class with. Before, the type collection was per module, so
 * in any other module the instance type fell through to the structural mapper: a synthesized `Record…` whose methods were
 * function fields (they are on the prototype), and a class the lowering refuses was mapped all the same. The class is
 * keyed by its declaration, never by its name. */

const REPO = resolve(import.meta.dirname, "../../..")
const DIR = "packages/front/test/fixtures/imported-class-types"
const CLASSES = `${DIR}/classes.ts`
const USE = `${DIR}/use.ts`
const BOX = `${DIR}/box.ts`
const BOX_USE = `${DIR}/box-use.ts`
const COLLIDE = `${DIR}/collide.ts`
const NESTED = `${DIR}/nested.ts`
const NESTED_USE = `${DIR}/nested-use.ts`
const SVC = `${DIR}/services/svc.ts`
const SVC_USE = `${DIR}/services/svc-use.ts`
const POINT_REF: TsirType = { k: "ref", decl: `t:${CLASSES}#Point` }
const BOX_REF: TsirType = { k: "ref", decl: `t:${BOX}#Box` }

const extraction = memoInTests(() => extractTypeValid(`${REPO}/${DIR}/tsconfig.json`, { repoRoot: REPO }))
// The service fixture is a program of its own: one of its ports is unreadable (T-CHK-38), which no other case should meet.
const services = memoInTests(() => extractTypeValid(`${REPO}/${DIR}/services/tsconfig.json`, { repoRoot: REPO }))

async function fixture() {
  const { program, outcomes } = await extraction()
  const all = (program as unknown as { readonly diagnostics: readonly Diagnostic[] }).diagnostics
  const module = (path: string) => program.modules.find((m) => m.path === path) as TsirModule
  const outcome = (path: string, name: string) => outcomes.find((o) => o.decl === `v:${path}#${name}` || o.decl === `t:${path}#${name}`)
  const fn = (path: string, name: string) => module(path).functions.find((f) => f.name === name)
  /** The messages of the diagnostics located on line `line` of `path`, one per line. */
  const messages = (path: string, line: number): string => all.filter((d) => d.span?.file === path && d.span.line === line).map((d) => d.message).join("\n")
  return { all, module, outcome, fn, messages }
}

describe("an admitted class of another module maps to its own module's record (T-P6-47)", () => {
  it("a parameter, a field and a return type are references to the record t:<classes.ts>#Point", { timeout: 120000 }, async () => {
    const { module, outcome, fn } = await fixture()
    expect(outcome(CLASSES, "Point")?.status).toBe("extracted")
    for (const name of ["xq", "startOf"]) expect(outcome(USE, name)?.status, name).toBe("extracted")
    expect(outcome(USE, "Segment")?.status).toBe("typeOnly")
    expect(fn(USE, "xq")?.params.map((p) => p.type)).toEqual([POINT_REF])
    expect(fn(USE, "startOf")?.result).toEqual(POINT_REF)
    expect(module(USE).types.find((t) => t.id === `t:${USE}#Segment`)).toMatchObject({
      k: "record",
      fields: [{ name: "from", type: POINT_REF }, { name: "to", type: POINT_REF }],
    })
  })

  it("the importing module synthesizes no structural record of the instance type (its method as a function field)", { timeout: 120000 }, async () => {
    const { module } = await fixture()
    // use.ts declares Segment alone: no `Record…` stand-in for Point (x, y and the method `sum`) or for the refused Counter.
    expect(module(USE).types.map((t) => t.id)).toEqual([`t:${USE}#Segment`])
    expect(module(USE).types.filter((t) => t.k === "record" && t.fields.some((f) => f.name === "sum"))).toEqual([])
  })

  it("the class is keyed by its declaration: an imported `Point as P` beside the module's own `Point` names each", { timeout: 120000 }, async () => {
    const { fn, outcome } = await fixture()
    expect(outcome(COLLIDE, "viaAlias")?.status).toBe("extracted")
    expect(fn(COLLIDE, "viaAlias")?.params.map((p) => p.type)).toEqual([POINT_REF])
    expect(fn(COLLIDE, "own")?.params.map((p) => p.type)).toEqual([{ k: "ref", decl: `t:${COLLIDE}#Point` }])
  })

  it("the members outside the record stay outside it: a getter read through the class type is refused as in its own module", { timeout: 120000 }, async () => {
    const { outcome, messages } = await fixture()
    expect(outcome(BOX, "lenOfOwn")).toMatchObject({ status: "refused", codes: ["TSL-E310"] })
    expect(outcome(BOX_USE, "lenOfImp")).toMatchObject({ status: "refused", codes: ["TSL-E310"] })
    expect(messages(BOX_USE, 2)).toContain("the get accessor Box.len read through a value of the class type")
  })

  it("`new` of the imported class is the call of its constructor function, typed by its record", { timeout: 120000 }, async () => {
    const { outcome, fn } = await fixture()
    expect(outcome(BOX_USE, "newImp")?.status).toBe("extracted")
    expect(JSON.stringify(fn(BOX_USE, "newImp")?.body)).toContain(`"k":"call","callee":"v:${BOX}#Box.constructor"`)
    expect(JSON.stringify(fn(BOX_USE, "newImp")?.body)).toContain(`"type":${JSON.stringify(BOX_REF)}`)
    expect(fn(BOX_USE, "flowImp")?.params.map((p) => p.type)).toEqual([BOX_REF])
  })

  it("the class value (`typeof Point`) is not an instance and never maps to the record", { timeout: 120000 }, async () => {
    const { outcome, messages } = await fixture()
    expect(outcome(USE, "classOf")).toMatchObject({ status: "refused", codes: ["TSL-E107"] })
    expect(messages(USE, 65)).toBe("Class types are outside the verified subset: an object type with a construct signature: constructor signatures are outside v0")
  })
})

describe("a refused class of another module is refused TSL-E107 naming its module's verdict (T-P6-47)", () => {
  const counter = `class Counter of another module (t:${CLASSES}#Counter): TSL-E121 member is a mutable field (count)`

  it("a parameter, a field and a return type of a class refused for a mutable field", { timeout: 120000 }, async () => {
    const { outcome, messages } = await fixture()
    expect(outcome(CLASSES, "Counter")).toMatchObject({ status: "refused", codes: ["TSL-E121"] })
    for (const name of ["countOf", "Holder", "counterOf"]) expect(outcome(USE, name), name).toMatchObject({ status: "refused", codes: ["TSL-E107"] })
    expect(messages(USE, 30)).toContain(counter)
    expect(messages(USE, 35)).toContain(`interface Holder is refused, field counter: Class types are outside the verified subset: ${counter}`)
  })

  it("a class refused for its heritage (a library base)", { timeout: 120000 }, async () => {
    const { outcome, messages } = await fixture()
    expect(outcome(USE, "sizeOf")).toMatchObject({ status: "refused", codes: ["TSL-E107"] })
    expect(messages(USE, 45)).toContain(`class Tagged of another module (t:${CLASSES}#Tagged): TSL-E121 has heritage`)
  })

  it("a class its module admits by shape but whose record it refuses names that module's code", { timeout: 120000 }, async () => {
    const { outcome, messages } = await fixture()
    expect(outcome(CLASSES, "Keyed")).toMatchObject({ status: "refused", codes: ["TSL-E102"] })
    expect(outcome(USE, "keyOf")).toMatchObject({ status: "refused", codes: ["TSL-E107"] })
    expect(messages(USE, 50)).toBe(`Class types are outside the verified subset: class Keyed of another module (t:${CLASSES}#Keyed): its module refuses its record (TSL-E102)`)
  })

  it("an error class and a class merged with an interface", { timeout: 120000 }, async () => {
    const { outcome, messages } = await fixture()
    expect(outcome(USE, "messageOf")).toMatchObject({ status: "refused", codes: ["TSL-E107"] })
    expect(messages(USE, 55)).toContain(`class Oops of another module (t:${CLASSES}#Oops): it extends Error`)
    expect(outcome(USE, "aOf")).toMatchObject({ status: "refused", codes: ["TSL-E107"] })
    expect(messages(USE, 60)).toContain(`class Merged of another module (t:${CLASSES}#Merged): its module declares no record for it`)
  })

  it("records of two modules that name each other (an import cycle): the use met second is refused naming the cycle", { timeout: 120000 }, async () => {
    const { outcome, messages } = await fixture()
    const a = `${DIR}/cycle-a.ts`
    const b = `${DIR}/cycle-b.ts`
    // cycle-a.ts is lowered first: B is admitted in its own module, so A is the record holding a reference to it.
    expect(outcome(b, "B")?.status).toBe("extracted")
    expect(outcome(a, "A")?.status).toBe("extracted")
    // HoldsA would make cycle-b.ts import cycle-a.ts, which imports cycle-b.ts: refused, the cause named as the cycle, not as
    // a refusal of A by its own module (which emits A).
    expect(outcome(b, "HoldsA")).toMatchObject({ status: "refused", codes: ["TSL-E107"] })
    expect(messages(b, 13)).toBe(
      `interface HoldsA is refused, field a: Class types are outside the verified subset: class A of another module (t:${a}#A): its record is refused (TSL-E107) where its module's records and this module's name each other, an import cycle`,
    )
  })

  it("a module first collected inside a collection on a cycle keeps its own verdict, without the cycle's wording", { timeout: 120000 }, async () => {
    const { outcome, messages } = await fixture()
    const sym = `class Sym of another module (t:${DIR}/cycle-c.ts#Sym): its module refuses its record (TSL-E102)`
    expect(outcome(`${DIR}/cycle-c.ts`, "Sym")).toMatchObject({ status: "refused", codes: ["TSL-E102"] })
    expect(outcome(`${DIR}/cycle-b.ts`, "HoldsSym")).toMatchObject({ status: "refused", codes: ["TSL-E107"] })
    expect(outcome(USE, "symOf")).toMatchObject({ status: "refused", codes: ["TSL-E107"] })
    expect(messages(USE, 70)).toBe(`Class types are outside the verified subset: ${sym}`)
  })

  it("an anonymous class of another module has no record to name: refused, never mapped structurally", { timeout: 120000 }, async () => {
    const { outcome, messages } = await fixture()
    expect(outcome(USE, "vOf")).toMatchObject({ status: "refused", codes: ["TSL-E107"] })
    expect(messages(USE, 75)).toBe("Class types are outside the verified subset: an anonymous class of another module: a class record is keyed by the class's name, and this class has none")
  })
})

describe("a class of another module is keyed by its declaration, not by its name (T-P6-47 review)", () => {
  const nested = "Class types are outside the verified subset: class Point of another module is declared inside a function or a namespace there: a class record is a top-level class of its module, which this class is not"
  const TOP_REF: TsirType = { k: "ref", decl: `t:${NESTED}#Point` }

  it("the top-level class of the module is its record", { timeout: 120000 }, async () => {
    const { outcome, fn } = await fixture()
    expect(outcome(NESTED, "Point")?.status).toBe("extracted")
    expect(outcome(NESTED_USE, "passTop")?.status).toBe("extracted")
    expect(fn(NESTED_USE, "passTop")?.params.map((p) => p.type)).toEqual([TOP_REF])
    expect(fn(NESTED_USE, "passTop")?.result).toEqual(TOP_REF)
  })

  it("a class of a namespace sharing the top-level class's name is refused at a parameter, a return and a field, never its record", { timeout: 120000 }, async () => {
    const { outcome, messages, module } = await fixture()
    expect(outcome(NESTED_USE, "passNs")).toMatchObject({ status: "refused", codes: ["TSL-E107"] })
    expect(messages(NESTED_USE, 12)).toBe(nested)
    expect(outcome(NESTED_USE, "HolderNs")).toMatchObject({ status: "refused", codes: ["TSL-E107"] })
    expect(messages(NESTED_USE, 17)).toBe(`interface HolderNs is refused, field p: ${nested}`)
    expect(module(NESTED_USE).types).toEqual([])
  })

  it("a class local to a function sharing the top-level class's name is refused at a parameter, a return and a field, never its record", { timeout: 120000 }, async () => {
    const { outcome, messages, fn } = await fixture()
    expect(outcome(NESTED_USE, "passLocal")).toMatchObject({ status: "refused", codes: ["TSL-E107"] })
    expect(messages(NESTED_USE, 22)).toBe(nested)
    expect(outcome(NESTED_USE, "HolderLocal")).toMatchObject({ status: "refused", codes: ["TSL-E107"] })
    expect(messages(NESTED_USE, 27)).toBe(`interface HolderLocal is refused, field p: ${nested}`)
    expect(fn(NESTED_USE, "passLocal")).toBeUndefined()
  })
})

describe("an Effect service class of another module stays the adapter's, never a record class of its module (T-P6-47 review)", () => {
  async function svc() {
    const { program, outcomes } = await services()
    const all = (program as unknown as { readonly diagnostics: readonly Diagnostic[] }).diagnostics
    const outcome = (path: string, name: string) => outcomes.find((o) => o.decl === `v:${path}#${name}` || o.decl === `t:${path}#${name}`)
    const messages = (path: string, line: number): string => all.filter((d) => d.span?.file === path && d.span.line === line).map((d) => d.message).join("\n")
    return { outcome, messages }
  }

  it("a readable class-form port named by type is the adapter's TSL-E403 (a port, not a value type)", { timeout: 120000 }, async () => {
    const { outcome, messages } = await svc()
    expect(outcome(SVC_USE, "useClock")).toMatchObject({ status: "refused", codes: ["TSL-E403"] })
    expect(messages(SVC_USE, 5)).toContain("the service class Clock is a port, not a value type")
  })

  it("a port the checker cannot read is refused for its own cause (TSL-E218), never TSL-E107 as a class of its module", { timeout: 120000 }, async () => {
    const { outcome, messages } = await svc()
    expect(outcome(SVC, "Bad")).toMatchObject({ status: "refused", codes: ["TSL-E218"] })
    expect(outcome(SVC_USE, "useBad")).toMatchObject({ status: "refused", codes: ["TSL-E218"] })
    expect(messages(SVC_USE, 9)).toContain("useBad: it depends on `Bad`, which spells `1e999`")
    expect(messages(SVC_USE, 9)).not.toContain("of another module")
  })
})

import { mkdirSync, symlinkSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { beforeAll, describe, expect, it } from "vitest"
import { translate } from "@ts-lean/translate"
import type { KeyOrder } from "../src/key-order.ts"
import { keyOrders } from "../src/key-order.ts"
import { validateReport } from "../src/commands/verify.ts"
import { processToolchain, resolveLake } from "../src/lean/index.ts"
import { jsonFrom } from "../../../tests/support/command-file.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"
import { recordings } from "../../translate/test/support/recorded-tsir.ts"
import { removeScratch, tempDir, tsProject, verifyInProcess } from "./support/verify-run.ts"

await sharedLean("TsLean", "TsLeanJudge")

/** T-P6-793, EL-COMP-013 §3: `Object.fromEntries` of a `Map` is an opaque constant. Who assumes that it gives the entries as they were inserted proves a
 * theorem that is false in Node, so the report says in which order JavaScript has the keys, wherever the program lists them. */

removeScratch()
const recorded = recordings(import.meta.url)

const TS = `type Numbers = Readonly<Record<string, number>>
type Source = ReadonlyMap<string, number>
export const keys = (m: Source): readonly string[] => Object.keys(Object.fromEntries(m))
export const values = (m: Source): readonly number[] => Object.values(Object.fromEntries(m))
export const entries = (m: Source): readonly (readonly [string, number])[] => Object.entries(Object.fromEntries(m))
export const list = (r: Numbers): readonly string[] => Object.keys(r)
export const make = (m: Source): Numbers => Object.fromEntries(m)
export const byLocal = (m: Source): readonly string[] => { const r = Object.fromEntries(m); return Object.keys(r) }
export const assigned = (m: Source): readonly string[] => { let r: Numbers = {}; if (m.size > 0) r = Object.fromEntries(m); return Object.keys(r) }
export const byParameter = (m: Source): readonly string[] => list(Object.fromEntries(m))
export const byResult = (m: Source): readonly string[] => Object.keys(make(m))
interface Box { readonly r: Numbers }
const boxed = (m: Source): Box => ({ r: Object.fromEntries(m) })
export const byField = (m: Source): readonly string[] => Object.keys(boxed(m).r)
export const looped = (m: Source): number => { let n = 0; for (const r of [Object.fromEntries(m)]) n += Object.keys(r).length; return n }
export const chosen = (m: Source): readonly string[] => { const mine: Numbers = { b: 1 }; return Object.keys(m.size > 1 ? Object.fromEntries(m) : mine) }
const count = (r: Numbers): number => Object.keys(r).length
export const byCallback = (m: Source): readonly number[] => [Object.fromEntries(m)].map((r) => Object.keys(r).length)
export const byName = (m: Source): readonly number[] => [Object.fromEntries(m)].map(count)
const apply = (f: (r: Numbers) => number, r: Numbers): number => f(r)
export const handedOn = (m: Source): number => apply((r) => Object.keys(r).length, Object.fromEntries(m))
export const handedOnByName = (m: Source): number => apply(count, Object.fromEntries(m))
export const asUnknown = (m: Source): number => { const u: unknown = Object.fromEntries(m); return typeof u === "object" && u !== null ? Object.keys(u).length : 0 }
export const pushed = (m: Source): number => { const r: Numbers = Object.fromEntries(m); const out: Numbers[] = []; out.push(r); let n = 0; for (const x of out) n += Object.keys(x).length; return n }
export const destructured = (m: Source): readonly string[] => { const { r } = boxed(m); return Object.keys(r) }
const give = (f: () => Numbers): readonly string[] => Object.keys(f())
export const byThunk = (m: Source): readonly string[] => give(() => Object.fromEntries(m))
/** The theorem gives the function k, one of the program that nothing else calls. */
export const toGiven = (m: Source, k: (r: Numbers) => number): number => k(Object.fromEntries(m))
export const sizeOf = (r: Numbers): number => Object.values(r).length

export const own = (n: number): readonly string[] => Object.keys(Object.fromEntries([["b", n], ["10", n]] as [string, number][]))
export const readByKey = (m: Source): number => Object.fromEntries(m)["a"] ?? 0
export const askedOne = (m: Source): boolean => { const u: unknown = Object.fromEntries(m); return typeof u === "object" && u !== null && Object.hasOwn(u, "a") }
export const beside = (m: Source): number => { const mine: Record<string, number> = { b: 1, a: 2 }; return Object.keys(mine).length + (Object.fromEntries(m)["a"] ?? 0) }
`
/** The functions in which the keys of the assumed object are listed, and by whom where it is another one. */
const LISTING: Readonly<Record<string, string>> = {
  byLocal: "byLocal", assigned: "assigned", byParameter: "list", byResult: "byResult", byField: "byField", looped: "looped", chosen: "chosen",
  byCallback: "byCallback", byName: "count", handedOn: "handedOn", handedOnByName: "count", asUnknown: "asUnknown",
  pushed: "pushed", destructured: "destructured", byThunk: "give",
}
const NOT_LISTING = ["readByKey", "askedOne", "beside", "make"]

const constant = "ext_es_ObjectConstructor_fromEntries_c6d450fe"
const LEAN = `import TsLeanProject
open TsLean TsLeanProject
namespace P
abbrev assumed := External.${constant} (ε := TslValue)
abbrev M := JsMap JsNum
def text (s : String) : JsString := .ofUtf16 s
def source : M := ⟨[(.str (text "b"), .int 1), (.str (text "10"), .int 2)]⟩
/-- The hypothesis that comes to mind, and that Node refutes. -/
def AsInserted : Prop := ∀ m : M, assumed m = pure m
def AsInsertedToo : Prop := ∀ m : M, assumed m = pure m
theorem given (h : AsInserted) : External.${constant} (ε := TslValue) source = pure source := h source
theorem keys (h : AsInserted) : A.keys source = pure [text "b", text "10"] := by unfold A.keys; rw [given h]; rfl
theorem values (h : AsInserted) : A.values source = pure [.int 1, .int 2] := by unfold A.values; rw [given h]; rfl
theorem entries (h : AsInserted) : A.entries source = pure [(text "b", .int 1), (text "10", .int 2)] := by unfold A.entries; rw [given h]; rfl
theorem composed (h : AsInserted) : (A.make source >>= A.list) = pure [text "b", text "10"] := by unfold A.make; rw [given h]; rfl
theorem stated (h : AsInserted) : (assumed source >>= A.list) = pure [text "b", text "10"] := by rw [h]; rfl
theorem toGiven (_h : AsInserted) : A.toGiven source A.sizeOf = A.toGiven source A.sizeOf := rfl
theorem mentioned : A.keys source = A.keys source := rfl
theorem own (n : JsNum) : A.own (ε := TslValue) n = A.own n := rfl
${Object.keys(LISTING).map((name) => `theorem ${name} (_h : AsInserted) : A.${name} source = A.${name} source := rfl`).join("\n")}
${NOT_LISTING.map((name) => `theorem ${name} (_h : AsInsertedToo) : A.${name} source = A.${name} source := rfl`).join("\n")}
end P
`

interface Theorem { readonly name: string; readonly status: string; readonly externals: readonly string[]; readonly keyOrder?: { readonly externals: readonly string[]; readonly by: readonly string[] } }
interface Document { readonly theorems: readonly Theorem[]; readonly assumptions: readonly { readonly id: string; readonly statement: string }[] }
let project = ""
let report: Document
let printed: readonly string[] = []

beforeAll(async () => {
  project = tsProject({ "a.ts": TS })
  const dir = tempDir("tsl-order-of-keys-")
  const proofs = join(dir, "proofs")
  mkdirSync(proofs)
  writeFileSync(join(proofs, "P.lean"), LEAN)
  const out = join(dir, "report.json")
  const run = await verifyInProcess(["--project", join(project, "tsconfig.json"), "--workspace", join(dir, "workspace"), "--report", out, "--proofs", "P", "--proof-dir", proofs], processToolchain(resolveLake()))
  printed = run.stdout.split("\n")
  report = jsonFrom<Document>(run, out)
}, 900_000)

const ORDER = 'the array indexes first and rising ("0" to "4294967294", without a leading zero), then the others as they were inserted'
const sentence = (by: string): string => `; the keys of an object that ${constant} gives must be in the order of JavaScript, since ${by} can list them: ${ORDER}`
const theorem = (name: string): Theorem => report.theorems.find((t) => t.name === `P.${name}`)!
const lineOf = (name: string): string | undefined => printed.find((line) => line.startsWith(`verify: theorem P.${name} `))

describe("the order of the keys of an assumed object (T-P6-793)", () => {
  it("the report is valid, and every theorem is proved", () => {
    expect(printed.filter((line) => line.includes("P.lean:") || line.includes(": fail"))).toEqual([])
    expect(validateReport(report)).toEqual([])
    expect(report.theorems.filter((t) => t.status !== "PROVEN")).toEqual([])
    expect(report.theorems).toHaveLength(9 + Object.keys(LISTING).length + NOT_LISTING.length)
  })

  it.each([
    ["keys", ["10", "b"]],
    ["values", [2, 1]],
    ["entries", [["10", 2], ["b", 1]]],
  ])("%s: the theorem is false in Node, and its line says which order is right", async (name, inNode) => {
    const program = (await import(join(project, "a.ts"))) as Readonly<Record<string, (m: ReadonlyMap<string, number>) => unknown>>
    expect(program[name]!(new Map([["b", 1], ["10", 2]]))).toEqual(inNode)
    expect(lineOf(name)).toBe(`verify: theorem P.${name} assumes something of ${constant}, which the model does not define${sentence(name)}`)
    expect(theorem(name).keyOrder).toEqual({ externals: theorem(name).externals, by: [`v:a.ts#${name}`] })
  })

  it.each(Object.entries(LISTING))("%s: the object is followed to %s, which lists its keys", (name, by) => {
    expect(lineOf(name)).toContain(sentence(by))
  })

  it.each(["composed", "stated"])("%s: the theorem itself hands the object on", (name) => {
    expect(lineOf(name)).toContain(sentence("list"))
  })

  it("toGiven: the theorem gives the function that lists", () => {
    expect(lineOf("toGiven")).toContain(sentence("sizeOf"))
  })

  it("a theorem that assumes nothing yet says it too", () => {
    expect(lineOf("mentioned")).toBe(`verify: theorem P.mentioned mentions ${constant}, which the model does not define; no assumption about it was found in the statement${sentence("keys")}`)
  })

  it.each(NOT_LISTING)("%s: nothing lists the keys of the assumed object", (name) => {
    expect(lineOf(name)).toBe(`verify: theorem P.${name} assumes something of ${constant}, which the model does not define`)
    expect(theorem(name)).not.toHaveProperty("keyOrder")
  })

  it("an object of the program itself needs no assumption", () => {
    expect(theorem("own").externals).toEqual([])
    expect(lineOf("own")).toBeUndefined()
  })

  it("the entry of the hypothesis has the sentence where one of its theorems lists the keys", () => {
    const entry = (name: string): string => report.assumptions.find((a) => a.id === `h:P.${name}`)!.statement
    expect(entry("AsInserted")).toContain(`; the keys of an object that ${constant} gives must be in the order of JavaScript, since asUnknown, assigned, `)
    expect(entry("AsInserted")).toMatch(/then the others as they were inserted$/)
    expect(entry("AsInsertedToo")).not.toContain("the order of JavaScript")
  })
})

/** One way of the object in each file: in one program together, one way would hide that another is not followed. */
const HEAD = `type Numbers = Readonly<Record<string, number>>
type Source = ReadonlyMap<string, number>
`
const STORE = `import { Context, Effect } from "effect"\n${HEAD}`
const ALONE: Readonly<Record<string, string>> = {
  callback: "export const f = (m: Source): readonly number[] => [Object.fromEntries(m)].map((r) => Object.keys(r).length)",
  name: "const g = (r: Numbers): number => Object.keys(r).length\nexport const f = (m: Source): readonly number[] => [Object.fromEntries(m)].map(g)",
  parameter: "const g = (r: Numbers): number => Object.keys(r).length\nexport const f = (m: Source): number => g(Object.fromEntries(m))",
  given: "const h = (k: (r: Numbers) => number, r: Numbers): number => k(r)\nexport const f = (m: Source): number => h((r) => Object.keys(r).length, Object.fromEntries(m))",
  thunk: "const h = (k: () => Numbers): number => Object.keys(k()).length\nexport const f = (m: Source): number => h(() => Object.fromEntries(m))",
  // `g` gets an object of the program only: what the other call gives does not reach it.
  other: "const g = (r: Numbers): number => Object.keys(r).length\nconst own: readonly Numbers[] = [{ b: 1 }]\nconst size = (r: Numbers): number => r[\"a\"] ?? 0\nexport const f = (m: Source): number => own.map(g).length + [Object.fromEntries(m)].map(size).length",
  // No line of the program gives the one to the other.
  toFunction: "export const f = (m: Source, k: (r: Numbers) => number): number => k(Object.fromEntries(m))\nexport const count = (r: Numbers): number => Object.keys(r).length",
  toFunctionInList: "export const f = (m: Source, k: (r: Numbers) => number): readonly number[] => [Object.fromEntries(m)].map(k)\nexport const count = (r: Numbers): number => Object.keys(r).length",
  throughHelper: "const h = (k: (r: Numbers) => number, m: Source): number => k(Object.fromEntries(m))\nexport const f = (m: Source, k: (r: Numbers) => number): number => h(k, m)\nexport const count = (r: Numbers): number => Object.keys(r).length",
  callsBack: "export const make = (m: Source): Numbers => Object.fromEntries(m)\nexport const f = (k: (g: (r: Numbers) => number) => number): number => k((r) => Object.keys(r).length)",
  service: `interface Store { readonly load: (m: Source) => Effect.Effect<Numbers> }
const Tag = Context.Service<Store>("app/Store")
export const make = (m: Source): Effect.Effect<Numbers> => Effect.succeed(Object.fromEntries(m))
export const f = (m: Source): Effect.Effect<number, never, Store> => Effect.gen(function* () { const s = yield* Tag; const r = yield* s.load(m); return Object.keys(r).length })`,
  serviceField: `interface Store { readonly all: Numbers }
const Tag = Context.Service<Store>("app/Store")
export const make = (m: Source): Numbers => Object.fromEntries(m)
export const f = (): Effect.Effect<number, never, Store> => Effect.gen(function* () { const s = yield* Tag; return Object.keys(s.all).length })`,
  serviceTakes: `interface Store { readonly size: (r: Numbers) => Effect.Effect<number> }
const Tag = Context.Service<Store>("app/Store")
const make = (m: Source): Numbers => Object.fromEntries(m)
export const f = (m: Source): Effect.Effect<number, never, Store> => { const r = make(m); return Effect.gen(function* () { const s = yield* Tag; return yield* s.size(r) }) }
export const count = (r: Numbers): Effect.Effect<number> => Effect.succeed(Object.keys(r).length)`,
  apart: "export const list = (r: Numbers): readonly string[] => Object.keys(r)\nexport const f = (m: Source): Numbers => Object.fromEntries(m)",
}

describe("each way alone", () => {
  let orderOf: (way: string, about: readonly string[], stated?: "stated") => KeyOrder | undefined
  beforeAll(async () => {
    const root = tsProject(Object.fromEntries(Object.entries(ALONE).map(([way, text]) => [`${way}.ts`, `${text.startsWith("interface Store") ? STORE : HEAD}${text}\n`])))
    mkdirSync(join(root, "node_modules"))
    symlinkSync(join(import.meta.dirname, "../../../node_modules/effect"), join(root, "node_modules/effect"))
    const { program, outcomes } = await recorded(join(root, "tsconfig.json"), { root })
    expect(outcomes.filter((o) => o.status === "refused").map((o) => [o.decl, o.codes])).toEqual([])
    const operations = new Map([...translate(program.modules).declarations].flatMap(([id, d]) => (d.status === "emitted" ? [[id as string, d.operations] as const] : [])))
    const assumed = [...new Set([...operations.values()].flat().flatMap((o) => o.names).filter((n) => n.endsWith(constant)))]
    expect(assumed).toHaveLength(1)
    orderOf = (way, about, stated) => {
      const mod = program.modules.find((m) => m.path === `${way}.ts`)!
      const reach = new Set(about.map((name) => `v:${way}.ts#${name}`))
      // A set gives what is added while it is walked.
      for (const id of reach) for (const f of mod.functions) if (JSON.stringify(mod.functions.find((g) => g.id === id)?.body).includes(`"${f.id}"`)) reach.add(f.id)
      return keyOrders([mod], operations)({ about: about.map((name) => `v:${way}.ts#${name}`), reach, externals: assumed, stated: stated === undefined ? [] : assumed })
    }
  }, 600_000)

  it.each([["callback", "f"], ["name", "g"], ["parameter", "g"], ["given", "f"], ["thunk", "h"]])("%s: %s lists the keys", (way, by) => {
    expect(orderOf(way, ["f"])?.by).toEqual([`v:${way}.ts#${by}`])
  })

  it("other: a function that gets another object lists none of the assumed one", () => {
    expect(orderOf("other", ["f"])).toBeUndefined()
  })

  // The object of `a` comes to `b` only in the statement that has both.
  it.each([
    ["toFunction", "f", "count"], ["toFunctionInList", "f", "count"], ["throughHelper", "f", "count"], ["callsBack", "make", "f"],
    ["service", "make", "f"], ["serviceField", "make", "f"], ["serviceTakes", "f", "count"],
  ])("%s: a theorem that has %s and %s joins them", (way, a, b) => {
    expect(orderOf(way, [a, b])?.by).toEqual([`v:${way}.ts#${b}`])
    expect(orderOf(way, [a])).toBeUndefined()
    expect(orderOf(way, [b])).toBeUndefined()
  })

  it.each(["service", "serviceField", "callsBack"])("%s: the statement can have the assumed function itself", (way) => {
    expect(orderOf(way, ["f"], "stated")?.by).toEqual([`v:${way}.ts#f`])
  })

  it("apart: only a theorem that has both hands the one to the other", () => {
    expect(orderOf("apart", ["f"])).toBeUndefined()
    expect(orderOf("apart", ["list"])).toBeUndefined()
    expect(orderOf("apart", ["f", "list"])?.by).toEqual(["v:apart.ts#list"])
    // The statement has the assumed function itself.
    expect(orderOf("apart", ["list"], "stated")?.by).toEqual(["v:apart.ts#list"])
  })
})

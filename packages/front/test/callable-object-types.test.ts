import { readFileSync } from "node:fs"
import { beforeEach, describe, expect, it } from "vitest"
import { extractProgram } from "../src/extract.ts"
import { memoInTests, type Extraction } from "./support/extract-cache.ts"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const DIR = "packages/front/test/fixtures/callable-object-types"
const SOURCE = readFileSync(`${repositoryRoot()}/${DIR}/input.ts`, "utf8").split("\n")

/** The 1-based line of the first source line that contains `text`. */
function lineOf(text: string): number {
  const index = SOURCE.findIndex((line) => line.includes(text))
  if (index < 0) throw new Error(`fixture has no line containing ${text}`)
  return index + 1
}

/** An object type that carries a call or construct signature is refused by kind, located, wherever it is mapped or its
 * declaration collected (T-CHK-29, C09.29): on `main` before the task each of these EXTRACTED, the named interface becoming a
 * `ref` to a record without the signature (an empty one for `CallSig` and `C2`). A plain function type still maps to `fn`. */
describe("callable object types are refused by kind, never a record that drops the signature (T-CHK-29, C09.29)", () => {
  const load = memoInTests(() => extractProgram(`${DIR}/tsconfig.json`, { repoRoot: repositoryRoot() }))
  let program!: Extraction["program"], outcomes!: Extraction["outcomes"]
  let fnNames!: string[]
  let recordNames!: string[]
  beforeEach(async () => {
    ;({ program, outcomes } = await load())
    fnNames = program.modules.flatMap((m) => m.functions.map((f) => f.name))
    recordNames = program.modules.flatMap((m) => m.types.map((t) => t.name))
  })
  const outcome = (name: string) => outcomes.find((o) => o.decl === `v:${DIR}/input.ts#${name}`)
  const outcomeOf = (name: string) => outcomes.find((o) => o.decl.endsWith(`/input.ts#${name}`))
  const fn = (name: string) => program.modules.flatMap((m) => m.functions).find((f) => f.name === name)
  const located = (code: string, line: number) =>
    program.diagnostics.filter((d) => d.code === code && d.span.file.endsWith(`${DIR}/input.ts`) && d.span.line === line)

  // [declaration, code, the source text of the line the refusal is located at, the phrase its message names]
  const declarations: ReadonlyArray<readonly [string, "TSL-E230" | "TSL-E107", string, string]> = [
    ["CallSig", "TSL-E230", "export interface CallSig", "interface CallSig with a call signature"],
    ["C2", "TSL-E230", "export interface C2", "interface C2 with a call signature"],
    ["CallableWithProps", "TSL-E230", "export interface CallableWithProps", "interface CallableWithProps with a call signature"],
    ["ExtendsCallable", "TSL-E230", "export interface ExtendsCallable", "interface ExtendsCallable with a call signature"],
    ["Ctor", "TSL-E107", "export interface Ctor ", "interface Ctor with a construct signature"],
    ["CtorWithProps", "TSL-E107", "export interface CtorWithProps", "interface CtorWithProps with a construct signature"],
    ["MergedCallable", "TSL-E230", "export type MergedCallable", "an intersection member with a call signature"],
    ["MergedAnonymousCallable", "TSL-E230", "export type MergedAnonymousCallable", "an intersection member with a call signature"],
  ]
  for (const [name, code, anchor, phrase] of declarations) {
    it(`declaration ${name} is refused ${code}, located at its declaration, naming the signature`, () => {
      expect(outcomeOf(name)?.status).toBe("refused")
      expect(outcomeOf(name)?.codes).toEqual([code])
      expect(recordNames).not.toContain(name)
      const at = located(code, lineOf(anchor))
      expect(at.length).toBeGreaterThan(0)
      expect(at.some((d) => d.message.includes(phrase))).toBe(true)
    })
  }

  it("no record of the fixture omits a signature: the only records left are the controls", () => {
    expect([...recordNames].sort()).toEqual(["Point", "WithFnField", "WithMethod"])
  })

  // [function, code]: a parameter, a return type or a record field of a callable object type refuses the function.
  const users: ReadonlyArray<readonly [string, string]> = [
    ["takeCallSig", "TSL-E230"],
    ["takeC2", "TSL-E230"],
    ["takeCallableWithProps", "TSL-E230"],
    ["takeExtendsCallable", "TSL-E230"],
    ["takeAliasCallableObject", "TSL-E230"],
    ["takeAliasOfCallSig", "TSL-E230"],
    ["takeCtor", "TSL-E107"],
    ["takeCtorWithProps", "TSL-E107"],
    ["takeMergedCallable", "TSL-E230"],
    ["takeMergedAnonymousCallable", "TSL-E230"],
    ["takeInlineCallableObject", "TSL-E230"],
    ["takeGenericCall", "TSL-E230"],
    ["takeHoldsCallable", "TSL-E230"],
    ["returnsC2", "TSL-E230"],
    ["takeCallCtor", "TSL-E230"],
    ["takeAliasCallCtor", "TSL-E230"],
    ["takeCallIndex", "TSL-E230"],
    ["takeRemote", "TSL-E230"],
    ["takeRemoteProps", "TSL-E230"],
    ["takeRemoteExt", "TSL-E230"],
  ]
  for (const [name, code] of users) {
    it(`${name} is refused ${code}, never extracted`, () => {
      expect(outcome(name)?.status).toBe("refused")
      expect(outcome(name)?.codes).toEqual([code])
      expect(fnNames).not.toContain(name)
    })
  }

  it("an anonymous object type with a call signature and a property is refused at the parameter, not mapped to its signature", () => {
    const at = located("TSL-E230", lineOf("export function takeInlineCallableObject"))
    expect(at.some((d) => d.message.includes("an object type with a call signature"))).toBe(true)
  })

  it("an alias of a callable object type with a property is refused at its use", () => {
    const at = located("TSL-E230", lineOf("export function takeAliasCallableObject"))
    expect(at.some((d) => d.message.includes("an object type with a call signature"))).toBe(true)
  })

  it("an instantiated generic interface with only a call signature is refused at its use", () => {
    const at = located("TSL-E230", lineOf("export function takeGenericCall"))
    expect(at.some((d) => d.message.includes("interface GenericCall with a call signature"))).toBe(true)
  })

  // A call signature and a construct signature: the refusal names the call signature (TSL-E230), as `main` read the call
  // signature first (it mapped the type to `fn` through it and never reached the construct check); TSL-E107 stays the code of a
  // type whose only signatures are construct signatures (`Ctor`, `CtorWithProps`).
  for (const name of ["takeCallCtor", "takeAliasCallCtor"]) {
    it(`${name}: a call signature with a construct signature is refused TSL-E230 at the parameter, never a fn that drops the construct signature`, () => {
      const at = located("TSL-E230", lineOf(`export function ${name}`))
      expect(at.some((d) => d.message.includes("an object type with a call signature"))).toBe(true)
      expect(located("TSL-E107", lineOf(`export function ${name}`))).toEqual([])
    })
  }

  it("a call signature with an index signature is refused TSL-E230 at the parameter, never a fn that drops the index signature", () => {
    const at = located("TSL-E230", lineOf("export function takeCallIndex"))
    expect(at.some((d) => d.message.includes("an object type with a call signature"))).toBe(true)
  })

  // A callable interface declared in another module reaches the mapper unregistered (the use module never collected it): it is
  // read as a record there too, like the same-module `C2`, so a declared interface is never mapped to a plain `fn` (T-CHK-29).
  // On `main`, `takeRemote` extracted as `fn` (faithful), `takeRemoteProps` and `takeRemoteExt` as `fn` dropping the property.
  for (const [name, iface] of [["takeRemote", "Remote"], ["takeRemoteProps", "RemoteProps"], ["takeRemoteExt", "RemoteExt"]] as const) {
    it(`${name}: the cross-module interface ${iface} is refused TSL-E230 at the parameter, naming it`, () => {
      const at = located("TSL-E230", lineOf(`export function ${name}`))
      expect(at.some((d) => d.message.includes(`interface ${iface} with a call signature`))).toBe(true)
    })
    it(`the declaration ${iface} is refused TSL-E230 in its own module`, () => {
      const decl = outcomes.find((o) => o.decl.endsWith(`/other.ts#${iface}`))
      expect(decl?.status).toBe("refused")
      expect(decl?.codes).toEqual(["TSL-E230"])
    })
  }

  it("a record whose field is a callable interface is refused as a whole, naming the field", () => {
    expect(outcomeOf("HoldsCallable")?.status).toBe("refused")
    expect(outcomeOf("HoldsCallable")?.codes).toEqual(["TSL-E230"])
    expect(program.diagnostics.some((d) => d.code === "TSL-E230" && d.message.startsWith("interface HoldsCallable is refused, field f:"))).toBe(true)
  })

  it("a caller of a refused function is refused TSL-E217", () => {
    expect(outcome("callsTakeC2")?.status).toBe("refused")
    expect(outcome("callsTakeC2")?.codes).toEqual(["TSL-E217"])
  })

  for (const name of ["takePoint", "takeFn", "takeFnAlias", "takeGenericFn", "takeWithMethod", "takeWithFnField"]) {
    it(`control ${name} still extracts`, () => {
      expect(outcome(name)?.status).toBe("extracted")
      expect(fnNames).toContain(name)
    })
  }

  it("a plain function type still maps to fn through its one signature", () => {
    for (const name of ["takeFn", "takeFnAlias", "takeGenericFn"]) {
      expect(fn(name)?.params[0]?.type).toEqual({ k: "fn", params: [{ k: "num" }], result: { k: "num" }, throws: null })
    }
  })

  it("a method and a function-typed property are fields of the record, not call signatures", () => {
    const withMethod = program.modules.flatMap((m) => m.types).find((t) => t.name === "WithMethod")
    const withFnField = program.modules.flatMap((m) => m.types).find((t) => t.name === "WithFnField")
    expect(withMethod).toMatchObject({ k: "record", fields: [{ name: "m", type: { k: "fn" } }, { name: "n", type: { k: "num" } }] })
    expect(withFnField).toMatchObject({ k: "record", fields: [{ name: "f", type: { k: "fn" } }, { name: "n", type: { k: "num" } }] })
  })

  it("control Record<string, number> is no callable object type: it maps to a map (T-P2-25; it was TSL-E106 before), never the callable refusal", () => {
    expect(outcome("takeRecord")?.status).toBe("extracted")
    expect(outcome("takeRecord")?.codes).toEqual([])
    // A string-keyed plain object: the map carries the plain marker (T-P2-158).
    expect(fn("takeRecord")?.params.map((p) => p.type)).toEqual([{ k: "map", key: { k: "str" }, value: { k: "num" }, plain: true }])
  })
})

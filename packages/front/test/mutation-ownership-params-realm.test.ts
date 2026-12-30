// T-P2-133: the realm assumptions (spec 007 §10, ADR-EL-012) at their own interface, in process. Every module of a program
// states the ten realm assumptions once, in catalogue order, beside the assumptions it already has; attaching again adds
// nothing. The TSL-E310 refusals name the record and the member of an accessor or `valueOf` member, and spell a refused
// realm operation from its catalogue ref.
import { describe, expect, it } from "vitest"

import type { Assumption, SourceSpan, TsirProgram } from "@ts-lean/tsir"
import { builtinRef } from "@ts-lean/tsir/builtins"
import { REALM_ASSUMPTIONS, accessorRefusal, attachRealmAssumptions, realmOperationRefusal } from "../src/ownership/realm.ts"

const SPAN = { file: "a.ts", start: 0, end: 1 } as unknown as SourceSpan

const moduleWith = (path: string, assumptions: readonly Assumption[]) => ({
  path,
  types: [],
  functions: [],
  constants: [],
  externals: [],
  assumptions: [...assumptions],
})

const programOf = (...modules: ReturnType<typeof moduleWith>[]) => ({ modules, diagnostics: [] }) as unknown as TsirProgram

const ids = (program: TsirProgram, index: number) => program.modules[index]!.assumptions.map((a) => String(a.id))

const REALM_IDS = REALM_ASSUMPTIONS.map((_, i) => `a:realm.${i + 1}`)

describe("attachRealmAssumptions", () => {
  it("appends the ten realm assumptions to every module, in order, after the module's own", () => {
    const own = { id: "a:exact.1", k: "exact", span: SPAN, note: "own" } as unknown as Assumption
    const program = programOf(moduleWith("a.ts", [own]), moduleWith("b.ts", []))
    attachRealmAssumptions(program, SPAN)
    expect(ids(program, 0)).toEqual(["a:exact.1", ...REALM_IDS])
    expect(ids(program, 1)).toEqual(REALM_IDS)
    expect(program.modules[1]!.assumptions.map((a) => a.note)).toEqual(REALM_ASSUMPTIONS)
    expect(program.modules[1]!.assumptions.every((a) => a.k === "realm" && a.span === SPAN)).toBe(true)
  })

  it("adds only the realm assumptions a module does not state yet", () => {
    const stated = { id: "a:realm.3", k: "realm", span: SPAN, note: "stated earlier" } as unknown as Assumption
    const program = programOf(moduleWith("a.ts", [stated]))
    attachRealmAssumptions(program, SPAN)
    expect(ids(program, 0)).toEqual(["a:realm.3", "a:realm.1", "a:realm.2", "a:realm.4", "a:realm.5", "a:realm.6", "a:realm.7", "a:realm.8", "a:realm.9", "a:realm.10"])
    expect(program.modules[0]!.assumptions[0]!.note).toBe("stated earlier")
    attachRealmAssumptions(program, SPAN)
    expect(ids(program, 0)).toHaveLength(10)
  })

  it("leaves a program without modules unchanged", () => {
    const program = programOf()
    attachRealmAssumptions(program, SPAN)
    expect(program.modules).toEqual([])
  })
})

describe("accessorRefusal", () => {
  it("names the record and the member and says what to use instead (TSL-E310)", () => {
    expect(accessorRefusal("Config", "timeout")).toBe(
      "Config.timeout is an accessor/valueOf member (TSL-E310): the realm assumes no accessors or valueOf coercion paths on data types — use a plain readonly field.",
    )
  })
})

describe("realmOperationRefusal", () => {
  it("spells a constructor row as `new <owner>` and a static row as `<owner>.<member>` (TSL-E310)", () => {
    expect(realmOperationRefusal(builtinRef("lib:es/ProxyConstructor#constructor")!)).toBe(
      "`new Proxy` is refused (TSL-E310): the realm assumes no Proxies and no reflected mutation — the model cannot observe the indirection.",
    )
    expect(realmOperationRefusal(builtinRef("lib:es/Reflect#get")!)).toBe(
      "`Reflect.get` is refused (TSL-E310): the realm assumes no Proxies and no reflected mutation — the model cannot observe the indirection.",
    )
  })
})

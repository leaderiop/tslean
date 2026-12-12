import { beforeEach, describe, expect, it } from "vitest"
import type { TsirFunction } from "@ts-lean/tsir"
import { extractCached, type Extraction } from "./support/extract-cache.ts"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const REL = "packages/front/test/fixtures/this-parameter-generic/input.ts"

/** T-P0-73: a generic declaration's `this` parameter is not an argument (JS never passes it, and the checker's resolved
 * signature omits it). The monomorphization planner paired the declaration's syntactic parameters (`this` included) with the
 * call's arguments and with the resolved signature, whose count is one less, so every inferred call (`genVoid(n)`) was refused
 * TSL-E122 ("the checker resolved no instantiation …") and its caller TSL-E217, while `genVoid<number>(n)` was extracted. */
describe("T-P0-73 `this` parameters of generic declarations", () => {
  let program!: Extraction["program"], outcomes!: Extraction["outcomes"]
  let module!: Extraction["program"]["modules"][number]
  beforeEach(async () => {
    ;({ program, outcomes } = await extractCached("packages/front/test/fixtures/this-parameter-generic/tsconfig.json", repositoryRoot()))
    module = program.modules.find((m) => m.path === REL)!
  })
  const fnOf = (name: string): TsirFunction | undefined => module.functions.find((f) => f.name === name)
  const status = (name: string) => outcomes.find((o) => o.decl === `v:${REL}#${name}`)
  const instancesOf = (base: string): string[] =>
    module.functions
      .map((f) => f.name)
      .filter((n) => n.startsWith(`${base}__`))
      .sort()
  const calleesOf = (name: string): { callee: string; args: number }[] => {
    const calls: { callee: string; args: number }[] = []
    const walk = (v: unknown): void => {
      if (v === null || typeof v !== "object") return
      if (Array.isArray(v)) return v.forEach(walk)
      const node = v as Record<string, unknown>
      if (node["k"] === "call" && typeof node["callee"] === "string") calls.push({ callee: node["callee"], args: (node["args"] as unknown[]).length })
      for (const key of Object.keys(node)) walk(node[key])
    }
    walk(fnOf(name)?.body)
    return calls
  }

  const e122 = (name: string): string[] =>
    program.diagnostics.filter((d) => d.code === "TSL-E122" && d.span.file === REL && d.message.includes(` ${name} is generic`)).map((d) => d.message)

  it("no TSL-E122 refusal is left in the fixture but the inference-gap rows", () => {
    const refused = program.diagnostics.filter((d) => d.code === "TSL-E122" && d.span.file === REL).map((d) => d.message.split(" is generic")[0]!.split(": ").pop())
    expect(refused.sort()).toEqual(["ctlOptional", "ctlUnion", "gapOptional", "gapUnion", "thisTypedDefault", "thisTypedSpread"])
  })

  // The parameters that receive an argument are counted without `this`: with it, `gapUnion(5)` looked as if only the `this`
  // parameter received the argument, and `gapOptional(n, undefined)` as if only `this` and `x` did, so U took its default
  // (`gapOptional__num_bool`, while TypeScript inferred U = undefined). Both are refused like the same generic without `this`.
  it.each([
    ["gapOptional", "callsGapOptional", "ctlOptional", "callsCtlOptional"],
    ["gapUnion", "callsGapUnion", "ctlUnion", "callsCtlUnion"],
  ] as const)("%s: TypeScript infers U from an argument the unifier cannot bind: refused, not defaulted, as the control", (generic, caller, control, controlCaller) => {
    expect(instancesOf(generic)).toEqual([])
    expect(instancesOf(control)).toEqual([])
    const occurs = expect.stringContaining("type parameter U occurs in the type of a parameter that receives an argument")
    expect(e122(generic)).toEqual([occurs])
    expect(e122(control)).toEqual([occurs])
    expect(status(caller)?.status).toBe("refused")
    expect(status(controlCaller)?.status).toBe("refused")
  })

  it.each([
    // inferred and explicit calls of one generic share the instance
    ["genVoid", ["genVoid__num", "genVoid__str"]],
    // a non-`void` `this` type, and a second parameter after the first
    ["genUnknown", ["genUnknown__num"]],
    // two type parameters, both inferred
    ["genPair", ["genPair__num_str"]],
    // a defaulted type parameter whose parameter receives no argument: the default fills it
    ["genDefault", ["genDefault__num_bool"]],
    // control: no `this` parameter
    ["noThisGen", ["noThisGen__num"]],
  ] as const)("%s: inferred calls are monomorphized (%j)", (base, expected) => {
    expect(instancesOf(base)).toEqual(expected)
  })

  it.each([
    ["thisTypedDefault", "callsThisTypedDefault"],
    // a spread argument
    ["thisTypedSpread", "callsThisTypedSpread"],
  ] as const)("%s: a type parameter that occurs only in the `this` type is inferred by TypeScript from the call's `this`: refused, not defaulted", (generic, caller) => {
    expect(instancesOf(generic)).toEqual([])
    expect(e122(generic)).toEqual([expect.stringContaining("type parameter T occurs in the type of a parameter that receives an argument")])
    expect(status(caller)?.status).toBe("refused")
  })

  it.each([
    ["genVoid__num", ["x"]],
    ["genVoid__str", ["x"]],
    ["genUnknown__num", ["x", "y"]],
    ["genPair__num_str", ["a", "b"]],
    ["genDefault__num_bool", ["x", "flag"]],
  ] as const)("%s: the instance's params omit `this`", (name, expected) => {
    expect(fnOf(name)?.params.map((p) => p.name)).toEqual(expected)
  })

  it.each([
    ["callsInferred", "genVoid__num"],
    ["callsExplicit", "genVoid__num"],
    ["callsInferredStr", "genVoid__str"],
    ["callsUnknown", "genUnknown__num"],
    ["callsPair", "genPair__num_str"],
    ["callsNoThis", "noThisGen__num"],
  ] as const)("%s: extracted, calls %s with as many arguments as its params", (caller, instance) => {
    expect(status(caller)?.status, JSON.stringify(status(caller))).toBe("extracted")
    const calls = calleesOf(caller)
    expect(calls.map((c) => c.callee.split("#")[1])).toEqual([instance])
    const callee = module.functions.find((f) => f.name === instance)!
    expect(calls[0]!.args).toBe(callee.params.length)
  })

  it("callsDefault: an omitted optional argument is lowered as for the same generic without a `this` parameter", () => {
    expect(status("callsDefault")?.status, JSON.stringify(status("callsDefault"))).toBe("extracted")
    expect(instancesOf("noThisDefault")).toEqual(["noThisDefault__num_bool"])
    const withThis = calleesOf("callsDefault")
    const control = calleesOf("callsNoThisDefault")
    expect(withThis.map((c) => c.callee.split("#")[1])).toEqual(["genDefault__num_bool"])
    expect(control.map((c) => c.callee.split("#")[1])).toEqual(["noThisDefault__num_bool"])
    expect(withThis[0]!.args).toBe(control[0]!.args)
    expect(fnOf("genDefault__num_bool")?.params.map((p) => p.name)).toEqual(fnOf("noThisDefault__num_bool")?.params.map((p) => p.name))
  })
})

import { beforeEach, describe, expect, it } from "vitest"
import type { TsirFunction } from "@ts-lean/tsir"
import { extractCached, type Extraction } from "./support/extract-cache.ts"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const REL = "packages/front/test/fixtures/this-parameter-declaration/input.ts"

/** T-P0-71: a function declaration's (and a class method's) `this` parameter is a type annotation, not an argument (JS
 * never passes it, and the checker's signature omits it), as T-P0-66 found for function expressions. It is dropped from
 * the lowered params, so every call site's argument count agrees with them; a body that reads `this` outside a method
 * stays refused (the front end has no `this` model). Before the change `declThis` was lowered with params
 * `["this", "x"]` while `callsIt` passed one argument. */
describe("T-P0-71 `this` parameters of function declarations and methods", () => {
  let program!: Extraction["program"], outcomes!: Extraction["outcomes"]
  let module!: Extraction["program"]["modules"][number]
  beforeEach(async () => {
    ;({ program, outcomes } = await extractCached("packages/front/test/fixtures/this-parameter-declaration/tsconfig.json", repositoryRoot()))
    module = program.modules.find((m) => m.path === REL)!
  })
  const fnOf = (name: string): TsirFunction | undefined => module.functions.find((f) => f.name === name)
  const status = (name: string) => outcomes.find((o) => o.decl === `v:${REL}#${name}`)
  const paramNames = (name: string): string[] | undefined => fnOf(name)?.params.map((p) => p.name)

  it.each([
    ["declThis", ["x"]],
    // non-`void` `this` types (a guard keyed on `this: void` would keep the param)
    ["declUnknown", ["x", "y"]],
    // the `this` parameter alone: no params left
    ["onlyThis", []],
    // a method keeps its receiver `self`, and drops its own `this` parameter
    ["Box.scaled", ["self", "k"]],
    ["Box.shifted", ["self", "k"]],
    // control: no `this` parameter, nothing dropped
    ["noThis", ["x", "y"]],
  ] as const)("%s: extracted, its params omit `this`", (name, expected) => {
    expect(status(name)?.status, name).toBe("extracted")
    expect(paramNames(name)).toEqual(expected)
  })

  it.each(["callsIt", "callsUnknown", "callsOnlyThis"])("%s: a caller stays extracted", (name) => {
    expect(status(name)?.status, name).toBe("extracted")
    expect(fnOf(name)).toBeDefined()
  })

  it("a call passes as many arguments as the callee's lowered params", () => {
    const calls: { callee: string; args: number }[] = []
    const walk = (v: unknown): void => {
      if (v === null || typeof v !== "object") return
      if (Array.isArray(v)) return v.forEach(walk)
      const node = v as Record<string, unknown>
      if (node["k"] === "call" && typeof node["callee"] === "string") calls.push({ callee: node["callee"], args: (node["args"] as unknown[]).length })
      for (const key of Object.keys(node)) walk(node[key])
    }
    for (const name of ["callsIt", "callsUnknown", "callsOnlyThis"]) walk(fnOf(name)?.body)
    expect(calls.map((c) => c.callee.split("#")[1])).toEqual(["declThis", "declUnknown", "onlyThis"])
    for (const call of calls) expect(call.args, call.callee).toBe(module.functions.find((f) => f.id === call.callee)!.params.length)
  })

  it("declReadsThis: a body that reads `this` stays refused (TSL-E211, located at the read)", () => {
    expect(status("declReadsThis")?.status).toBe("refused")
    expect(status("declReadsThis")?.codes).toContain("TSL-E211")
    expect(fnOf("declReadsThis")).toBeUndefined()
    const located = program.diagnostics.filter((d) => d.code === "TSL-E211" && d.span.file === REL && d.span.line === 28)
    expect(located.length, JSON.stringify(program.diagnostics.filter((d) => d.span.file === REL))).toBe(1)
  })
})

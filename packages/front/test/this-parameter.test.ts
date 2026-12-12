import { beforeEach, describe, expect, it } from "vitest"
import type { TsirFunction } from "@ts-lean/tsir"
import { extractCached, type Extraction } from "./support/extract-cache.ts"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const REL = "packages/front/test/fixtures/this-parameter/input.ts"

/** T-P0-66: a function expression's `this` parameter is a type annotation, not an argument (JS never passes it, and the
 * checker's signature, hence the lambda's `fn` type, omits it). It is dropped from the lowered lambda's params, so the
 * params agree with the `fn` type; a body that reads `this` stays refused (the front end has no `this` model). Before
 * the change the lambda carried a third param `this` and the emitted `fun (this : Unit) (x : JsNum) (i : JsNum)` did
 * not elaborate. */
describe("T-P0-66 `this` parameters of function expressions", () => {
  let program!: Extraction["program"], outcomes!: Extraction["outcomes"]
  let module!: Extraction["program"]["modules"][number]
  beforeEach(async () => {
    ;({ program, outcomes } = await extractCached("packages/front/test/fixtures/this-parameter/tsconfig.json", repositoryRoot()))
    module = program.modules.find((m) => m.path === REL)!
  })
  const fnOf = (name: string): TsirFunction | undefined => module.functions.find((f) => f.name === name)
  const status = (name: string) => outcomes.find((o) => o.decl === `v:${REL}#${name}`)

  const lambdas = (value: unknown): Record<string, unknown>[] => {
    const found: Record<string, unknown>[] = []
    const walk = (v: unknown): void => {
      if (v === null || typeof v !== "object") return
      if (Array.isArray(v)) return v.forEach(walk)
      const node = v as Record<string, unknown>
      if (node["k"] === "lambda") found.push(node)
      for (const key of Object.keys(node)) walk(node[key])
    }
    walk(value)
    return found
  }
  const paramNames = (lambda: Record<string, unknown>): string[] => (lambda["params"] as { name: string }[]).map((p) => p.name)
  const fnArity = (lambda: Record<string, unknown>): number => ((lambda["type"] as { k: string; params?: unknown[] }).params ?? []).length

  it.each([
    ["everyIndexed", ["x", "i"]],
    ["mapThis", ["x"]],
    ["standalone", ["x"]],
    ["plain", ["x", "i"]],
    // non-`void` `this` types whose body does not read `this` (a guard keyed on `this: void` would keep the param)
    ["someUnknown", ["x", "i"]],
    ["unknownStandalone", ["x"]],
  ] as const)("%s: extracted, the lambda's params omit `this` and match its fn type", (name, expected) => {
    expect(status(name)?.status, name).toBe("extracted")
    const [lambda, ...rest] = lambdas(fnOf(name)?.body)
    expect(rest).toEqual([])
    expect(paramNames(lambda!)).toEqual(expected)
    expect((lambda!["type"] as { k: string }).k).toBe("fn")
    expect(fnArity(lambda!)).toBe(expected.length)
  })

  it.each([
    ["readsThis", 21],
    ["arrowReadsThis", 26],
  ] as const)("%s: a body that reads `this` stays refused (TSL-E211, located at the read)", (name, line) => {
    expect(status(name)?.status, name).toBe("refused")
    expect(status(name)?.codes).toContain("TSL-E211")
    expect(fnOf(name)).toBeUndefined()
    const located = program.diagnostics.filter((d) => d.code === "TSL-E211" && d.span.file === REL && d.span.line === line)
    expect(located.length, JSON.stringify(program.diagnostics.filter((d) => d.span.file === REL))).toBe(1)
  })
})

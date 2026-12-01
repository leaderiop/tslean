import { describe, expect, it } from "vitest"
import { extractProgram } from "../src/extract.ts"
import type { TsirProgram } from "@ts-lean/tsir"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const MONO_TSCONFIG = "packages/front/test/fixtures/mono/tsconfig.json"

async function extractMonoFixture() {
  return extractProgram(MONO_TSCONFIG, { repoRoot: repositoryRoot() })
}

function functionNames(program: TsirProgram, suffix: string): string[] {
  return program.modules
    .flatMap((m) => m.functions)
    .filter((f) => f.name.includes(suffix))
    .map((f) => f.name)
    .sort((a, b) => a.localeCompare(b))
}

describe("generic monomorphization (T-P0-19)", () => {
  it("a generic helper called at two explicit types yields two deterministic instances", async () => {
    const { program } = await extractMonoFixture()
    expect(functionNames(program, "pick__")).toEqual(["pick__num", "pick__str"])
  })

  it("inferred type arguments at call sites resolve to the same instances", async () => {
    const { program } = await extractMonoFixture()
    expect(functionNames(program, "pick__")).toEqual(["pick__num", "pick__str"])
    const useTwoInferred = program.modules.flatMap((m) => m.functions).find((f) => f.name === "useTwoInferred")
    const calleeIds = calleeIdsOf(useTwoInferred)
    expect(calleeIds).toContain("v:packages/front/test/fixtures/mono/input.ts#pick__num")
    expect(calleeIds).toContain("v:packages/front/test/fixtures/mono/input.ts#pick__str")
  })

  it("instance bodies contain no unresolved type parameters (their params map to the instance types)", async () => {
    const { program } = await extractMonoFixture()
    const pickNum = program.modules.flatMap((m) => m.functions).find((f) => f.name === "pick__num")
    expect(pickNum?.params.map((p) => p.type)).toEqual([{ k: "num" }, { k: "num" }])
    expect(pickNum?.result).toEqual({ k: "num" })
    const pickStr = program.modules.flatMap((m) => m.functions).find((f) => f.name === "pick__str")
    expect(pickStr?.params.map((p) => p.type)).toEqual([{ k: "str" }, { k: "str" }])
  })

  it("the same generic called at two element types from two wrappers yields both instances", async () => {
    const { program } = await extractMonoFixture()
    // firstOf's type parameter is the ELEMENT type: number[] instantiates
    // T = number, so the instance names encode the element, not the array.
    expect(functionNames(program, "firstOf__")).toEqual(["firstOf__num", "firstOf__str"])
  })

  it("call sites in a second module instantiate the imported generic", async () => {
    const { program } = await extractMonoFixture()
    const helpers = program.modules.find((m) => m.path.endsWith("helpers.ts"))
    const instances = (helpers?.functions ?? []).map((f) => f.name).sort((a, b) => a.localeCompare(b))
    expect(instances).toEqual(["pickFallback__str", "project__ref(t:packages/front/test/fixtures/mono/input.ts%23Subject)"])
    const crossFile = program.modules.flatMap((m) => m.functions).find((f) => f.name === "crossFile")
    const ids = calleeIdsOf(crossFile)
    expect(ids.some((id) => id.includes("project__ref"))).toBe(true)
    expect(ids.some((id) => id.includes("pickFallback__str"))).toBe(true)
  })

  it("a polymorphically recursive generic refuses with TSL-E122", async () => {
    const { program } = await extractMonoFixture()
    expect(program.modules.flatMap((m) => m.functions).find((f) => f.name.startsWith("recur"))).toBeUndefined()
    const e122 = program.diagnostics.filter((d) => d.code === "TSL-E122")
    expect(e122.some((d) => d.message.includes("recur") && d.message.includes("polymorphic recursion"))).toBe(true)
  })

  it("instances are keyed by type id, not by handle identity", async () => {
    const { program } = await extractMonoFixture()
    // `same(a)` (inferred) and `same<number>(b + 1)` (explicit) reach the generic at the same
    // type through different handles; there is one instance and both calls name it.
    expect(functionNames(program, "same__")).toEqual(["same__num"])
    const functions = program.modules.flatMap((m) => m.functions)
    const target = "v:packages/front/test/fixtures/mono/input.ts#same__num"
    expect(calleeIdsOf(functions.find((f) => f.name === "sameFromA"))).toContain(target)
    expect(calleeIdsOf(functions.find((f) => f.name === "sameFromB"))).toContain(target)
  })

  it("generic type declarations keep refusing (v0 scope: functions only)", async () => {
    const { program } = await extractMonoFixture()
    const e122 = program.diagnostics.filter((d) => d.code === "TSL-E122")
    // The Box interface refuses twice (type collection + declaration
    // lowering share the refusal code); recur refuses via the recursion
    // guard instead of emitting instances.
    expect(e122.length).toBeGreaterThanOrEqual(2)
    expect(e122.every((d) => d.message.includes("Box") || d.message.includes("recur"))).toBe(true)
  })
})

function calleeIdsOf(fn: { body: readonly { k: string }[] } | undefined): string[] {
  const ids: string[] = []
  const walk = (value: unknown): void => {
    if (Array.isArray(value)) {
      for (const item of value) walk(item)
      return
    }
    if (value !== null && typeof value === "object") {
      const record = value as Record<string, unknown>
      if (typeof record.callee === "string") ids.push(record.callee)
      for (const field of Object.values(record)) walk(field)
    }
  }
  for (const statement of fn?.body ?? []) walk(statement)
  return ids
}

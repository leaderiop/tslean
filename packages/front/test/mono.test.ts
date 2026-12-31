import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { extractProgram } from "../src/extract.ts"
import { decodeTsirModule, exportNameOf } from "@ts-lean/tsir"
import type { TsirProgram } from "@ts-lean/tsir"
import { programConfig } from "./support/program-config.ts"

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

  it("a generic that only its own body calls refuses with TSL-E122", async () => {
    const { program } = await extractMonoFixture()
    expect(program.modules.flatMap((m) => m.functions).find((f) => f.name.startsWith("recur"))).toBeUndefined()
    const e122 = program.diagnostics.filter((d) => d.code === "TSL-E122")
    expect(e122.some((d) => d.message.includes("recur is generic") && d.message.includes("only its own body calls it"))).toBe(true)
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

  it("a generic type declaration maps by named instantiation at its use; a polymorphically recursive function still refuses (T-P6-13)", async () => {
    const { program, outcomes } = await extractMonoFixture()
    const e122 = program.diagnostics.filter((d) => d.code === "TSL-E122")
    // The Box interface is no longer refused (T-P6-13): `boxed`'s result is its instantiation `Box__num`.
    // recur still refuses via the recursion guard instead of emitting instances.
    expect(e122.length).toBeGreaterThanOrEqual(1)
    expect(e122.every((d) => d.message.includes("recur"))).toBe(true)
    expect(outcomes.find((o) => o.decl === "t:packages/front/test/fixtures/mono/input.ts#Box")?.status).toBe("typeOnly")
    const boxed = program.modules.flatMap((m) => m.functions).find((f) => f.name === "boxed")
    expect(boxed?.result).toEqual({ k: "ref", decl: "t:packages/front/test/fixtures/mono/input.ts#Box__num" })
  })
})

describe("an instance links to its generic (tsir/0.11, T-P4-17)", () => {
  const SOURCE = [
    "export const echoAt = <T>(x: T): T => x",
    "export function pick<T>(a: T, b: T): T { return a }",
    "export default function first<T>(a: T): T { return a }",
    "function hidden<T>(x: T): T { return x }",
    "export const a__b = (n: number): number => n",
    "export const use = (n: number, s: string): number => echoAt(s).length + pick(n, 1) + first(n) + hidden(n) + a__b(n)",
    "",
  ].join("\n")

  it("each instance names its generic's source name, `default` for a default-exported generic, and keeps its generic's `exported`; a plain function has no link, whatever its name", async () => {
    const dir = mkdtempSync(join(tmpdir(), "tslean-mono-link-"))
    try {
      writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { target: "esnext", strict: true, module: "esnext", moduleResolution: "bundler", noEmit: true }, include: ["./**/*.ts"] }))
      writeFileSync(join(dir, "index.ts"), SOURCE)
      const { program } = await extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir })
      const functions = program.modules.flatMap((m) => m.functions)
      const link = Object.fromEntries(functions.map((f) => [f.name, { instanceOf: f.instanceOf ?? null, exported: f.exported }]))
      expect(link).toEqual({
        echoAt__str: { instanceOf: { name: "echoAt" }, exported: true },
        pick__num: { instanceOf: { name: "pick" }, exported: true },
        first__num: { instanceOf: { name: "first", default: true }, exported: true },
        hidden__num: { instanceOf: { name: "hidden" }, exported: false },
        a__b: { instanceOf: null, exported: true },
        use: { instanceOf: null, exported: true },
      })
      // The link is part of the document the front writes: it decodes under the current spelling.
      const decoded = program.modules.map((m) => decodeTsirModule(program.schemaVersion, JSON.parse(JSON.stringify(m))))
      expect(decoded.flatMap((m) => m.functions).find((f) => f.name === "first__num")!.instanceOf).toEqual({ name: "first", default: true })
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe("a plain default-exported function is marked `defaultExport` (tsir/0.12, T-P4-18)", () => {
  it("`export default function f` carries `defaultExport: true` and stays `exported`; a named export, a non-exported function and an instance carry none", async () => {
    const dir = mkdtempSync(join(tmpdir(), "tslean-default-export-"))
    try {
      writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { target: "esnext", strict: true, module: "esnext", moduleResolution: "bundler", noEmit: true }, include: ["./**/*.ts"] }))
      writeFileSync(join(dir, "index.ts"), [
        "export default function quadruple(n: number): number { return n * 4 }",
        "export function named(n: number): number { return n }",
        "function hidden(n: number): number { return n }",
        "export const viaDefault = (n: number): number => quadruple(n) + named(n) + hidden(n)",
        "",
      ].join("\n"))
      writeFileSync(join(dir, "generic.ts"), [
        "export default function first<T>(a: T): T { return a }",
        "export const use = (n: number): number => first(n)",
        "",
      ].join("\n"))
      const { program } = await extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir })
      const functions = program.modules.flatMap((m) => m.functions)
      const mark = Object.fromEntries(functions.map((f) => [f.name, { defaultExport: f.defaultExport ?? null, exported: f.exported }]))
      expect(mark).toEqual({
        quadruple: { defaultExport: true, exported: true },
        named: { defaultExport: null, exported: true },
        hidden: { defaultExport: null, exported: false },
        viaDefault: { defaultExport: null, exported: true },
        first__num: { defaultExport: null, exported: true },
        use: { defaultExport: null, exported: true },
      })
      expect(functions.find((f) => f.name === "first__num")!.instanceOf).toEqual({ name: "first", default: true })
      expect(functions.map((f) => [f.name, exportNameOf(f)])).toEqual(expect.arrayContaining([["quadruple", "default"], ["named", "named"], ["first__num", "default"]]))
      // The mark is part of the document the front writes: it decodes under the current spelling.
      const decoded = program.modules.map((m) => decodeTsirModule(program.schemaVersion, JSON.parse(JSON.stringify(m))))
      expect(decoded.flatMap((m) => m.functions).find((f) => f.name === "quadruple")!.defaultExport).toBe(true)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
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

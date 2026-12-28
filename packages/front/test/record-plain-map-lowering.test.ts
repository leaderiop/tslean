import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import type { TsirFunction, TsirType } from "@ts-lean/tsir"
import { extractTypeValid } from "../src/extract.ts"
import { programConfig } from "./support/program-config.ts"
import { shareChecker } from "./support/kept-checker.ts"

shareChecker()

/** T-P2-158: the type mapper marks the `map` of a string-keyed plain object `plain: true` at each of its three sites (a
 * checker-typed `Record<K, V>` reference, a `Record` spelled in a type alias, a string index signature), and leaves an ES
 * `Map` unmarked. The plain-object reads lower as modelled reads: an element read at a key that is not a string is
 * refused `TSL-E214` at the key (ToPropertyKey is not modelled), and with `noUncheckedIndexedAccess` off a property read
 * `m.k` follows the element read's rule (T-P6-27): option-typed where its use takes `undefined`, `TSL-E246` where it
 * needs the value. */

const TSCONFIG = (unchecked: boolean): string =>
  programConfig({
    compilerOptions: {
      strict: true,
      noUncheckedIndexedAccess: unchecked,
      exactOptionalPropertyTypes: true,
      noEmit: true,
      allowImportingTsExtensions: true,
      module: "nodenext",
      moduleResolution: "nodenext",
      target: "es2022",
      types: [],
      lib: ["es2022"],
    },
    include: ["input.ts"],
  })

const SOURCE = `
type Lookup = Record<string, number>
type Sig = { readonly [k: string]: number }
export function recordParam(m: Record<string, number>): Record<string, number> { return m }
export function aliasParam(m: Lookup): Lookup { return m }
export function sigParam(m: Sig): Sig { return m }
export function readonlyParam(m: Readonly<Record<string, number>>): Readonly<Record<string, number>> { return m }
export function mapParam(m: Map<string, number>): Map<string, number> { return m }
export function aliasMapParam(m: ReadonlyMap<string, number>): ReadonlyMap<string, number> { return m }
export function numberKey(m: Record<string, number>): number | undefined { return m[0] }
export function stringKey(m: Record<string, number>, k: string): number | undefined { return m[k] }
export function literalKey(m: Record<string, number>): number | undefined { return m["a"] }
export function fieldTakesAbsent(m: Record<string, number>): number { return m.foo ?? 0 }
`
/** Ill-typed with `noUncheckedIndexedAccess` on (`m.foo` is `number | undefined`): extracted with the flag off only. */
const NEEDS_VALUE = `export function fieldNeedsValue(m: Record<string, number>): number { return m.foo + 1 }
`

const dirs: string[] = []
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
})

async function extract(unchecked: boolean) {
  const dir = mkdtempSync(join(tmpdir(), "tsl-record-plain-map-lowering-"))
  dirs.push(dir)
  writeFileSync(join(dir, "tsconfig.json"), TSCONFIG(unchecked))
  const source = unchecked ? SOURCE : SOURCE + NEEDS_VALUE
  writeFileSync(join(dir, "input.ts"), source)
  const { program, outcomes } = await extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
  const fn = (name: string): TsirFunction | undefined => program.modules[0]!.functions.find((f) => f.name === name)
  const status = (name: string): string => {
    const o = outcomes.find((x) => x.decl === `v:input.ts#${name}`)
    return `${o?.status}:${[...(o?.codes ?? [])].join("+")}`
  }
  const lineOf = (name: string): number => source.split("\n").findIndex((l) => l.includes(`function ${name}(`)) + 1
  const diagnosticsAt = (name: string) => (program.diagnostics as readonly { readonly code: string; readonly message: string; readonly span: { readonly line: number } }[]).filter((d) => d.span.line === lineOf(name))
  return { fn, status, diagnosticsAt }
}

const PLAIN: TsirType = { k: "map", key: { k: "str" }, value: { k: "num" }, plain: true }
const MAP: TsirType = { k: "map", key: { k: "str" }, value: { k: "num" } }

describe("the type mapper marks a string-keyed plain object's map `plain` (T-P2-158)", () => {
  it("a `Record` reference, a `Record` alias, an index signature and `Readonly<Record>` are plain; `Map` and `ReadonlyMap` are not", { timeout: 120000 }, async () => {
    const { fn } = await extract(true)
    for (const name of ["recordParam", "aliasParam", "sigParam", "readonlyParam"]) {
      expect(fn(name)?.params[0]!.type, name).toEqual(PLAIN)
      expect(fn(name)?.result, name).toEqual(PLAIN)
    }
    for (const name of ["mapParam", "aliasMapParam"]) {
      expect(fn(name)?.params[0]!.type, name).toEqual(MAP)
      expect(fn(name)?.params[0]!.type, name).not.toHaveProperty("plain")
    }
  })
})

describe("plain-object reads lower as modelled reads (T-P2-158)", () => {
  it("an element read at a string key extracts; at a number key it is refused TSL-E214 at the key", { timeout: 120000 }, async () => {
    const { status, diagnosticsAt, fn } = await extract(true)
    expect(status("stringKey")).toBe("extracted:")
    expect(status("literalKey")).toBe("extracted:")
    expect(JSON.stringify(fn("stringKey")?.body)).toContain('"k":"index"')
    expect(status("numberKey")).toBe("refused:TSL-E214")
    const refusal = diagnosticsAt("numberKey")
    expect(refusal.map((d) => d.code)).toEqual(["TSL-E214"])
    expect(refusal[0]!.message).toContain("at a key that is not a string")
  })

  it("with `noUncheckedIndexedAccess` on, a property read is typed by the checker (`V | undefined`)", { timeout: 120000 }, async () => {
    const { status, fn } = await extract(true)
    expect(status("fieldTakesAbsent")).toBe("extracted:")
    expect(JSON.stringify(fn("fieldTakesAbsent")?.body)).toContain('"name":"foo","optionalChain":false,"type":{"k":"option","some":{"k":"num"},"none":"undef"}')
  })

  it("with it off, a property read whose use takes `undefined` is option-typed, and one whose use needs the value is refused TSL-E246", { timeout: 120000 }, async () => {
    const { status, fn, diagnosticsAt } = await extract(false)
    expect(status("fieldTakesAbsent")).toBe("extracted:")
    const body = JSON.stringify(fn("fieldTakesAbsent")?.body)
    expect(body).toContain('"name":"foo","optionalChain":false,"type":{"k":"option","some":{"k":"num"},"none":"undef"}')
    expect(status("fieldNeedsValue")).toBe("refused:TSL-E246")
    expect(diagnosticsAt("fieldNeedsValue").map((d) => d.code)).toEqual(["TSL-E246"])
  })
})

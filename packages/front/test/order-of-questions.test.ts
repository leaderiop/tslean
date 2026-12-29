import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import type { TsirProgram } from "@ts-lean/tsir"
import { extractProgram } from "../src/extract.ts"
import { startCheckersWith } from "../src/tsapi.ts"
import { reversedFirst } from "./support/asked-before.ts"
import { programConfig } from "./support/program-config.ts"

/** T-P6-605: the TSIR of a program does not depend on what the checker was asked before. Each program is extracted twice, the second time
 * from a checker that was already asked for every symbol, type and called signature of it, from the last node to the first. */

const root = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
afterEach(() => startCheckersWith(undefined))

async function twice(tsconfig: string, repoRoot = root): Promise<readonly [readonly unknown[], readonly unknown[], number]> {
  const extract = async (): Promise<readonly unknown[]> => {
    const { program, outcomes } = await extractProgram(tsconfig, { repoRoot })
    return [program.modules, outcomes]
  }
  const plain = await extract()
  const asked = reversedFirst()
  startCheckersWith(asked.start)
  return [plain, await extract(), asked.questions()]
}

/** The tags of the unions with this name, in their order. */
const variantsOf = (modules: TsirProgram["modules"], name: string | RegExp): readonly string[] =>
  modules.flatMap((module) => module.types.flatMap((type) => (type.k === "union" && (typeof name === "string" ? type.name === name : name.test(type.name)) ? [type.variants.map(({ tag }) => String(tag)).join(" ")] : [])))

describe("the order of the questions", () => {
  it.each(["missing-answers", "overloaded-functions", "mono-inference", "callback-place", "class-heritage", "types", "expr", "lambda"])("changes nothing in %s", async (fixture) => {
    const [plain, reversed, questions] = await twice(`packages/front/test/fixtures/${fixture}/tsconfig.json`)
    expect(questions).toBeGreaterThan(200)
    expect(reversed).toEqual(plain)
  }, 60_000)

  // T-P6-619: the variants of a union from a schema, and the place of their records, were in the order of the numbers that the checker gives its types.
  it.each([
    ["fixtures/tsconfig.json", "ValueRef", "ActionRef LiteralRef ResourceRef SubjectIdRef SubjectRef"],
    ["packages/front/test/fixtures/schema-union-text-mapper/tsconfig.json", "AB", "pa pb"],
    ["packages/translate/test/fixtures/schema-nested-record/tsconfig.json", "CU", "C D"],
    ["packages/translate/test/fixtures/schema-tagged-struct/tsconfig.json", "CU", "C Y"],
  ])("changes nothing in %s, where the union %s is from a schema", async (tsconfig, name, variants) => {
    const [plain, reversed] = await twice(tsconfig)
    expect(reversed).toEqual(plain)
    expect(new Set(variantsOf(plain[0] as TsirProgram["modules"], name))).toEqual(new Set([variants]))
  }, 180_000)

  it("the variants of a union are as its alias writes them; those that a schema brings, and those of a union that nothing writes, by name", async () => {
    const dir = mkdtempSync(join(tmpdir(), "tsl-order-"))
    try {
      symlinkSync(join(root, "node_modules"), join(dir, "node_modules"))
      writeFileSync(join(dir, "package.json"), `{"type":"module"}`)
      writeFileSync(join(dir, "a.ts"), `import * as Schema from "effect/Schema"
export type Written = { readonly k: "z"; readonly v: number } | { readonly k: "a"; readonly v: string } | { readonly k: "m" }
const Q = Schema.Struct({ _tag: Schema.Literal("q"), v: Schema.Number })
const B = Schema.Struct({ _tag: Schema.Literal("b"), w: Schema.Number })
const FromSchema = Schema.Union([Q, B])
export type FromSchema = typeof FromSchema.Type
export type Left = Exclude<{ readonly k: "x" } | { readonly k: "b"; readonly v: number } | { readonly k: "B"; readonly w: string }, { readonly k: "x" }>
export const left = (x: Left): string => x.k
export const nothing = (flag: number) => (flag > 1 ? { t: "y" as const, v: 1 } : flag > 0 ? { t: "c" as const, w: 2 } : { t: "n" as const, u: 3 })
export const written = (x: Written): string => x.k
export const schema = (x: FromSchema): string => x._tag
`)
      writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { strict: true, exactOptionalPropertyTypes: true, target: "es2024", module: "nodenext", noEmit: true, skipLibCheck: true, types: [] }, files: ["a.ts"] }))
      const [plain, reversed] = await twice(join(dir, "tsconfig.json"), dir)
      expect(reversed).toEqual(plain)
      const modules = plain[0] as TsirProgram["modules"]
      expect([variantsOf(modules, "Written"), variantsOf(modules, "FromSchema"), variantsOf(modules, /^UnionCNY/)]).toEqual([["z a m"], ["b q"], ["c n y"]])
      // Two tags spell one name here, and the first by name keeps it: no node of the alias writes the one before the other.
      expect(modules.flatMap(({ types }) => types.flatMap((type) => (type.k === "union" && type.name === "Left" ? type.variants.map(({ tag, record }) => [tag, record]) : [])))).toEqual([["b", "t:a.ts#LeftB"], ["B", expect.stringMatching(/^t:a\.ts#LeftB-[0-9a-f]{12}$/)]])
    } finally {
      rmSync(dir, { recursive: true })
    }
  }, 60_000)

  it("a call whose overload has another parameter there is refused in both, though `z.k` has a symbol only when it is asked from the end", async () => {
    const dir = mkdtempSync(join(tmpdir(), "tsl-order-"))
    try {
      writeFileSync(join(dir, "a.ts"), `type A = { readonly k: "a"; readonly v: number }
type B = { readonly k: "b"; readonly v: string }
function two(f: (x: A) => number): number
function two(f: (x: B, z: A) => string): string
function two(f: (x: never, z: never) => number | string): number | string { return typeof f === "function" ? 1 : "s" }
export const p = two((x, z) => x.v + z.k)
`)
      for (const noImplicitAny of [true, false]) {
        writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { strict: true, noImplicitAny, noUncheckedIndexedAccess: true, target: "es2022", module: "nodenext", moduleResolution: "nodenext", noEmit: true, types: [] }, files: ["a.ts"] }))
        startCheckersWith(undefined)
        const [plain, reversed] = await twice(join(dir, "tsconfig.json"), dir)
        for (const [, outcomes] of [plain, reversed]) expect(outcomes).toContainEqual(expect.objectContaining({ decl: "v:a.ts#p", status: "refused" }))
      }
    } finally {
      rmSync(dir, { recursive: true })
    }
  }, 60_000)
})

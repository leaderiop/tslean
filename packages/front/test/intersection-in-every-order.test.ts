import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import type { TsirField } from "@ts-lean/tsir"
import { extractProgram } from "../src/extract.ts"
import { programConfig } from "./support/program-config.ts"

/** T-P6-492: `A & B` and `B & A` are one type, so each order of the members has the same outcome and the same field.
 * (Where the checker itself reads the field otherwise in another order, the field follows it: `AS_READ`.)
 * `packages/translate/test/intersection-in-every-order.test.ts` runs functions that read such a field. */

const scratch: string[] = []
afterAll(() => {
  for (const d of scratch) rmSync(d, { recursive: true, force: true })
})

const LIT = { k: "lit", value: "a" }
const NUM = { k: "num" }
const ONE = { k: "lit", value: 1 }
const undef = (some: object): object => ({ k: "option", some, none: "undef" })
const required = (type: object): object => ({ name: "f", type, optional: false })
const optional = (type: object): object => ({ name: "f", type, optional: true })
const orUndefined = (type: object): object => ({ ...optional(type), admitsUndefined: true })
const E108 = "TSL-E108"
const E116 = "TSL-E116"
/** The members, and the field with and without `exactOptionalPropertyTypes`: a field, the one of an interface with this member alone, or the code of a
 * refusal. */
type Row = readonly [members: readonly string[], exact: object | string, loose?: object | string]
/** With the option the checker reads the field as `| undefined` in some orders of the members, though one of them allows none: the field has the type
 * of its read in each order. */
const AS_READ = "as read"
const ROWS: readonly Row[] = [
  // The narrowest type and the strictest presence are of two members.
  [[`f: "a"`, `f: string`, `f?: "a"`], required(LIT)],
  [[`f: string`, `f?: "a"`], required(LIT)],
  [[`f?: 1`, `f?: number`, `f: number | string`], required(ONE)],
  [[`f?: 1`, `f: number | undefined`], required(undef(ONE))],
  [[`f?: 1`, `f: number | undefined`, `f: 1 | 2`], AS_READ, required(ONE)],
  [[`f?: 1 | undefined`, `f: number | undefined`, `f?: 1 | 2`], required(undef(ONE))],
  [[`f?: number`, `f: number | null`], required(NUM)],
  [[`f: number | undefined`, `f: number | null`], required(NUM)],
  [[`f: 1 | null`, `f: number | null | undefined`], required({ k: "option", some: ONE, none: "null" })],
  // All of them are optional.
  [[`f?: 1`, `f?: number | undefined`], optional(ONE), orUndefined(ONE)],
  [[`f?: 1 | undefined`, `f?: number`], optional(ONE), orUndefined(ONE)],
  [[`f?: 1 | undefined`, `f?: number | undefined`, `f?: 1 | 2 | undefined`], orUndefined(ONE)],
  // `unknown` holds every value, `undefined` too.
  [[`f: unknown`, `f?: 1`], required(undef(ONE))],
  [[`f?: unknown`, `f?: 1 | undefined`], orUndefined(ONE)],
  [[`f?: unknown`, `f: 1`], required(ONE)],
  // Nothing but `undefined`: a field of that type alone is refused too.
  [[`f?: undefined`, `f?: undefined`], E116],
  [[`f?: undefined`, `f: number | undefined`], E116],
  [[`f?: undefined`, `f?: number | undefined`], E116],
  // `void` holds `undefined`, and more.
  [[`f: void`, `f: undefined`], required({ k: "undef" })],
  [[`f: void`, `f: void`], required({ k: "void" })],
  [[`f?: 1`, `f: void`], E108],
  [[`f: undefined`, `f: 1`], E108],
  [[`f: undefined`, `f: number | null`], E108],
  // `null` stays, whatever becomes of `undefined`.
  [[`f: 1 | null | undefined`, `f: number | null`], required({ k: "option", some: ONE, none: "null" })],
  [[`f?: 1 | null`, `f: number | null | undefined`], required({ k: "option", some: ONE, none: "both" })],
  [[`f?: 1 | null`, `f: number | null`], required({ k: "option", some: ONE, none: "null" })],
  [[`f?: 1 | null`, `f?: number | null | undefined`], optional({ k: "option", some: ONE, none: "both" }), orUndefined({ k: "option", some: ONE, none: "both" })],
  [[`f?: 1 | null | undefined`, `f?: number | null`], optional({ k: "option", some: ONE, none: "both" }), orUndefined({ k: "option", some: ONE, none: "both" })],
  [[`f?: 1`, `f?: number | null`], optional(ONE), orUndefined(ONE)],
  // Each type is one of the other: nobody can say which is the narrower.
  [[`f: One`, `f: Same`], E108],
  // A reference.
  [[`f?: One`, `f?: Some`], `f?: One`],
  [[`f?: One | undefined`, `f?: Some`], `f?: One`, `f?: One | undefined`],
  [[`f?: One`, `f: Some`], `f: One`],
  [[`f?: One`, `f: Some | undefined`], `f: One | undefined`],
  // A list and a function.
  [[`f?: readonly 1[]`, `f: readonly number[]`], required({ k: "array", elem: ONE, readonly: true })],
  [[`f?: (x: number) => 1`, `f: (x: number) => number`], required({ k: "fn", params: [NUM], result: ONE, throws: null })],
  // No member has the narrowest type.
  [[`f: "a" | "b"`, `f: "b" | "c"`], E108],
  [[`f: string`, `f: number`, `f?: string | number`], E108],
  [[`f: { readonly a: number }`, `f: { readonly b: number }`], E108],
  [[`f?: true`, `f: boolean`, `f?: boolean | undefined`], AS_READ, required({ k: "lit", value: true })],
  [[`f?: "a"`, `f: "a" | "b"`, `f?: "a" | "b" | undefined`], AS_READ, required(LIT)],
  [[`f?: 1`, `f: number`, `f?: number | undefined`], required(ONE)],
  // Four members.
  [[`f?: number | undefined`, `f: string | number`, `f?: 1`, `f: number`], required(ONE)],
]
const orders = <T>(all: readonly T[]): readonly (readonly T[])[] => (all.length < 2 ? [all] : all.flatMap((one, i) => orders(all.filter((_, j) => j !== i)).map((rest) => [one, ...rest])))

interface Outcomes {
  /** The field of the parameter of each order, or the codes of its refusal. */
  readonly given: readonly unknown[]
  readonly wanted: unknown
  /** The field as each order reads it. */
  readonly read: readonly object[]
}
async function outcomes(exact: boolean): Promise<(row: number) => Outcomes> {
  const dir = mkdtempSync(join(tmpdir(), "intersection-order-"))
  scratch.push(dir)
  const wanted = ROWS.map(([, whenExact, whenLoose = whenExact]) => (exact ? whenExact : whenLoose))
  const isMember = (want: object | string): boolean => typeof want === "string" && !want.startsWith("TSL-") && want !== AS_READ
  const text = ROWS.map(([members], i) => [
    ...members.map((member, j) => `interface M${i}_${j} { readonly ${member} }`),
    ...orders(members.map((_, j) => `M${i}_${j}`)).flatMap((order, k) => [
      `export const g${i}_${k} = (x: ${order.join(" & ")}): number => 1`,
      ...(wanted[i] === AS_READ ? [`export const r${i}_${k} = (x: ${order.join(" & ")}) => x.f`] : []),
    ]),
    ...(isMember(wanted[i]!) ? [`interface W${i} { readonly ${wanted[i] as string} }`, `export const w${i} = (x: W${i}): number => 1`] : []),
  ].join("\n"))
  writeFileSync(join(dir, "input.ts"), ["interface One { readonly a: 1 }", "interface Same { readonly a: 1 }", "interface Some { readonly a: number }", ...text].join("\n"))
  writeFileSync(join(dir, "tsconfig.json"), programConfig({ files: ["input.ts"], compilerOptions: { strict: true, module: "nodenext", target: "es2022", types: [], exactOptionalPropertyTypes: exact } }))
  const { program, outcomes } = await extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir })
  const [module] = program.modules
  const fieldOf = (name: string): unknown => {
    const type = module!.functions.find((f) => f.name === name)?.params[0]!.type
    if (type === undefined) return outcomes.find((o) => o.decl.endsWith(`#${name}`))!.codes.join()
    const record = module!.types.find((t) => type.k === "ref" && t.id === type.decl)
    return (record as unknown as { readonly fields: readonly TsirField[] }).fields[0]
  }
  return (row) => ({ given: orders(ROWS[row]![0]).map((_, k) => fieldOf(`g${row}_${k}`)), wanted: isMember(wanted[row]!) ? fieldOf(`w${row}`) : wanted[row], read: orders(ROWS[row]![0]).flatMap((_, k) => module!.functions.find((f) => f.name === `r${row}_${k}`)?.result ?? []).map(required) })
}

/** An argument that holds `undefined` makes `T` and `T | undefined` one type; so does the field, in both orders. */
it.each([["f: T | undefined", "f: T"], ["f: T", "f: T | undefined"]])("the argument of a type parameter holds `undefined`: %s & %s", async (a, b) => {
  const dir = mkdtempSync(join(tmpdir(), "intersection-order-"))
  scratch.push(dir)
  writeFileSync(join(dir, "input.ts"), `const g = <T,>(v: { readonly ${a} } & { readonly ${b} }): number => (v.f === undefined ? 1 : 2)\nexport const u = (f: string | undefined): number => g<string | undefined>({ f })\n`)
  writeFileSync(join(dir, "tsconfig.json"), programConfig({ files: ["input.ts"], compilerOptions: { strict: true, module: "nodenext", target: "es2022", types: [] } }))
  const { program: { modules: [module], diagnostics } } = await extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir })
  expect(diagnostics).toEqual([])
  expect(module!.types.map((t) => (t as unknown as { readonly fields: readonly TsirField[] }).fields)).toEqual(module!.types.map(() => [required(undef({ k: "str" }))]))
})

it("an alias and what is of its type have one record, with the field as it is read", async () => {
  const dir = mkdtempSync(join(tmpdir(), "intersection-order-"))
  scratch.push(dir)
  writeFileSync(join(dir, "input.ts"), "export type A = { readonly f?: true } & { readonly f?: boolean | undefined } & { readonly f: boolean }\nexport const g = (x: A) => x.f\n")
  writeFileSync(join(dir, "tsconfig.json"), programConfig({ files: ["input.ts"], compilerOptions: { strict: true, module: "nodenext", target: "es2022", types: [], exactOptionalPropertyTypes: true } }))
  const { program: { modules: [module] } } = await extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir })
  expect(module!.functions.map((f) => f.result)).toEqual([undef({ k: "lit", value: true })])
  expect(module!.types.filter((t) => t.name.startsWith("Merged")).map((t) => (t as unknown as { readonly fields: readonly TsirField[] }).fields)).toEqual([[required(undef({ k: "lit", value: true }))]])
})

describe.each([["with", true], ["without", false]] as const)("an intersection has one outcome in every order of its members (T-P6-492), %s exactOptionalPropertyTypes", (_, exact) => {
  const extracted = outcomes(exact)
  it.each(ROWS.map(([members], i) => [members.join(" & "), i] as const))("%s", async (_, i) => {
    const { given, wanted, read } = (await extracted)(i)
    if (wanted === AS_READ) {
      expect(read).toHaveLength(given.length)
      expect(given).toEqual(read)
      // (Both are there: a row of one type belongs to the others.)
      expect(new Set(given.map((field) => JSON.stringify(field))).size).toBe(2)
    } else expect(given).toEqual(orders(ROWS[i]![0]).map(() => wanted))
  })
})

import { mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { extractTypeValid } from "../src/extract.ts"
import { memoInTests } from "./support/extract-cache.ts"
import { programConfig } from "./support/program-config.ts"

/* A getter is code: `class C { get x() { return Math.random() } }` answers otherwise at each read, and a field of the model does not. So a type with one
 * is refused TSL-E310 by whatever way the type reaches it, as in the record alone (T-P6-811). */

const HEAD = `export class C { get x(): number { return Math.random() } }
export class Both { private v = 1; get x(): number { return this.v } set x(v: number) { this.v = v } }
export class OnlySet { set x(v: number) { Math.abs(v) } }
export class Auto { accessor x: number = 1 }
export class Beside { readonly w: number = 1; get x(): number { return Math.random() } }
export class Of<T> { readonly t?: T; get x(): number { return Math.random() } }
export class ValueOf { readonly w: number = 1; valueOf(): number { return Math.random() } }
export class ToString { readonly w: number = 1; toString(): string { return String(Math.random()) } }
export class ToPrimitive { readonly w: number = 1; [Symbol.toPrimitive](): number { return Math.random() } }
export declare class Ambient { get x(): number }
export interface G { get x(): number; readonly w: number }
export interface Box<T> { readonly v: T }
export interface Plain { readonly x: number }
export interface Z { readonly z: number }
export const literal = { get x(): number { return Math.random() }, w: 1 }
`
/** The type of the parameter of `f`, what stands before it, and the type that the message names. */
const REFUSED: readonly (readonly [type: string, named: string, before?: string])[] = [
  ["Plain & C", "C.x"],
  ["C & Wider", "C.x", "export interface Wider { readonly x?: number; readonly z: number }"],
  ["Sub & Plain", "Sub.x", "export class Sub extends C { readonly s: number = 1 }"],
  ["C & VX", "C.x", "export interface VX { readonly v: number; readonly x?: number }"],
  ["Both & Z", "Both.x"],
  ["OnlySet & Z", "OnlySet.x"],
  ["Auto & Z", "Auto.x"],
  ["Of<number> & Z", "Of<number>.x"],
  ["ValueOf & Z", "ValueOf.valueOf"],
  ["ToString & Z", "ToString.toString"],
  ["ToPrimitive & Z", "ToPrimitive.[toPrimitive]"],
  ["Ambient & Z", "Ambient.x"],
  ["G & Z", "G.x"],
  ["{ get x(): number } & Z", "{ readonly x: number; }.x"],
  ["typeof literal & Z", "{ readonly x: number; w: number; }.x"],
  [`Pick<C, "x">`, `Pick<C, "x">.x`],
  [`Omit<Beside, "w">`, `Omit<Beside, "w">.x`],
  ["Partial<C>", "Partial<C>.x"],
  ["Required<C>", "Required<C>.x"],
  ["Readonly<Both>", "Readonly<Both>.x"],
  ["Readonly<Auto>", "Readonly<Auto>.x"],
  ["Readonly<OnlySet>", "Readonly<OnlySet>.x"],
  ["Readonly<G>", "Readonly<G>.x"],
  ["{ readonly [K in keyof C]: C[K] }", ".x"],
  ["{ readonly [K in keyof C as K]: C[K] }", ".x"],
  ["{ readonly [K in keyof (C & Z)]: (C & Z)[K] }", ".x"],
  ["Readonly<C> & Z", "Readonly<C>.x"],
  [`Box<Pick<C, "x">>`, `Pick<C, "x">.x`],
  ["J", "J.x", `export interface J extends Pick<C, "x"> { readonly z: number }`],
  ["J", "J.x", "export interface J extends C { readonly z: number }"],
  [`{ readonly kind: "p"; get x(): number } | { readonly kind: "q"; readonly x: number }`, ".x"],
  [`{ get kind(): "p"; readonly x: number } | { readonly kind: "q"; readonly x: number }`, ".kind"],
  [`{ readonly kind: "p"; valueOf(): number } | { readonly kind: "q"; readonly x: number }`, ".valueOf"],
  ["Kind | { readonly kind: \"q\" }", "Kind.kind", `export class Kind { get kind(): "p" { return "p" } }`],
  ["Kind | { readonly kind: \"q\" }", "Kind.x", `export class Kind { readonly kind = "p"; get x(): number { return 1 } set x(v: number) { Math.abs(v) } }`],
  ["Kind | { readonly kind: \"q\" }", "Kind.valueOf", `export class Kind { readonly kind = "p"; valueOf(): number { return 1 } }`],
  ["{ get x(): number; readonly a: string } | { readonly x: number; readonly b: string }", ".x"],
]
/** A class that the lowering admits has the record of its fields, as where it stands alone (T-P6-813): the fields of all the records that the type leads to, without a tag, and what is written before `f`. */
const OF_CLASSES: readonly (readonly [type: string, fields: string, before?: string])[] = [
  ["C & Z", "z"],
  ["Z & C", "z"],
  ["Beside & Z", "w z"],
  ["readonly (C & Z)[]", "z"],
  ["Map<string, C & Z>", "z"],
  ["Box<C & Z>", "v z"],
  ["{ readonly p: C & Z }", "p z"],
  ["(C & Z) | undefined", "z"],
  ["() => C & Z", "z"],
  ["InstanceType<typeof C> & Z", "z"],
  ["J", "z", "export type J = C & Z"],
  ["C & Beside", "w"],
  // A method stays a field of type `() => number`, as it was.
  ["Meth & Z", "m z", "export class Meth { m(): number { return 1 } get x(): number { return 2 } }"],
  ["Priv & Z", "shown v z", "export class Priv { readonly v: number = 1; private get x(): number { return 2 } shown(): number { return this.x } }"],
  ["Sub & Z", "s z", "export class Sub extends C { readonly s: number = 1 }"],
  [`Kind | { readonly kind: "q"; readonly w: number }`, "w", `export class Kind { readonly kind = "p"; get x(): number { return Math.random() } }`],
  [`Sub | { readonly kind: "q" }`, "s", `export class Kind { readonly kind = "p"; get x(): number { return Math.random() } }\nexport class Sub extends Kind { readonly s: number = 1 }`],
]
/** Types that leave the getter out, or that say of the member no more than that it is a number. */
const ACCEPTED = [`Pick<Beside, "w">`, `Omit<Beside, "x">`, `{ readonly [K in "x"]: C[K] }`, "Record<keyof C, number>", `C["x"]`, `Pick<Map<string, number>, "size">`] as const

const said = memoInTests(async () => {
  const root = mkdtempSync(join(tmpdir(), "tsl-getters-"))
  const files = [...REFUSED, ...ACCEPTED.map((type) => [type, "", ""] as const), ...OF_CLASSES.map(([type, , before = ""]) => [type, "", before] as const)].map(([type, , before = ""], i) => {
    writeFileSync(join(root, `form-${i}.ts`), `${HEAD}${before}\nexport const f = (o: ${type}): number => 1\n`)
    return `form-${i}.ts`
  })
  writeFileSync(join(root, "package.json"), `{"type":"module"}`)
  // For ESNext the field with `accessor` stays as it is, which Node does not read (TSL-E015).
  writeFileSync(join(root, "tsconfig.json"), programConfig({ compilerOptions: { target: "ES2024", lib: ["ESNext"], types: [], strict: true, module: "esnext", moduleResolution: "bundler", noEmit: true }, files }))
  const { program, outcomes } = await extractTypeValid(join(root, "tsconfig.json"), { repoRoot: root })
  const types = new Map(program.modules.flatMap((module) => module.types).map((type) => [type.id as string, type]))
  /** The names of the fields of every record that the parameter of `f` leads to. */
  const fieldsOf = (file: string): readonly string[] => {
    const [met, names] = [new Set<string>(), new Set<string>()]
    const walk = (value: unknown): void => {
      if (typeof value !== "object" || value === null) return
      const { k, decl } = value as { readonly k?: string; readonly decl?: string }
      const type = k === "ref" && decl !== undefined && !met.has(decl) ? types.get(decl) : undefined
      if (type !== undefined) {
        met.add(decl!)
        if (type.k === "record") for (const field of type.fields) names.add(field.name)
        for (const variant of type.k === "union" ? type.variants : []) walk({ k: "ref", decl: variant.record })
        walk(type)
      }
      for (const inner of Object.values(value)) walk(inner)
    }
    walk(program.modules.find(({ path }) => path === file)?.functions.find(({ id }) => id === `v:${file}#f`)?.params)
    return [...names].sort()
  }
  return files.map((file) => ({
    fields: fieldsOf(file),
    codes: outcomes.find(({ decl }) => decl === `v:${file}#f`)?.codes,
    says: program.diagnostics.filter(({ span, code }) => span.file === file && code === "TSL-E310" && span.line > 15).map(({ message }) => message).join("\n"),
  }))
})

describe("a getter is no field of a record (T-P6-811)", { timeout: 120_000 }, () => {
  it.each(REFUSED.map(([type, named, before = ""], i) => [type, before, named, i] as const))("`%s` is refused %s", async (_, __, named, i) => {
    const { codes, says } = (await said())[i]!
    expect(codes).toEqual(["TSL-E310"])
    expect(says).toContain(`${named} is an accessor/valueOf member`)
  })
  it.each(ACCEPTED.map((type, i) => [type, i] as const))("`%s` is accepted", async (_, i) => {
    expect((await said())[REFUSED.length + i]!.codes).toEqual([])
  })
  it.each(OF_CLASSES.map(([type, fields, before = ""], i) => [type, fields, before, i] as const))("`%s` is accepted with the fields %s %s", async (_, expected, __, i) => {
    const { codes, fields } = (await said())[REFUSED.length + ACCEPTED.length + i]!
    expect(codes).toEqual([])
    expect(fields.filter((name) => name !== "kind").join(" ")).toBe(expected)
  })
})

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
  ["C & Z", "C.x"],
  ["Z & C", "C.x"],
  ["Plain & C", "C.x"],
  ["Both & Z", "Both.x"],
  ["OnlySet & Z", "OnlySet.x"],
  ["Auto & Z", "Auto.x"],
  ["Beside & Z", "Beside.x"],
  ["Of<number> & Z", "Of<number>.x"],
  ["ValueOf & Z", "ValueOf.valueOf"],
  ["ToString & Z", "ToString.toString"],
  ["ToPrimitive & Z", "ToPrimitive.[toPrimitive]"],
  ["Ambient & Z", "Ambient.x"],
  ["G & Z", "G.x"],
  ["{ get x(): number } & Z", "{ readonly x: number; }.x"],
  ["typeof literal & Z", "{ readonly x: number; w: number; }.x"],
  ["readonly (C & Z)[]", "C.x"],
  ["Map<string, C & Z>", "C.x"],
  ["Box<C & Z>", "C.x"],
  ["{ readonly p: C & Z }", "C.x"],
  ["(C & Z) | undefined", "C.x"],
  ["() => C & Z", "C.x"],
  ["InstanceType<typeof C> & Z", "C.x"],
  ["J", "C.x", "export type J = C & Z"],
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
  ["{ get x(): number; readonly a: string } | { readonly x: number; readonly b: string }", ".x"],
]
/** Types that leave the getter out, or that say of the member no more than that it is a number. */
const ACCEPTED = [`Pick<Beside, "w">`, `Omit<Beside, "x">`, `{ readonly [K in "x"]: C[K] }`, "Record<keyof C, number>", `C["x"]`, `Pick<Map<string, number>, "size">`] as const

const said = memoInTests(async () => {
  const root = mkdtempSync(join(tmpdir(), "tsl-getters-"))
  const files = [...REFUSED, ...ACCEPTED.map((type) => [type, "", ""] as const)].map(([type, , before = ""], i) => {
    writeFileSync(join(root, `form-${i}.ts`), `${HEAD}${before}\nexport const f = (o: ${type}): number => 1\n`)
    return `form-${i}.ts`
  })
  writeFileSync(join(root, "package.json"), `{"type":"module"}`)
  writeFileSync(join(root, "tsconfig.json"), programConfig({ compilerOptions: { target: "ESNext", lib: ["ESNext"], types: [], strict: true, module: "esnext", moduleResolution: "bundler", noEmit: true }, files }))
  const { program, outcomes } = await extractTypeValid(join(root, "tsconfig.json"), { repoRoot: root })
  return files.map((file) => ({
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
})

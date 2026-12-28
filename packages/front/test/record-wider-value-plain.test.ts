import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { extractTypeValid } from "../src/extract.ts"
import { memoInTests } from "./support/extract-cache.ts"
import { programConfig } from "./support/program-config.ts"
import { shareChecker } from "./support/kept-checker.ts"

shareChecker()

/* T-P6-69: a value whose type is a record with a key beyond the fields of an interface, alias or object record type,
 * flowing to a position of that type. TypeScript does not excess-check a value that is not a fresh literal, so
 * `const o = { x, y: 2, z: 3 }; return o` type-checks as an `IPt`. The decision (the task's handoff): the front end keeps
 * extracting it, the translation converts it to the record at the flow (D-02), and DRT compares a plain object at a
 * declared plain record type by its declared fields (EL-COMP-009 §8.3; packages/drt/test/record-wider-value-plain.test.ts,
 * packages/cli/test/drt-record-wider-value-plain.test.ts). The keys the record drops are never read by verified code:
 * R-Exact refuses every reflective read of a value that is not exact (EL-COMP-007 §6), pinned here. A record CLASS target
 * stays refused TSL-E214 (T-P6-67): the model's value there is an instance, which a plain object is not. */

const SRC = `export interface IPt {
  readonly x: number
  readonly y: number
}
export type APt = { readonly x: number; readonly y: number }
export type W = { readonly x: number; readonly y: number; readonly z: number }
export interface Holder {
  readonly p: IPt
}
export type Shape = { readonly kind: "p"; readonly x: number; readonly y: number } | { readonly kind: "q"; readonly r: number }
export interface Kinded {
  readonly kind: string
}
export function takeI(p: IPt): number {
  return p.x
}
export function idI(p: IPt): IPt {
  return p
}
export function wideIface(n: number): IPt {
  const o = { x: n, y: 2, z: 3 }
  return o
}
export function wideAlias(n: number): APt {
  const o = { x: n, y: 2, z: 3 }
  return o
}
export function wideField(n: number): Holder {
  const o = { x: n, y: 2, z: 3 }
  return { p: o }
}
export function wideElement(n: number): readonly IPt[] {
  const o = { x: n, y: 2, z: 3 }
  return [o]
}
export function wideArgument(n: number): IPt {
  const o = { x: n, y: 2, z: 3 }
  return idI(o)
}
export function wideReadArgument(n: number): number {
  const o = { x: n, y: 2, z: 3 }
  return takeI(o)
}
export function wideBinding(w: W): number {
  const p: IPt = w
  return p.x
}
export function wideParam(w: W): IPt {
  return w
}
export function wideOption(w: W | undefined): IPt | undefined {
  return w
}
export function wideSpread(w: W): IPt {
  return { ...w }
}
export function wideArray(ws: readonly W[]): readonly IPt[] {
  return ws
}
export function wideNested(h: { readonly p: W }): Holder {
  return h
}
export function wideUnionBelow(h: { readonly s: Shape }): { readonly s: Kinded } {
  return h
}
export function wideConcat(ws: readonly W[]): readonly IPt[] {
  const ps: readonly IPt[] = []
  return ps.concat(ws)
}
export class Pt {
  readonly x: number = 0
  readonly y: number = 0
}
export function widePt(n: number): Pt {
  const o = { x: n, y: 2, z: 3 }
  return o
}
export function keysOfNarrowed(n: number): readonly string[] {
  const o = { x: n, y: 2, z: 3 }
  const p: IPt = o
  return Object.keys(p)
}
export function jsonOfNarrowed(n: number): string {
  const o = { x: n, y: 2, z: 3 }
  const p: IPt = o
  return JSON.stringify(p)
}
export function hasOwnOfNarrowed(n: number): boolean {
  const o = { x: n, y: 2, z: 3 }
  const p: IPt = o
  return Object.hasOwn(p, "z")
}
export function keysOfCopy(n: number): number {
  const o = { x: n, y: 2, z: 3 }
  const p: IPt = o
  const q = { ...p }
  return Object.keys(q).length
}
export function exactParam(p: IPt): IPt {
  return p
}
export function exactLocal(n: number): IPt {
  const o = { x: n, y: 2 }
  return o
}
export function exactAlias(p: APt): IPt {
  return p
}
export function exactArgument(p: IPt): IPt {
  return idI(p)
}
export function exactField(p: IPt): Holder {
  return { p }
}
export function exactElements(p: IPt): readonly IPt[] {
  return [p, { x: 1, y: 2 }]
}
export function exactFresh(n: number): IPt {
  return { x: n, y: 1 }
}
export function exactVariant(t: { readonly kind: "q"; readonly r: number }): Shape {
  return t
}
export function exactConcat(ps: readonly IPt[], qs: readonly IPt[]): readonly IPt[] {
  return ps.concat(qs)
}
`

const FLAGS = { strict: true, exactOptionalPropertyTypes: true, noUncheckedIndexedAccess: true, noEmit: true, module: "nodenext", moduleResolution: "nodenext", target: "es2022", types: [], lib: ["es2022"] }

const dirs: string[] = []
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
})

const extraction = memoInTests(async () => {
  const dir = mkdtempSync(join(tmpdir(), "tsl-record-wider-plain-"))
  dirs.push(dir)
  writeFileSync(join(dir, "input.ts"), SRC)
  writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: FLAGS, files: ["input.ts"] }))
  return extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
})

async function fixture() {
  const { program, outcomes } = await extraction()
  const outcome = (name: string) => outcomes.find((o) => o.decl === `v:input.ts#${name}`)
  const fn = (name: string) => (program.modules.find((m) => m.path === "input.ts") as TsirModule).functions.find((f) => f.name === name)
  const e214 = program.diagnostics.filter((d) => d.code === "TSL-E214" && d.span?.file === "input.ts")
  return { outcome, fn, e214 }
}

/** The source offset of `text` on the first line at or after the line containing `anchor`. */
function startOf(anchor: string, text: string): number {
  const lines = SRC.split("\n")
  const from = lines.findIndex((line) => line.includes(anchor))
  for (let i = from; i >= 0 && i < lines.length; i++) {
    const column = lines[i]!.indexOf(text)
    if (column >= 0) return lines.slice(0, i).reduce((n, l) => n + l.length + 1, 0) + column
  }
  throw new Error(`no ${text} after ${anchor}`)
}

/** The functions whose wider value lands at a declared plain record type, each at its own position or container. */
const WIDE = ["wideIface", "wideAlias", "wideField", "wideElement", "wideArgument", "wideReadArgument", "wideBinding", "wideParam", "wideOption", "wideSpread", "wideArray", "wideNested", "wideUnionBelow", "wideConcat"]
const EXACT = ["takeI", "idI", "exactParam", "exactLocal", "exactAlias", "exactArgument", "exactField", "exactElements", "exactFresh", "exactVariant", "exactConcat"]

describe("a value of a wider record type at an interface, alias or object record type is extracted and converted at the flow (T-P6-69)", () => {
  it("wideIface and its field, element, argument, binding, option, spread, array, nested, union and concat variants are extracted", { timeout: 120000 }, async () => {
    const { outcome, e214 } = await fixture()
    for (const name of WIDE) expect(outcome(name), name).toMatchObject({ status: "extracted", codes: [] })
    expect(e214.filter((d) => d.message.includes("flows to the"))).toHaveLength(1)
  })

  it("the value keeps its own type in TSIR: the translation converts it at the flow (D-02)", { timeout: 120000 }, async () => {
    const { fn } = await fixture()
    expect(fn("wideIface")?.result).toEqual({ k: "ref", decl: "t:input.ts#IPt" })
    const ret = fn("wideIface")?.body.at(-1) as { k: string; value: { k: string; type: { k: string; decl: string } } }
    expect(ret).toMatchObject({ k: "return", value: { k: "var" } })
    expect(ret.value.type.decl).not.toBe("t:input.ts#IPt")
  })

  it("a value of exactly the record's fields flows unchanged: a parameter, a literal-typed local, an alias of the same fields, a variant at its union", { timeout: 120000 }, async () => {
    const { outcome, fn } = await fixture()
    for (const name of EXACT) expect(outcome(name)?.status, name).toBe("extracted")
    expect(fn("exactParam")?.body).toMatchObject([{ k: "return", value: { k: "var", ref: "l:p", type: { k: "ref", decl: "t:input.ts#IPt" } } }])
    expect(fn("exactField")?.body).toMatchObject([{ k: "return", value: { k: "object", fields: [{ name: "p", value: { k: "var", ref: "l:p", type: { k: "ref", decl: "t:input.ts#IPt" } } }] } }])
  })

  it("no verified code reads a dropped key: each reflective read of the narrowed value is refused TSL-E305 (R-Exact)", { timeout: 120000 }, async () => {
    const { outcome } = await fixture()
    for (const name of ["keysOfNarrowed", "jsonOfNarrowed", "hasOwnOfNarrowed", "keysOfCopy"]) expect(outcome(name), name).toMatchObject({ status: "refused", codes: ["TSL-E305"] })
  })

  it("a record class target stays refused TSL-E214 at the value (T-P6-67): the model's value there is an instance", { timeout: 120000 }, async () => {
    const { outcome, e214 } = await fixture()
    expect(outcome("widePt")).toMatchObject({ status: "refused", codes: ["TSL-E214"] })
    const refusal = e214.find((d) => d.span?.start === startOf("function widePt(", "return o") + "return ".length)
    expect(refusal?.message).toContain("own property `z` flows to the class type Pt")
  })
})

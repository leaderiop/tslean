import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { extractTypeValid } from "../src/extract.ts"
import { OBJECT_PROTOTYPE_NAMES } from "../src/types/structural.ts"
import type { Extraction } from "./support/extract-cache.ts"

/** T-P6-144: a record field the object may inherit from `Object.prototype` is refused where the model could read it as
 * absent: `const v = (c: { hasOwnProperty?: … }) => c.hasOwnProperty === undefined` is `false` for `{}` in Node, and was
 * `(c.hasOwnProperty).isNone`, true, in Lean. */

const scratch: string[] = []
afterAll(() => {
  for (const d of scratch) rmSync(d, { recursive: true, force: true })
})

function project(lines: readonly string[]): Promise<Extraction> {
  const dir = mkdtempSync(join(tmpdir(), "tsl-object-prototype-"))
  scratch.push(dir)
  writeFileSync(join(dir, "tsconfig.json"), JSON.stringify({ compilerOptions: { target: "ES2022", lib: ["es2022"], strict: true, module: "ESNext", moduleResolution: "bundler", noEmit: true, types: [] }, include: ["src"] }))
  mkdirSync(join(dir, "src"))
  writeFileSync(join(dir, "src", "a.ts"), [...lines, ""].join("\n"))
  return extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
}

const outcome = (e: Extraction, decl: string): string | undefined => {
  const row = e.outcomes.find((o) => o.decl === decl)
  return row && [row.status, ...row.codes].join(" ")
}
/** `<line> <type> <field>` of each refusal of a field `Object.prototype` has; an unnamed type is `-`. */
const refusals = (e: Extraction): readonly string[] =>
  e.program.diagnostics.flatMap((d) => {
    const found = /(?:(\S+) is refused: )?field `(\S+)` (is optional|admits `undefined`) and `Object\.prototype`/.exec(d.message)
    return d.code === "TSL-E310" && found !== null ? [`${d.span.line} ${found[1] ?? "-"} ${found[2]}`] : []
  }).sort()

const NAMES = Object.getOwnPropertyNames(Object.prototype)
const FN = "(k: string) => boolean"

describe("an optional field named as an Object.prototype member (T-P6-144)", () => {
  it("knows every name the running Node has on Object.prototype", () => {
    expect([...OBJECT_PROTOTYPE_NAMES].sort()).toEqual([...NAMES].sort())
  })

  const read = (name: string, i: number): string => `export const r${i} = (c: C${i}): boolean => c[${JSON.stringify(name)}] === undefined`
  it.each<readonly [string, (field: string, i: number) => readonly string[]]>([
    ["interface", (field, i) => [`export interface C${i} { ${field} }`]],
    ["type literal", (field, i) => [`export type C${i} = { ${field} }`]],
    ["merged class", (field, i) => [`export interface C${i} { ${field} }`, `export class C${i} {}`]],
  ])("each name is refused, another is extracted: %s", async (_, declare) => {
    const names = [...NAMES, "own", "hasOwn"]
    const e = await project(names.flatMap((name, i) => [...declare(`readonly ${JSON.stringify(name)}?: ${FN}`, i), read(name, i)]))
    expect(names.map((name, i) => `${name} ${outcome(e, `v:src/a.ts#r${i}`)}`)).toEqual([...NAMES.map((name) => `${name} refused TSL-E310`), "own extracted", "hasOwn extracted"])
  })

  it("the field of the type is named and located, and its reader and caller are refused", async () => {
    const e = await project([
      "const pad = 1",
      `export interface C { readonly hasOwnProperty?: ${FN} }`,
      "const v = (c: C): boolean => c.hasOwnProperty === undefined",
      "export const w = (): boolean => v({})",
    ])
    expect(refusals(e)).toEqual(["2 C hasOwnProperty"])
    expect(e.program.diagnostics.map((d) => d.message).join("\n")).toContain("field `hasOwnProperty` is optional and")
    expect([outcome(e, "t:src/a.ts#C"), outcome(e, "v:src/a.ts#v")]).toEqual(["refused TSL-E310", "refused TSL-E310"])
    expect(outcome(e, "v:src/a.ts#w")).toMatch(/^refused/)
  })

  it.each<readonly [string, readonly string[], string]>([
    ["an inline object type", [`export const r = (c: { readonly hasOwnProperty?: ${FN} }): boolean => c.hasOwnProperty === undefined`], "1 - hasOwnProperty"],
    ["a field of a nested object type", [`export interface P { readonly c: { readonly hasOwnProperty?: ${FN} } }`, "export const r = (p: P): boolean => p.c.hasOwnProperty === undefined"], "1 - hasOwnProperty"],
    ["Partial of a required one", [`interface A { readonly hasOwnProperty: ${FN} }`, "export const r = (c: Partial<A>): boolean => c.hasOwnProperty === undefined"], "2 - hasOwnProperty"],
    ["an instance of a generic interface", [`export interface G<T> { readonly x: T; readonly hasOwnProperty?: ${FN} }`, "export const r = (c: G<number>): boolean => c.hasOwnProperty === undefined"], "2 - hasOwnProperty"],
    ["the field of a class", [`export class C { readonly hasOwnProperty?: ${FN} }`, "export const r = (c: C): boolean => c.hasOwnProperty === undefined"], "1 C hasOwnProperty"],
  ])("refused with its reader: %s", async (_, lines, expected) => {
    const e = await project(lines)
    expect(refusals(e)).toEqual([expected])
    expect(outcome(e, "v:src/a.ts#r")).toBe("refused TSL-E310")
  })

  // The rows of the types only: a function whose parameter is a union or an intersection maps it again (T-P6-147).
  it("the alias of a union is refused at its statement, for the member that is a type literal or an interface", async () => {
    const e = await project([
      `export interface A { readonly _tag: "a"; readonly n: number; readonly hasOwnProperty?: ${FN} }`,
      `export interface B { readonly _tag: "b"; readonly n: number }`,
      "export type U = A | B",
      `export type V = { readonly _tag: "a"; readonly toLocaleString?: ${FN} } | { readonly _tag: "b"; readonly n: number }`,
    ])
    expect(refusals(e)).toEqual(["1 A hasOwnProperty", "3 U hasOwnProperty", "4 V toLocaleString"])
    expect(["A", "B", "U", "V"].map((name) => outcome(e, `t:src/a.ts#${name}`))).toEqual(["refused TSL-E310", "typeOnly", "refused TSL-E310", "refused TSL-E310"])
  })

  it("a record refused for another cause keeps that refusal alone", async () => {
    const e = await project(["export interface R { readonly toLocaleString?: string; readonly f: (r: R) => number }"])
    expect(e.program.diagnostics.map((d) => d.code)).toEqual(["TSL-E109"])
  })

  it("the alias of an intersection is refused where it is optional in every member, and not where one requires it", async () => {
    const e = await project([
      `export type I = { readonly a: number } & { readonly hasOwnProperty?: ${FN} }`,
      `export type J = { readonly hasOwnProperty: ${FN} } & { readonly hasOwnProperty?: ${FN} }`,
    ])
    expect(refusals(e).map((line) => line.replace(/Merged\S+/, "Merged"))).toEqual(["1 Merged hasOwnProperty"])
    expect(["I", "J"].map((name) => outcome(e, `t:src/a.ts#${name}`))).toEqual(["refused TSL-E310", "typeOnly"])
  })
})

describe("a required field named as an Object.prototype member (T-P6-144)", () => {
  it("refused where it admits undefined, which an object without the key widens to", async () => {
    // Node: `u()` is false, for `e` inherits `toLocaleString`; the model filled the field with `none`.
    const e = await project([
      "export interface C { readonly toLocaleString: (() => string) | undefined }",
      "const v = (c: C): boolean => c.toLocaleString === undefined",
      "export const u = (): boolean => { const e = { n: 1 }; return v(e) }",
      "export const l = (c: { readonly toLocaleString: (() => string) | undefined }): boolean => c.toLocaleString === undefined",
    ])
    expect(refusals(e)).toEqual(["1 C toLocaleString", "4 - toLocaleString"])
    expect(e.program.diagnostics.map((d) => d.message).join("\n")).toContain("field `toLocaleString` admits `undefined` and")
    expect(["v", "u", "l"].map((name) => outcome(e, `v:src/a.ts#${name}`))).toEqual(["refused TSL-E310", "refused TSL-E217", "refused TSL-E310"])
  })

  it("kept where it does not: the object has its own, and one without the key does not become it", async () => {
    const e = await project([
      `export interface C { readonly hasOwnProperty: ${FN}; readonly constructor: number }`,
      "export const r = (c: C): number => c.constructor",
      `export const m = (): C => ({ hasOwnProperty: (k: string) => k === "a", constructor: 1 })`,
      "export interface N { readonly constructor: number | null }",
      "export const n = (c: N): boolean => c.constructor === null",
      `export interface R { readonly hasOwnProperty: ${FN} }`,
      "export const none = (): R => ({})",
    ])
    expect(refusals(e)).toEqual([])
    expect(["r", "m", "n"].map((name) => outcome(e, `v:src/a.ts#${name}`))).toEqual(["extracted", "extracted", "extracted"])
    expect(outcome(e, "v:src/a.ts#none")).toMatch(/^refused/)
  })
})

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { extractTypeValid } from "../src/extract.ts"
import type { Extraction } from "./support/extract-cache.ts"
import { programConfig } from "./support/program-config.ts"
import { shareChecker } from "./support/kept-checker.ts"

shareChecker()

/** T-P6-120: a class merged with an interface of its name has the record of both, and `new` builds the fields of the class
 * body only. A constructor that would return a record without a required field, or without an optional method that the
 * instance finds on its prototype, is refused, and its callers with it. */

const scratch: string[] = []
afterAll(() => {
  for (const d of scratch) rmSync(d, { recursive: true, force: true })
})

function project(lines: readonly string[]): Promise<Extraction> {
  const dir = mkdtempSync(join(tmpdir(), "tsl-merged-ctor-"))
  scratch.push(dir)
  writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { target: "ES2022", lib: ["es2022"], strict: true, module: "ESNext", moduleResolution: "bundler", noEmit: true, types: [] }, include: ["src"] }))
  mkdirSync(join(dir, "src"))
  writeFileSync(join(dir, "src", "a.ts"), [...lines, ""].join("\n"))
  return extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
}

const outcome = (e: Extraction, name: string): string | undefined => {
  const row = e.outcomes.find((o) => o.decl === `v:src/a.ts#${name}`)
  return row && [row.status, ...row.codes].join(" ")
}
/** `<line> <field>` of each refusal of the constructor of `C` for a field of its record that it does not build. */
const unbuilt = (e: Extraction): readonly string[] =>
  e.program.diagnostics.flatMap((d) => {
    const field = /class C constructor does not build (\S+), a field of the record t:src\/a\.ts#C /.exec(d.message)
    return d.code === "TSL-E121" && field !== null ? [`${d.span.line} ${field[1]}`] : []
  })
/** The field names of the record `C.constructor` returns, and those the declared record `C` requires. */
function built(e: Extraction): { readonly returned: readonly string[]; readonly required: readonly string[] } {
  const module = e.program.modules[0]!
  const last = module.functions.find((f) => f.name === "C.constructor")?.body.at(-1)
  const record = module.types.find((t) => t.id === "t:src/a.ts#C")
  if (last?.k !== "return" || last.value?.k !== "object" || record?.k !== "record") throw new Error("no constructor that returns the record of C")
  return { returned: last.value.fields.map((f) => f.name), required: record.fields.filter((f) => !f.optional).map((f) => f.name) }
}

const FIELD = ["export class C { readonly n: number", "  constructor(n: number) { this.n = n } }"]

describe("the constructor of a class merged with an interface (T-P6-120)", () => {
  it.each<readonly [string, readonly string[], string]>([
    ["no field in the class body", ["export interface C { readonly inner: number }", "export class C {}"], "2 inner"],
    ["a field and a constructor, located at the constructor", [...FIELD, "export interface C { readonly inner: number }"], "2 inner"],
    ["a field that holds undefined is required", ["export interface C { readonly inner: number | undefined }", "export class C {}"], "2 inner"],
    ["a field the interface inherits", ["interface B { readonly inner: number }", "export interface C extends B {}", "export class C {}"], "3 inner"],
    ["after an optional field", ["export interface C { readonly o?: number; readonly inner: number }", "export class C {}"], "2 inner"],
    ["the first of two", ["export interface C { readonly inner: number; readonly other: number }", "export class C {}"], "2 inner"],
    ["a method of the interface", ["export interface C { m(x: number): number }", "export class C {}"], "2 m"],
    ["a method of the class, which is not a field of the instance", ["export interface C {}", "export class C { m(x: number): number { return x } }"], "2 m"],
    ["an optional method of the class, which a read finds on the prototype", ["export interface C {}", "export class C { m?(): number { return 1 } }"], "2 m"],
    ["an optional method of the class beside a built field", ["export interface C {}", "export class C { readonly n: number = 1; m?(): number { return this.n } }"], "2 m"],
  ])("refused, naming the missing field: %s", async (_, lines, expected) => {
    const e = await project([...lines, `export const make = (): C => new C(${lines.includes(FIELD[0]!) ? "1" : ""})`, "export const ok = (c: C): C => c"])
    expect(unbuilt(e)).toEqual([expected])
    expect(["C.constructor", "make", "ok"].map((name) => outcome(e, name))).toEqual(["refused TSL-E121", "refused TSL-E217", "extracted"])
    expect(e.program.modules[0]!.functions.map((f) => f.name)).not.toContain("C.constructor")
  })

  it.each<readonly [string, readonly string[], readonly string[]]>([
    ["an optional field, absent as in the instance", ["export interface C { readonly inner?: number }", "export class C {}"], []],
    ["an optional method of the interface only, absent as in the instance", ["export interface C { m?(): number }", "export class C {}"], []],
    ["an optional field beside a built one", ["export interface C { readonly inner?: number }", "export class C { readonly n: number = 1 }"], ["n"]],
    ["a field both declare", ["export interface C { readonly n: number }", "export class C { readonly n: number = 1 }"], ["n"]],
    ["an empty interface", ["export interface C {}", "export class C { readonly n: number = 1 }"], ["n"]],
  ])("extracted with every required field: %s", async (_, lines, returned) => {
    const e = await project([...lines, "export const make = (): C => new C()"])
    expect(["C.constructor", "make"].map((name) => outcome(e, name))).toEqual(["extracted", "extracted"])
    expect(built(e)).toEqual({ returned, required: returned })
  })

  it("a field the constructor assigns and only the interface declares keeps its own cause", async () => {
    const e = await project(["export interface C { inner: number }", "export class C { constructor() { this.inner = 1 } }"])
    expect(outcome(e, "C.constructor")).toBe("refused TSL-E121")
    expect(unbuilt(e)).toEqual([])
    expect(e.program.diagnostics.map((d) => d.message)).toContainEqual(expect.stringContaining("class C constructor assigns inner, which is not a readonly field of the class"))
  })
})

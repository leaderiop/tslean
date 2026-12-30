import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { extractTypeValid } from "../src/index.ts"
import { programConfig } from "./support/program-config.ts"

/* T-P6-681: the contract of a constructor, a method and an accessor is read as that of a function is, and one that nothing reads is named. */

async function read(source: string) {
  const dir = mkdtempSync(join(tmpdir(), "tslean-member-specs-"))
  try {
    writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { target: "esnext", strict: true, module: "esnext", moduleResolution: "bundler", noEmit: true }, include: ["./a.ts"] }))
    writeFileSync(join(dir, "a.ts"), source)
    const { program, unreadRequires } = await extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir, schemaDomains: true })
    const [module] = program.modules
    return {
      read: Object.fromEntries(module!.functions.flatMap(({ name, specs }) => (specs === null ? [] : [[name, [specs.requires.length, specs.ensures.length]]]))),
      said: program.diagnostics.filter(({ code }) => /^TSL-E26/.test(code)).map(({ code, span, message }) => `${String(span.line)} ${code} ${message}`),
      unread: [...unreadRequires.keys()].map((id) => id.slice(id.indexOf("#") + 1)).sort(),
      module: module!,
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}
const no = "TSL-E261 Spec annotation is not attached to a function: "

describe("the contracts of members and the contracts that nothing reads (T-P6-681)", { timeout: 120_000 }, () => {
  it("those of a constructor, a method, a static method and an accessor reach the TSIR, over the parameters that the source has", async () => {
    const found = await read(`export class A { readonly n: number
  //@ requires n >= 1
  constructor(n: number) { this.n = n }
  //@ requires self >= 1
  //@ ensures __result >= self
  scaled(self: number): number { return this.n * self }
  //@ requires self >= 1
  static twice(self: number): number { return self * 2 }
  //@ ensures __result >= 1
  get size(): number { return this.n }
  //@ exact r
  held(r: { readonly a: number }): number { return r.a }
}
`)
    expect(found).toMatchObject({ said: [], unread: [], read: { "A.constructor": [1, 0], "A.scaled": [1, 1], "A.twice": [1, 0], "A.size": [0, 1] } })
    // The contract reads the parameter, and not the object of the class.
    const specOf = (name: string) => found.module.functions.find((f) => f.name === name)!
    for (const [name, at] of [["A.scaled", 1], ["A.twice", 0]] as const) expect(JSON.stringify(specOf(name).specs!.requires)).toContain(JSON.stringify({ ref: specOf(name).params[at]!.id }).slice(1, -1))
    expect(specOf("A.scaled").params[1]!.id).not.toBe("l:self")
    expect(found.module.assumptions.map(({ id }) => id)).toContain("a:exact.A.held.r")
  })

  it("the object of a member is no name of its contract, and what is not read is no contract", async () => {
    const { read: attached, said, unread } = await read(`export class A { readonly n: number
  constructor(n: number) { this.n = n }
  //@ requires this.n >= 1
  own(k: number): number { return k }
  //@ exact self
  named(k: number): number { return k }
}
`)
    expect(attached).toEqual({})
    expect(said).toEqual([expect.stringMatching(/^5 TSL-E262 `\/\/@ exact self` on `A.named` names no parameter/), expect.stringMatching(/^3 TSL-E262 Spec annotation on `A.own` does not type-check: `this.n >= 1`/)])
    expect(unread).toEqual(["A.own"])
  })

  it("a comment, a line end after \"=\" and any other declaration form do not come between a contract and its function", async () => {
    const forms = ["/** Doc. */\nexport function f(a: number): number { return a }", "/* one\n two */ export default function f(a: number): number { return a }", "export const f =\n  (a: number): number => a", "let f = (a: number): number => a\nexport const g = f", "export async function f(a: number): Promise<number> { return a }"]
    for (const form of forms) expect(await read(`//@ requires a >= 1\n${form}\n`), form).toMatchObject({ read: form.startsWith("let") ? {} : { f: [1, 0] } })
  })

  it("one above anything else is refused by the name of what stands there, and the functions that it can be meant for count as unread", async () => {
    const rows: readonly (readonly [string, string, readonly string[]])[] = [
      ["//@ requires n >= 1\nexport class A { readonly n: number\n  constructor(n: number) { this.n = n } }", "1 " + no + "it stands above the class `A` on line 2", ["A.constructor"]],
      ["export class A { readonly n: number = 1\n  //@ requires k >= 1\n  readonly f = (k: number): number => k }", "2 " + no + "it stands above the field `f` on line 3", []],
      ["export class A { readonly n: number = 1\n  //@ requires k >= 1\n  m(k: number): number\n  m(k: string): number\n  m(k: number | string): number { return 1 } }", "2 " + no + "it stands above a signature without a body, of the method `A.m`, on line 3", []],
      ["//@ requires a >= 1\nexport function f(a: number): number\nexport function f(a: number, b?: number): number\nexport function f(a: number, b?: number): number { return a }", "1 " + no + "it stands above a signature without a body, of the function `f`, on line 2", ["f"]],
      ["//@ requires a >= 1\nexport declare function f(a: number): number\nexport function g(a: number): number { return a }", "1 " + no + "it stands above a signature without a body, of the function `f`, on line 2", []],
      ["export const o = {\n  //@ requires k >= 1\n  twice(k: number): number { return k },\n}", "2 " + no + "it stands above the method of an object literal, `twice` on line 3", []],
      ["export interface I {\n  //@ requires k >= 1\n  twice(k: number): number\n}", "2 " + no + "it stands above the member of a type `twice` on line 3", []],
      ["//@ requires a >= 1\nexport type T = number", "1 " + no + "it stands above the type `T` on line 2", []],
      ["//@ requires a >= 1\nexport function f<T>(a: number, b: T): number { return a }\nexport const g = (): number => f(1, 1) + f(1, true)", "1 " + no + "`f` on line 2 has type parameters, and no annotation of such a function is read", ["f__bool", "f__num"]],
      ["export function f(a: number): number {\n  //@ requires a >= 1\n  return a }", "2 " + no + "it stands above a statement on line 3", ["f"]],
      ["export function f(a: number): number { return a }\n//@ requires a >= 1", "2 " + no + "no declaration follows the `//@` block", ["f"]],
    ]
    for (const [source, message, unread] of rows) expect(await read(`${source}\n`), source).toMatchObject({ read: {}, said: [message], unread })
  })

  it("where the tree does not show whose contract it is, it can be that of each function of the file; where it does, of no other", async () => {
    const g = "\nexport function g(k: number): number { return k }"
    const rows: readonly (readonly [string, readonly string[]])[] = [
      // The function is shown.
      ["export const f =\n  //@ requires a >= 1\n  /* why */\n  (a: number): number => a", ["f"]],
      ["export const f =\n  //@ requires a >= 1\n  /* why */\n\n  function (a: number): number { return a }", ["f"]],
      ["export function f(a: number): number {\n  //@ requires a >= 1\n  const b = a\n  return b }", ["f"]],
      ["export const f = (a: number): number => {\n  //@ requires a >= 1\n  const b = a\n  return b }", ["f"]],
      ["export function f(a: number): number {\n  //@ requires a >= 1\n  const h = (b: number): number => b\n  return h(a) }", ["f"]],
      ["export function f(a: number): number {\n  //@ requires a >= 1\n  function h(b: number): number { return b }\n  return h(a) }", []], // The front end refuses this `f`.
      ["export function f(a: number): number {\n  if (a > 1) {\n    //@ requires a >= 1\n  }\n  return a }", ["f"]],
      ["export function f(\n  //@ requires a >= 1\n  a: number): number { return a }", ["f"]],
      ["export class A { readonly n: number = 1\n  m(k: number): number {\n    //@ requires k >= 1\n    const j = k\n    return j }\n  o(k: number): number { return k } }", ["A.m"]],
      ["//@ requires a >= 1\nexport class A {}; export function f(a: number): number { return a }", ["A.constructor", "f", "g"]],
      ["//@ requires a >= 1\nexport class A { m(a: number): number { return a } }; export function f(a: number): number { return a }", ["A.constructor", "A.m", "f"]],
      // It is not.
      ["//@ requires a >= 1\nexport const f = ((a: number): number => a)", ["g"]],
      ["//@ requires a >= 1\nconst b = 1\nexport function f(a: number): number { return a + b }", ["f", "g"]],
      ["//@ requires a >= 1\nexport const b = 1, f = (a: number): number => a", ["f", "g"]],
      ["//@ requires a >= 1\nexport interface I { readonly a: number }", ["g"]],
      ["export interface I {\n  //@ requires a >= 1\n  m(a: number): number }", ["g"]],
      ["export abstract class A { readonly n: number = 1\n  //@ requires a >= 1\n  abstract m(a: number): number }", ["A.constructor", "g"]],
      ["export class A { readonly n: number\n  //@ requires n >= 1\n  readonly o: number = 1\n  constructor(n: number) { this.n = n } }", ["A.constructor", "g"]],
      ["export class A { readonly n: number\n  constructor(n: number) { this.n = n }\n  //@ requires n >= 1\n}", ["A.constructor", "g"]],
    ]
    for (const [source, unread] of rows) {
      const found = await read(`${source}${g}\n`)
      const all = found.module.functions.map(({ name }) => name)
      expect(found, source).toMatchObject({ read: {}, said: [expect.stringContaining("TSL-E261")], unread: unread.filter((name) => all.includes(name)) })
      expect(unread.filter((name) => !all.includes(name)), source).toEqual([])
    }
  })

  it("a contract behind code, and one in a block comment, are refused, and another remark there is none", async () => {
    const behind = no + "a contract stands on lines of its own, and this one is behind code"
    const block = no + "a contract stands in lines that begin with `//@`, and a comment that begins with `/*@` is not read"
    const f = "export function f(a: number): number { return a }"
    const rows: readonly (readonly [string, readonly string[], readonly string[]])[] = [
      ["export function f(a: number): number { //@ requires a >= 1\n  return a }", ["1 " + behind], ["f"]],
      [`${f} //@ requires a >= 1`, ["1 " + behind], ["f"]],
      [`${f} //@ensures __result >= 1`, ["1 " + behind], []],
      ["export class A { readonly n: number; //@ requires n >= 1\n  constructor(n: number) { this.n = n } }", ["1 " + behind], ["A.constructor"]],
      ["export class A { readonly n: number = 1\n  m(k: number): number { //@ requires k >= 1\n    return k }\n  o(k: number): number { return k } }", ["2 " + behind], ["A.m"]],
      [`/*@ requires a >= 1 */\n${f}`, ["1 " + block], ["f"]],
      [`/*@ ensures __result >= 1\n    requires a >= 1 */\n${f}`, ["1 " + block], ["f"]],
      [`/*@ ensures __result >= 1 */\n${f}`, ["1 " + block], []],
      [`${f} //@ts-ignore`, [], []], [`${f} //@ a remark`, [], []], [`/*@__PURE__*/ ${f}`, [], []], [`/* requires a */\n${f} // requires a`, [], []],
      [`${f}\nexport const s = "//@ requires a" + "/*@ requires a */"`, [], []],
    ]
    for (const [source, said, unread] of rows) expect(await read(`${source}\n`), source).toMatchObject({ read: {}, said, unread })
    // The good annotation of the same function stays, and its inputs are not known all the same.
    expect(await read(`//@ ensures __result >= 1\nexport function f(a: number): number { //@ requires a >= 1\n  return a }\n`)).toMatchObject({ read: { f: [0, 1] }, said: ["2 " + behind], unread: ["f"] })
  })
})

import { mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { extractTypeValid } from "../src/extract.ts"
import { memoInTests } from "./support/extract-cache.ts"
import { programConfig } from "./support/program-config.ts"

/* The checker names a private member `__#7@#p` and a member keyed by a symbol `__@k@12`. The number follows from the other files of the program, so it is in
 * no field, no name or digest of a type, and no message: one file gives the same bytes in every program. */

const HEAD = `export declare const k: unique symbol
export class Hidden { readonly #p: number = 1; readonly a: string = "x"; get(): number { return this.#p } }
export class HiddenGetter { get #q(): number { return 1 } readonly a: string = "x"; get(): number { return this.#q } }
export class HiddenMethod { #m(): number { return 1 } readonly a: string = "x"; get(): number { return this.#m() } }
export class Of<T> { readonly #p: number = 1; readonly a: string = "x"; readonly t?: T; get(): number { return this.#p } }
export class Plain { private readonly p: number = 1; readonly a: string = "x"; get(): number { return this.p } }
export class Shared { static readonly #s: number = 1; readonly a: string = "x"; static get(): number { return Shared.#s } }
export interface Box<T> { readonly v: T }
export interface Getter { get [k](): number; readonly a: string }
export interface One { readonly [k]: 1; readonly a: string }
export interface Two { readonly [k]: 2; readonly a: string }
export interface Maybe { readonly [k]?: number; readonly a: string }
`
const of = (type: string): string => `export const f = (o: ${type}): number => 1`
const Z = `{ readonly z: number }`

/** Each form, with the codes of `f`. */
const FORMS: readonly (readonly [form: string, source: string, codes: readonly string[]])[] = [
  ["an intersection", of(`Hidden & ${Z}`), ["TSL-E107"]],
  ["an intersection with a private getter", of(`HiddenGetter & ${Z}`), ["TSL-E310"]],
  ["an intersection with a private method", of(`HiddenMethod & ${Z}`), ["TSL-E107"]],
  ["an intersection with an instance of a generic class", of(`Of<number> & ${Z}`), ["TSL-E107"]],
  ["an intersection of two such classes", of(`Hidden & Of<number>`), ["TSL-E107"]],
  ["an intersection that an argument of a generic type is", of(`Box<Hidden & ${Z}>`), ["TSL-E107"]],
  ["an intersection in a list", of(`readonly (Hidden & ${Z})[]`), ["TSL-E107"]],
  ["an interface that extends the class", `export interface J extends Hidden { readonly z: number }\n${of("J")}`, ["TSL-E107"]],
  ["an interface that extends an instance of the generic class", `export interface J extends Of<number> { readonly z: number }\n${of("J")}`, ["TSL-E107"]],
  ["a member of a union with a tag, which is asked for its tag first", of(`(Hidden & { readonly kind: "p" }) | { readonly kind: "q" }`), ["TSL-E103"]],
  ["the public members, by \`Pick\`", of(`Pick<Hidden, "a">`), []],
  ["the public members, by \`Omit\`", of(`Omit<Hidden, "get">`), []],
  ["the public members, by a mapped type", of(`{ readonly [K in keyof Hidden]: Hidden[K] }`), []],
  ["the keys", of(`keyof Hidden`), []],
  ["an intersection with a class whose private member is static", of(`Shared & ${Z}`), []],
  ["an intersection with a class that has a member declared \`private\`, whose name is its own", of(`Plain & ${Z}`), []],
  ["a getter keyed by a symbol", of("Getter"), ["TSL-E310"]],
  ["two members of a union told apart by a number under a symbol", of("One | Two"), ["TSL-E103"]],
  ["an optional member keyed by a symbol", of("Maybe"), ["TSL-E102"]],
]

/** A key that the source writes in the checker's form is a name like any other. */
const WRITTEN = `export const f = (o: { readonly "__#1@#p": number }): number => 1`

const both = memoInTests(async () => {
  const root = mkdtempSync(join(tmpdir(), "tsl-member-names-"))
  const files = [...FORMS.map(([, source]) => source), WRITTEN].map((source, i) => {
    writeFileSync(join(root, `form-${i}.ts`), `${HEAD}${source}\n`)
    return `form-${i}.ts`
  })
  writeFileSync(join(root, "package.json"), `{"type":"module"}`)
  const said = async (config: string, these: readonly string[]) => {
    writeFileSync(join(root, config), programConfig({ compilerOptions: { target: "ESNext", lib: ["ESNext"], types: [], strict: true, module: "esnext", moduleResolution: "bundler", noEmit: true }, files: these }))
    const { program, outcomes } = await extractTypeValid(join(root, config), { repoRoot: root })
    return files.map((file) => ({
      codes: outcomes.find(({ decl }) => decl === `v:${file}#f`)?.codes,
      bytes: JSON.stringify([program.modules.find(({ path }) => path === file), program.diagnostics.filter(({ span }) => span.file === file), outcomes.filter(({ decl }) => decl.includes(`:${file}#`))]),
    }))
  }
  return [await said("tsconfig.json", files), await said("tsconfig.back.json", files.toReversed())] as const
})

describe("the name that the checker gives a member that is private or keyed by a symbol", { timeout: 120_000 }, () => {
  it.each(FORMS.map(([form, , codes], i) => [form, codes, i] as const))("%s: %j", async (_, codes, i) => {
    expect((await both())[0][i]!.codes).toEqual(codes)
  })
  it.each(FORMS.map(([form], i) => [form, i] as const))("is not in what is said of %s, which is the same in a program with its files in the other order", async (_, i) => {
    const [there, back] = await both()
    expect(there[i]!.bytes).not.toMatch(/__[#@]/)
    expect(back[i]!.bytes).toBe(there[i]!.bytes)
  })
  it("a key that the source spells so is a field", async () => {
    const { codes, bytes } = (await both())[0].at(-1)!
    expect(codes).toEqual([])
    expect(bytes).toContain(`"name":"__#1@#p"`)
  })
  it("a message has the name that the source gives it", async () => {
    const said = (await both())[0].map(({ bytes }) => bytes)
    expect(said[0]).toContain("the member #p is private to a class, and a record value has no private slot")
    expect(said[1]).toContain("HiddenGetter.#q is an accessor")
    expect(said[16]).toContain("Getter.[k] is an accessor")
    expect(said[17]).toContain("`[k]` is a number literal in a member")
  })
})

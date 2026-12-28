import { describe, expect, it } from "vitest"
import { extractTypeValid } from "../src/extract.ts"
import { extracted, FORMS } from "./support/members-handed-on.ts"

/** T-P6-449: a member of a built-in that writes counts as handed on wherever it is not called at once on an object the code made. A
 * pattern in an assignment took one unseen, `({ assign: p } = Object); p(K, { x: 2 })`, and the read of `K` stayed proven. */

const ROOT = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const DIR = "packages/front/test/fixtures/members-handed-on"

async function verdicts(file: string): Promise<ReadonlyMap<string, string>> {
  const { outcomes } = await extractTypeValid(`${DIR}/${file.replace(/[^/]*$/, "")}tsconfig.json`, { repoRoot: ROOT })
  return new Map(outcomes.filter((o) => o.decl.startsWith(`v:${DIR}/${file}#`)).map((o) => [o.decl.split("#")[1]!, o.status === "refused" ? o.codes.join() : o.status]))
}

/** Code that can read any member of anything: the Function constructor too, whose code can write any constant. */
const ANY_CODE: Readonly<Record<string, string>> = {
  "a key that can be any string, of a value of type any": `(k: string): unknown => { let p: unknown; ({ [k]: p } = Object as any); return p }`,
  "the Function constructor taken by a pattern": `(): unknown => { const { constructor: F } = (): void => {}; return F }`,
  "Reflect under another name": `(): unknown => { const R = Reflect; return R }`,
  "Reflect of globalThis, under another name": `(): unknown => { const R = globalThis.Reflect; return R }`,
  "Reflect in a shorthand": `(): unknown => ({ Reflect })`,
  "eval in a shorthand": `(): unknown => ({ eval })`,
  "Function in a shorthand": `(): unknown => ({ Function })`,
  "globalThis in a shorthand": `(): unknown => ({ globalThis })`,
  "a member of Reflect under any string": `(k: "get" | "has"): unknown => Reflect[k]`,
  "globalThis under another name": `(): unknown => { const g = globalThis; return g.Reflect }`,
  "a pattern on Reflect": `(): unknown => { const { get } = Reflect; return get }`,
  "Reflect.get as a value": `(): unknown => { const g = Reflect.get; return g }`,
  "getOwnPropertyDescriptor taken by a pattern": `(): unknown => { const { getOwnPropertyDescriptor: g } = Object; return g }`,
  "Reflect.get with spread arguments": `(...a: [object, string]): unknown => Reflect.get(...a)`,
  "Reflect.get with a spread before its key": `(): unknown => Reflect.get(...([Object, "constructor"] as [object, string]), "x")`,
  "Reflect.get of a function with a key that can be any string": `(k: string): unknown => Reflect.get(Object, k)`,
  "Reflect of globalThis, with such a key": `(k: string): unknown => globalThis.Reflect.get(Object, k)`,
  "getOwnPropertyDescriptor by an element access, with such a key": `(k: string): unknown => Object["getOwnPropertyDescriptor"](Object, k)`,
  "every descriptor of a function": `(): unknown => Object.getOwnPropertyDescriptors(Object)`,
}

/** `xs.push(2)`, where `a[k]` is `push` and `k` can be any string: the member is read in one place and called in another. */
const ANY_STRING: Readonly<Record<string, string>> = {
  "forEach with a this": `const p = a[k]!; [2].forEach(p, xs)`,
  "at once": `[2].forEach(a[k]!, xs)`,
  "call": `a[k]!.call(xs, 2)`,
  "call, by an element access": `a[k]!["call"](xs, 2)`,
  "apply, later": `const p = a[k]!; p.apply(xs, [2])`,
  "bind": `const p = a[k]!; p.bind(xs)(2)`,
  "Reflect.apply": `const p = a[k]!; Reflect.apply(p, xs, [2])`,
  "call of what a list of its own holds": "const fs = [a[k]!]; fs[0]!.call(xs, 2)",
  "a parameter in a list of its own": "((p: (n: number) => void): void => { const fs = [p]; fs[0]!.call(xs, 2) })(a[k]!)",
  "Reflect.get": "const p = Reflect.get([], k) as (n: number) => void; [2].forEach(p, xs)",
  "an assignment": `let p: ((n: number) => void) | undefined; p = a[k]; [2].forEach(p!, xs)`,
  "a default by ??": `const p = a[k] ?? ((): void => {}); [2].forEach(p, xs)`,
  "a condition": `const p = xs.length > 0 ? a[k]! : (): void => {}; [2].forEach(p, xs)`,
  "a type that says number": `const n = (a as unknown as Record<string, number>)[k]; [2].forEach(n as unknown as (n: number) => void, xs)`,
}

/** Uses of `a[k]` that call nothing with it. */
const ONLY_READ = ["typeof a[k]", "a[k]![\"length\"]", "a[k] === undefined", "`${a[k]}`", "a[k] ? 1 : 2", "a[k]!.length", "!a[k]"]

/** The program around such code. */
const listWritten = (code: string): string => `
const L: number[] = [1]
export const read = (): number => L.length
const w = (xs: number[], k: string): unknown => { const a = [] as unknown as Record<string, (n: number) => void>; ${code} }
export const got = w(L, "push")
`

describe("a member that writes and is handed on (T-P6-449)", () => {
  it("each constant written through one is refused, and its read with it, and in Node each read is the written value", async () => {
    const seen = await verdicts("writes.ts")
    const reads = [...seen].filter(([name]) => name.startsWith("read_"))
    expect(reads).toHaveLength(39)
    expect(reads.filter(([, verdict]) => verdict !== "TSL-E217")).toEqual([])
    expect([...seen].filter(([name, verdict]) => /^[KL]_/.test(name) && verdict !== "TSL-E244")).toEqual([])
    const ran = await import(`${ROOT}/${DIR}/writes.ts`) as Record<string, () => number>
    expect(Object.keys(ran).filter((name) => ran[name]!() !== 2)).toEqual([])
  })

  it("a constant stays when the members taken write nothing", async () => {
    const seen = await verdicts("reads.ts")
    for (const name of ["literal", "index"]) expect([name, seen.get(`K_${name}`), seen.get(`read_${name}`)]).toEqual([name, "extracted", "extracted"])
    // Right programs that the rule gives up: `Object` in a pattern is a value of its own (T-P6-321), and a function taken out of it is not known, so it is handed the constant.
    const lost = await verdicts("given-up/given-up.ts")
    for (const name of ["keys", "rest", "owner"]) expect([name, lost.get(`K_${name}`), lost.get(`read_${name}`)]).toEqual([name, "TSL-E244", "TSL-E217"])
  })

  it.each(Object.entries(ANY_CODE))("no constant is left beside %s, also one the code does not name", async (_what, code) => {
    const { verdict } = await extracted(`export const K = { x: 1 }\nexport const read = (): number => K.x\nexport const w = ${code}\n`)
    expect([verdict("K"), verdict("read")]).toEqual(["TSL-E244", "TSL-E217"])
  })

  // The write needs no load of the module: an exported function that a client calls later writes the constant too.
  it.each(Object.entries(FORMS))("%s: while the module loads, in an exported function, and through a refused one that it calls", async (_name, body) => {
    const { verdict, ran } = await extracted<Record<"read1" | "read2" | "read3", () => number> & Record<"late2" | "late3", () => void>>(`
const K1 = { x: 1 }
export const read1 = (): number => K1.x
function W1(o: { x: number }): void { ${body} }
W1(K1)
const K2 = { x: 1 }
export const read2 = (): number => K2.x
export function late2(): void { const o = K2; ${body} }
const K3 = { x: 1 }
export const read3 = (): number => K3.x
function W3(o: { x: number }): void { ${body} }
export function late3(): void { W3(K3) }
`)
    const before = [ran.read1(), ran.read2(), ran.read3()]
    ran.late2()
    ran.late3()
    expect([before, [ran.read2(), ran.read3()]]).toEqual([[2, 1, 1], [2, 2]])
    expect(["K1", "read1", "K2", "read2", "K3", "read3"].map(verdict)).toEqual(["TSL-E244", "TSL-E217", "TSL-E244", "TSL-E217", "TSL-E244", "TSL-E217"])
  })

  it.each(Object.entries(ANY_STRING))("a member read under any string and called with another `this`: %s", async (_what, code) => {
    const { verdict, ran } = await extracted<{ read: () => number }>(listWritten(`${code}; return 1`))
    expect([ran.read() > 1, verdict("L"), verdict("read")]).toEqual([true, "TSL-E244", "TSL-E217"])
  })

  it.each(ONLY_READ)("a member read under any string and not called leaves the list: %s", async (code) => {
    const { verdict, ran } = await extracted<{ read: () => number }>(listWritten(`return ${code}`))
    expect([ran.read(), verdict("L"), verdict("read")]).toEqual([1, "extracted", "extracted"])
  })
})

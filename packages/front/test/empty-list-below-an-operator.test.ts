import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirStmt, TsirType } from "@ts-lean/tsir"
import { extractProgram } from "../src/extract.ts"
import { commonType } from "../src/lower/expr/landing.ts"
import { extractCached, memoInTests } from "./support/extract-cache.ts"
import { programConfig } from "./support/program-config.ts"

/** T-P6-334: a callback whose result the place of the call fixes is judged as with that type argument written; what has no place stays refused.
 * `packages/translate/test/empty-list-below-an-operator.test.ts` runs what is admitted. */

const DIR = "packages/translate/test/fixtures/empty-list-below-an-operator"
const ROOT = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
/** The refused functions: the code, and a part of the message. */
const REFUSED: Readonly<Record<string, readonly [string, string]>> = {
  noPlace: ["TSL-E116", "`never` is unresolvable"],
  chained: ["TSL-E116", "`never` is unresolvable"],
  extra: ["TSL-E116", "`never` is unresolvable"],
  loses: ["TSL-E305", "structural flow of the field read .kids"],
  takes: ["TSL-E305", "at `(param 1)`: the value there is an array"],
  takesFrom: ["TSL-E305", "es/ArrayConstructor#from"],
  rowOrRows: ["TSL-E116", "`never` is unresolvable"],
  condition: ["TSL-E116", "`never` is unresolvable"],
  andLeft: ["TSL-E116", "`never` is unresolvable"],
  fixedElsewhere: ["TSL-E116", "`never` is unresolvable"],
  promised: ["TSL-E116", "`never` is unresolvable"],
  afterSpread: ["TSL-E116", "`never` is unresolvable"],
  otherVariant: ["TSL-E116", "`never` is unresolvable"],
  returnsNothing: ["TSL-E116", "`never` is unresolvable"],
  atRecord: ["TSL-E116", "`never` is unresolvable"],
  atRecordOr: ["TSL-E116", "`never` is unresolvable"],
  atRecordAnd: ["TSL-E116", "`never` is unresolvable"],
  atRecordCallback: ["TSL-E116", "`never` is unresolvable"],
  atRecordOrText: ["TSL-E116", "`never` is unresolvable"],
}

type Extracted = Awaited<ReturnType<typeof extractCached>>
/** The value that the function `name` returns. */
const returned = ({ program }: Extracted, name: string, file = "input.ts"): TsirExpr =>
  (program.modules.find((m) => m.path === `${DIR}/${file}`)!.functions.find((f) => f.name === name)!.body.at(-1) as Extract<TsirStmt, { readonly k: "return" }>).value!
/** The kind of the type of each `[]`. */
function emptyLists(program: Extracted["program"]): string[] {
  const types: string[] = []
  JSON.stringify(program.modules, (_, value: unknown) => {
    const node = value as { readonly k?: string; readonly items?: readonly unknown[]; readonly type?: { readonly k: string } } | null
    if (node?.k === "array" && node.items?.length === 0) types.push(node.type!.k)
    return value
  })
  return types
}
const textOf = (type: TsirType): string =>
  type.k === "option" ? `${textOf(type.some)}?${type.none}` : type.k === "array" ? `${textOf(type.elem)}[]` : type.k === "ref" ? type.decl.split("#")[1]! : type.k

describe("empty list below an operator (T-P6-334)", () => {
  const extracted = memoInTests(() => extractCached(`${DIR}/tsconfig.json`, ROOT))

  it.each(Object.entries(REFUSED))("%s is refused", async (name, [code, message]) => {
    const { program, outcomes } = await extracted()
    expect(outcomes.find((o) => o.decl === `v:${DIR}/refused.ts#${name}`)!.codes).toEqual([code])
    expect(program.diagnostics.filter((d) => d.code === code && d.message.includes(message)), message).not.toEqual([])
  })

  it.each([
    ["andRecord", "F?undef"],
    ["andItems", "num[]?undef"],
    ["andTable", "map?undef"],
    ["mapped", "F[]"],
    ["lists", "num[][]"],
    ["chain", "F[]?undef"],
    ["returnsNil", "F?undef[]"],
    // What has a type of its own is not typed by its place.
    ["same", "F[]"],
  ])("what %s returns is of type %s", async (name, type) => {
    expect(textOf(returned(await extracted(), name).type)).toBe(type)
  })

  it("the left operand of `||` or `??` may be the nil that is replaced", async () => {
    const x = await extracted()
    const left = (name: string): string => textOf((returned(x, name) as Extract<TsirExpr, { readonly k: "logic" }>).l.type)
    expect(["replaced", "replacedNull", "twice", "armReplaced", "listReplaced", "chainReplaced"].map(left)).toEqual(["F?undef", "F?null", "F?undef", "F?undef", "num[]?undef", "F[]?undef"])
    // The place takes the one nil, the operand gives the other.
    expect(textOf((returned(x, "andOtherNil", "refused.ts") as Extract<TsirExpr, { readonly k: "logic" }>).l.type)).toBe("F?both")
  })

  it("an empty list is a list, also where its place may be absent", async () => {
    expect(new Set(emptyLists((await extracted()).program))).toEqual(new Set(["array"]))
  })

  it("nothing else is refused", async () => {
    const { outcomes } = await extracted()
    expect(outcomes.filter((o) => o.status === "refused").map((o) => o.decl).sort()).toEqual(Object.keys(REFUSED).map((name) => `v:${DIR}/refused.ts#${name}`).sort())
  })
})

/** Shapes of a callee that the standard library has in one place or in none. Every function here is refused, by the rule named beside it: the
 * code tells which one spoke. */
describe("the callee of the callback (T-P6-334)", () => {
  const PACKAGE = `
export declare function first<U>(f: () => U, d: U): U
export declare function many<U>(f: () => U | readonly U[] | ReadonlySet<U>): U[]
export declare function oneOrMore<T extends { readonly n: number }>(x: string | T | readonly T[]): number
`
  const INPUT = `
import { first, many, oneOrMore } from "callees"
interface F { readonly kids: readonly number[]; readonly n: number }
interface L { readonly l: readonly F[] }
export function absentFirst(fs: readonly F[]): readonly number[] | undefined { return fs.reduce(() => [], undefined) }
export function packageFirst(n: number): F | undefined { return first(() => (n > 1 ? { n, kids: [] } : undefined), undefined) }
export function twoLists(fs: readonly F[]): readonly F[] | readonly L[] { return fs.map((f) => ({ ...f, kids: [] })) }
export function listOrSet(n: number): readonly F[] { return many(() => [{ n, kids: [] }]) }
export function besideText(fs: readonly F[]): number { return oneOrMore(fs) }
`
  const extracted = memoInTests(async () => {
    const dir = mkdtempSync(join(tmpdir(), "tsl-callees-"))
    try {
      const pkg = join(dir, "node_modules/callees")
      mkdirSync(pkg, { recursive: true })
      writeFileSync(join(pkg, "package.json"), JSON.stringify({ name: "callees", version: "1.0.0", types: "index.d.ts" }))
      writeFileSync(join(pkg, "index.d.ts"), PACKAGE)
      writeFileSync(join(dir, "input.ts"), INPUT)
      writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { strict: true, noUncheckedIndexedAccess: true, exactOptionalPropertyTypes: true, noEmit: true, module: "nodenext", target: "es2022", types: [] }, files: ["input.ts"] }))
      return await extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir })
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it.each([
    ["absentFirst", "TSL-E116", "the first value fixes the type parameter too"],
    ["packageFirst", "TSL-E116", "so does the one of a package"],
    ["twoLists", "TSL-E116", "the place has two element types: neither is taken"],
    ["listOrSet", "TSL-E305", "the list may be `readonly U[]` or `ReadonlySet<U>`: neither is taken"],
    ["besideText", "TSL-E309", "the list is a `readonly T[]`, the one part that mentions `T`, and the call is judged by the rules of a package"],
  ])("%s: %s, %s", async (name, code) => {
    expect((await extracted()).outcomes.find((o) => o.decl === `v:input.ts#${name}`)!.codes).toEqual([code])
  })
})

/** T-P6-306: `packages/translate/test/empty-list-at-a-union.test.ts` runs the functions. */
describe("an empty list at a union that holds a list (T-P6-306)", () => {
  it("is the empty list of that member", async () => {
    const { program, outcomes } = await extractCached("packages/translate/test/fixtures/empty-list-at-a-union/tsconfig.json", ROOT)
    expect(outcomes.filter((o) => o.status === "refused")).toEqual([])
    const types = emptyLists(program)
    expect(new Set(types)).toEqual(new Set(["array"]))
    expect(types).toHaveLength(12)
  })
})

it("the two arms have one type when it is the same type, also as two objects (T-P6-382)", () => {
  const arm = (elem: TsirType): TsirExpr => ({ k: "var", ref: "l:x", type: { k: "tuple", elems: [elem, { k: "str" }] } } as unknown as TsirExpr)
  const first = arm({ k: "num" })
  expect(commonType([first, arm({ k: "num" })])).toBe(first.type)
  expect(commonType([first, arm({ k: "bool" })])).toBeUndefined()
})

import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { describe, expect, it } from "vitest"
import { UNKNOWN_TYPE } from "@ts-lean/tsir"
import type { TsirType } from "@ts-lean/tsir"
import { extractTypeValid } from "../src/extract.ts"

/** T-P6-217: with `noUncheckedIndexedAccess` off, an index read is judged by whether its place takes `undefined`, one question for
 * every position. A place typed `unknown` does; an element whose own type admits `undefined` is typed alike with the flag on. The
 * values are judged in `packages/translate/test/unchecked-element-as-unknown.test.ts`. */

const DIR = "packages/front/test/fixtures/unchecked-element-as-unknown"
const REPO = resolve(import.meta.dirname, "../../..")
const extracted = extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })

/** The type of each index read of a declaration, in order, and of each read `d.k` of an index signature. */
function readsOf(declaration: unknown): TsirType[] {
  const found: TsirType[] = []
  JSON.stringify(declaration, (_, node: { k?: string; type?: TsirType } | null) => {
    if (node?.k === "index" || node?.k === "field") found.push(node.type!)
    return node
  })
  return found
}

const OPTION = { k: "option", some: { k: "str" }, none: "undef" }

describe("an index read at a place that takes `undefined` (T-P6-217)", () => {
  it("is the carrier for an `unknown` element, else the option of the element", async () => {
    const { program, outcomes } = await extracted
    expect(outcomes.filter((o) => o.status === "refused" && String(o.decl).includes("/input.ts#"))).toEqual([])
    const mod = program.modules.find((m) => m.path === `${DIR}/input.ts`)!
    const reads = Object.fromEntries(mod.functions.map((f) => [f.name, readsOf(f)]))
    expect(reads).toMatchObject({
      carrier: [UNKNOWN_TYPE],
      carrierName: [UNKNOWN_TYPE],
      carrierKind: [UNKNOWN_TYPE, { k: "str" }],
      optionKind: [{ k: "option", some: { k: "num" }, none: "undef" }, { k: "num" }],
      ...Object.fromEntries(["optionKey", "optionProperty", "optionChain"].map((name) => [name, [OPTION, { k: "str" }]])),
      optionOrText: [OPTION, OPTION, { k: "str" }, { k: "str" }],
      carrierPattern: [UNKNOWN_TYPE],
      undefinedPattern: [{ k: "undef" }],
      voidPattern: [{ k: "void" }],
      ...Object.fromEntries(["returned", "arrow", "declared", "assigned", "updated", "member", "item", "arm", "thrown", "asserted"].map((name) => [name, [OPTION]])),
    })
    expect(Object.keys(reads).length).toBe(21)
  })

  it("types what holds the read by the place, not by the element", async () => {
    const mod = (await extracted).program.modules.find((m) => m.path === `${DIR}/input.ts`)!
    const text = (name: string): string => JSON.stringify(mod.functions.find((f) => f.name === name))
    expect(text("declared")).toContain(`"name":"y","type":${JSON.stringify(UNKNOWN_TYPE)}`)
    expect(text("arm")).toMatch(/"k":"cond".*"else":\{"k":"lit".*?\},"type":\{"k":"opaque"/)
    expect(text("member")).toContain(`"k":"object","decl":"t:${DIR}/input.ts#Box"`)
  })

  it("is refused where a type around it is made from the element", async () => {
    const { program, outcomes } = await extracted
    const here = (decl: unknown): boolean => String(decl).startsWith(`v:${DIR}/refused.ts#`)
    const refused = outcomes.flatMap((o) => (o.status === "refused" && here(o.decl) ? [[String(o.decl).split("#").pop()!, ...o.codes]] : []))
    // Every exported function of the file: the helpers it calls are accepted, or have no instance once their callers are refused.
    const source = readFileSync(resolve(REPO, DIR, "refused.ts"), "utf8")
    const exported = [...source.matchAll(/^export function (\w+)/gm)].map((m) => m[1]!)
    expect(refused.sort()).toEqual(exported.sort().map((name) => [name, name === "alternative" ? "TSL-E101" : "TSL-E246"]))
    expect(exported.length).toBe(28)
    expect(program.modules.find((m) => m.path === `${DIR}/refused.ts`)?.functions.some((f) => exported.includes(f.name)) ?? false).toBe(false)
  })
})

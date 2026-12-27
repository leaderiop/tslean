import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-171: the elements of a set of one literal and the keys of a map keyed by one are read, and written, with the
 * `JsKey` constructor of the literal's kind. Every row runs the fixture function in Node and becomes a `#guard` on the
 * emitted Lean, through the real compiler. */

const DIR = "packages/translate/test/fixtures/literal-keyed-collections"
const REL = `${DIR}/input.ts`

const ROWS: Readonly<Record<string, readonly (readonly unknown[])[]>> = {
  spreadNum: [[new Set()], [new Set([1])]],
  spreadNegative: [[new Set([-1])]],
  spreadTrue: [[new Set()], [new Set([true])]],
  spreadFalse: [[new Set([false])]],
  spreadStr: [[new Set(["a"])]],
  spreadMutable: [[new Set([1])]],
  spreadAlias: [[new Set([1])]],
  loopNum: [[new Set()], [new Set([3])]],
  loopTrue: [[new Set()], [new Set([true])]],
  mapNum: [[new Map()], [new Map([[1, 7]])]],
  mapNumEntries: [[new Map([[3, 7]])]],
  mapTrue: [[new Map([[true, 7]])]],
  mapStr: [[new Map([["a", 1]])], [new Map([["a", 7]])]],
  builtFromNums: [[[]], [[1, 1]]],
  builtFromTrues: [[[]], [[true, true]]],
  addNum: [[false], [true]],
  addTrue: [[false], [true]],
  deleteNum: [[[1]]],
  mapSetNum: [[7]],
  mapSetTrue: [[7]],
  fixedNums: [[new Set([2, 1])]],
  fixedBools: [[new Set([true, false])]],
  fixedStrs: [[new Set(["b", "a"])]],
  fixedMap: [[new Map([[2, 7], [1, 5]])]],
}

/** The Lean term of a Node value; the kind of a key is the value's own, never read from the emitter. */
function term(v: unknown): string {
  if (typeof v === "number") return `(TsLean.JsNum.int (${v}))`
  if (typeof v === "string") return `(TsLean.JsString.ofUtf16 ${JSON.stringify(v)})`
  if (typeof v === "boolean") return String(v)
  if (Array.isArray(v)) return `[${v.map(term).join(", ")}]`
  if (v instanceof Set) return `(TsLean.JsSet.ofValues [${[...v].map(key).join(", ")}])`
  if (v instanceof Map) return `(TsLean.JsMap.ofEntries [${[...v].map(([k, x]) => `(${key(k)}, ${term(x)})`).join(", ")}])`
  throw new Error(`no Lean term for ${String(v)}`)
}

const key = (k: unknown): string => `TsLean.JsKey.${typeof k === "number" ? "num" : typeof k === "boolean" ? "bool" : "str"} ${term(k)}`

async function fixture(): Promise<{ readonly mod: TsirModule; readonly text: string }> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${DIR}/`) && o.status !== "extracted")).toEqual([])
  const mod = program.modules.find((m) => m.path === REL) as TsirModule
  return { mod, text: moduleText(mod).join("\n") }
}

// The error type of a function that cannot throw is a parameter nothing else fixes.
const guardFor = (name: string, args: readonly unknown[], node: unknown): string =>
  `#guard (match ((${[name, ...args.map(term)].join(" ")} : TsLean.JsResult TsLean.TslValue _)).run with | some (.ok v) => v == ${term(node)} | _ => false)`

const probe = (mod: TsirModule, text: string, guards: readonly string[]): string => [HEADER([mod]), text, `open ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}`, ...guards].join("\n")

describe("a set of one literal and a map keyed by one (T-P6-171)", () => {
  it("every row agrees with Node in the real Lean compiler, and every function of the fixture has a row", { timeout: 900000 }, async () => {
    const { mod, text } = await fixture()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...args: readonly unknown[]) => unknown>
    expect(new Set(Object.keys(ROWS))).toEqual(new Set(mod.functions.map((f) => f.name)))
    const guards = Object.entries(ROWS).flatMap(([fn, rows]) => rows.map((args) => guardFor(fn, args, exports[fn]!(...structuredClone(args)))))
    const outcome = await lean(probe(mod, text, guards), { name: "LiteralKeyedProbe" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: the values the string keys gave are rejected by the same probe", { timeout: 900000 }, async () => {
    const { mod, text } = await fixture()
    const wrong = [guardFor("spreadNum", [new Set([1])], 0), guardFor("spreadTrue", [new Set([true])], 0), guardFor("mapNum", [new Map([[1, 7]])], 0)]
    const outcome = await lean(probe(mod, text, wrong), { name: "LiteralKeyedControl" })
    expectRejected(outcome, FALSE_GUARD)
    expect(outcome.output.match(/did not evaluate to `true`/g)).toHaveLength(3)
  })

  it("the literal type reaches the emitter: the front end does not widen it", async () => {
    const { mod } = await fixture()
    const held = (name: string): TsirType => {
      const type = mod.functions.find((f) => f.name === name)!.params[0]!.type
      return type.k === "set" ? type.elem : type.k === "map" ? type.key : type
    }
    expect(["spreadNum", "spreadNegative", "spreadTrue", "spreadStr", "spreadAlias", "mapNumEntries", "mapTrue", "fixedNums"].map(held)).toEqual([
      { k: "lit", value: 1 }, { k: "lit", value: -1 }, { k: "lit", value: true }, { k: "lit", value: "a" }, { k: "lit", value: 1 }, { k: "lit", value: 3 }, { k: "lit", value: true }, { k: "num" },
    ])
  })
})

import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-181: `s.has(k)`, `m.get(k)` and `new Map(entries)` over a literal, a union of string literals or a string enum
 * are the call forms of the literal's kind. Every row runs the fixture function in Node and becomes a `#guard` on the
 * emitted Lean, through the real compiler. */

const DIR = "packages/translate/test/fixtures/literal-keyed-lookups"
const REL = `${DIR}/input.ts`

const ROWS: Readonly<Record<string, readonly (readonly unknown[])[]>> = {
  hasOne: [[new Set()], [new Set([1])]],
  hasNegative: [[new Set(), -1], [new Set([-1]), -1]],
  hasTrue: [[new Set()], [new Set([true])]],
  hasFalse: [[new Set(), false], [new Set([false]), false]],
  hasText: [[new Set()], [new Set(["a"])]],
  hasUnion: [[new Set(["a"]), "a"], [new Set(["a"]), "b"], [new Set(["a", "b"]), "b"]],
  hasMember: [[new Set(["a"])], [new Set(["a", "b"])]],
  hasEnum: [[new Set(["red"]), "red"], [new Set(["red"]), "blue"]],
  hasBuilt: [[["a", "a"], "a"], [["a"], "b"], [[], "a"]],
  hasUpdated: [[false], [true]],
  getOne: [[new Map()], [new Map([[1, 7]])]],
  getTrue: [[new Map(), true], [new Map([[true, 7]]), true]],
  getText: [[new Map()], [new Map([["a", 7]])]],
  getAbsent: [[new Map()], [new Map([["a", undefined]])], [new Map([["a", 7]])]],
  entriesOne: [[[]], [[[1, 7], [1, 8]]]],
  entriesLast: [[[]], [[[1, 7], [1, 8]]]],
  entriesTrue: [[[]], [[[true, 7], [true, 8]]]],
  entriesText: [[[]], [[["a", 7], ["a", 8]]]],
  entriesIntoNumbers: [[[[1, 7]], 1], [[[1, 7]], 2]],
  entriesIntoBooleans: [[[[true, 7]], true], [[[true, 7]], false]],
  entriesIntoStrings: [[[["a", 7], ["b", 8]], "b"], [[["a", 7]], "c"]],
  wideNumber: [[new Set([1, 2]), 1], [new Set([2]), 1]],
  wideBoolean: [[new Set([true]), true], [new Set([false]), true]],
  wideString: [[new Set(["a", "c"]), "a"], [new Set(["c"]), "a"]],
}

/** The entries of a map are pairs in Lean, not lists: the function's name tells them from an array. */
const isPairList = (name: string, v: unknown): v is readonly (readonly unknown[])[] => name.startsWith("entries") && Array.isArray(v)

/** The Lean term of a Node value; the kind of a key is the value's own, never read from the emitter. */
function term(v: unknown, name: string): string {
  if (typeof v === "number") return `(TsLean.JsNum.int (${v}))`
  if (typeof v === "string") return `(TsLean.JsString.ofUtf16 ${JSON.stringify(v)})`
  if (typeof v === "boolean") return String(v)
  if (isPairList(name, v)) return `[${v.map(([k, x]) => `(${term(k, name)}, ${term(x, name)})`).join(", ")}]`
  if (Array.isArray(v)) return `[${v.map((x) => term(x, name)).join(", ")}]`
  if (v instanceof Set) return `(TsLean.JsSet.ofValues [${[...v].map(key).join(", ")}])`
  if (v instanceof Map) return `(TsLean.JsMap.ofEntries [${[...v].map(([k, x]) => `(${key(k)}, ${name === "getAbsent" ? option(x) : term(x, name)})`).join(", ")}])`
  throw new Error(`no Lean term for ${String(v)}`)
}

const key = (k: unknown): string => `TsLean.JsKey.${typeof k === "number" ? "num" : typeof k === "boolean" ? "bool" : "str"} ${term(k, "")}`
const option = (v: unknown): string => (v === undefined ? "none" : `some ${term(v, "")}`)

async function fixture(): Promise<{ readonly mod: TsirModule; readonly text: string }> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${DIR}/`) && o.status !== "extracted")).toEqual([])
  const mod = program.modules.find((m) => m.path === REL) as TsirModule
  return { mod, text: moduleText(mod).join("\n") }
}

// The error type of a function that cannot throw is a parameter nothing else fixes.
const guardFor = (name: string, args: readonly unknown[], node: unknown): string =>
  `#guard (match ((${[name, ...args.map((a) => term(a, name))].join(" ")} : TsLean.JsResult TsLean.TslValue _)).run with | some (.ok v) => v == ${term(node, name)} | _ => false)`

const probe = (mod: TsirModule, text: string, guards: readonly string[]): string => [HEADER([mod]), text, `open ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}`, ...guards].join("\n")

/** The forms of the library calls of `value`, depth first. */
function forms(value: unknown): readonly unknown[] {
  if (value === null || typeof value !== "object") return []
  const node = value as Readonly<Record<string, unknown>>
  return [...(node["k"] === "libCall" ? [node["form"]] : []), ...Object.values(node).flatMap(forms)]
}

describe("lookups in a collection keyed by a literal type (T-P6-181)", () => {
  it("every row agrees with Node in the real Lean compiler, and every function of the fixture has a row", { timeout: 900000 }, async () => {
    const { mod, text } = await fixture()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...args: readonly unknown[]) => unknown>
    expect(new Set(Object.keys(ROWS))).toEqual(new Set(mod.functions.map((f) => f.name)))
    const guards = Object.entries(ROWS).flatMap(([fn, rows]) => rows.map((args) => guardFor(fn, args, exports[fn]!(...structuredClone(args)))))
    const outcome = await lean(probe(mod, text, guards), { name: "LiteralLookupProbe" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: a wrong answer of each lookup is rejected by the same probe", { timeout: 900000 }, async () => {
    const { mod, text } = await fixture()
    const wrong = [guardFor("hasOne", [new Set([1])], false), guardFor("getText", [new Map([["a", 7]])], 0), guardFor("entriesLast", [[[1, 7], [1, 8]]], 7)]
    const outcome = await lean(probe(mod, text, wrong), { name: "LiteralLookupControl" })
    expectRejected(outcome, FALSE_GUARD)
    expect(outcome.output.match(/did not evaluate to `true`/g)).toHaveLength(3)
  })

  it("each lookup is its call form, and no lookup is an opaque external", async () => {
    const { mod } = await fixture()
    // the update of a local set keeps its external (T-P2-31); a lookup and a constructor have none
    expect(mod.externals.map((e) => e.id)).toEqual(["x:es/Set#prototype.add"])
    for (const { name, body } of mod.functions) {
      const found = forms(body)
      if (name.startsWith("has") || name.startsWith("wide")) expect(found, name).toContain("Set.has")
      if (name.startsWith("get")) expect(found, name).toContain("Map.get")
      if (name.startsWith("entries")) expect(found, name).toContain("Map.new:entries")
    }
  })
})

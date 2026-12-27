import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import { programTypeTable, valueCodec } from "@ts-lean/tsir"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-186: a `Map` or `ReadonlyMap` keyed by a union of string literals or by a string enum is mapped, and its keys are
 * `JsKey.str` for every reader. Every row runs the fixture function in Node and becomes a `#guard` on the emitted Lean,
 * through the real compiler. T-P6-195: the get-then-push update of a local map takes such a key. */

const DIR = "packages/translate/test/fixtures/union-keyed-maps"
const REL = `${DIR}/input.ts`
const BAD = `${DIR}/refusals.ts`

const A = new Map([["a", 7]])
const BOTH = new Map([["b", 3], ["a", 7]])
const RED = new Map([["red", 7]])
const PAIRS = [["a", 1], ["b", 2], ["a", 3]]

const ROWS: Readonly<Record<string, readonly (readonly unknown[])[]>> = {
  getUnion: [[A, "a"], [A, "b"], [new Map(), "a"]],
  getInline: [[A], [BOTH]],
  getEnum: [[RED, "red"], [RED, "blue"]],
  getAlias: [[A, "a"], [A, "b"]],
  getEnumAlias: [[RED, "red"], [RED, "blue"]],
  getField: [[{ counts: new Map([["x", 4]]) }, "x"], [{ counts: new Map([["x", 4]]) }, "y"]],
  getAbsent: [[new Map([["a", undefined]]), "a"], [A, "a"], [A, "b"]],
  sizeEmpty: [[]],
  setLocal: [["a"], ["b"]],
  setEnum: [["red"]],
  setTwice: [["a"], ["b"]],
  deleteLocal: [["a"], ["b"]],
  entriesSize: [[[]], [PAIRS]],
  entriesGet: [[PAIRS, "a"], [PAIRS, "b"], [[], "a"]],
  entriesEnum: [[[["red", 1], ["red", 2]], "red"], [[["red", 1]], "blue"]],
  copied: [[BOTH, "b"], [A, "b"]],
  sumEntries: [[BOTH], [new Map()]],
  listKeys: [[BOTH], [new Map()]],
  listColors: [[new Map([["blue", 1], ["red", 2]])]],
  widened: [[A, "a"], [A, "c"]],
  fromOne: [[A, "a"], [A, "b"]],
  same: [[BOTH]],
  cast: [[A, "a"], [A, "c"]],
  later: [[new Map([["q", 2]])], [new Map([["p", 2]])]],
  grouped: [[[]], [["b", "a", "b", "b", "a"]]],
  entriesGrouped: [[[]], [PAIRS]],
  groupedColors: [[["red", "blue", "red", "red"]]],
  groupedWide: [[["b", "a", "b"]]],
}

/** Whether the array `v` of the function `name` is a list of pairs, which are products in Lean, not lists. */
const isPairs = (name: string, v: readonly unknown[]): v is readonly (readonly unknown[])[] => name.startsWith("entries") && v.every(Array.isArray)

/** The Lean term of a Node value; the kind of a key is the value's own, never read from the emitter. */
function term(v: unknown, name: string): string {
  if (typeof v === "number") return `(TsLean.JsNum.int (${v}))`
  if (typeof v === "string") return `(TsLean.JsString.ofUtf16 ${JSON.stringify(v)})`
  if (typeof v === "boolean") return String(v)
  if (Array.isArray(v)) return `[${v.map((x) => (isPairs(name, v) ? `(${term(x[0], "")}, ${term(x[1], "")})` : term(x, ""))).join(", ")}]`
  if (v instanceof Map) return `(TsLean.JsMap.ofEntries [${[...v].map(([k, x]) => `(TsLean.JsKey.str ${term(k, "")}, ${name === "getAbsent" ? (x === undefined ? "none" : `some ${term(x, "")}`) : term(x, "")})`).join(", ")}])`
  if (v !== null && typeof v === "object") return `{ ${Object.entries(v).map(([k, x]) => `${k} := ${term(x, "")}`).join(", ")} }`
  throw new Error(`no Lean term for ${String(v)}`)
}

async function fixture(): Promise<{ readonly mod: TsirModule; readonly text: string }> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${DIR}/`) && o.status !== "extracted")).toEqual([])
  // the aliases and the record that hold such a map
  expect(outcomes.filter((o) => o.decl.startsWith(`t:${DIR}/`) && o.status === "refused")).toEqual([])
  const mod = program.modules.find((m) => m.path === REL) as TsirModule
  return { mod, text: moduleText(mod).join("\n") }
}

// The error type of a function that cannot throw is a parameter nothing else fixes. `=` is decided: a map has no `BEq`.
const guardFor = (name: string, args: readonly unknown[], node: unknown): string =>
  `#guard (match ((${[name, ...args.map((a) => term(a, name))].join(" ")} : TsLean.JsResult TsLean.TslValue _)).run with | some (.ok v) => decide (v = ${term(node, "")}) | _ => false)`

const probe = (mod: TsirModule, text: string, guards: readonly string[]): string => [HEADER([mod]), text, `open ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}`, ...guards].join("\n")

const paramType = (mod: TsirModule, fn: string): TsirType => mod.functions.find((f) => f.name === fn)!.params[0]!.type

describe("maps keyed by a union of string literals or a string enum (T-P6-186)", () => {
  it("every row agrees with Node in the real Lean compiler, and every exported function of the fixture has a row", { timeout: 900000 }, async () => {
    const { mod, text } = await fixture()
    const { Color: _enum, ...exports } = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...args: readonly unknown[]) => unknown>
    expect(new Set(Object.keys(ROWS))).toEqual(new Set(Object.keys(exports)))
    const guards = Object.entries(ROWS).flatMap(([fn, rows]) => rows.map((args) => guardFor(fn, args, exports[fn]!(...structuredClone(args)))))
    const outcome = await lean(probe(mod, text, guards), { name: "UnionKeyedProbe" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: a wrong answer of a lookup, an iteration, a map built from entries and a pushed entry is rejected by the same probe", { timeout: 900000 }, async () => {
    const { mod, text } = await fixture()
    const wrong = [guardFor("getUnion", [A, "a"], 0), guardFor("listKeys", [BOTH], ["a", "b"]), guardFor("entriesGet", [PAIRS, "a"], 1),
      guardFor("grouped", [["a", "a"]], new Map([["a", ["a"]]]))]
    const outcome = await lean(probe(mod, text, wrong), { name: "UnionKeyedControl" })
    expectRejected(outcome, FALSE_GUARD)
    expect(outcome.output.match(/did not evaluate to `true`/g)).toHaveLength(4)
  })

  it("the key type is the enum declaration, however the map is spelled", async () => {
    const { mod } = await fixture()
    const keyOf = (fn: string): string | undefined => {
      const type = paramType(mod, fn)
      const key = type.k === "map" ? type.key : undefined
      const decl = key?.k === "ref" ? mod.types.find((d) => d.id === key.decl) : undefined
      return decl?.k === "enum" ? [...decl.members].sort().join("|") : undefined
    }
    expect(["getUnion", "getInline", "getAlias"].map(keyOf)).toEqual(["a|b", "a|b", "a|b"])
    expect(["getEnum", "getEnumAlias"].map(keyOf)).toEqual(["blue|red", "blue|red"])
    expect(keyOf("later")).toBe("p|q")
  })

  it("the codec of the map encodes and decodes its keys, and rejects a string outside the union", async () => {
    const { mod, text } = await fixture()
    expect(text).toContain('(TsLean.Oracle.decMap (TsLean.Oracle.KeyKind.strIn ["x", "y"]) TsLean.Oracle.decNum)')
    const codec = valueCodec(programTypeTable([mod]))
    const type = paramType(mod, "getUnion")
    const encoded = codec.encode(BOTH, type)
    expect(codec.decode(encoded, type)).toEqual(BOTH)
    expect([...(codec.decode(encoded, type) as Map<string, number>).keys()]).toEqual(["b", "a"])
    expect(() => codec.encode(new Map([["c", 1]]), type)).toThrow("outside the key type")
  })
})

describe("what stays refused beside a map keyed by a union", async () => {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.refusals.json`)
  const codes = (decl: string): readonly string[] => {
    const span = outcomes.find((o) => o.decl === decl && o.status === "refused")?.span
    return span === undefined ? [] : program.diagnostics.filter((d) => d.span.file === BAD && d.span.start >= span.start && d.span.end <= span.end).map((d) => d.code)
  }
  it.each([
    [`v:${BAD}#mixedKey`, "TSL-E113"],
    [`v:${BAD}#optionKey`, "TSL-E113"],
    [`t:${BAD}#PairKeyed`, "TSL-E113"],
    [`v:${BAD}#numericEnum`, "TSL-E114"],
    // the alias of a `Record` over a union is the record of its members, which that spelling does not map: no map of it
    [`t:${BAD}#Fields`, "TSL-E113"],
    // the get-then-push rewrite takes the key (T-P6-195), but not one that is assigned
    [`v:${BAD}#regrouped`, "TSL-E313"],
  ])("%s is refused %s", (decl, code) => {
    expect(codes(decl)).toEqual([code])
  })
})

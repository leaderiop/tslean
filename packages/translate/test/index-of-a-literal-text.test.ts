import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule, TsirStmt, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { translateOne } from "./support/translate-one.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-228: the checker gives a text its narrowest type (`const text = "xyz"` has the type `"xyz"`), and the operation the
 * emission picks is that of its base type. Every row runs the fixture function in Node (this process imports the fixture) and
 * becomes a `#guard` on the emitted Lean, through the real compiler. */

const DIR = "packages/translate/test/fixtures/index-of-a-literal-text"
const file = (name: string): string => `${DIR}/${name}.ts`

interface Row {
  readonly fn: string
  readonly args: readonly unknown[]
  /** The model fails where Node answers: a predicate that is wrong about the value. */
  readonly fails?: true
}

const over = (fns: readonly string[], values: readonly unknown[], indices: readonly number[]): Row[] =>
  fns.flatMap((fn) => values.flatMap((v) => indices.map((i) => ({ fn, args: [v, i] }))))
const each = (fns: readonly string[], values: readonly unknown[]): Row[] => fns.flatMap((fn) => values.map((v) => ({ fn, args: [v] })))

const AT = [-1, 0, 2, 3]
const HELD = [{ lit: "xyz", nil: null }, { lit: "xyz", maybe: "xyz", nil: "xyz" }]

const ROWS: readonly Row[] = [
  ...over(["param", "alias", "bound", "orElse", "truthy"], ["xyz"], AT),
  ...over(["ofMember"], ["head"], AT),
  ...over(["ofItself"], ["xyz"], AT),
  ...over(["wide", "narrowed"], ["xyz", "", "ab"], AT),
  ...over(["empty"], [""], [0]),
  ...over(["units"], ["a😀b"], [0, 1, 2, 3, 4]),
  ...AT.map((i) => ({ fn: "inPlace", args: [i] })),
  ...over(["orUndefined"], ["xyz", undefined], AT),
  ...over(["orNull"], ["xyz", null], AT),
  ...over(["orBoth"], ["xyz", null, undefined], AT),
  // The index throws on -1 in both runs, only when the receiver is present.
  ...over(["thrown"], ["xyz", undefined], AT),
  ...over(["ofField", "ofOptionalField", "ofNullField"], HELD, AT),
  ...over(["ofElement"], [["xyz"], []], AT),
  ...over(["ofTuple"], [[1, "xyz"]], AT),
  ...each(["asserted", "tested", "absent", "lengthOf", "eachAlias"], ["xyz"]),
  { fn: "claimedGone", args: ["xyz"], fails: true },
  ...each(["lengthOfTwo", "eachOfTwo"], ["abc", "d€"]),
  ...each(["lengthOfMaybeTwo"], ["abc", "d€", undefined]),
  ...each(["each"], ["a😀b"]),
  { fn: "eachInPlace", args: [] },
  ...each(["eachNarrowed"], ["xyz", "ab"]),
  ...each(["eachOrElse"], ["xyz", null]),
  ...each(["eachWritten"], ["abc", "d€"]),
]
/** Functions that only give another its index or its test. */
const HELPERS = ["at", "isGone"]

const UNCHECKED_ROWS: readonly Row[] = [...each(["param"], ["xyz"]), ...over(["isUndefined"], ["xyz"], AT), ...each(["orUndefined"], ["xyz", undefined])]

/** The Lean term of a value at a TSIR type. */
function term(v: unknown, type: TsirType, mod: TsirModule): string {
  switch (type.k) {
    case "num":
      return `(TsLean.JsNum.int (${v as number}))`
    case "bool":
      return String(v)
    case "str":
      // By its code units: half a surrogate pair has no Lean literal.
      return `(TsLean.JsString.ofUnits #[${(v as string).split("").map((c) => c.charCodeAt(0)).join(", ")}])`
    case "lit":
      return term(v, { k: typeof type.value === "string" ? "str" : "num" }, mod)
    case "undef":
      return "()"
    case "array":
      return `[${(v as unknown[]).map((x) => term(x, type.elem, mod)).join(", ")}]`
    case "tuple":
      return `(${type.elems.map((t, i) => term((v as unknown[])[i], t, mod)).join(", ")})`
    case "option":
      if (type.none === "both") return v === undefined ? "TsLean.Nilable.undef" : v === null ? "TsLean.Nilable.null" : `(TsLean.Nilable.val ${term(v, type.some, mod)})`
      if (v === (type.none === "undef" ? null : undefined)) throw new Error(`${String(v)} at a type that does not hold it`)
      return v === undefined || v === null ? "none" : `(some ${term(v, type.some, mod)})`
    case "ref": {
      const decl = mod.types.find((t) => t.id === type.decl)
      if (decl?.k === "alias") return term(v, decl.target, mod)
      if (decl?.k === "enum") return term(v, { k: "str" }, mod)
      if (decl?.k === "record") {
        const field = (f: (typeof decl.fields)[number]): string => `${f.name} := ${term((v as Record<string, unknown>)[f.name], f.optional ? { k: "option", some: f.type, none: "undef" } : f.type, mod)}`
        return `{ ${decl.fields.map(field).join(", ")} }`
      }
    }
  }
  throw new Error(`no Lean term at ${JSON.stringify(type)}`)
}

async function extracted(name: "input" | "unchecked" | "refused"): Promise<TsirModule> {
  const { program, outcomes } = await recorded(`${DIR}/${name === "input" ? "tsconfig.json" : `tsconfig.${name}.json`}`)
  expect(outcomes.filter((o) => o.decl.startsWith("v:") && o.status !== "extracted")).toEqual([])
  return program.modules.find((m) => m.path === file(name)) as TsirModule
}

const load = async (name: string): Promise<Record<string, unknown>> => (await import(pathToFileURL(join(REPO, file(name))).href)) as Record<string, unknown>

const shown = (v: unknown): string => JSON.stringify(v, (_, x) => (x === undefined ? "undefined" : x)) ?? "undefined"

function nodeRun(exports: Record<string, unknown>, row: Row): { readonly value: unknown } | "throws" {
  try {
    return { value: (exports[row.fn] as (...args: readonly unknown[]) => unknown)(...row.args) }
  } catch {
    return "throws"
  }
}

/** Every row as a `#guard` that the emitted function gives Node's value. */
function guards(rows: readonly Row[], exports: Record<string, unknown>, mod: TsirModule, text: string): string[] {
  return rows.map((row) => {
    const node = nodeRun(exports, row)
    const fn = mod.functions.find((f) => f.name === row.fn)!
    const err = new RegExp(`^def (?:${row.fn}|«${row.fn}») \\{ε : Type\\}`, "m").test(text) ? "(ε := Empty) " : ""
    const call = `(${row.fn} ${err}${fn.params.map((p, i) => term(row.args[i], p.type, mod)).join(" ")})`
    const expected = row.fails === true ? "| some (.error (.model _)) => true" : node === "throws" ? "| some (.error (.thrown _)) => true" : `| some (.ok v) => v == ${term(node.value, fn.result, mod)}`
    return `-- ${row.fn}(${row.args.map(shown).join(", ")}) Node: ${node === "throws" ? node : shown(node.value)}\n#guard (match ${call}.run with ${expected} | _ => false)`
  })
}

const probe = (mod: TsirModule, text: string, checks: readonly string[]): string => [HEADER([mod]), text, `open ${namespacePrefix(mod.path, DEFAULT_LEAN_ROOT)}`, ...checks].join("\n")

describe("an operation of a text whose type is a literal or a union of literals (T-P6-228)", () => {
  it("every row and every constant agrees with Node in the real Lean compiler, and every function has a row", { timeout: 900000 }, async () => {
    const mod = await extracted("input")
    const exports = await load("input")
    expect(new Set([...ROWS.map((row) => row.fn), ...HELPERS])).toEqual(new Set(mod.functions.map((f) => f.name)))
    // The headline facts are Node's: an element is a code unit, and a `for…of` gives code points.
    expect([nodeRun(exports, { fn: "units", args: ["a😀b", 1] }), nodeRun(exports, { fn: "each", args: ["a😀b"] })]).toEqual([{ value: "\ud83d" }, { value: ["a", "😀", "b"] }])
    const constants = mod.constants.map((c) => `-- ${c.name} Node: ${shown(exports[c.name])}\n#guard ${c.name}${c.type.k === "ref" ? ".lit" : ""} == ${c.type.k === "ref" ? term("xyz", { k: "str" }, mod) : term(exports[c.name], c.type, mod)}`)
    expect(constants).toHaveLength(9)
    const text = moduleText(mod).join("\n")
    const outcome = await lean(probe(mod, text, [...guards(ROWS, exports, mod, text), ...constants]), { name: "IndexOfALiteralTextProbe" })
    expect(outcome.output.split("\n").filter((l) => l.includes("error")).join("\n")).toBe("")
    expect(outcome.status).toBe(0)
  })

  it("every row agrees with Node with `noUncheckedIndexedAccess` off", { timeout: 900000 }, async () => {
    const mod = await extracted("unchecked")
    const exports = await load("unchecked")
    expect(new Set(UNCHECKED_ROWS.map((row) => row.fn))).toEqual(new Set(mod.functions.map((f) => f.name)))
    const text = moduleText(mod).join("\n")
    const outcome = await lean(probe(mod, text, guards(UNCHECKED_ROWS, exports, mod, text)), { name: "IndexOfALiteralTextUncheckedProbe" })
    expect(outcome.output.split("\n").filter((l) => l.includes("error")).join("\n")).toBe("")
    expect(outcome.status).toBe(0)
  })

  it("a constant that reads a present element at `undefined` is refused, whatever type the text has", async () => {
    const { declarations } = translate([await extracted("refused")])
    const refused = Object.fromEntries([...declarations.values()].flatMap((o) => (o.status === "refused" ? [[o.id.replace(/^.*#/, ""), `${o.code}: ${o.detail}`]] : [])))
    expect(Object.keys(refused).sort()).toEqual(["literal", "wide"])
    for (const why of Object.values(refused)) expect(why).toMatch(/^TSL-E502: .*the index read at [0-9:]+ \(a value narrowed to a type it does not have\)/)
  })

  it("the emission is that of a `string`, for a literal, a union of literals and an alias of each", () => {
    const STR: TsirType = { k: "str" }
    const NUM: TsirType = { k: "num" }
    const UNDEF: TsirType = { k: "undef" }
    const ref = (name: string): TsirType => ({ k: "ref", decl: `t:input.ts#${name}` })
    const opt = (some: TsirType): TsirType => ({ k: "option", some, none: "undef" })
    const types = [
      { k: "enum", id: "t:input.ts#Two", name: "Two", members: ["abc", "de"] },
      { k: "alias", id: "t:input.ts#Text", name: "Text", target: { k: "lit", value: "xyz" } },
      { k: "alias", id: "t:input.ts#TwoAgain", name: "TwoAgain", target: ref("Two") },
    ] as unknown as TsirTypeDecl[]
    const span = { file: "input.ts", start: 0, end: 0, line: 1, column: 1 }
    const e = (fields: object, type: TsirType): TsirExpr => ({ ...fields, type, span }) as unknown as TsirExpr
    const local = (name: string, type: TsirType): TsirExpr => e({ k: "var", ref: `l:${name}` }, type)
    /** The body emitted for each operation of `s: type`. */
    const emitted = (type: TsirType): readonly (readonly string[])[] => {
      const body = (at: TsirType, result: TsirType, stmts: readonly object[]): readonly string[] => {
        const { outcome, bodyLines } = translateOne({ stmts: stmts as readonly TsirStmt[] }, { types, params: { s: at, u: UNDEF }, result })
        if (outcome.status === "refused") throw new Error(outcome.detail)
        return bodyLines
      }
      const ret = (value: TsirExpr): object => ({ k: "return", value })
      const element = (at: TsirType, result: TsirType): readonly string[] => body(at, result, [ret(e({ k: "index", arr: local("s", at), index: e({ k: "lit", value: 0 }, NUM) }, result))])
      const length = (at: TsirType, result: TsirType): readonly string[] => body(at, result, [ret(e({ k: "field", obj: local("s", at), name: "length", optionalChain: at !== type }, result))])
      return [
        element(type, opt(STR)),
        element(opt(type), opt(STR)),
        length(type, NUM),
        length(opt(type), opt(NUM)),
        // Read at `undefined`, an element and the binding of a loop are checked against the type of their place.
        element(type, UNDEF),
        body(type, UNDEF, [{ k: "forOf", binding: "l:c", iterable: local("s", type), label: null, body: [ret(local("c", UNDEF))] }, ret(local("u", UNDEF))]),
      ]
    }
    const ofString = emitted(STR)
    expect(ofString[0]).toEqual(["return TsLean.JsString.get s (TsLean.JsNum.int 0)"])
    expect(ofString[2]).toEqual(["return (TsLean.JsString.length s)"])
    for (const type of [{ k: "lit", value: "xyz" } as const, ref("Text"), ref("Two"), ref("TwoAgain")]) expect(emitted(type)).toEqual(ofString)
  })
})

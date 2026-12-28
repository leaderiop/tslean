import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { leanKey } from "../src/convert.ts"
import { sameCalls } from "../src/same-calls.ts"
import { stringPart } from "../src/expr.ts"
import { DEFAULT_LEAN_ROOT, leanNames } from "../src/lean-names.ts"
import { foreignCodecOwners } from "../src/oracle.ts"
import { indexProgram, mentionsFunction } from "../src/program.ts"
import type { DeclarationScope } from "../src/scope.ts"
import { probeScope } from "./support/probe-scope.ts"
import { derivable } from "../src/shapes.ts"
import { functionOf, moduleOf } from "./support/translate-one.ts"

/** T-VAL-08 (D-10 §1, D-04 C04.3): the translator's walks that follow an alias to its target read it through the
 * declaration lens of `@ts-lean/tsir` (`typeTable(...).resolve`), the one alias resolver. One table, one row per
 * converted site and case: a chain of three aliases, an alias-only cycle, an alias of a record, an alias of a
 * container, and a type recursive through an alias chain and a container. Every expected value is the output of the
 * site on `main` before the change (`d0bd39d5`): the conversion changes no outcome, and an alias cycle keeps the
 * outcome the private `seen`/`stack`/`aliases` walk gave it (stop, then the caller's existing fallback). */

const P = "input.ts"
const O = "other.ts"
const id = (name: string, path = P): string => `t:${path}#${name}`
const ref = (name: string, path = P): TsirType => ({ k: "ref", decl: id(name, path) }) as TsirType
const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }
const array = (elem: TsirType): TsirType => ({ k: "array", elem, readonly: true })
const option = (some: TsirType): TsirType => ({ k: "option", some, none: "undef" })
const tuple = (elems: TsirType[]): TsirType => ({ k: "tuple", elems, readonly: true })
const fn = (params: TsirType[], result: TsirType, rest = false): TsirType => ({ k: "fn", params, result, throws: null, ...(rest ? { rest: true } : {}) }) as TsirType
const alias = (name: string, target: TsirType): TsirTypeDecl => ({ k: "alias", id: id(name), name, target }) as unknown as TsirTypeDecl
const record = (name: string, fields: readonly (readonly [string, TsirType])[], path = P): TsirTypeDecl =>
  ({ k: "record", id: id(name, path), name, fields: fields.map(([n, type]) => ({ name: n, type, optional: false })), exact: false }) as unknown as TsirTypeDecl
/** Three aliases `<p>1 → <p>2 → <p>3 → target`. */
const chain = (p: string, target: TsirType): TsirTypeDecl[] => [alias(`${p}1`, ref(`${p}2`)), alias(`${p}2`, ref(`${p}3`)), alias(`${p}3`, target)]

const FOREIGN = record("Far", [["x", NUM]], O)
const TYPES: readonly TsirTypeDecl[] = [
  record("Near", [["a", NUM], ["f", fn([STR], NUM, true)]]),
  { k: "enum", id: id("Color"), name: "Color", members: ["red", "green"] } as unknown as TsirTypeDecl,
  ...chain("Str", STR),
  ...chain("Num", NUM),
  ...chain("Fn", fn([array(STR)], NUM, true)),
  ...chain("Far", ref("Far", O)),
  ...chain("Col", ref("Color")),
  // An alias-only cycle: `Cy1 → Cy2 → Cy1`.
  alias("Cy1", ref("Cy2")),
  alias("Cy2", ref("Cy1")),
  alias("Into", ref("Cy1")),
  alias("Dangling", ref("Missing")),
  // An alias of a record (a local one and one of another module).
  alias("OfNear", ref("Near")),
  alias("OfFar", ref("Far", O)),
  // An alias of a container.
  alias("Arr", array(ref("Far", O))),
  alias("Opt", option(STR)),
  alias("Fns", array(fn([NUM], NUM))),
  // A type recursive through an alias chain and a container: `Ra1 → Ra2 → Ra2[]`, `Rf1 → Rf2 → (x: Rf2) => number`,
  // `Ro1 → Ro2 → Ro2 | undefined`.
  alias("Ra1", ref("Ra2")),
  alias("Ra2", array(ref("Ra2"))),
  alias("Rf1", ref("Rf2")),
  alias("Rf2", fn([ref("Rf2")], NUM)),
  alias("Ro1", ref("Ro2")),
  alias("Ro2", option(ref("Ro2"))),
  // An alias whose target mentions ANOTHER recursive alias with the same structural target (review F1): `X = Y[]` with
  // `Y = Y[]`, and `Xf = [rest fn, Yf]` with `Yf = [rest fn, Yf]`. `X` is not on `Y`'s chain, so the walk expands `Y`
  // once more before it stops, as on `main`.
  alias("X", array(ref("Y"))),
  alias("Y", array(ref("Y"))),
  alias("Xf", tuple([fn([array(STR)], NUM, true), ref("Yf")])),
  alias("Yf", tuple([fn([array(STR)], NUM, true), ref("Yf")])),
  // Two chains that merge (`Em → L`, `Ym → L`, `L = Ym[]`): inside `Em`'s expansion `Ym` stops at `L`, the alias of the
  // chain already being expanded, as on `main`.
  alias("Em", ref("L")),
  alias("Ym", ref("L")),
  alias("L", array(ref("Ym"))),
  // The same, with a rest function in the shared target: the inner `Ym2` says nothing more (`sameCalls`).
  alias("Em2", ref("L2")),
  alias("Ym2", ref("L2")),
  alias("L2", tuple([fn([array(STR)], NUM, true), ref("Ym2")])),
  // Recursive back to the HEAD of a chain (`Hd1 → Hd2 → Hd1[]`): the stop names the head, the alias re-entered.
  alias("Hd1", ref("Hd2")),
  alias("Hd2", array(ref("Hd1"))),
  // The same structural target reached through a record: `Ar = [rest fn, Rr]`, `Rr = { f: Br }`, `Br = [rest fn, Rr]`.
  alias("Ar", tuple([fn([array(STR)], NUM, true), ref("Rr")])),
  record("Rr", [["f", ref("Br")]]),
  alias("Br", tuple([fn([array(STR)], NUM, true), ref("Rr")])),
  // A chain to an option of null and undefined: no Lean carrier until T-P6-56 (`leanKey` named the chain's last alias),
  // `TsLean.Nilable` since.
  ...chain("Nb", { k: "option", some: STR, none: "both" } as TsirType),
  // A chain to a RECORD with no Lean carrier until T-P6-56 (a field option of null and undefined: `shapeOfRecord` threw;
  // the field is `TsLean.Nilable` since, and the record has its canonical shape) (review G1):
  // `Nc1 → Nc2 → NcBad`, `NcOk = Nc1[]`. `leanKey` names the chain's last alias, as each alias of the old walk caught the
  // throw in its own `leanKey`; the record itself has no key.
  record("NcBad", [["a", { k: "option", some: STR, none: "both" } as TsirType]]),
  alias("Nc2", ref("NcBad")),
  alias("Nc1", ref("Nc2")),
  alias("NcOk", array(ref("Nc1"))),
]

const program = indexProgram([
  moduleOf(P, { types: TYPES, functions: [functionOf(P, "probe", { result: NUM, body: [] })] }),
  moduleOf(O, { types: [FOREIGN], functions: [functionOf(O, "far", { result: NUM, body: [] })] }),
])
const lean = leanNames(program, DEFAULT_LEAN_ROOT)
const scope: DeclarationScope = probeScope(program, lean, `v:${P}#probe`)
const decls = program.facts.types
const self = program.modules.find((m: TsirModule) => m.path === P)!

const owners = (type: TsirType): readonly string[] => {
  const out = new Set<string>()
  foreignCodecOwners(type, { module: self, view: { decls } } as unknown as Parameters<typeof foreignCodecOwners>[1], out)
  return [...out]
}

type Site = "foreignCodecOwners" | "stringPart" | "derivable" | "leanKey" | "sameCalls" | "mentionsFunction"
const SITES: Readonly<Record<Site, (t: TsirType) => unknown>> = {
  foreignCodecOwners: owners,
  // The option arm's binder is a fresh `present_<n>` of the shared scope's supply (T-P2-116): its number is normalised.
  stringPart: (t) => {
    const part = stringPart("v", t, scope)
    if (part === undefined) return null
    const fresh = (term: string): string => term.replace(/\bpresent_\d+\b/g, "present_N")
    return part.pure !== undefined ? { pure: fresh(part.pure) } : { monadic: fresh(part.monadic) }
  },
  derivable: (t) => derivable(t, decls),
  leanKey: (t) => leanKey(t, scope) ?? null,
  // The first case whose functions are called in the same way.
  sameCalls: (t) => CASES.find(([, first]) => sameCalls(first, t, scope))![0],
  mentionsFunction: (t) => mentionsFunction(t, decls),
}

const CASES: readonly (readonly [string, TsirType])[] = [
  ["chain of 3 to str", ref("Str1")],
  ["chain of 3 to num", ref("Num1")],
  ["chain of 3 to a rest function", ref("Fn1")],
  ["chain of 3 to a foreign record", ref("Far1")],
  ["chain of 3 to an enum", ref("Col1")],
  ["alias cycle", ref("Cy1")],
  ["alias cycle (other entry)", ref("Cy2")],
  ["alias cycle in a container", array(ref("Cy1"))],
  ["chain into an alias cycle", ref("Into")],
  ["alias of a local record", ref("OfNear")],
  ["alias of a foreign record", ref("OfFar")],
  ["alias of an array of records", ref("Arr")],
  ["alias of an option", ref("Opt")],
  ["alias of an array of functions", ref("Fns")],
  ["recursive through a chain and an array", ref("Ra1")],
  ["recursive through a chain and a function", ref("Rf1")],
  ["recursive: the inner alias", ref("Rf2")],
  ["recursive through a chain and an option", ref("Ro1")],
  ["unknown id", ref("Missing")],
  ["alias of an unknown id", ref("Dangling")],
  ["alias of an array of another recursive alias", ref("X")],
  ["that recursive alias", ref("Y")],
  ["alias of a tuple of a rest function and another recursive alias", ref("Xf")],
  ["that recursive tuple alias", ref("Yf")],
  ["chains that merge", ref("Em")],
  ["chains that merge (other entry)", ref("Ym")],
  ["alias of a tuple of a rest function and a record back to a twin alias", ref("Ar")],
  ["chain of 3 to an option of null and undefined", ref("Nb1")],
  ["chains that merge, with a rest function", ref("Em2")],
  ["recursive back to the head of a chain", ref("Hd1")],
  ["chain to a record with no Lean carrier", ref("Nc1")],
  ["chain to a record with no Lean carrier: the inner alias", ref("Nc2")],
  ["record with no Lean carrier", ref("NcBad")],
  ["array of a chain to a record with no Lean carrier", ref("NcOk")],
]

/** The outputs on `main` before the change, per site and case. */
const EXPECTED: Readonly<Record<Site, readonly unknown[]>> = {
  foreignCodecOwners: [
    [], // chain of 3 to str
    [], // chain of 3 to num
    [], // chain of 3 to a rest function
    ["other.ts"], // chain of 3 to a foreign record
    [], // chain of 3 to an enum
    [], // alias cycle
    [], // alias cycle (other entry)
    [], // alias cycle in a container
    [], // chain into an alias cycle
    [], // alias of a local record
    ["other.ts"], // alias of a foreign record
    ["other.ts"], // alias of an array of records
    [], // alias of an option
    [], // alias of an array of functions
    [], // recursive through a chain and an array
    [], // recursive through a chain and a function
    [], // recursive: the inner alias
    [], // recursive through a chain and an option
    [], // unknown id
    [], // alias of an unknown id
    [], // alias of an array of another recursive alias
    [], // that recursive alias
    [], // alias of a tuple of a rest function and another recursive alias
    [], // that recursive tuple alias
    [], // chains that merge
    [], // chains that merge (other entry)
    [], // alias of a tuple of a rest function and a record back to a twin alias
    [], // chain of 3 to an option of null and undefined
    [], // chains that merge, with a rest function
    [], // recursive back to the head of a chain
    [], // chain to a record with no Lean carrier
    [], // chain to a record with no Lean carrier: the inner alias
    [], // record with no Lean carrier
    [], // array of a chain to a record with no Lean carrier
  ],
  stringPart: [
    {"pure": "v"}, // chain of 3 to str
    {"monadic": "TsLean.JsNum.toJsString v"}, // chain of 3 to num
    null, // chain of 3 to a rest function
    null, // chain of 3 to a foreign record
    {"pure": "v"}, // chain of 3 to an enum
    null, // alias cycle
    null, // alias cycle (other entry)
    null, // alias cycle in a container
    null, // chain into an alias cycle
    null, // alias of a local record
    null, // alias of a foreign record
    null, // alias of an array of records
    {"pure": "(match v with | some present_N => present_N | none => (TsLean.JsString.ofUtf16 \"undefined\"))"}, // alias of an option
    null, // alias of an array of functions
    null, // recursive through a chain and an array
    null, // recursive through a chain and a function
    null, // recursive: the inner alias
    null, // recursive through a chain and an option
    null, // unknown id
    null, // alias of an unknown id
    null, // alias of an array of another recursive alias
    null, // that recursive alias
    null, // alias of a tuple of a rest function and another recursive alias
    null, // that recursive tuple alias
    null, // chains that merge
    null, // chains that merge (other entry)
    null, // alias of a tuple of a rest function and a record back to a twin alias
    null, // chain of 3 to an option of null and undefined
    null, // chains that merge, with a rest function
    null, // recursive back to the head of a chain
    null, // chain to a record with no Lean carrier
    null, // chain to a record with no Lean carrier: the inner alias
    null, // record with no Lean carrier
    null, // array of a chain to a record with no Lean carrier
  ],
  derivable: [
    true, // chain of 3 to str
    true, // chain of 3 to num
    false, // chain of 3 to a rest function
    true, // chain of 3 to a foreign record
    true, // chain of 3 to an enum
    false, // alias cycle
    false, // alias cycle (other entry)
    false, // alias cycle in a container
    false, // chain into an alias cycle
    false, // alias of a local record
    true, // alias of a foreign record
    true, // alias of an array of records
    true, // alias of an option
    false, // alias of an array of functions
    false, // recursive through a chain and an array
    false, // recursive through a chain and a function
    false, // recursive: the inner alias
    false, // recursive through a chain and an option
    false, // unknown id
    false, // alias of an unknown id
    false, // alias of an array of another recursive alias
    false, // that recursive alias
    false, // alias of a tuple of a rest function and another recursive alias
    false, // that recursive tuple alias
    false, // chains that merge
    false, // chains that merge (other entry)
    false, // alias of a tuple of a rest function and a record back to a twin alias
    true, // chain of 3 to an option of null and undefined
    false, // chains that merge, with a rest function
    false, // recursive back to the head of a chain
    true, // chain to a record with no Lean carrier
    true, // chain to a record with no Lean carrier: the inner alias
    true, // record with no Lean carrier
    true, // array of a chain to a record with no Lean carrier
  ],
  leanKey: [
    "TsLean.JsString", // chain of 3 to str
    "TsLean.JsNum", // chain of 3 to num
    "((List TsLean.JsString) → TsLean.JsResult ε TsLean.JsNum)", // chain of 3 to a rest function
    "TsLeanCorpus.Shapes.Shape_x_b1c20a4c", // chain of 3 to a foreign record
    "TsLean.JsString", // chain of 3 to an enum
    "TsLeanCorpus.Input.Alias_Cy1", // alias cycle
    "TsLeanCorpus.Input.Alias_Cy2", // alias cycle (other entry)
    "(List TsLeanCorpus.Input.Alias_Cy1)", // alias cycle in a container
    "TsLeanCorpus.Input.Alias_Cy1", // chain into an alias cycle
    "TsLeanCorpus.Shapes.Shape_a_f_1edbd423", // alias of a local record
    "TsLeanCorpus.Shapes.Shape_x_b1c20a4c", // alias of a foreign record
    "(List TsLeanCorpus.Shapes.Shape_x_b1c20a4c)", // alias of an array of records
    "(Option TsLean.JsString)", // alias of an option
    "(List (TsLean.JsNum → TsLean.JsResult ε TsLean.JsNum))", // alias of an array of functions
    "(List TsLeanCorpus.Input.Alias_Ra2)", // recursive through a chain and an array
    "(TsLeanCorpus.Input.Alias_Rf2 → TsLean.JsResult ε TsLean.JsNum)", // recursive through a chain and a function
    "(TsLeanCorpus.Input.Alias_Rf2 → TsLean.JsResult ε TsLean.JsNum)", // recursive: the inner alias
    "(Option TsLeanCorpus.Input.Alias_Ro2)", // recursive through a chain and an option
    "TsLeanCorpus.Input.Record_Missing", // unknown id
    "TsLeanCorpus.Input.Record_Missing", // alias of an unknown id
    "(List (List TsLeanCorpus.Input.Alias_Y))", // alias of an array of another recursive alias
    "(List TsLeanCorpus.Input.Alias_Y)", // that recursive alias
    "(((List TsLean.JsString) → TsLean.JsResult ε TsLean.JsNum) × (((List TsLean.JsString) → TsLean.JsResult ε TsLean.JsNum) × TsLeanCorpus.Input.Alias_Yf))", // alias of a tuple of a rest function and another recursive alias
    "(((List TsLean.JsString) → TsLean.JsResult ε TsLean.JsNum) × TsLeanCorpus.Input.Alias_Yf)", // that recursive tuple alias
    "(List TsLeanCorpus.Input.Alias_L)", // chains that merge
    "(List TsLeanCorpus.Input.Alias_Ym)", // chains that merge (other entry)
    "(((List TsLean.JsString) → TsLean.JsResult ε TsLean.JsNum) × TsLeanCorpus.Shapes.Shape_f_d8908eaf)", // alias of a tuple of a rest function and a record back to a twin alias
    "(TsLean.Nilable TsLean.JsString)", // chain of 3 to an option of null and undefined (its carrier since T-P6-56; was the chain's last alias)
    "(((List TsLean.JsString) → TsLean.JsResult ε TsLean.JsNum) × TsLeanCorpus.Input.Alias_L2)", // chains that merge, with a rest function
    "(List TsLeanCorpus.Input.Alias_Hd1)", // recursive back to the head of a chain
    // T-P6-56: a field of both nils is `TsLean.Nilable`, so the record has its canonical shape (it was the chain's last
    // alias, and `null` for the record itself, while the field had no Lean carrier).
    "TsLeanCorpus.Shapes.Shape_a_7263a36b", // chain to a record with no Lean carrier
    "TsLeanCorpus.Shapes.Shape_a_7263a36b", // chain to a record with no Lean carrier: the inner alias
    "TsLeanCorpus.Shapes.Shape_a_7263a36b", // record with no Lean carrier
    "(List TsLeanCorpus.Shapes.Shape_a_7263a36b)", // array of a chain to a record with no Lean carrier
  ],
  sameCalls: [
    "chain of 3 to str", // chain of 3 to str
    "chain of 3 to str", // chain of 3 to num
    "chain of 3 to a rest function", // chain of 3 to a rest function
    "chain of 3 to a foreign record", // chain of 3 to a foreign record
    "chain of 3 to str", // chain of 3 to an enum
    "chain of 3 to str", // alias cycle
    "chain of 3 to str", // alias cycle (other entry)
    "chain of 3 to str", // alias cycle in a container
    "chain of 3 to str", // chain into an alias cycle
    "alias of a local record", // alias of a local record
    "chain of 3 to a foreign record", // alias of a foreign record
    "chain of 3 to a foreign record", // alias of an array of records
    "chain of 3 to str", // alias of an option
    "alias of an array of functions", // alias of an array of functions
    "chain of 3 to str", // recursive through a chain and an array
    "alias of an array of functions", // recursive through a chain and a function
    "alias of an array of functions", // recursive: the inner alias
    "chain of 3 to str", // recursive through a chain and an option
    "chain of 3 to str", // unknown id
    "chain of 3 to str", // alias of an unknown id
    "chain of 3 to str", // alias of an array of another recursive alias
    "chain of 3 to str", // that recursive alias
    "alias of a tuple of a rest function and another recursive alias", // alias of a tuple of a rest function and another recursive alias
    "chain of 3 to a rest function", // that recursive tuple alias
    "chain of 3 to str", // chains that merge
    "chain of 3 to str", // chains that merge (other entry)
    "alias of a tuple of a rest function and a record back to a twin alias", // alias of a tuple of a rest function and a record back to a twin alias
    "chain of 3 to str", // chain of 3 to an option of null and undefined
    "chain of 3 to a rest function", // chains that merge, with a rest function
    "chain of 3 to str", // recursive back to the head of a chain
    "chain to a record with no Lean carrier", // chain to a record with no Lean carrier
    "chain to a record with no Lean carrier", // chain to a record with no Lean carrier: the inner alias
    "chain to a record with no Lean carrier", // record with no Lean carrier
    "chain to a record with no Lean carrier", // array of a chain to a record with no Lean carrier
  ],
  mentionsFunction: [
    false, // chain of 3 to str
    false, // chain of 3 to num
    true, // chain of 3 to a rest function
    false, // chain of 3 to a foreign record
    false, // chain of 3 to an enum
    false, // alias cycle
    false, // alias cycle (other entry)
    false, // alias cycle in a container
    false, // chain into an alias cycle
    false, // alias of a local record
    false, // alias of a foreign record
    false, // alias of an array of records
    false, // alias of an option
    true, // alias of an array of functions
    false, // recursive through a chain and an array
    true, // recursive through a chain and a function
    true, // recursive: the inner alias
    false, // recursive through a chain and an option
    false, // unknown id
    false, // alias of an unknown id
    false, // alias of an array of another recursive alias
    false, // that recursive alias
    true, // alias of a tuple of a rest function and another recursive alias
    true, // that recursive tuple alias
    false, // chains that merge
    false, // chains that merge (other entry)
    true, // alias of a tuple of a rest function and a record back to a twin alias
    false, // chain of 3 to an option of null and undefined
    true, // chains that merge, with a rest function
    false, // recursive back to the head of a chain
    false, // chain to a record with no Lean carrier
    false, // chain to a record with no Lean carrier: the inner alias
    false, // record with no Lean carrier
    false, // array of a chain to a record with no Lean carrier
  ],
}

describe("the translator's alias walks read through the lens (T-VAL-08)", () => {
  const rows = (Object.keys(SITES) as Site[]).flatMap((site) => CASES.map(([name, type], i) => ({ site, name, type, expected: EXPECTED[site][i] })))
  it.each(rows)("$site: $name", ({ site, type, expected }) => {
    expect(SITES[site](type)).toEqual(expected)
  })
})

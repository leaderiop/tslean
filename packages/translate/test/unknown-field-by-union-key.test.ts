import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { isUnknownType, unaliased } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-224: `t[k]` with `k: "a" | "b"` on a `const` object literal reads a field declared `unknown` as `t.a` does, wherever a
 * test narrowed it, also where another of its fields is no `unknown` value; and a field of any type at what the test left of it. Every function is run in Node (this process imports
 * the fixture) at every key and at values of each kind, and each run becomes a `#guard` on the emitted Lean, through the real
 * compiler. A key outside the union, which a predicate that lies lets through, fails the model and is never a value. */

const DIR = "packages/translate/test/fixtures/unknown-field-by-union-key"
const REL = `${DIR}/input.ts`

const KEYS = ["a", "b"]
const PAYLOADS: readonly unknown[] = [undefined, null, "s", "", 7, false, [], ["x", 1, null], { k: "v", w: 1 }, {}]
const TEXTS: readonly unknown[] = [undefined, "t"]
const NILABLE: readonly unknown[] = [undefined, null, "t", ""]
const KINDS: readonly unknown[] = ["t", 7, true, false]
const BIGS: readonly unknown[] = [5n]

const product = (...sets: readonly (readonly unknown[])[]): readonly (readonly unknown[])[] =>
  sets.reduce<readonly (readonly unknown[])[]>((rows, set) => rows.flatMap((row) => set.map((v) => [...row, v])), [[]])

interface Rows {
  readonly fns: readonly string[]
  readonly args: readonly (readonly unknown[])[]
}

const ROWS: readonly Rows[] = [
  {
    fns: [
      "whole", "passed", "bound", "kind", "text", "double", "flag", "notUndefined", "notNull", "neither", "isUndefined", "isNull", "size", "mapped", "looped", "values",
      "afterReturn", "inferred",
    ],
    args: product(KEYS, PAYLOADS),
  },
  { fns: ["byNumber"], args: product([0, 1], PAYLOADS) },
  { fns: ["oneKey"], args: product(["a"], PAYLOADS) },
  { fns: ["mixedWhole", "mixedKind", "mixedText", "mixedNumber", "mixedNotUndefined", "mixedIsUndefined", "mixedIsNull"], args: product(KEYS, PAYLOADS, TEXTS) },
  { fns: ["mixedSize", "mixedMapped", "mixedSecond"], args: product(KEYS, PAYLOADS, [[], ["x", null]]) },
  { fns: ["mixedOptionalSize"], args: product(KEYS, PAYLOADS, [undefined, [], ["x", null]]) },
  { fns: ["lists"], args: product(KEYS, [[], ["x", null]]) },
  { fns: ["pickKind", "pickPresent", "pickChain"], args: product(KEYS, TEXTS) },
  { fns: ["pickMember"], args: product(KEYS, ["s", 7]) },
  { fns: ["lie", "lieUndefined", "lieMixed"], args: product(["a", "b", ""], PAYLOADS) },
  { fns: ["leftEach", "leftTruthy", "leftChain", "objectMake"], args: product(KEYS, [...TEXTS, ""]) },
  { fns: ["leftTwo"], args: product(KEYS, [undefined, "t", 7]) },
  { fns: ["leftOfThree"], args: product(KEYS, KINDS) },
  { fns: ["leftNull"], args: product(KEYS, NILABLE, TEXTS) },
  { fns: ["leftNulls", "leftUndefined"], args: product(KEYS, NILABLE) },
  // A string is no number and no nil: the predicate answers `false`.
  { fns: ["leftNilsOnly"], args: product(KEYS, NILABLE) },
  { fns: ["leftBeside"], args: product(KEYS, KINDS, BIGS) },
  { fns: ["leftBesideNil"], args: product(KEYS, [undefined, ...KINDS], [undefined, ...BIGS]) },
  { fns: ["leftBesideBothNils"], args: product(KEYS, [undefined, null, "t", 7], [...BIGS, true]) },
  { fns: ["leftLiterals"], args: product(KEYS, ["x", "y", 7, true], BIGS) },
  { fns: ["leftOfThreeKeys"], args: product([...KEYS, "c"], [undefined, ...KINDS], TEXTS, BIGS) },
  { fns: ["objectUnion", "objectVariant", "objectTuple"], args: product(KEYS, [undefined, 7]) },
  { fns: ["objectMap", "objectNoMap"], args: product(KEYS, [undefined, new Map(), new Map([["k", 1]])]) },
  { fns: ["objectBesideText"], args: product(KEYS, [undefined, 7], TEXTS) },
  { fns: ["objectListBesideText"], args: product(KEYS, [undefined, [], ["p", "q"]], TEXTS) },
  { fns: ["objectDateBeside"], args: product(KEYS, [undefined, 7], [true]) },
  { fns: ["tagOne", "tagTwo", "tagBeside"], args: product(KEYS, [0, 1, 2]) },
  { fns: ["tagSwitch"], args: product(KEYS, [undefined, 0, 1, 2]) },
  { fns: ["lieLeft"], args: product(["a", "b", ""], TEXTS) },
]
/** Keys no arm reads: Node gives `undefined`, or a member of the prototype. */
const LIES: readonly Rows[] = [
  { fns: ["lie", "lieUndefined", "lieMixed"], args: product(["c", "toString"], [undefined, 7]) },
  { fns: ["lieLeft"], args: product(["c", "toString"], TEXTS) },
]
const HELPERS = ["show", "isKey", "isNumberOrNil", "area", "called", "pointOr", "present", "shapes"]

interface Emitted {
  readonly mod: TsirModule
  readonly text: string
}

const text = (s: string): string => `(TsLean.JsString.ofUtf16 ${JSON.stringify(s)})`

/** The carrier's term of any value. */
function carrier(v: unknown): string {
  if (v === undefined) return "TsLean.Unknown.undef"
  if (v === null) return "TsLean.Unknown.null"
  if (typeof v === "boolean") return `(TsLean.Unknown.bool ${v})`
  if (typeof v === "number") return `(TsLean.Unknown.num (TsLean.JsNum.int (${v})))`
  if (typeof v === "string") return `(TsLean.Unknown.str ${text(v)})`
  if (Array.isArray(v)) return `(TsLean.Unknown.arr [${v.map(carrier).join(", ")}])`
  return `(TsLean.Unknown.obj [${Object.entries(v as object).map(([k, x]) => `(${text(k)}, ${carrier(x)})`).join(", ")}])`
}

/** The kind a member of a union of kinds is the constructor of. */
const kindTerm = (v: unknown): string => {
  switch (typeof v) {
    case "string": return `(.string ${text(v)})`
    case "number": return `(.number (TsLean.JsNum.int (${v})))`
    case "bigint": return `(.bigint (${v}))`
    case "boolean": return `(.boolean ${v})`
    default: throw new Error(`no kind of ${String(v)}`)
  }
}

/** The Lean term of a value at a TSIR type. */
function term(v: unknown, type: TsirType, mod: TsirModule): string {
  const t = unaliased(type, new Map(mod.types.map((d) => [d.id, d])))
  if (isUnknownType(t)) return carrier(v)
  switch (t.k) {
    case "num":
      return `(TsLean.JsNum.int (${v as number}))`
    case "bool":
      return String(v)
    case "str":
    case "lit":
      return text(v as string)
    case "array":
      return `[${(v as unknown[]).map((x) => term(x, t.elem, mod)).join(", ")}]`
    case "bigint":
      return `(${v as bigint})`
    case "undef":
      return "()"
    case "map":
      return `(TsLean.JsMap.mk [${[...(v as Map<unknown, unknown>)].map(([k, x]) => `(.str ${term(k, t.key, mod)}, ${term(x, t.value, mod)})`).join(", ")}])`
    case "option":
      if (t.none === "both") return v === undefined ? "TsLean.Nilable.undef" : v === null ? "TsLean.Nilable.null" : `(TsLean.Nilable.val ${term(v, t.some, mod)})`
      return v === undefined || v === null ? "none" : `(some ${term(v, t.some, mod)})`
    case "ref": {
      const decl = mod.types.find((d) => d.id === t.decl)
      // An enum is its text; a member of a union of primitives is the constructor of its kind.
      if (decl?.k === "enum") return text(v as string)
      if (decl?.k === "typeofUnion") return kindTerm(v)
    }
  }
  throw new Error(`no Lean term at ${JSON.stringify(type)}`)
}

async function fixture(): Promise<Emitted> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith("v:") && o.status !== "extracted")).toEqual([])
  const mod = program.modules.find((m) => m.path === REL) as TsirModule
  expect([...translate([mod]).declarations.values()].filter((d) => d.status === "refused")).toEqual([])
  return { mod, text: moduleText(mod).join("\n") }
}

const probe = (e: Emitted, guards: readonly string[]): string => [HEADER([e.mod]), e.text, `open ${namespacePrefix(e.mod.path, DEFAULT_LEAN_ROOT)}`, ...guards].join("\n")
const shown = (v: unknown): string => JSON.stringify(v, (_, x: unknown) => (x === undefined ? "undefined" : typeof x === "bigint" ? `${x}n` : x instanceof Map ? [...x] : x)) ?? "undefined"
/** The emitted definition of `name`. */
const defOf = (e: Emitted, name: string): string => new RegExp(`^def (?:${name}|«${name}») [\\s\\S]*?(?=\\n(?:def |end |--|$))`, "m").exec(e.text)![0]

function call(e: Emitted, name: string, args: readonly unknown[]): string {
  const fn = e.mod.functions.find((f) => f.name === name)!
  const err = defOf(e, name).includes("{ε : Type}") ? "(ε := Empty) " : ""
  return `(${defOf(e, name).split(" ")[1]} ${err}${fn.params.map((p, i) => term(args[i], p.type, e.mod)).join(" ")})`
}

function guard(e: Emitted, name: string, args: readonly unknown[], node: unknown): string {
  const { result } = e.mod.functions.find((f) => f.name === name)!
  return `-- ${name}(${args.map(shown).join(", ")}) Node: ${shown(node)}\n#guard (match ${call(e, name, args)}.run with | some (.ok v) => v == ${term(node, result, e.mod)} | _ => false)`
}

/** The model fails: it has no value. */
const fails = (e: Emitted, name: string, args: readonly unknown[]): string => `-- ${name}(${args.map(shown).join(", ")}) fails\n#guard (match ${call(e, name, args)}.run with | some (.ok _) => false | _ => true)`

const rows = (groups: readonly Rows[]): readonly (readonly [string, readonly unknown[]])[] => groups.flatMap(({ fns, args }) => fns.flatMap((fn) => args.map((a) => [fn, a] as const)))

type Exports = Record<string, (...args: readonly unknown[]) => unknown>
const load = async (): Promise<Exports> => (await import(pathToFileURL(join(REPO, REL)).href)) as Exports

describe("a field declared `unknown` read by a key of a union of literals (T-P6-224)", () => {
  it("every row agrees with Node in the real Lean compiler, and every function has a row", { timeout: 900000 }, async () => {
    const e = await fixture()
    const exports = await load()
    expect(new Set([...ROWS.flatMap((r) => r.fns), ...HELPERS])).toEqual(new Set(e.mod.functions.map((f) => f.name)))
    // Node's own answers, by hand: the key chooses the field, and each arm is narrowed.
    expect([["whole", "a", null], ["whole", "b", null], ["text", "a", "s"], ["size", "a", [1]], ["mixedText", "b", 7, "t"], ["mixedIsUndefined", "b", 7, undefined], ["lie", "c", 7]].map(([fn, ...args]) => exports[fn as string]!(...args))).toEqual([
      null, 2, "s", 1, "t", undefined, undefined,
    ])
    const guards = [...rows(ROWS).map(([fn, args]) => guard(e, fn, args, exports[fn]!(...args))), ...rows(LIES).map(([fn, args]) => fails(e, fn, args))]
    const outcome = await lean(probe(e, guards), { name: "UnknownFieldByUnionKeyProbe" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: a field of the other key, and `undefined` for a key no arm reads, are rejected by the same probe", { timeout: 900000 }, async () => {
    const e = await fixture()
    const wrong = [guard(e, "whole", ["a", null], 2), guard(e, "mixedText", ["b", "s", "t"], "s"), guard(e, "lie", ["c", 7], undefined), fails(e, "whole", ["a", undefined])]
    const outcome = await lean(probe(e, wrong), { name: "UnknownFieldByUnionKeyControl" })
    expectRejected(outcome, FALSE_GUARD)
    expect(outcome.output.match(/did not evaluate to `true`/g)).toHaveLength(wrong.length)
  })
})

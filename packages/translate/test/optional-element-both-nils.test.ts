import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { extractTypeValid } from "../../front/src/extract.ts"
import { DEFAULT_LEAN_ROOT, leanNames, namespacePrefix } from "../src/lean-names.ts"
import type { LeanNames } from "../src/lean-names.ts"
import { indexProgram } from "../src/program.ts"
import { translate } from "../src/translation.ts"
import { typeofCtorName } from "../src/typeof-unions.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"

/** T-P6-207: `x?.[i]`, `x?.[k]` and `x?.k` over `x: T | null | undefined`. The receiver's carrier is `TsLean.Nilable`; every
 * link of a chain reads its payload (`val?`), so either nil skips the rest, the index or the key included, and the value is
 * `undefined`. Every row runs the fixture function in Node (this process imports the fixture) and becomes a `#guard` on the
 * emitted Lean, through the real compiler. */

const DIR = "packages/translate/test/fixtures/optional-element-both-nils"

interface Row {
  readonly fn: string
  readonly args: readonly unknown[]
  /** The model fails where Node answers (a key the object inherits from `Object.prototype`). */
  readonly fails?: true
}

const NILS = [null, undefined]
const LISTS = [[], ["a", "b"], [""]]
const TEXTS = ["", "ab"]
const NESTED = [[], [[]], [["ab", "c"]], [["", "c"], ["d"]]]
const over = (fns: readonly string[], values: readonly unknown[], ...rest: readonly unknown[]): Row[] => fns.flatMap((fn) => values.map((v) => ({ fn, args: [v, ...rest] })))
const r = (part: object): object => ({ n: 7, xs: ["x"], both: undefined, ...part })

const ROWS: readonly Row[] = [
  ...over(["list", "widened", "orElse", "truthyOr", "isUndefined", "isNull", "is", "tested", "negated", "bound", "narrowed", "noUndefined", "noNull"], [...NILS, ...LISTS]),
  ...over(["text", "textOrElse", "textIsUndefined"], [...NILS, ...TEXTS]),
  ...over(["options"], [...NILS, [], [undefined, "b"], ["a"]]),
  ...over(["undefineds"], [...NILS, [], [undefined]]),
  ...over(["records"], [...NILS, [], [r({})]]),
  ...over(["kinds"], [...NILS, [], ["b", "a"]]),
  ...over(["mixed", "boundKind", "narrowedKind"], [...NILS, [], ["a"], [3, "a"]]),
  ...[-1, 0, 1, 2].flatMap((i) => over(["at", "textAt"], NILS, i)),
  ...[-1, 0, 1, 2].flatMap((i) => over(["at"], LISTS, i)),
  ...[-2, -1, 0, 1].flatMap((i) => over(["textAt"], TEXTS, i)),
  // The index throws on -1 in both runs, only when the receiver is present.
  ...[-1, 0].flatMap((i) => over(["thrown"], [...NILS, ...LISTS], i)),
  ...[...NILS, [], [0]].flatMap((is) => over(["indexOfIndex"], [...NILS, ["a", "b"]], is)),
  ...[...NILS, ...LISTS].flatMap((y) => over(["same"], [...NILS, ...LISTS], y)),
  ...over(["boundVariant", "tagOf"], [...NILS, [], [{ _tag: "A", a: 4 }], [{ _tag: "B", b: "s" }]]),
  ...over(["asserted"], [["a", "b"]]),
  ...over(["nested", "deep", "lengthOf", "walked"], [...NILS, ...NESTED]),
  ...over(["call"], [...NILS, [], [[1]], [[2]]]),
  ...over(["ofField", "ofOptionalField"], [...NILS, r({}), r({ xs: [], ys: ["y"] }), r({ ys: [] })]),
  ...over(["field"], [...NILS, ...LISTS].map((both) => r({ both }))),
  ...[true, false].flatMap((c) => over(["conditional"], [...NILS, ...LISTS], c)),
  ...[-1, 0].flatMap((i) => over(["ofLists"], [...NILS, ...LISTS], i)),
  ...["", "q"].flatMap((k) => over(["ofBags"], [...NILS, {}, { q: 2 }], k)),
  ...over(["each"], [[], [null, undefined, [], ["a", "b"]]]),
  ...["q", "z"].flatMap((k) => over(["bag", "bagOr", "bagIsUndefined", "bagBound", "bagThrown"], [...NILS, {}, { q: 2 }], k)),
  // The key throws on "" in both runs, only when the receiver is present.
  ...over(["bagThrown"], [...NILS, {}, { q: 2 }], ""),
  ...over(["bagLiteral", "bagName"], [...NILS, {}, { q: 2 }]),
  ...over(["bagOptions"], [...NILS, {}, { q: 2 }, { q: undefined }], "q"),
  ...over(["bagOfLists"], [...NILS, {}, { q: [] }, { q: ["a"] }], "q"),
  ...over(["listOfBags"], [...NILS, [], [{}], [{ q: 2 }]], "q"),
  // A key every object inherits is a model failure, only when the receiver is present.
  ...over(["bag"], NILS, "toString"),
  { fn: "bag", args: [{ q: 2 }, "toString"], fails: true },
  ...over(["onlyNull"], [null, ...LISTS]),
  ...over(["noNil"], TEXTS),
  ...over(["onlyUndefined"], [undefined, {}, { q: 2 }], "q"),
]
/** Functions that only give another its index, its key or its receiver. */
const HELPERS = ["pos", "key", "lists", "bags"]

const UNCHECKED_ROWS: readonly Row[] = [
  ...over(["list", "isUndefined", "bound"], [...NILS, ...LISTS]),
  ...over(["text"], [...NILS, ...TEXTS]),
  ...over(["nested"], [...NILS, ...NESTED]),
  ...over(["bag"], [...NILS, {}, { q: 2 }], "q"),
]

interface Emitted {
  readonly mod: TsirModule
  readonly text: string
  readonly names: LeanNames
}

/** The Lean term of a value at a TSIR type. */
function term(v: unknown, type: TsirType, e: Emitted): string {
  switch (type.k) {
    case "num":
      return `(TsLean.JsNum.int (${v as number}))`
    case "bool":
      return String(v)
    case "str":
      return `(TsLean.JsString.ofUtf16 ${JSON.stringify(v)})`
    case "undef":
      return "()"
    case "array":
      return `[${(v as unknown[]).map((x) => term(x, type.elem, e)).join(", ")}]`
    case "map":
      return Object.entries(v as object).reduce((m, [k, x]) => `(TsLean.JsMap.set ${m} (TsLean.JsKey.str ${term(k, { k: "str" }, e)}) ${term(x, type.value, e)})`, "TsLean.JsMap.empty")
    case "option":
      if (type.none === "both") return v === undefined ? "TsLean.Nilable.undef" : v === null ? "TsLean.Nilable.null" : `(TsLean.Nilable.val ${term(v, type.some, e)})`
      // The other nil at a `T | undefined` is a wrong value in Node, never a row.
      if (v === (type.none === "undef" ? null : undefined)) throw new Error(`${String(v)} at a type that does not hold it`)
      return v === undefined || v === null ? "none" : `(some ${term(v, type.some, e)})`
    case "ref": {
      const decl = e.mod.types.find((t) => t.id === type.decl)
      if (decl?.k === "alias") return term(v, decl.target, e)
      if (decl?.k === "enum") return term(v, { k: "str" }, e)
      if (decl?.k === "record") {
        const field = (f: (typeof decl.fields)[number]): string => {
          const held = (v as Record<string, unknown>)[f.name]
          return `${f.name} := ${f.optional ? (held === undefined ? "none" : `(some ${term(held, f.type, e)})`) : term(held, f.type, e)}`
        }
        return `{ ${decl.fields.map(field).join(", ")} }`
      }
      if (decl?.k === "union") {
        const variant = decl.variants.find((x) => x.tag === (v as { readonly _tag: string })._tag)!
        return `(.${variant.tag as string} ${term(v, { k: "ref", decl: variant.record }, e)})`
      }
      if (decl?.k === "typeofUnion") {
        const kind = typeof v === "string" ? "str" : "num"
        return `(${typeofCtorName(e.names, decl, typeof v as "string")} ${term(v, decl.members.find((m) => m.k === kind)!, e)})`
      }
    }
  }
  throw new Error(`no Lean term at ${JSON.stringify(type)}`)
}

const file = (name: string): string => `${DIR}/${name}.ts`

async function fixture(name: "input" | "unchecked"): Promise<Emitted> {
  const { program, outcomes } = await extractTypeValid(`${DIR}/${name === "input" ? "tsconfig.json" : "tsconfig.unchecked.json"}`, { repoRoot: REPO })
  expect(outcomes.filter((o) => o.decl.startsWith("v:") && o.status !== "extracted")).toEqual([])
  const mod = program.modules.find((m) => m.path === file(name)) as TsirModule
  return { mod, text: moduleText(mod).join("\n"), names: leanNames(indexProgram([mod]), DEFAULT_LEAN_ROOT) }
}

const probe = (e: Emitted, guards: readonly string[]): string => [HEADER([e.mod]), e.text, `open ${namespacePrefix(e.mod.path, DEFAULT_LEAN_ROOT)}`, ...guards].join("\n")

const shown = (v: unknown): string => JSON.stringify(v, (_, x) => (x === undefined ? "undefined" : x)) ?? "undefined"

/** The emitted definition of `name`. */
const defOf = (text: string, name: string): string => new RegExp(`^def (?:${name}|«${name}») [\\s\\S]*?(?=\\n(?:def |end |--))`, "m").exec(text)![0]

function guardFor(row: Row, node: { readonly value: unknown } | "throws", e: Emitted): string {
  const fn = e.mod.functions.find((f) => f.name === row.fn)!
  const err = defOf(e.text, row.fn).includes("{ε : Type}") ? "(ε := Empty) " : ""
  const call = `(${row.fn === "at" ? "«at»" : row.fn} ${err}${fn.params.map((p, i) => term(row.args[i], p.type, e)).join(" ")})`
  const expected = row.fails === true ? "| some (.error (.model _)) => true" : node === "throws" ? "| some (.error (.thrown _)) => true" : `| some (.ok v) => v == ${term(node.value, fn.result, e)}`
  return `-- ${row.fn}(${row.args.map(shown).join(", ")}) Node: ${node === "throws" ? node : shown(node.value)}\n#guard (match ${call}.run with ${expected} | _ => false)`
}

const load = async (name: string): Promise<Record<string, unknown>> => (await import(pathToFileURL(join(REPO, file(name))).href)) as Record<string, unknown>

function nodeRun(exports: Record<string, unknown>, row: Row): { readonly value: unknown } | "throws" {
  try {
    return { value: (exports[row.fn] as (...args: readonly unknown[]) => unknown)(...row.args) }
  } catch {
    return "throws"
  }
}

/** `mod` with the function `fn` alone (and the helpers), its parameter's type, or that type without its nils, spelled through
 * an alias at every use. */
function viaAlias(mod: TsirModule, fn: TsirModule["functions"][number], part: "whole" | "payload" = "whole"): TsirModule {
  const id = `t:${mod.path}#Absent`
  const whole = fn.params[0]!.type
  const target = part === "payload" && whole.k === "option" ? whole.some : whole
  const alias = { k: "alias", id, name: "Absent", target, span: fn.span } as unknown as TsirTypeDecl
  const declared = JSON.stringify(target)
  // The result keeps its type: it may be spelled like the parameter's.
  const spelled = JSON.parse(JSON.stringify({ ...fn, result: null }), (_, v) => (JSON.stringify(v) === declared ? { k: "ref", decl: id } : v)) as typeof fn
  expect(spelled.params[0]!.type).toEqual(target === whole ? { k: "ref", decl: id } : { ...whole, some: { k: "ref", decl: id } })
  return { ...mod, types: [...mod.types, alias], functions: [{ ...spelled, result: fn.result }, ...mod.functions.filter((f) => HELPERS.includes(f.name))], constants: [] }
}

describe("an element or a property read through an optional chain on `T | null | undefined` (T-P6-207)", () => {
  it("every row and every constant agrees with Node in the real Lean compiler, and every function has a row", { timeout: 900000 }, async () => {
    const e = await fixture("input")
    const exports = await load("input")
    expect(new Set([...ROWS.map((row) => row.fn), ...HELPERS])).toEqual(new Set(e.mod.functions.map((f) => f.name)))
    // The headline facts are Node's: `null` short-circuits to `undefined`, and the index that throws does not run.
    expect([nodeRun(exports, { fn: "widened", args: [null] }), nodeRun(exports, { fn: "thrown", args: [null, -1] }), nodeRun(exports, { fn: "thrown", args: [[], -1] })]).toEqual([{ value: undefined }, { value: undefined }, "throws"])
    const constants = e.mod.constants.map((c) => `-- ${c.name} Node: ${shown(exports[c.name])}\n#guard ${c.name} == ${term(exports[c.name], c.type, e)}`)
    expect(constants).toHaveLength(9)
    const outcome = await lean(probe(e, [...ROWS.map((row) => guardFor(row, nodeRun(exports, row), e)), ...constants]), { name: "OptionalElementBothNilsProbe" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("every row agrees with Node with `noUncheckedIndexedAccess` off", { timeout: 900000 }, async () => {
    const e = await fixture("unchecked")
    const exports = await load("unchecked")
    expect(new Set(UNCHECKED_ROWS.map((row) => row.fn))).toEqual(new Set(e.mod.functions.map((f) => f.name)))
    const outcome = await lean(probe(e, UNCHECKED_ROWS.map((row) => guardFor(row, nodeRun(exports, row), e))), { name: "OptionalElementBothNilsUncheckedProbe" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: a guard that keeps `null` as the chain's value is rejected by the same probe", { timeout: 900000 }, async () => {
    const e = await fixture("input")
    const outcome = await lean(probe(e, [guardFor({ fn: "widened", args: [null] }, { value: null }, e)]), { name: "OptionalElementBothNilsControl" })
    expect(outcome.status).not.toBe(0)
    expect(outcome.output).toContain("did not evaluate to `true`")
  })

  it("the receiver is read through `val?` once, in each form; one nil, or one narrowed away, is the `Option` it was", async () => {
    const { text } = await fixture("input")
    const body = (name: string): string => defOf(text, name)
    for (const name of ["list", "text", "at"]) expect(body(name)).toMatch(/Option\.bind \(TsLean\.Nilable\.val\? x\) \(fun (present_\d+) => TsLean\.(?:Array\.getIndex|JsString\.get) \1 /)
    for (const name of ["thrown", "bag", "bagLiteral", "bagName", "bagThrown"]) expect(body(name)).toMatch(/match \(TsLean\.Nilable\.val\? x\) with\n +\| some present_\d+ => do\n[\s\S]*\n +\| none => pure none/)
    for (const name of ["list", "nested", "deep", "bag", "bagOfLists", "listOfBags"]) expect(body(name).match(/val\?/g)).toHaveLength(1)
    for (const name of ["onlyNull", "onlyUndefined", "noNil"]) expect(body(name)).not.toContain("Nilable")
    for (const name of ["noUndefined", "noNull"]) expect(body(name)).not.toContain("val?")
  })

  it("a receiver declared at an alias of the option, or of its payload, is the same read (the front end inlines such an alias today)", async () => {
    const { mod, text } = await fixture("input")
    for (const name of ["list", "text", "thrown", "bag", "onlyNull", "onlyUndefined", "noNil"]) {
      const fn = mod.functions.find((f) => f.name === name)!
      const lines = (s: string): string => s.split("\n").slice(1).join("\n").replace(/_\d+\b/g, "_#")
      for (const part of ["whole", "payload"] as const) {
        const aliased = moduleText(viaAlias(mod, fn, part)).join("\n")
        expect(lines(defOf(aliased, name)), `${name}, ${part}`).toBe(lines(defOf(text, name)))
      }
    }
  })

  it("an element of `unknown` values is the carrier's own `undefined` for either nil (from TypeScript: `optional-list-of-unknown.test.ts`, T-P6-210)", { timeout: 900000 }, async () => {
    const { mod } = await fixture("input")
    const fn = mod.functions.find((f) => f.name === "list")!
    const unknown = { k: "opaque", origin: { k: "lib", name: "unknown" } }
    const text = JSON.parse(JSON.stringify(fn), (k, v) => (k === "elem" || k === "result" ? unknown : v?.k === "index" ? { ...v, type: unknown } : v)) as typeof fn
    const only: TsirModule = { ...mod, functions: [text], constants: [] }
    const e: Emitted = { mod: only, text: moduleText(only).join("\n"), names: leanNames(indexProgram([only]), DEFAULT_LEAN_ROOT) }
    const guards = [["TsLean.Nilable.null", "isUndef"], ["TsLean.Nilable.undef", "isUndef"], ["(TsLean.Nilable.val [])", "isUndef"], ["(TsLean.Nilable.val [TsLean.Unknown.null])", "isNull"]].map(([x, test]) => `#guard (match (list (ε := Empty) ${x}).run with | some (.ok v) => TsLean.Unknown.${test} v | _ => false)`)
    const outcome = await lean(probe(e, guards), { name: "OptionalElementBothNilsUnknown" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("a read whose own value holds `null`, and a member of a tuple, are refused, whatever nil the receiver holds", async () => {
    const { program } = await extractTypeValid(`${DIR}/tsconfig.refused.json`, { repoRoot: REPO })
    const mod = program.modules.find((m) => m.path === file("refused")) as TsirModule
    const { declarations } = translate([mod])
    const refused = (part: string): unknown => expect.objectContaining({ status: "refused", code: "TSL-E500", detail: expect.stringContaining(part) })
    expect(mod.functions.map((f) => [f.name, declarations.get(f.id as string)])).toEqual([
      ["member", refused("a read `t?.[k]` of an optional tuple has no emission")],
      ["nilElements", refused("an array index read over an array whose elements are `T | null | undefined` has no emission")],
      ["nullElements", refused("an array index read over an array whose elements are `T | null` has no emission")],
      ["nullField", refused("`?.s` whose value is `T | null | undefined`")],
      ["nullValues", refused("a property read of a string-keyed plain object whose values are `V | null` has no emission")],
    ])
    // The tuple is found through an alias of the option too.
    const member = mod.functions.find((f) => f.name === "member")!
    expect(translate([viaAlias(mod, member)]).declarations.get(member.id as string)).toEqual(refused("a read `t?.[k]` of an optional tuple has no emission"))
  })
})

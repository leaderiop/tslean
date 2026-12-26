import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { Effect } from "effect"
import { describe, expect, it } from "vitest"
import { fieldValueType } from "@ts-lean/tsir"
import type { ObjectSource, TsirExpr, TsirModule, TsirStmt, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { extractTypeValid } from "../../front/src/extract.ts"
import { atHeldTypes, lackedByCall } from "../src/held-types.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { functionOf, moduleOf, translateOne } from "./support/translate-one.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"

/** T-P6-225: a list, an object, a function or a call made of a record that a type predicate claims has more fields. Its type is the one
 * of what it holds (`held-types.ts`), so a program that uses only the fields the record is stored with is emitted and gives Node's
 * value, and a use of an added field is refused where it is made. Each module is elaborated by the real compiler. */

const DIR = "packages/translate/test/fixtures/container-of-a-claimed-record"
const REL = `${DIR}/input.ts`
const REFUSED = `${DIR}/refused.ts`

type Args = readonly unknown[]
// 5 is the value the predicates answer `false` for. A row whose value has the field the claim adds holds what the model leaves out.
const RECORDS: Args = [{ v: undefined }, { v: 1 }, { v: 5 }, { v: 2, z: 7 }]
const TAGGED: Args = ["A", "B"].flatMap((_tag) => [1, 5].map((v) => ({ _tag, v })))
const LISTS: Args = [[], RECORDS, ...RECORDS.map((b) => [b])]

/** The values a parameter of `type` is given. */
function valuesOf(type: TsirType, mod: TsirModule): Args {
  if (type.k === "bool") return [true, false]
  if (type.k === "num") return [0, 1, 3]
  if (type.k === "array") return LISTS
  if (type.k === "option") return [undefined, ...valuesOf(type.some, mod)]
  const decl = type.k === "ref" ? mod.types.find((t) => t.id === type.decl) : undefined
  if (decl?.k === "typeofUnion") return [true, ...RECORDS]
  if (decl?.k !== "record") throw new Error(`no values at ${JSON.stringify(type)}`)
  if (decl.fields.some((f) => f.name === "_tag")) return TAGGED
  if (decl.name === "Pair") return RECORDS.flatMap((b) => [1, undefined].map((v) => ({ b, v })))
  if (decl.name === "Chain") return RECORDS.map((b) => ({ b, next: { b: RECORDS[1], next: null } }))
  if (decl.name === "Longer") return RECORDS.map((b) => ({ v: (b as { readonly v?: number }).v, n: 8 }))
  if (decl.name === "Extra") return [{ v: 4, z: 6 }]
  return decl.fields[0]!.name === "v" ? RECORDS : valuesOf(decl.fields[0]!.type, mod).map((x) => ({ [decl.fields[0]!.name]: x }))
}

/** The Lean term of a value at a TSIR type. */
function term(v: unknown, type: TsirType, mod: TsirModule): string {
  switch (type.k) {
    case "num": return `(TsLean.JsNum.int (${v as number}))`
    case "bool": return String(v)
    case "null": case "undef": return "none"
    case "str": return `(TsLean.JsString.ofUtf16 ${JSON.stringify(v)})`
    case "array": return `[${(v as Args).map((x) => term(x, type.elem, mod)).join(", ")}]`
    case "option": return v === undefined || v === null ? "none" : `(some ${term(v, type.some, mod)})`
    case "ref": {
      const decl = mod.types.find((t) => t.id === type.decl)
      if (decl?.k === "typeofUnion") return typeof v === "boolean" ? `(.boolean ${v})` : `(.record ${term(v, decl.members.find((m) => m.k === "ref")!, mod)})`
      if (decl?.k === "record") return `{ ${decl.fields.map((f) => `${f.name} := ${term((v as Record<string, unknown>)[f.name], fieldValueType(f), mod)}`).join(", ")} }`
    }
  }
  throw new Error(`no Lean term at ${JSON.stringify(type)}`)
}

const guard = (name: string, args: Args, expected: unknown, mod: TsirModule): string => {
  const fn = mod.functions.find((f) => f.name === name)!
  // A computation is run on both sides.
  const effect = fn.result.k === "lib" ? fn.result.args[0] : undefined
  const same = `v == (${effect === undefined ? term(expected, fn.result, mod) : term(Effect.runSync(expected as Effect.Effect<unknown>), effect, mod)} : type_of% v)`
  const value = effect === undefined ? `| some (.ok v) => ${same}` : `| some (.ok e) => (match (e ()).run with | some (.ok v) => ${same} | _ => false)`
  return `#guard (match (${name} ${fn.params.map((p, i) => term(args[i], p.type, mod)).join(" ")} : TsLean.JsResult TsLean.TslValue _).run with ${value} | _ => false)`
}

/** The calls of an external over an object it may tell from another with the same fields, or a callback whose calls the
 * model does not have whole, or an external that gives an element of its list at a type with a key more: refused `TSL-E214` in front (T-P6-293). Those of `refused.ts` are in its ownership-only program, for the
 * translator's own refusal. */
const LOSSY = ["lastOf", "fromObjectOther", "fromObjectIgnored"]
const fixture = async (path: string): Promise<TsirModule> => {
  const options = { repoRoot: REPO }
  const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, path === REFUSED ? { ...options, reportOwnershipOnly: true } : options)
  const lost = path === REFUSED ? [] : LOSSY
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${path}#`) && o.status !== "extracted" && !o.decl.endsWith("#SizesTag")).map((o) => [o.decl.split("#")[1], o.codes.map(String)])).toEqual(lost.map((name) => [name, ["TSL-E214"]]))
  return program.modules.find((m) => m.path === path) as TsirModule
}

/** The header with the externals this module calls in the place of those of the corpus: `Array.of` is the list of its arguments, any
 * other has no value, so the functions that call one ({@link UNKNOWN}) are only elaborated. */
function header(mod: TsirModule): string {
  const corpus = HEADER([mod]).split("\n").filter((l) => !/^(opaque |\/-- `x:|namespace TsLeanCorpus.External|end TsLeanCorpus.External)/.test(l))
  const own = translate([mod]).files["TsLeanCorpus/External.lean"]!.split("\n").filter((l) => l.startsWith("opaque ")).map((l) => (l.includes("ArrayConstructor_of_") ? `${l.replace(/^opaque /, "def ")} := pure [${[...l.matchAll(/\((p\d+) :/g)].map(([, p]) => p).join(", ")}]` : l))
  return [...corpus, "namespace TsLeanCorpus.External", ...own, "end TsLeanCorpus.External"].join("\n")
}
const UNKNOWN = /^(placed|from.*)$/

const LACKS = (field: string, record: string): string => `the field \`.${field}\` has no emission here: the value is a \`${record}\` where it is stored, and that record declares no \`${field}\``

describe("a container of a record that a type predicate adds a field to (T-P6-225)", () => {
  it("is emitted where the program uses only what the stored record declares: Node's value, in the real Lean compiler", { timeout: 900000 }, async () => {
    const mod = await fixture(REL)
    const node = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...args: Args) => unknown>
    const { declarations } = translate([mod])
    // The callback of `fromTuples` takes a list where the element is a tuple, which has no conversion (T-P6-293).
    expect([...declarations].filter(([, d]) => d.status !== "emitted").map(([id, d]) => [id.split("#")[1], (d as { readonly code?: string }).code])).toEqual([["fromTuples", "TSL-E512"]])
    // The records the translator adds are no declarations of the program.
    expect([...declarations.keys()].sort()).toEqual([...mod.types, ...mod.functions, ...mod.constants].map((d) => String(d.id)).sort())
    const guards = Object.keys(node).filter((name) => typeof node[name] === "function" && !UNKNOWN.test(name) && !LOSSY.includes(name)).flatMap((name) => {
      const params = mod.functions.find((f) => f.name === name)!.params.map((p) => valuesOf(p.type, mod))
      const rows = params.reduce<readonly Args[]>((all, values) => all.flatMap((row) => values.map((v) => [...row, v])), [[]])
      return rows.map((args) => guard(name, args, node[name]!(...args), mod))
    })
    const text = [header(mod), moduleText(mod).join("\n"), `open ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}`]
    const outcome = await lean([...text, ...guards].join("\n"), { name: "ClaimedContainer", runTimeoutMs: 600000 })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
    // Control: another value is not the answer.
    const rejected = await lean([...text, guard("list", [{ v: 1 }], 2, mod)].join("\n"), { name: "ClaimedContainerControl", runTimeoutMs: 600000 })
    expect(rejected.output).toContain("did not evaluate to `true`")
  })

  it("is refused at the function that uses an added field through it, and the rest of the module elaborates", { timeout: 900000 }, async () => {
    const mod = await fixture(REFUSED)
    const { declarations } = translate([mod])
    const refused = new Map([...declarations].filter(([, d]) => d.status !== "emitted").map(([id, d]) => [id.split("#")[1]!, d]))
    expect([...refused.keys()].sort()).toEqual([...mod.functions, ...mod.constants].filter((f) => f.exported && f.name !== "kept" && f.name !== "SizesTag").map((f) => f.name).sort())
    for (const [name, d] of refused) {
      const detail = name.startsWith("claimedIndex") ? "the field `.0` has no emission here" : name.startsWith("changed") ? `that record declares no \`${name === "changedVariant" ? "_tag" : "z"}\`` : /(Variant|VariantTest|Union)$/.test(name) ? LACKS("_tag", "B") : /^(objectSpread|keyedLacked)$/.test(name) ? "that record declares no `z`" : LACKS("z", "B")
      expect(d, name).toMatchObject({ code: "TSL-E500", detail: expect.stringContaining(detail) })
    }
    const outcome = await lean([header(mod), moduleText(mod).join("\n")].join("\n"), { name: "ClaimedContainerRefused", runTimeoutMs: 600000 })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  // The front-end refuses most merges of a claimed value (TSL-E305), so these are written in TSIR.
  it("leaves a field that only a claim gives out of a merge, unless a later source always gives it", () => {
    const [span, num] = [{ file: "input.ts", start: 0, end: 0, line: 1, column: 1 }, { k: "num" } as const]
    const ref = (name: string): TsirType => ({ k: "ref", decl: `t:input.ts#${name}` }) as TsirType
    const rec = (name: string, fields: string, optional = ""): TsirTypeDecl => ({ k: "record", id: `t:input.ts#${name}`, name, exact: true, fields: [...fields].map((f) => ({ name: f, type: num, optional: optional.includes(f) })) }) as unknown as TsirTypeDecl
    const local = (name: string, type: string): ObjectSource => ({ k: "spread", value: { k: "var", ref: `l:${name}`, type: ref(type), span } }) as unknown as ObjectSource
    const props = (name: string): ObjectSource => ({ k: "props", fields: [{ name, value: { k: "lit", value: 1, type: num, span } }] }) as unknown as ObjectSource
    const when = (source: ObjectSource): ObjectSource => ({ k: "when", test: { k: "var", ref: "l:t", type: { k: "bool" }, span }, then: [source], else: [] }) as unknown as ObjectSource
    const read = (field: string, ...sources: readonly ObjectSource[]): string => {
      const expr = { k: "field", obj: { k: "spreadMerge", sources, type: ref("M"), span }, name: field, optionalChain: false, type: num, span } as unknown as TsirExpr
      const { outcome, bodyLines } = translateOne({ expr }, { params: { b: ref("B"), d: ref("Full"), o: ref("Maybe"), t: { k: "bool" }, f: { k: "fn", params: [], result: ref("B"), throws: null } }, types: [rec("B", "v"), rec("Extra", "vz"), rec("Full", "vz"), rec("Maybe", "vz", "z"), rec("M", "vwz")] })
      return outcome.status === "emitted" ? bodyLines.join("\n") : outcome.detail
    }
    const none = "declares no `z`"
    expect(read("w", props("w"), local("b", "Extra"))).not.toContain(none)
    expect(read("z", props("w"), local("b", "Extra"))).toContain(none)
    expect(read("z", props("w"), local("b", "Extra"), props("z"))).not.toContain(none)
    expect(read("z", props("w"), local("b", "Extra"), local("d", "Full"))).not.toContain(none)
    // A source that may give nothing decides nothing.
    const called = { k: "spread", value: { k: "call", callee: "l:f", args: [], type: ref("Extra"), span } } as unknown as ObjectSource
    for (const claimed of [local("b", "Extra"), called]) {
      expect(read("w", props("w"), claimed, when(props("z")))).toContain(none)
      expect(read("w", props("w"), claimed, local("o", "Maybe"))).toContain(none)
      expect(read("w", props("w"), props("z"), claimed)).toContain(none)
    }
  })
  // The front-end refuses an iterator (TSL-E102), so its call is written in TSIR.
  it("refuses a callback that takes a parameter where the elements of a claimed source are not known", () => {
    const [span, num] = [{ file: "input.ts", start: 0, end: 0, line: 1, column: 1 }, { k: "num" } as const]
    const ref = (name: string): TsirType => ({ k: "ref", decl: `t:input.ts#${name}` }) as TsirType
    const rec = (name: string, fields: string): TsirTypeDecl => ({ k: "record", id: `t:input.ts#${name}`, name, exact: true, fields: [...fields].map((f) => ({ name: f, type: num, optional: false })) }) as unknown as TsirTypeDecl
    const iterator = (of: TsirType): TsirType => ({ k: "lib", model: "lib:es/ArrayIterator#type", args: [of] }) as unknown as TsirType
    const from = (source: string, params: readonly TsirType[], body: string): string => {
      const callback = { k: "lambda", captures: ["l:b"], params: params.map((type) => ({ id: "l:x", name: "x", type })), body: { k: "var", ref: "l:b", type: ref(body), span }, type: { k: "fn", params, result: ref(body), throws: null }, span }
      const expr = { k: "extCall", ext: "x:es/ArrayConstructor#from", args: [{ k: "call", callee: "l:f", args: [], type: iterator(ref(source)), span }, callback], type: { k: "array", elem: ref(body), readonly: false }, span } as unknown as TsirExpr
      const { outcome } = translateOne({ expr }, { result: { k: "array", elem: ref("B"), readonly: false }, params: { b: ref("B"), f: { k: "fn", params: [], result: iterator(ref("B")), throws: null } }, types: [rec("B", "v"), rec("Extra", "vz")] })
      return outcome.status === "emitted" ? "" : outcome.detail
    }
    const none = "declares no `z`"
    expect(from("Extra", [num], "B")).toContain(none)
    expect(from("Extra", [], "B")).not.toContain(none)
    // What the callback gives is not what it is handed.
    expect(from("B", [num], "Extra")).not.toContain(none)
  })
  // `Effect.catchTag` over a claimed failure has no emission yet, and a row that is not admitted never reaches the pass (TSL-E401).
  it("asks the Effect adapter which channel a row hands to its callback; a row it does not know is taken to hand on both", () => {
    const [span, num] = [{ file: "input.ts", start: 0, end: 0, line: 1, column: 1 }, { k: "num" } as const]
    const ref = (name: string): TsirType => ({ k: "ref", decl: `t:input.ts#${name}` }) as TsirType
    const rec = (name: string, fields: string): TsirTypeDecl => ({ k: "record", id: `t:input.ts#${name}`, name, exact: true, fields: [...fields].map((f) => ({ name: f, type: num, optional: false })) }) as unknown as TsirTypeDecl
    const effect = (success: TsirType, failure: TsirType): TsirType => ({ k: "lib", model: "pkg:effect/Effect#Effect", args: [success, failure, { k: "never" }] }) as unknown as TsirType
    const lacks = (row: string, claimed: TsirType, stored: TsirType): string | undefined => {
      const callback = { k: "lambda", captures: [], params: [{ id: "l:x", name: "x", type: ref("Opt") }], body: { k: "lit", value: 1, type: num, span }, type: { k: "fn", params: [ref("Opt")], result: num, throws: null }, span }
      const value = { k: "libCall", model: `pkg:effect/Effect#${row}`, receiver: null, args: [{ k: "call", callee: "l:f", args: [], type: claimed, span }, callback], type: effect(num, num), span } as unknown as TsirExpr
      const fn = functionOf("input.ts", "probe", { params: { f: { k: "fn", params: [], result: stored, throws: null } as unknown as TsirType }, result: effect(num, num), body: [{ k: "return", value, span } as unknown as TsirStmt] })
      const [body] = atHeldTypes([moduleOf("input.ts", { types: [rec("B", "v"), rec("Extra", "vz"), rec("Opt", "vz")], functions: [fn] })]).modules[0]!.functions[0]!.body
      return lackedByCall((body as Extract<TsirStmt, { readonly k: "return" }>).value!)?.name
    }
    const [B, Extra] = [ref("B"), ref("Extra")]
    const asked = (row: string): readonly (string | undefined)[] => [lacks(row, effect(Extra, num), effect(B, num)), lacks(row, effect(num, Extra), effect(num, B))]
    for (const row of ["map", "flatMap"]) expect(asked(row), row).toEqual(["z", undefined])
    for (const row of ["catch", "catchTag"]) expect(asked(row), row).toEqual([undefined, "z"])
    expect(asked("notAdmitted")).toEqual(["z", "z"])
  })
})

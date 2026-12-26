import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { MemberKind, TsirExpr, TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { DATE_VALUE_TYPE, isDateValueType } from "@ts-lean/tsir/builtins"
import { extractTypeValid } from "../../front/src/extract.ts"
import { missingOnWidening } from "../../front/src/ownership/exact.ts"
import { conversion } from "../src/convert.ts"
import { DEFAULT_LEAN_ROOT, leanNames, namespacePrefix } from "../src/lean-names.ts"
import type { LeanNames } from "../src/lean-names.ts"
import { indexProgram } from "../src/program.ts"
import { translate } from "../src/translation.ts"
import { typeofCtorName, typeofNarrowing } from "../src/typeof-unions.ts"
import type { TypeofUnionDecl } from "../src/typeof-unions.ts"
import { emitTypes } from "../src/type-decls.ts"
import { HEADER, REPO, canonicalText, lean, moduleText } from "./support/lean-probe.ts"
import { probeScope } from "./support/probe-scope.ts"

/** T-P6-108: a union of primitive members, with or without a `Date`, and one record (`string | Options`, tempo's
 * `DateInput | FormatOptions`, `tsir/0.18`) is a Lean sum whose `.record` constructor carries the record's structure.
 * `typeof x` answers `"object"` for it, as for the `Date`, and `x instanceof Date` is `false` of it. Each row runs the
 * fixture function in Node (this process imports the fixture; a `Date` argument is a fresh `new Date(t)` per run) and
 * becomes a `#guard` on the emitted Lean, through the real compiler. */

const DIR = "packages/translate/test/fixtures/primitive-or-record-union"
const REL = `${DIR}/input.ts`

/** A `Date` argument, by its time value. */
class At {
  readonly t: number
  constructor(t: number) {
    this.t = t
  }
}
const at = (t: number): At => new At(t)

interface Row {
  readonly fn: string
  readonly args: readonly unknown[]
}

const NAN_DATE = at(Number.NaN)
const TEXTS = ["", "object", " \u{1F600} "]
const OPTIONS = [{ text: "" }, { text: "string", size: 0 }, { text: "t", size: 3 }]
const SO: readonly unknown[] = [...TEXTS, ...OPTIONS]
const DATES = [at(0), NAN_DATE]
const FORMATS = [{ date: "2020" }, { date: at(5), locale: "fr" }, { date: NAN_DATE, genitive: false }, { date: "", locale: "", genitive: true }]
const DF: readonly unknown[] = [...DATES, ...FORMATS]
const SDF: readonly unknown[] = [...TEXTS, ...DF]
const LEAF = { up: [1, { up: [] }] }
const each = (fns: readonly string[], values: readonly unknown[]): Row[] => fns.flatMap((fn) => values.map((x) => ({ fn, args: [x] })))

const ROWS: readonly Row[] = [
  ...each(["isText", "isObject", "isNoObject", "isFunction", "kindOf", "isList", "truthy", "textOf", "sizeOf"], SO),
  ...each(["formatIsText", "formatIsObject", "formatIsDate", "formatKind", "formatIsList", "threeWays", "notText", "tempoFormat", "reassigned"], SDF),
  ...each(["dateOrOptions", "dateOrOptionsKind", "whole"], DF),
  { fn: "tempoFormat", args: ["x", "de", true] },
  { fn: "tempoFormat", args: [{ date: "y" }, "de", false] },
  ...each(["dateNumber"], ["abc", at(7)]),
  ...SO.flatMap((x) => [{ fn: "tempoParse", args: [x] }, { fn: "tempoParse", args: [x, 3] }]),
  ...each(["fromText"], TEXTS),
  { fn: "fromLiteral", args: ["s", 2] },
  ...each(["fromOptions"], OPTIONS),
  { fn: "chosen", args: [true, "s"] },
  { fn: "chosen", args: [false, "s"] },
  ...each(["countRecords"], [SDF, []]),
  ...each(["held"], SO.map((of) => ({ of }))),
  ...each(["optionalText", "optionalIsObject"], [undefined, ...SO]),
  ...each(["nullableIsObject"], [null, ...SO]),
  ...each(["nullableIsDate"], [null, ...SDF]),
  ...each(["maybeDate"], [undefined, null, ...SDF]),
  ...each(["duration"], [0, Number.NaN, {}, { days: 2 }, { hours: 5 }, { days: 1, hours: 1 }]),
  { fn: "emptyDuration", args: [] },
  ...each(["flagOr"], [true, false, { on: true }, { on: false }]),
  ...each(["fourKinds"], ["", 0, false, ...OPTIONS]),
  ...each(["leftmost"], [{ left: "l" }, { left: { left: "m" }, right: 3 }, { left: "", right: LEAF }]),
  ...each(["leafSize"], [4, LEAF, { up: [] }]),
  { fn: "loaded", args: [] },
]

const num = (v: number): string => {
  if (Number.isNaN(v)) return "TsLean.JsNum.nan"
  if (Object.is(v, -0)) throw new Error("no row holds -0")
  if (!Number.isSafeInteger(v)) throw new Error(`no row holds ${v}`)
  return `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})`
}
const str = (v: string): string => `(TsLean.JsString.ofUnits #[${Array.from({ length: v.length }, (_, k) => v.charCodeAt(k)).join(", ")}])`

interface Emitted {
  readonly mod: TsirModule
  readonly names: LeanNames
}

/** The Lean term of a value at a TSIR type (a `Date` is an {@link At} or a real `Date`). */
function term(v: unknown, type: TsirType, e: Emitted): string {
  if (isDateValueType(type)) {
    const t = v instanceof Date ? v.getTime() : (v as At).t
    return Number.isNaN(t) ? "TsLean.JsDate.nanCell" : `(TsLean.JsDate.cellOfInt ${t < 0 ? `(${t})` : t})`
  }
  switch (type.k) {
    case "num":
      return num(v as number)
    case "bool":
      return String(v)
    case "str":
      return str(v as string)
    case "array":
      return `[${(v as unknown[]).map((x) => term(x, type.elem, e)).join(", ")}]`
    case "option":
      if (type.none === "both") return v === undefined ? "TsLean.Nilable.undef" : v === null ? "TsLean.Nilable.null" : `(TsLean.Nilable.val ${term(v, type.some, e)})`
      return v === undefined || v === null ? "none" : `(some ${term(v, type.some, e)})`
    case "ref": {
      const decl = e.mod.types.find((t) => t.id === type.decl)
      if (decl?.k === "enum") return str(v as string)
      if (decl?.k === "record") {
        const fields = decl.fields.map((f) => `${f.name} := ${term((v as Record<string, unknown>)[f.name], f.optional && f.type.k !== "option" ? { k: "option", some: f.type, none: "undef" } : f.type, e)}`)
        return `({ ${fields.join(", ")} } : ${e.names.ref(decl.id, "record")})`
      }
      if (decl?.k === "alias") return term(v, decl.target, e)
      if (decl?.k !== "typeofUnion") break
      const tag: MemberKind = v instanceof At || v instanceof Date ? "object" : typeof v === "object" ? "record" : (typeof v as MemberKind)
      const kinds: Partial<Record<TsirType["k"], MemberKind>> = { str: "string", num: "number", bool: "boolean", opaque: "object", ref: "record" }
      return `(${typeofCtorName(e.names, decl, tag)} ${term(v, decl.members.find((m) => kinds[m.k] === tag)!, e)})`
    }
  }
  throw new Error(`no Lean term at ${JSON.stringify(type)}`)
}

async function fixture(): Promise<Emitted> {
  const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
  const mod = program.modules.find((m) => m.path === REL) as TsirModule
  return { mod, names: leanNames(indexProgram([mod]), DEFAULT_LEAN_ROOT) }
}

type Fn = (...args: unknown[]) => unknown

/** The argument Node is given: every {@link At} a fresh `Date`. */
function live(v: unknown): unknown {
  if (v instanceof At) return new Date(v.t)
  if (Array.isArray(v)) return v.map(live)
  if (v !== null && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, live(x)]))
  return v
}

const shown = (v: unknown): string => (v instanceof At ? `Date(${v.t})` : v instanceof Date ? `Date(${v.getTime()})` : Array.isArray(v) ? `[${v.map(shown).join(", ")}]` : v !== null && typeof v === "object" ? JSON.stringify(v) : typeof v === "string" ? JSON.stringify(v) : String(v))

function guardFor(row: Row, node: unknown, e: Emitted): string {
  const fn = e.mod.functions.find((f) => f.name === row.fn)
  if (fn === undefined) throw new Error(`no function ${row.fn}`)
  const call = `(${row.fn} (ε := Empty) ${fn.params.map((p, i) => term(row.args[i], p.type, e)).join(" ")})`
  return `-- ${row.fn}(${row.args.map(shown).join(", ")}) — Node: ${shown(node)}\n#guard (match ${call}.run with | some (.ok v) => v == ${term(node, fn.result, e)} | _ => false)`
}

const probe = (e: Emitted, guards: readonly string[]): string => `${HEADER([e.mod])}\n${moduleText(e.mod).join("\n")}\nopen ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}\n${guards.join("\n")}\n`

describe("a union of primitive members and one record agrees with Node in the real Lean compiler (T-P6-108)", () => {
  it("every row agrees with Node, and every function of the fixture has a row", { timeout: 900000 }, async () => {
    const e = await fixture()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>
    expect(new Set(ROWS.map((r) => r.fn))).toEqual(new Set(e.mod.functions.map((f) => f.name)))
    const node = (fn: string, ...args: unknown[]): unknown => exports[fn]!(...args.map(live))
    // The headline rows are real in Node: a record and a `Date` have one `typeof`; only the `Date` is an instance.
    expect([node("formatKind", { date: "2020" }), node("formatKind", NAN_DATE), node("formatIsDate", { date: "2020" }), node("formatIsDate", NAN_DATE)]).toEqual(["object", "object", false, true])
    expect([node("tempoFormat", { date: NAN_DATE, genitive: false }), node("tempoFormat", "object"), node("chosen", false, "s")]).toEqual(["date|none|n", "object|device|n", { text: "s" }])
    const outcome = await lean(probe(e, ROWS.map((row) => guardFor(row, node(row.fn, ...row.args), e))), { name: "PrimitiveOrRecordUnionProbe" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: a guard claiming the record is an instance of `Date` is rejected by the same probe", { timeout: 900000 }, async () => {
    const e = await fixture()
    const outcome = await lean(probe(e, [guardFor({ fn: "formatIsDate", args: [{ date: "2020" }] }, true, e)]), { name: "PrimitiveOrRecordUnionControl" })
    expect(outcome.status).not.toBe(0)
  })

  it("the record is its own constructor; `instanceof Date` tests the `Date`'s; `Array.isArray` is `false`; a recursive union is in its family's block", async () => {
    const e = await fixture()
    const emitted = moduleText(e.mod).join("\n")
    const declared = canonicalText(e.mod, "Sum_StringOrDateOrFormatOptions")
    expect(declared).toMatch(/inductive Sum_StringOrDateOrFormatOptions where\n {2}\| string \(v : [^\n]*\)\n {2}\| object \(v : TsLean\.JsDate\.Cell\)\n {2}\| record \(v : TsLeanCorpus\.Shapes\.Shape_\w+\)\n {2}deriving Repr, BEq\n/)
    expect(declared).toMatch(/def Sum_StringOrDateOrFormatOptions\.tsTypeof [^\n]*\n {2}\| \.string _ => [^\n]*"string"\)\n {2}\| \.object _ => [^\n]*"object"\)\n {2}\| \.record _ => [^\n]*"object"\)\n/)
    expect(emitted).toMatch(/def formatIsDate [^\n]*\n {2}do\n {4}return \([^\n]*tsAs_object x\)\.isSome\n/)
    expect(emitted).toMatch(/def isList [^\n]*\n {2}do\n {4}return false\n/)
    expect(emitted).toMatch(/mutual\n(?: {2}[^\n]*\n)*? {2}structure Record_Tree where\n(?: {2}[^\n]*\n)*end\n/)
    expect(emitted).toMatch(/mutual\n(?: {2}[^\n]*\n)*? {2}inductive Sum_StringOrTree where\n {4}\| string \(v : TsLean\.JsString\)\n {4}\| record \(v : [^\n]*Record_Tree\)\n(?! {4}deriving)/)
    // Its value has a form (T-P6-135) unless a member is, or holds, a `Date`.
    expect(emitted).toMatch(/def enc_Record_Holder /)
  })
})

describe("the translator refuses what has no emission, whatever the front end admits (T-P6-108)", () => {
  it("`===` of two such values: object identity (TSL-E500)", async () => {
    const { mod } = await fixture()
    const fn = mod.functions.find((f) => f.name === "isText")!
    const p = fn.params[0]!
    const x: TsirExpr = { k: "var", ref: p.id, type: p.type, span: fn.span }
    const value: TsirExpr = { k: "eq", strict: true, negate: false, l: x, r: x, type: { k: "bool" }, span: fn.span }
    const outcome = translate([{ ...mod, functions: [{ ...fn, body: [{ k: "return", value }] }], constants: [] }]).declarations.get(fn.id)
    expect(outcome).toMatchObject({ status: "refused", code: "TSL-E500" })
    expect((outcome as { detail: string }).detail).toContain("object identity")
  })

  it("a conversion into the record member fills the fields the front end's widening check names, alone and from another union", async () => {
    const { mod } = await fixture()
    const id = (name: string): TypeofUnionDecl["id"] => `t:${REL}#${name}` as TypeofUnionDecl["id"]
    const plain = { k: "record", id: id("Plain"), name: "Plain", fields: [{ name: "text", type: { k: "str" }, optional: false }], exact: false } as unknown as TsirTypeDecl
    const from: TsirTypeDecl = { k: "typeofUnion", id: id("StringOrPlain"), name: "StringOrPlain", members: [{ k: "str" }, { k: "ref", decl: id("Plain") }] }
    const wide = { ...mod, types: [...mod.types, plain, from], functions: [mod.functions[0]!], constants: [] }
    const program = indexProgram([wide])
    const scope = probeScope(program, leanNames(program, DEFAULT_LEAN_ROOT), mod.functions[0]!.id)
    const to: TsirType = { k: "ref", decl: id("StringOrOptions") }
    for (const source of [plain, from]) {
      const type: TsirType = { k: "ref", decl: source.id }
      expect(conversion(type, to, { rule: "declared", path: "body[0].init" }, scope), source.name).toMatchObject({ k: "term", absent: ["size"] })
      expect(missingOnWidening(type, to, program.facts.types)?.path, source.name).toBe("size")
    }
  })

  it("the site of each union is the line that abbreviates it, or in a recursive family the line that declares its inductive", async () => {
    const { mod, names } = await fixture()
    const { lines, sites } = emitTypes(mod, new Map(mod.types.map((t) => [t.id, t])), names)
    const unions = mod.types.filter((t) => t.k === "typeofUnion")
    expect(unions.map((t) => t.name)).toEqual(expect.arrayContaining(["StringOrOptions", "StringOrTree", "NumberOrLeaf"]))
    for (const t of unions) expect(lines[sites.get(t.id)!], t.name).toContain(["StringOrTree", "NumberOrLeaf"].includes(t.name) ? `  inductive ${names.site(t.id, "typeofUnion")} where` : `abbrev ${names.site(t.id, "typeofUnion")} := TsLeanCorpus.Shapes.Sum_`)
  })

  it("a narrowing takes the record member for its own record only, and keeps a `Date` a `Date`", async () => {
    const { mod, names } = await fixture()
    const decls = new Map<string, TsirTypeDecl>(mod.types.map((t) => [t.id, t]))
    const ref = (name: string): TsirType => ({ k: "ref", decl: mod.types.find((t) => t.name === name)!.id })
    const options = ref("StringOrOptions")
    const formats = ref("StringOrDateOrFormatOptions")
    const rest = ref("DateOrFormatOptions")
    const narrowing = (from: TsirType, to: TsirType): string | undefined => typeofNarrowing(from, to, decls, names)
    expect(narrowing(options, ref("Options"))).toMatch(/StringOrOptions\.tsAs_record$/)
    expect(narrowing(formats, ref("FormatOptions"))).toMatch(/StringOrDateOrFormatOptions\.tsAs_record$/)
    expect(narrowing(formats, DATE_VALUE_TYPE)).toMatch(/StringOrDateOrFormatOptions\.tsAs_object$/)
    expect(narrowing(formats, rest)).toContain("| _ => none")
    expect(narrowing(formats, ref("StringOrDate"))).toContain("| _ => none")
    expect(narrowing(options, ref("FormatOptions"))).toBeUndefined()
    expect(narrowing(options, DATE_VALUE_TYPE)).toBeUndefined()
    expect(narrowing(rest, { k: "str" })).toBeUndefined()
    // One kind, another record: `string | FormatOptions` is no part of `string | Options`.
    const other: TypeofUnionDecl = { ...(decls.get((options as { decl: string }).decl) as TypeofUnionDecl), id: "t:x.ts#Other" as TypeofUnionDecl["id"], members: [{ k: "str" }, ref("FormatOptions")] }
    decls.set(other.id, other)
    expect(narrowing(options, { k: "ref", decl: other.id })).toBeUndefined()
  })
})

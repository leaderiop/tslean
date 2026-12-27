import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { toJson, typeTable, valueCodec } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { leanCodec } from "../src/codec.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-56: a value whose type holds both `null` and `undefined` (`x?: T | null`, `T | null | undefined`) is the TSIR
 * `option` whose `none` is `both`, carried in Lean by `TsLean.Nilable` (`undef`, `null`, `val`). Every probe of the
 * fixture (`packages/front/test/fixtures/null-and-undefined-option/input.ts`) is extracted, translated and
 * `#guard`-evaluated in the real Lean compiler against a fresh Node run, over `undefined`, `null` and present values. */

const DIR = "packages/front/test/fixtures/null-and-undefined-option"
const REL = `${DIR}/input.ts`
const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

type Fn = (...args: unknown[]) => unknown
/** How a value crosses into Lean: a plain value, a `T | null | undefined` (`Nilable`), `T | undefined` or `T | null`;
 * `bothSum` is a `string | number | null | undefined`, whose payload is the union of primitives `Sum_StringOrNumber`. */
type Kind = "plain" | "both" | "bothSum" | "undef" | "null"

const num = (v: number): string => (Number.isNaN(v) ? "TsLean.JsNum.nan" : Number.isInteger(v) ? `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})` : "TsLean.JsNum.frac")
function plainTerm(v: unknown): string {
  if (typeof v === "number") return num(v)
  if (typeof v === "string") return `(TsLean.JsString.ofUtf16 ${JSON.stringify(v)})`
  if (typeof v === "boolean") return v ? "true" : "false"
  throw new Error(`no Lean term for ${String(v)}`)
}
function term(v: unknown, kind: Kind): string {
  if (kind === "plain") return plainTerm(v)
  if (kind === "both") return v === undefined ? "TsLean.Nilable.undef" : v === null ? "TsLean.Nilable.null" : `(TsLean.Nilable.val ${plainTerm(v)})`
  if (kind === "bothSum") return v === undefined || v === null ? term(v, "both") : `(TsLean.Nilable.val (Sum_StringOrNumber.${typeof v} ${plainTerm(v)}))`
  if (v === undefined || v === null) {
    if ((v === undefined) !== (kind === "undef")) throw new Error(`${String(v)} is not the nil of a ${kind} option`)
    return "none"
  }
  return `(some ${plainTerm(v)})`
}

interface Row {
  readonly fn: string
  readonly args: readonly (readonly [unknown, Kind])[]
  /** The Lean carrier of the result. */
  readonly result: Kind
}

const NILS_AND = (present: readonly unknown[]): readonly unknown[] => [undefined, null, ...present]
const over = (fn: string, values: readonly unknown[], result: Kind): Row[] => values.map((v) => ({ fn, args: [[v, "both"]], result }))

const ROWS: readonly Row[] = [
  ...over("isUndef", NILS_AND([0, 3]), "plain"),
  ...over("isNull", NILS_AND([0, 3]), "plain"),
  ...over("notUndef", NILS_AND([0, 3]), "plain"),
  ...over("notNull", NILS_AND([0, 3]), "plain"),
  ...over("truthy", NILS_AND([0, 3, Number.NaN]), "plain"),
  ...over("falsy", NILS_AND(["", "a"]), "plain"),
  ...over("branch", NILS_AND([0, -2]), "plain"),
  ...over("orZero", NILS_AND([0, 7]), "plain"),
  ...over("orName", NILS_AND(["", "ada"]), "plain"),
  ...over("orCall", NILS_AND([0, 7]), "plain"),
  ...over("orFive", NILS_AND([0, 7, Number.NaN]), "plain"),
  ...over("which", NILS_AND([0, 4]), "plain"),
  ...over("plusOne", NILS_AND([0, 4]), "plain"),
  ...over("nullOr", NILS_AND([0, 4]), "null"),
  ...over("undefOr", NILS_AND([0, 4]), "undef"),
  ...over("relay", NILS_AND([0, 4]), "both"),
  ...[0, 1, 2, 9].map((k): Row => ({ fn: "pick", args: [[k, "plain"]], result: "both" })),
  ...[0, 1, 2, 9].map((k): Row => ({ fn: "fallsOff", args: [[k, "plain"]], result: "both" })),
  ...[0, 1, 2, 9].map((k): Row => ({ fn: "roundTrip", args: [[k, "plain"]], result: "plain" })),
  ...[null, 0, 5].map((v): Row => ({ fn: "fromNull", args: [[v, "null"]], result: "plain" })),
  ...[undefined, 0, 5].map((v): Row => ({ fn: "fromUndef", args: [[v, "undef"]], result: "plain" })),
  { fn: "omitted", args: [], result: "plain" },
  { fn: "passNull", args: [], result: "plain" },
  ...[0, 6].map((n): Row => ({ fn: "passValue", args: [[n, "plain"]], result: "plain" })),
  ...[0, 1, 2, 9].map((k): Row => ({ fn: "boxNOf", args: [[k, "plain"]], result: "undef" })),
  ...[0, 1, 2, 9].map((k): Row => ({ fn: "callOrOf", args: [[k, "plain"]], result: "plain" })),
  ...[0, 1, 2, 9].map((k): Row => ({ fn: "boxOrOf", args: [[k, "plain"]], result: "plain" })),
  ...over("withDefault", NILS_AND([0, 8]), "plain"),
  { fn: "withDefaultOmit", args: [], result: "plain" },
  { fn: "withDefaultNull", args: [], result: "plain" },
  ...[0, 3].map((n): Row => ({ fn: "withDefaultGiven", args: [[n, "plain"]], result: "plain" })),
  // A record field and a tuple member declared `T | null | undefined`, read where the checker narrowed them (review F1):
  // they hold the carrier `TsLean.Nilable` whatever the read is narrowed to, as a local declared both does.
  ...over("fieldIsNull", NILS_AND([0, 3]), "plain"),
  ...over("fieldIsUndef", NILS_AND([0, 3]), "plain"),
  ...over("fieldPlusOne", NILS_AND([0, 3]), "plain"),
  ...over("fieldTruthy", NILS_AND([0, 3]), "plain"),
  ...over("fieldNotUndef", NILS_AND([0, 3]), "null"),
  ...over("fieldNotNull", NILS_AND([0, 3]), "undef"),
  ...over("fieldNested", NILS_AND([0, 3]), "plain"),
  ...over("fieldWhole", NILS_AND([0, 3]), "both"),
  ...over("fieldNullArm", NILS_AND([0, 3]), "null"),
  ...over("fieldUndefArm", NILS_AND([0, 3]), "undef"),
  ...over("memberPlusOne", NILS_AND([0, 3]), "plain"),
  ...over("memberNotUndef", NILS_AND([0, 3]), "null"),
  ...over("memberIsNull", NILS_AND([0, 3]), "plain"),
  // A field of a union of records, and one of a union of primitives, each with both nils, read at a variant or a
  // `typeof` member once both nils are narrowed away (review F3): the read goes through the carrier's payload (`val?`).
  ...[0, 1, 2, 3].map((k): Row => ({ fn: "tagField", args: [[k, "plain"]], result: "plain" })),
  ...NILS_AND(["", "ab", 0, 3]).map((v): Row => ({ fn: "typeofAfterNils", args: [[v, "bothSum"]], result: "plain" })),
]

function guardFor(row: Row, f: Fn, generic: ReadonlySet<string>): string {
  const call = `(${row.fn}${generic.has(row.fn) ? " (ε := Empty)" : ""}${row.args.map(([v, kind]) => ` ${term(v, kind)}`).join("")})`
  const v = f(...row.args.map(([value]) => value))
  const shown = (x: unknown): string => (x === undefined ? "undefined" : Number.isNaN(x) ? "NaN" : JSON.stringify(x))
  const expected = term(v, row.result)
  return `-- ${row.fn}(${row.args.map(([value]) => shown(value)).join(", ")}) — Node: ${shown(v)}\n#guard (match ${call}.run with | some (.ok v) => decide (v = ${expected}) | _ => false)`
}

async function extracted(): Promise<{ readonly mod: TsirModule; readonly outcomes: readonly { readonly decl: string; readonly status: string }[] }> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  return { mod: program.modules.find((m) => m.path === REL) as TsirModule, outcomes }
}

function program(mod: TsirModule, guards: readonly string[]): string {
  return [HEADER([mod]), moduleText(mod).join("\n"), `open ${namespacePrefix(REL)}`, ...guards].join("\n")
}

describe("a value of `T | null | undefined` keeps its two nils apart (T-P6-56)", () => {
  it("every declaration of the fixture is extracted and emitted, its `T | null | undefined` typed `TsLean.Nilable`", async () => {
    const { mod, outcomes } = await extracted()
    const translation = translate([mod])
    for (const o of outcomes.filter((x) => x.decl.startsWith(`v:${REL}#`))) {
      expect({ decl: o.decl, extraction: o.status }).toEqual({ decl: o.decl, extraction: "extracted" })
      const t = translation.declarations.get(o.decl) as { status?: string; detail?: string } | undefined
      expect({ decl: o.decl, translation: t?.status, detail: t?.detail }).toEqual({ decl: o.decl, translation: "emitted", detail: undefined })
    }
    const isUndef = mod.functions.find((f) => f.name === "isUndef")!
    expect(isUndef.params[0]!.type).toEqual({ k: "option", some: { k: "num" }, none: "both" })
    expect(moduleText(mod).join("\n")).toMatch(/def isUndef[^\n]*\(TsLean\.Nilable TsLean\.JsNum\)/)
  })

  it("every row agrees with Node in the real Lean compiler: `undefined`, `null` and present values", { timeout: 900000 }, async () => {
    const { mod } = await extracted()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>
    const translation = translate([mod])
    const generic = new Set(mod.functions.filter((f) => (translation.declarations.get(f.id as string) as { errorType?: string } | undefined)?.errorType === "generic").map((f) => f.name))
    const guards = ROWS.map((row) => guardFor(row, exports[row.fn] as Fn, generic))
    const result = await lean(program(mod, guards))
    if (result.output.includes("error")) console.log(result.output.slice(0, 3000))
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("the forms with no emission over the two nils are refused at translation (TSL-E500), never emitted", async () => {
    const { program } = await recorded(`${DIR}/tsconfig.json`)
    const mod = program.modules.find((m) => m.path === `${DIR}/refused.ts`) as TsirModule
    const translation = translate([mod])
    const outcome = (f: { readonly id: unknown }) => translation.declarations.get(f.id as string) as { status?: string; code?: string; detail?: string }
    const got = mod.functions.map((f) => [f.name, outcome(f).status, outcome(f).code])
    expect(got.sort()).toEqual(["againstValue", "andIt", "chainNullField", "concat", "elementAt", "sameNilable", "typeOfIt"].map((name) => [name, "refused", "TSL-E500"]))
    // Each by its own reason (`&&` before its result type: the falsy operand is itself one of the two nils).
    const detail = Object.fromEntries(mod.functions.map((f) => [f.name, outcome(f).detail ?? ""]))
    expect(detail["andIt"]).toContain("`&&` whose left operand is `T | null | undefined` has no emission")
    expect(detail["sameNilable"]).toContain("with anything but `null` or `undefined`")
    expect(detail["againstValue"]).toContain("with anything but `null` or `undefined`")
    expect(detail["chainNullField"]).toContain("through an optional chain")
    expect(detail["elementAt"]).toContain("`null` and the absent `undefined` would become one value")
  })

  it("the DRT wire: Lean decodes and re-encodes `{undef}`, `{null}` and a present value exactly as the Node codec writes them", { timeout: 900000 }, async () => {
    const both: TsirType = { k: "option", some: { k: "num" }, none: "both" }
    const codec = valueCodec(typeTable([]))
    const form = codec.form(both)
    if (!("form" in form)) throw new Error(form.refused)
    const { enc, dec } = leanCodec(form.form, { decls: new Map(), names: undefined as never, structural: new Set() } as never)
    expect({ enc, dec }).toEqual({ enc: "(TsLean.Oracle.encNilable TsLean.Oracle.encNum)", dec: "(TsLean.Oracle.decNilable TsLean.Oracle.decNum)" })
    const guards = [undefined, null, 0, -3, 12].map((x) => {
      const wire = JSON.stringify(toJson(codec.encode(x, both)))
      const value = term(x, "both")
      return [
        `-- ${String(x)} — Node wire ${wire}`,
        `#guard (match TsLean.TslValue.fromJsonString ${JSON.stringify(wire)} with | some v => (match ${dec} v with | .ok r => decide (r = ${value}) | _ => false) | none => false)`,
        `#guard (TsLean.TslValue.toJson (${enc} ${value})).compress == ${JSON.stringify(wire)}`,
      ].join("\n")
    })
    const result = await lean(["import TsLean", "open TsLean", ...guards].join("\n"))
    if (result.output.includes("error")) console.log(result.output.slice(0, 3000))
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: a guard that reads `null` as `undefined` is rejected by the same probe", { timeout: 900000 }, async () => {
    const { mod } = await extracted()
    const translation = translate([mod])
    const generic = new Set(mod.functions.filter((f) => (translation.declarations.get(f.id as string) as { errorType?: string } | undefined)?.errorType === "generic").map((f) => f.name))
    const wrong = guardFor({ fn: "isUndef", args: [[null, "both"]], result: "plain" }, () => true, generic)
    const result = await lean(program(mod, [wrong]))
    expectRejected(result, FALSE_GUARD)
  })
})

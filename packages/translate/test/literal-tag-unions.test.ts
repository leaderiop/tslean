import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirFunction, TsirModule, TsirType } from "@ts-lean/tsir"
import { translate } from "../src/translation.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { HEADER, REPO, canonicalText, declaredAs, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { inWords, numberTerm as num } from "./support/scalar-terms.ts"
import { leanTerm } from "./support/value-printer.ts"

const recorded = recordings(import.meta.url)

/** T-P6-14: unions discriminated by a common literal-typed property other than `_tag`/`kind`/`type` — `code` and
 * `status` (string literals), `success` (boolean literals, `tsir/0.8`) — are Lean inductives with one constructor per
 * tag; a test of the discriminant (`===`, `!==`, truthiness, `switch`) reads the union's `tsTag` and the narrowed reads
 * go through the variant's `tsAs_*`. Each row runs the fixture function in Node (this process imports the fixture) and
 * becomes a `#guard` on the emitted Lean, through the real compiler. A read of the candidate the rule did not choose is
 * the constant of the variant the value is. The DRT run over the same fixture is `packages/cli/test/drt-literal-tag-unions.test.ts`. */

const REL = "packages/front/test/fixtures/literal-tag-unions/input.ts"
const TSCONFIG = "packages/front/test/fixtures/literal-tag-unions/tsconfig.json"

const ISSUES: readonly Record<string, unknown>[] = [
  { code: "too_small", minimum: 3 },
  { code: "too_big", maximum: 7 },
  { code: "custom", message: "m" },
]
const PARSES: readonly Record<string, unknown>[] = [{ status: "valid", value: 4 }, { status: "dirty", value: 5 }, { status: "aborted" }]
const SAFES: readonly Record<string, unknown>[] = [{ success: true, data: 9 }, { success: false, error: "bad" }, { success: false, error: "" }]
const NOTED: readonly Record<string, unknown>[] = [{ success: true, value: 4 }, { success: false, error: "e", note: "n" }, { success: false, error: "e" }]

const ROWS: { readonly fn: string; readonly args: readonly unknown[] }[] = [
  ...ISSUES.flatMap((issue) => ["issueBound", "issueLabel", "issueCode"].map((fn) => ({ fn, args: [issue] }))),
  { fn: "tooSmall", args: [2] },
  ...PARSES.flatMap((p) => ["parsedValue", "isAborted"].map((fn) => ({ fn, args: [p] }))),
  { fn: "dirty", args: [6] },
  ...SAFES.flatMap((r) => ["unwrap", "unwrapFailureFirst", "unwrapNegated", "successOf", "switchSuccess"].map((fn) => ({ fn, args: [r] }))),
  { fn: "succeed", args: [1] },
  ...["", "e"].map((e) => ({ fn: "failWith", args: [e] })),
  ...[{ mode: "x", level: "one", n: 8 }, { mode: "y", level: "two" }].flatMap((t) => ["twoTagsN", "byMode", "optionalMode"].map((fn) => ({ fn, args: [t] }))),
  { fn: "optionalMode", args: [undefined] },
  ...[{ kind: "a", code: "z", x: 3 }, { kind: "b", code: "y" }].map((k) => ({ fn: "kindFirst", args: [k] })),
  // A narrowed `true` variant rebuilt into a record whose `success` slot is a `boolean`: the slot is the variant's tag.
  ...SAFES.map((r) => ({ fn: "toFlat", args: [r] })),
  // A record of another declaration lands in the boolean-tagged union by the variant its own `success: true` names.
  ...[{ success: true, value: 7 }, { success: true, value: -2 }].flatMap((r) => ["injectTrue", "injectRead"].map((fn) => ({ fn, args: [r] }))),
  ...NOTED.map((u) => ({ fn: "notedValue", args: [u] })),
  // A narrowed string-tagged variant rebuilt into a record whose tag slot is a `string` (`_tag`, and the chosen `code`).
  ...[{ _tag: "Ok", data: 5 }, { _tag: "Err", error: "e" }].map((u) => ({ fn: "toFlatTagged", args: [u] })),
  ...ISSUES.map((issue) => ({ fn: "issueFlat", args: [issue] })),
  // The same conversion into a NAMED record whose tag slot is a literal: `success: true` (a boolean literal, which the
  // variant's boolean tag must equal) and `_tag: "Ok"` (a string literal).
  ...SAFES.map((r) => ({ fn: "toFlatLit", args: [r] })),
  ...[{ _tag: "Ok", data: 5 }, { _tag: "Err", error: "e" }].map((u) => ({ fn: "toFlatLitS", args: [u] })),
  // The `true` variant record of `SafeParse` widened into `SafeAlt`: its tag as a variant picks the target's variant.
  ...[{ success: true }, { success: false, code: 2 }].map((a) => ({ fn: "altValue", args: [a] })),
  ...SAFES.map((r) => ({ fn: "relabel", args: [r] })),
  // The discriminant read on a narrowed variant is its tag, a `Bool`.
  ...SAFES.map((r) => ({ fn: "narrowedSuccess", args: [r] })),
  // An `as` cast to one arm (T-FLOW-24 projection), by the arm record and by a named record holding `success: true`;
  // only the arm the cast assumes (another arm's value is an assumption the model reports as a failure).
  ...[{ success: true, data: 9 }, { success: true, data: -4 }].flatMap((r) => ["castArm", "castNamed"].map((fn) => ({ fn, args: [r] }))),
  // `SafeParse | undefined` is an option of the named union (its members, flattened, are recognised as `SafeParse`'s),
  // narrowed through the option to a variant by its boolean tag.
  ...[...SAFES, undefined].flatMap((r) => ["maybeUnwrap", "maybeData"].map((fn) => ({ fn, args: [r] }))),
]

const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

/** The function of the module that a row runs. */
function functionNamed(mod: TsirModule, name: string): TsirFunction {
  const fn = mod.functions.find((f) => f.name === name)
  if (fn === undefined) throw new Error(`no function ${name}`)
  return fn
}

/** A union value has no `BEq`: a result is compared through its encoding (the oracle's `enc_*`, as JSON), another value directly. */
function resultHolds(actual: string, node: unknown, type: TsirType, mod: TsirModule): string {
  const expected = leanTerm(node, type, mod)
  const union = type.k === "ref" ? mod.types.find((t) => t.id === type.decl && t.k === "union") : undefined
  if (union === undefined) return `${actual} == ${expected}`
  const enc = (value: string): string => `(TsLean.TslValue.toJson (${namespacePrefix(REL)}.Codec.enc_Union_${union.name} ${value})).compress`
  return `${enc(actual)} == ${enc(expected)}`
}

function guardFor(mod: TsirModule, row: { readonly fn: string; readonly args: readonly unknown[] }, node: unknown): string {
  const fn = functionNamed(mod, row.fn)
  const call = `(${row.fn} (ε := Empty) ${row.args.map((arg, k) => leanTerm(arg, fn.params[k]!.type, mod)).join(" ")})`
  return `-- ${row.fn}(${row.args.map(inWords).join(", ")}) — Node: ${inWords(node)}\n#guard (match ${call}.run with | some (.ok v) => ${resultHolds("v", node, fn.result, mod)} | _ => false)`
}

async function extracted(): Promise<TsirModule> {
  const { program } = await recorded(TSCONFIG)
  return program.modules.find((m) => m.path === REL) as TsirModule
}

type Fn = (...args: unknown[]) => unknown

describe("unions discriminated by any common literal-typed property agree with Node in the real Lean compiler (T-P6-14)", () => {
  it("the boolean-tagged union is an inductive with `true`/`false` constructors and a `Bool` tag", async () => {
    const mod = await extracted()
    const emitted = moduleText(mod).join("\n")
    const declared = canonicalText(mod, "Union_SafeParse")
    expect(declared).toContain(`inductive Union_SafeParse where\n  | false (v : ${declaredAs(emitted, "Record_SafeParseFalse")})\n  | true (v : ${declaredAs(emitted, "Record_SafeParseTrue")})\n`)
    expect(declared).toMatch(/def Union_SafeParse\.tsTag : [^\n]*Union_SafeParse → Bool\n {2}\| \.false _ => _root_\.Bool\.false\n {2}\| \.true _ => _root_\.Bool\.true/)
    // A string-tagged union keeps the string tag function, whatever the discriminant's name.
    expect(canonicalText(mod, "Union_Issue")).toMatch(/def Union_Issue\.tsTag : [^\n]*Union_Issue → TsLean\.JsString\n(?: {2}[^\n]*\n)*? {2}\| \.too_small _ => \(TsLean\.JsString\.ofUtf16 "too_small"\)/)
    // The structural encoding puts the boolean back as a boolean.
    expect(emitted).toContain(`TsLean.TslValue.recV ([("success", TsLean.Oracle.encBool _root_.Bool.true)]`)
    expect(emitted).toContain(`TsLean.TslValue.recV ([("code", TsLean.Oracle.encStr (TsLean.JsString.ofUtf16 "too_small"))]`)
  })

  it("a read of the candidate tag the rule did not choose is emitted on a union value and through an optional chain on an option of one", async () => {
    const translation = translate([await extracted()])
    expect([...translation.declarations.values()].flatMap((d) => (d.status === "refused" ? [[d.id, d.code]] : []))).toEqual([])
    for (const fn of ["byMode", "optionalMode"]) expect(ROWS.some((row) => row.fn === fn), fn).toBe(true)
  })

  it("every row agrees with Node", { timeout: 600000 }, async () => {
    const mod = await extracted()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>
    const guards = ROWS.map((row) => guardFor(mod, row, (exports[row.fn] as Fn)(...row.args)))
    const result = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL)}\n${guards.join("\n")}\n`, { name: "LiteralTagUnionsProbe" })
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: a guard asserting the other variant's result is rejected by the same probe", { timeout: 600000 }, async () => {
    const mod = await extracted()
    // `unwrap({ success: true, data: 9 })` is 9 in Node; claiming the failure branch's `error.length` (3) must fail.
    const wrong = `#guard (match (unwrap (ε := Empty) ${leanTerm({ success: true, data: 9 }, functionNamed(mod, "unwrap").params[0]!.type, mod)}).run with | some (.ok v) => v == ${num(3)} | _ => false)`
    const result = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL)}\n${wrong}\n`, { name: "LiteralTagUnionsControl" })
    expectRejected(result, FALSE_GUARD)
  })
})

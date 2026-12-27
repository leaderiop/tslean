import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { translate } from "../src/translation.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { HEADER, REPO, canonicalText, declaredAs, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-14: unions discriminated by a common literal-typed property other than `_tag`/`kind`/`type` — `code` and
 * `status` (string literals), `success` (boolean literals, `tsir/0.8`) — are Lean inductives with one constructor per
 * tag; a test of the discriminant (`===`, `!==`, truthiness, `switch`) reads the union's `tsTag` and the narrowed reads
 * go through the variant's `tsAs_*`. Each row runs the fixture function in Node (this process imports the fixture) and
 * becomes a `#guard` on the emitted Lean, through the real compiler. A read of the candidate the rule did not choose is
 * the constant of the variant the value is. The DRT run over the same fixture is `packages/cli/test/drt-literal-tag-unions.test.ts`. */

const REL = "packages/front/test/fixtures/literal-tag-unions/input.ts"
const TSCONFIG = "packages/front/test/fixtures/literal-tag-unions/tsconfig.json"

type Kind = "num" | "bool" | "str" | "Issue" | "Parse" | "Safe" | "Two" | "KindFirst" | "SafeTrue" | "SafeNoted" | "Outcome" | "SafeAlt" | "MaybeSafe" | "MaybeTwo" | "MaybeStr"

interface Signature {
  readonly params: readonly Kind[]
  readonly result: Kind
}

const SIGNATURES: Readonly<Record<string, Signature>> = {
  issueBound: { params: ["Issue"], result: "num" },
  issueLabel: { params: ["Issue"], result: "str" },
  issueCode: { params: ["Issue"], result: "str" },
  tooSmall: { params: ["num"], result: "Issue" },
  parsedValue: { params: ["Parse"], result: "num" },
  isAborted: { params: ["Parse"], result: "bool" },
  dirty: { params: ["num"], result: "Parse" },
  unwrap: { params: ["Safe"], result: "num" },
  unwrapFailureFirst: { params: ["Safe"], result: "num" },
  unwrapNegated: { params: ["Safe"], result: "num" },
  successOf: { params: ["Safe"], result: "bool" },
  succeed: { params: ["num"], result: "Safe" },
  failWith: { params: ["str"], result: "Safe" },
  switchSuccess: { params: ["Safe"], result: "str" },
  twoTagsN: { params: ["Two"], result: "num" },
  byMode: { params: ["Two"], result: "num" },
  optionalMode: { params: ["MaybeTwo"], result: "MaybeStr" },
  kindFirst: { params: ["KindFirst"], result: "num" },
  toFlat: { params: ["Safe"], result: "num" },
  injectTrue: { params: ["SafeTrue"], result: "SafeNoted" },
  notedValue: { params: ["SafeNoted"], result: "num" },
  injectRead: { params: ["SafeTrue"], result: "num" },
  toFlatTagged: { params: ["Outcome"], result: "num" },
  issueFlat: { params: ["Issue"], result: "num" },
  toFlatLit: { params: ["Safe"], result: "num" },
  toFlatLitS: { params: ["Outcome"], result: "num" },
  altValue: { params: ["SafeAlt"], result: "num" },
  relabel: { params: ["Safe"], result: "num" },
  narrowedSuccess: { params: ["Safe"], result: "bool" },
  castArm: { params: ["Safe"], result: "num" },
  castNamed: { params: ["Safe"], result: "num" },
  maybeUnwrap: { params: ["MaybeSafe"], result: "num" },
  maybeData: { params: ["MaybeSafe"], result: "num" },
}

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

const num = (v: number): string => `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})`
/** Code units, so the value is exact. */
const str = (v: string): string => `(TsLean.JsString.ofUnits #[${Array.from({ length: v.length }, (_, k) => v.charCodeAt(k)).join(", ")}])`

function term(kind: Kind, v: unknown): string {
  const o = v as Record<string, unknown>
  switch (kind) {
    case "num":
      return num(v as number)
    case "bool":
      return String(v as boolean)
    case "str":
      return str(v as string)
    case "Issue":
      switch (o["code"]) {
        case "too_small":
          return `(Union_Issue.too_small { minimum := ${num(o["minimum"] as number)} })`
        case "too_big":
          return `(Union_Issue.too_big { maximum := ${num(o["maximum"] as number)} })`
        default:
          return `(Union_Issue.custom { message := ${str(o["message"] as string)} })`
      }
    case "Parse":
      return o["status"] === "aborted" ? "(Union_ParseResult.aborted {})" : `(Union_ParseResult.${String(o["status"])} { value := ${num(o["value"] as number)} })`
    case "Safe":
      return o["success"] === true ? `(Union_SafeParse.true { data := ${num(o["data"] as number)} })` : `(Union_SafeParse.false { error := ${str(o["error"] as string)} })`
    case "Two":
      return o["level"] === "one" ? `(Union_TwoTags.one { n := ${num(o["n"] as number)} })` : `(Union_TwoTags.two {})`
    case "KindFirst":
      return o["kind"] === "a" ? `(Union_KindFirst.a { x := ${num(o["x"] as number)} })` : `(Union_KindFirst.b {})`
    case "SafeTrue":
      return `({ success := true, value := ${num(o["value"] as number)} } : Record_SafeTrue)`
    case "Outcome":
      return o["_tag"] === "Ok" ? `(Union_Outcome.Ok { data := ${num(o["data"] as number)} })` : `(Union_Outcome.Err { error := ${str(o["error"] as string)} })`
    case "MaybeSafe":
      return v === undefined ? "(none : Option Union_SafeParse)" : `(some ${term("Safe", v)})`
    case "MaybeTwo":
      return v === undefined ? "(none : Option Union_TwoTags)" : `(some ${term("Two", v)})`
    case "MaybeStr":
      return v === undefined ? "none" : `(some ${str(v as string)})`
    case "SafeAlt":
      return o["success"] === true ? "(Union_SafeAlt.true {})" : `(Union_SafeAlt.false { code := ${num(o["code"] as number)} })`
    case "SafeNoted":
      if (o["success"] === true) return `(Union_SafeNoted.true { value := ${num(o["value"] as number)} })`
      return `(Union_SafeNoted.false { error := ${str(o["error"] as string)}, note := ${o["note"] === undefined ? "none" : `(some ${str(o["note"] as string)})`} })`
  }
}

/** A union value has no `BEq`: a result is compared through its encoding (the oracle's `enc_*`, as JSON), a primitive
 * directly. */
function equals(kind: Kind, actual: string, node: unknown): string {
  const enc = (name: string, value: string): string => `(TsLean.TslValue.toJson (${namespacePrefix(REL)}.Codec.enc_${name} ${value})).compress`
  switch (kind) {
    case "Issue":
      return `${enc("Union_Issue", actual)} == ${enc("Union_Issue", term(kind, node))}`
    case "Parse":
      return `${enc("Union_ParseResult", actual)} == ${enc("Union_ParseResult", term(kind, node))}`
    case "Safe":
      return `${enc("Union_SafeParse", actual)} == ${enc("Union_SafeParse", term(kind, node))}`
    case "SafeNoted":
      return `${enc("Union_SafeNoted", actual)} == ${enc("Union_SafeNoted", term(kind, node))}`
    default:
      return `${actual} == ${term(kind, node)}`
  }
}

function guardFor(row: { readonly fn: string; readonly args: readonly unknown[] }, node: unknown): string {
  const signature = SIGNATURES[row.fn] as Signature
  const call = `(${row.fn} (ε := Empty) ${row.args.map((arg, k) => term(signature.params[k] as Kind, arg)).join(" ")})`
  return `-- ${row.fn}(${row.args.map((a) => JSON.stringify(a)).join(", ")}) — Node: ${JSON.stringify(node)}\n#guard (match ${call}.run with | some (.ok v) => ${equals(signature.result, "v", node)} | _ => false)`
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
    const guards = ROWS.map((row) => guardFor(row, (exports[row.fn] as Fn)(...row.args)))
    const result = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL)}\n${guards.join("\n")}\n`, { name: "LiteralTagUnionsProbe" })
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: a guard asserting the other variant's result is rejected by the same probe", { timeout: 600000 }, async () => {
    const mod = await extracted()
    // `unwrap({ success: true, data: 9 })` is 9 in Node; claiming the failure branch's `error.length` (3) must fail.
    const wrong = `#guard (match (unwrap (ε := Empty) ${term("Safe", { success: true, data: 9 })}).run with | some (.ok v) => v == ${num(3)} | _ => false)`
    const result = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL)}\n${wrong}\n`, { name: "LiteralTagUnionsControl" })
    expectRejected(result, FALSE_GUARD)
  })
})

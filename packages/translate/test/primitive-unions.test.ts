import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { HEADER, REPO, canonicalText, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { stringTerm as str } from "./support/scalar-terms.ts"
import { leanTerm, resultGuard, endGuard, ENDS } from "./support/value-printer.ts"

const recorded = recordings(import.meta.url)

/** T-P6-08: unions of primitive members (`string | number`, `string | boolean`, `number | bigint`) are Lean sums with one
 * constructor per `typeof` kind; `typeof` tests, `switch (typeof x)`, strict equality, truthiness and the conversions into
 * and between such unions agree with Node. Each row runs the fixture function in Node (this process imports the fixture)
 * and becomes a `#guard` on the emitted Lean, through the real compiler. The two census shapes are here: the
 * compare-versions `forceType` comparison (`orderByKind`; `forceType` itself calls the ES global `String` on the union, TSL-E219, T-P6-18)
 * and the zod issue `path: (string | number)[]` field (`issuePathLength`, `joinPath`). */

const REL = "packages/front/test/fixtures/primitive-unions/input.ts"
const TSCONFIG = "packages/front/test/fixtures/primitive-unions/tsconfig.json"

interface Row {
  readonly fn: string
  readonly args: readonly unknown[]
  /** The failure of the model: a cast the value does not satisfy (`unsupported`), a fractional number it erases (`nonIntegral`). */
  readonly lean?: "nonIntegral" | "unsupported"
}

/** The functions that have rows. */
const FUNCTIONS = `
  issuePathLength joinPath describe kindOf widen lengthOrValue orderByKind truthy castToString labelText noteFlag pick optionalKind optionalNumber optionalIsOne optionalIsNotOne bothOptional nullOrOptional nullBoth isA sameValue less code firstId isBig
`.trim().split(/\s+/)

/** Refused: each needs a kind the static type does not fix (`forceType`: `String(a)` of the union, T-P6-18). */
const REFUSED: Readonly<Record<string, string>> = {
  forceType: "TSL-E219",
  prefixed: "TSL-E219",
  templated: "TSL-E219",
  negated: "TSL-E212",
}

/** Extracted at the option of both nils since T-P6-56 (`TsLean.Nilable` of the union; it was TSL-E123); its Node-vs-Lean
 * rows over the two nils are `null-and-undefined-option.test.ts`'s. */
const BOTH_NILS: readonly string[] = ["nullable"]

const SN_VALUES: readonly (string | number)[] = ["a", "", "1", 0, 1, -7, Number.NaN, Number.POSITIVE_INFINITY]
/** An optional `string | number`: absent, and a value of each kind that `=== 1` can and cannot match. */
const OPT_SN_VALUES: readonly (string | number | undefined)[] = [undefined, 1, "1", Number.NaN, 0]
const PATHS: readonly (readonly (string | number)[])[] = [[], ["a", 0, "b"], [1, 2], ["", ""]]
const LABELLED: readonly Record<string, unknown>[] = [{ label: "x" }, { label: 3 }, { label: "", note: "n" }, { label: 0, note: true }, { label: 1, note: false }]

const ROWS: Row[] = [
  ...PATHS.map((path) => ({ fn: "issuePathLength", args: [{ code: "invalid_date", path }] })),
  ...PATHS.map((path) => ({ fn: "joinPath", args: [path] })),
  ...SN_VALUES.map((x) => ({ fn: "describe", args: [x] })),
  // `x + 1` on a fractional number: the model's `frac` erases its digits, so its ToString is a model failure.
  { fn: "describe", args: [1.5], lean: "nonIntegral" },
  ...["x", "", true, false].map((x) => ({ fn: "kindOf", args: [x] })),
  ...["", "ab"].map((s) => ({ fn: "widen", args: [s] })),
  ...["abc", "", 5, -2, Number.NaN, true, false].map((x) => ({ fn: "lengthOrValue", args: [x] })),
  ...SN_VALUES.flatMap((a) => ["a", 1].map((b) => ({ fn: "orderByKind", args: [a, b] }))),
  ...SN_VALUES.map((x) => ({ fn: "truthy", args: [x] })),
  { fn: "castToString", args: ["abc"] },
  // `x as string` on a number: Node returns the number unchanged (a type-unsound cast), the model fails its assumption.
  { fn: "castToString", args: [3], lean: "unsupported" },
  ...LABELLED.map((l) => ({ fn: "labelText", args: [l] })),
  ...LABELLED.map((l) => ({ fn: "noteFlag", args: [l] })),
  ...[true, false].map((flag) => ({ fn: "pick", args: [flag] })),
  ...[undefined, "a", 1].map((x) => ({ fn: "optionalKind", args: [x] })),
  ...OPT_SN_VALUES.map((x) => ({ fn: "optionalNumber", args: [x] })),
  ...OPT_SN_VALUES.map((x) => ({ fn: "optionalIsOne", args: [x] })),
  ...OPT_SN_VALUES.map((x) => ({ fn: "optionalIsNotOne", args: [x] })),
  ...OPT_SN_VALUES.flatMap((a) => OPT_SN_VALUES.map((b) => ({ fn: "bothOptional", args: [a, b] }))),
  ...[null, 1, "1", Number.NaN].flatMap((a) => OPT_SN_VALUES.map((b) => ({ fn: "nullOrOptional", args: [a, b] }))),
  ...[null, 1, "1", Number.NaN].flatMap((a) => [null, 1, "1", Number.NaN].map((b) => ({ fn: "nullBoth", args: [a, b] }))),
  ...SN_VALUES.map((x) => ({ fn: "isA", args: [x] })),
  ...SN_VALUES.flatMap((a) => ["a", "1", 1, Number.NaN].map((b) => ({ fn: "sameValue", args: [a, b] }))),
  ...SN_VALUES.flatMap((a) => ["a", "1", 1, Number.NaN].map((b) => ({ fn: "less", args: [a, b] }))),
  ...["a", "b", "2", 2, 3, Number.NaN].map((x) => ({ fn: "code", args: [x] })),
  ...PATHS.map((path) => ({ fn: "firstId", args: [path] })),
  ...[1, Number.NaN, 5n, -3n].map((x) => ({ fn: "isBig", args: [x] })),
]

const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)


const shown = (v: unknown): string =>
  typeof v === "number" && !Number.isFinite(v) ? String(v) : typeof v === "bigint" ? `${v}n` : (JSON.stringify(v) ?? "undefined")

function guardFor(row: Row, node: unknown, mod: TsirModule): string {
  const fn = mod.functions.find((f) => f.name === row.fn)!
  const call = `(${row.fn} (ε := Empty) ${row.args.map((a, i) => leanTerm(a, fn.params[i]!.type, mod)).join(" ")})`
  const head = `-- ${row.fn}(${row.args.map(shown).join(", ")}) — Node: ${shown(node)}`
  if (row.lean !== undefined) return `${head} (${row.lean === "unsupported" ? "the ASSUMED cast is violated" : "the model erases the fraction"})\n${endGuard(call, ENDS.modelFails(row.lean))}`
  return `${head}\n${resultGuard(call, node, fn.result, mod)}`
}

async function extracted(): Promise<{ readonly mod: TsirModule; readonly codes: ReadonlyMap<string, readonly string[]> }> {
  const { program, outcomes } = await recorded(TSCONFIG)
  const codes = new Map<string, readonly string[]>()
  for (const outcome of outcomes) {
    if (!outcome.decl.startsWith(`v:${REL}#`)) continue
    codes.set(outcome.decl.slice(`v:${REL}#`.length), outcome.status === "extracted" ? [] : (JSON.stringify(outcome).match(/TSL-E\d{3}/g) ?? ["?"]))
  }
  return { mod: program.modules.find((m) => m.path === REL) as TsirModule, codes }
}

type Fn = (...args: unknown[]) => unknown

describe("unions of primitive members agree with Node in the real Lean compiler (T-P6-08)", () => {
  it("the rows' declarations are extracted; the uses that need an unfixed kind are refused with their codes", async () => {
    const { codes } = await extracted()
    for (const fn of FUNCTIONS) expect(codes.get(fn), fn).toEqual([])
    for (const [fn, code] of Object.entries(REFUSED)) expect(codes.get(fn), fn).toEqual([code])
    for (const fn of BOTH_NILS) expect(codes.get(fn), fn).toEqual([])
  })

  it("every row agrees with Node", { timeout: 600000 }, async () => {
    const { mod } = await extracted()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>
    const guards = ROWS.map((row) => guardFor(row, (exports[row.fn] as Fn)(...row.args), mod))
    const emitted = moduleText(mod).join("\n")
    const result = await lean(`${HEADER([mod])}\n${emitted}\nopen ${namespacePrefix(REL)}\n${guards.join("\n")}\n`, { name: "PrimitiveUnionsProbe" })
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
    // One inductive per union, a constructor per kind; `typeof` reads go through the emitted helper, never a string.
    const declared = canonicalText(mod, "Sum_StringOrNumber")
    expect(declared).toContain("inductive Sum_StringOrNumber where")
    expect(declared).toMatch(/\| string \(v : TsLean\.JsString\)\n {2}\| number \(v : TsLean\.JsNum\)\n {2}deriving Repr, BEq/)
    expect(emitted).toContain("Sum_StringOrNumber.tsTypeof a) != (")
  })

  it("control: a guard asserting the value of the other kind is rejected by the same probe", { timeout: 600000 }, async () => {
    const { mod } = await extracted()
    // `describe(1)` is "n:2" in Node; claiming the string branch's result must fail.
    const wrong = `#guard (match (describe (ε := Empty) (Sum_StringOrNumber.number (TsLean.JsNum.int 1))).run with | some (.ok v) => v == ${str("s:1")} | _ => false)`
    const result = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL)}\n${wrong}\n`, { name: "PrimitiveUnionsControl" })
    expectRejected(result, FALSE_GUARD)
  })
})

import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { translateOne } from "./support/translate-one.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { inWords } from "./support/scalar-terms.ts"
import { ENDS, endGuard, leanTerm, valueGuard } from "./support/value-printer.ts"

const recorded = recordings(import.meta.url)

/** T-P2-41: `&&`/`||`/`!` and the tests of `if`, `? :` and `while` on
 * numbers, strings and optional numbers use JavaScript `ToBoolean` (a number
 * is falsy exactly at `0`, `-0` and `NaN`; the `frac` is a finite
 * non-integer, so truthy), keep `a || b` / `a && b` value-returning, and
 * evaluate the right operand only on the path that reaches it; a string
 * concatenation converts a number (literal or not), a boolean and `undefined`
 * by `ToString` — a number exactly only where the model can render it (an
 * integer, `NaN`, the infinities), a model failure on `frac`, never a guessed
 * string. Before, each of these emitted Lean that did not elaborate (`(a ||
 * b)` over `JsNum`, `JsString.append s (JsNum.int 1)`). Real Lean against
 * FRESH Node runs. */

const DIR = "packages/translate/test/fixtures/truthiness"
const REL = `${DIR}/input.ts`

interface Row {
  readonly fn: string
  readonly args: readonly unknown[]
  /** The model fails where JavaScript prints a fraction (`nonIntegral`) or an integer that is not safe (`unsafeNumber`). */
  readonly modelFailure?: "nonIntegral" | "unsafeNumber"
  /** T-BLT-32: the right operand that faults the model is evaluated, so Lean fails with `nonIntegral` (Node returns a value). */
  readonly leanError?: true
}

/** T-BLT-32: `(c, p)` over `{true, false} x {true, false, undefined}`, and the controls with the option on the left. */
const BOOLS = [true, false] as const
const OPTS = [true, false, undefined] as const
const grid = (fn: string, slots: "bp" | "pb" | "pp"): readonly Row[] =>
  slots === "bp"
    ? BOOLS.flatMap((c) => OPTS.map((p): Row => ({ fn, args: [c, p] })))
    : slots === "pb"
      ? OPTS.flatMap((p) => BOOLS.map((c): Row => ({ fn, args: [p, c] })))
      : OPTS.flatMap((p) => OPTS.map((q): Row => ({ fn, args: [p, q] })))
const OPTION_BOOL_ROWS: readonly Row[] = [
  ...grid("orIf", "bp"), ...grid("orVal", "bp"), ...grid("orCoal", "bp"),
  ...grid("optOrBool", "pb"), ...grid("optOrOpt", "pp"), ...grid("optAndBool", "pb"), ...grid("optAndOpt", "pp"),
  // Evaluation order: the right operand faults the model (`x + 0.5` is the `frac`) only where it runs.
  { fn: "shortOr", args: [true, 1] }, { fn: "shortOr", args: [false, 1], leanError: true },
  // T-FLOW-32: `c && p`, the falsy `c` converted to the optional result at its flow site; `p` runs only when `c`.
  ...grid("andIf", "bp"), ...grid("andVal", "bp"), ...grid("andCoal", "bp"),
  { fn: "shortAnd", args: [false, 1] }, { fn: "shortAnd", args: [true, 1], leanError: true },
]

/** T-FLOW-32: `n || p` / `s || p` with a non-optional left operand converted to the optional result at its flow site
 * (`some n`), tested at that type. */
const LANDED_OR_ROWS: readonly Row[] = [
  ...[0, NaN, 3, -0, 0.5].flatMap((n) => [undefined, 0, 5].map((p): Row => ({ fn: "numOrOpt", args: [n, p] }))),
  ...["", "a"].flatMap((v) => [undefined, "", "b"].map((p): Row => ({ fn: "strOrOpt", args: [v, p] }))),
  // The checker types `0 || p` as `5 | undefined`: the falsy `0` is never the result, whatever the result's payload says.
  { fn: "zeroOrOpt", args: [undefined] }, { fn: "zeroOrOpt", args: [5] },
]

/** T-FLOW-32 (review F3/F4): a left operand that lands as a variant of a union result (`c || n`, `c && n`, `n || s`, with
 * the literal-narrowed `s || n` for `s: "" | "a"`), under `some` of an optional union result (`c || n` for
 * `n: number | undefined`), and the optional `a` of `a || b` with a union result (`x || s`, `(c && p) || q`). */
const cross = (fn: string, ...axes: ReadonlyArray<readonly unknown[]>): readonly Row[] =>
  axes.reduce<unknown[][]>((acc, axis) => acc.flatMap((xs) => axis.map((x) => [...xs, x])), [[]]).map((args): Row => ({ fn, args }))
const UNION_LANDED_ROWS: readonly Row[] = [
  ...cross("boolOrNum", BOOLS, [0, NaN, 3]),
  ...cross("boolOrOptNum", BOOLS, [undefined, 0, 3]),
  ...cross("boolOrNullNum", BOOLS, [null, 0, 3]),
  ...cross("boolAndNum", BOOLS, [0, 3]),
  ...cross("boolAndStr", BOOLS, ["", "a"]),
  ...cross("boolAndOptNum", BOOLS, [undefined, 0, 3]),
  ...cross("boolAndOptNumAnnotated", BOOLS, [undefined, 0, 3]),
  ...cross("boolAndNumOrBool", BOOLS, [0, 3, true, false]),
  ...cross("numOrStr", [0, NaN, -0, 3], ["", "b"]),
  ...cross("strOrNum", ["", "a"], [0, 4]),
  ...cross("strLitOrNum", ["", "a"], [0, 4]),
  ...cross("numOrOptStr", [0, 3], [undefined, "", "b"]),
  ...cross("optOrStr", [undefined, 0, NaN, 3], ["", "b"]),
  ...cross("optNumOrBool", [undefined, 0, 3], BOOLS),
  ...cross("boolAndOptBoolOr", BOOLS, OPTS, [0, 5]),
]

const n2 = (fn: string, a: number, b: number): Row => ({ fn, args: [a, b] })
const ROWS: readonly Row[] = [
  n2("orNum", 0, 5), n2("orNum", NaN, 5), n2("orNum", 3, 5), n2("orNum", -0, 5), n2("orNum", 0.5, 5), n2("orNum", Infinity, 5), n2("orNum", 0, 0),
  n2("andNum", 0, 5), n2("andNum", 3, 5), n2("andNum", NaN, 5), n2("andNum", 0.5, 5),
  n2("orCall", 0, 4), n2("orCall", 3, 4), n2("andCall", 0, 4), n2("andCall", 3, 4),
  ...[0, NaN, 2, -0, 0.5, Infinity].map((a): Row => ({ fn: "notNum", args: [a] })),
  { fn: "orStr", args: ["", "b"] }, { fn: "orStr", args: ["a", "b"] },
  { fn: "andStr", args: ["", "b"] }, { fn: "andStr", args: ["a", "b"] },
  { fn: "notStr", args: [""] }, { fn: "notStr", args: ["0"] },
  { fn: "orOpt", args: [undefined, 7] }, { fn: "orOpt", args: [0, 7] }, { fn: "orOpt", args: [4, 7] }, { fn: "orOpt", args: [NaN, 7] },
  { fn: "notOpt", args: [undefined] }, { fn: "notOpt", args: [0] }, { fn: "notOpt", args: [3] },
  { fn: "strPlusLit", args: [] },
  { fn: "litConcat", args: [] },
  ...[12, -5, 0, NaN, Infinity, -Infinity].map((n): Row => ({ fn: "strPlusNum", args: [n] })),
  { fn: "strPlusNum", args: [0.5], modelFailure: "nonIntegral" },
  { fn: "strPlusNum", args: [2 ** 60], modelFailure: "unsafeNumber" },
  { fn: "boolConcat", args: [true] }, { fn: "boolConcat", args: [false] },
  { fn: "undefConcat", args: [undefined] }, { fn: "undefConcat", args: [7] },
  ...[0, NaN, 3, -0].map((n): Row => ({ fn: "ifNum", args: [n] })),
  { fn: "condStr", args: [""] }, { fn: "condStr", args: ["x"] },
  { fn: "whileNum", args: [3] }, { fn: "whileNum", args: [0] },
  ...OPTION_BOOL_ROWS,
  ...LANDED_OR_ROWS,
  ...UNION_LANDED_ROWS,
]

/** T-BLT-32 controls: the declarations with the option on the LEFT, as `main` @ 47a5e119 emitted them (recorded before
 * the change; fresh-name suffixes read as `_N`, since the module-wide counter moves when other declarations stop being
 * refused), with the option arm's binder a fresh `present_N` since T-P2-116 (it was a fixed `v`). */
const CONTROLS_ON_MAIN = `def optAndBool {ε : Type} (p : (Option Bool)) (c : Bool) : TsLean.JsResult ε (Option Bool) :=
  do
    let and_l_N := p
    return (if (_root_.Option.any (fun (present_N : Bool) => present_N) and_l_N) then (some c) else and_l_N)
def optAndOpt {ε : Type} (p : (Option Bool)) (q : (Option Bool)) : TsLean.JsResult ε (Option Bool) :=
  do
    let and_l_N := p
    return (if (_root_.Option.any (fun (present_N : Bool) => present_N) and_l_N) then q else and_l_N)
def optOrBool {ε : Type} (p : (Option Bool)) (c : Bool) : TsLean.JsResult ε Bool :=
  do
    let or_l_N := p
    let or_N : Bool ← if (_root_.Option.any (fun (present_N : Bool) => present_N) or_l_N) then do
        or_l_N.getDM (TsLean.failModel TsLean.ModelError.unsupported)
      else do
        pure c
    return or_N
def optOrOpt {ε : Type} (p : (Option Bool)) (q : (Option Bool)) : TsLean.JsResult ε (Option Bool) :=
  do
    let or_l_N := p
    return (if (_root_.Option.any (fun (present_N : Bool) => present_N) or_l_N) then or_l_N else q)`

/** The text of the named top-level `def`s of an emitted module, in module order. */
function declText(lines: readonly string[], names: readonly string[]): string {
  const out: string[] = []
  let keep = false
  for (const line of lines) {
    if (!line.startsWith(" ")) keep = names.some((n) => line.startsWith(`def ${n} `))
    if (keep) out.push(line)
  }
  return out.join("\n")
}

async function fixture(): Promise<{ readonly mod: TsirModule; readonly generic: ReadonlySet<string> }> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
  const mod = program.modules.find((m) => m.path === REL) as TsirModule
  const translation = translate([mod])
  const generic = new Set(mod.functions.filter((f) => {
    const o = translation.declarations.get(f.id as string)
    return o?.status === "emitted" && o.errorType === "generic"
  }).map((f) => f.name))
  return { mod, generic }
}

describe("ToBoolean and ToString on non-boolean, non-string values (T-P2-41)", () => {
  it("every operator, test and concatenation agrees with Node in the real Lean compiler", { timeout: 600000 }, async () => {
    const { mod, generic } = await fixture()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...xs: unknown[]) => unknown>
    const guards = ROWS.map((row) => {
      const node = exports[row.fn]!(...row.args)
      const fn = mod.functions.find((f) => f.name === row.fn)!
      const call = `${row.fn}${generic.has(row.fn) ? " (ε := Empty)" : ""} ${row.args.map((a, i) => leanTerm(a, fn.params[i]!.type, mod)).join(" ")}`
      const guard = row.modelFailure !== undefined || row.leanError === true ? endGuard(call, ENDS.modelFails(row.modelFailure ?? "nonIntegral")) : valueGuard(call, leanTerm(node, fn.result, mod))
      if (row.modelFailure !== undefined) expect(typeof node, `${row.fn}: Node renders ${String(node)}`).toBe("string")
      if (row.leanError === true) expect(node, `${row.fn}: Node returns a value`).not.toBeUndefined()
      return `-- ${row.fn}(${row.args.map(inWords).join(", ")}) — Node: ${inWords(node)}${row.modelFailure !== undefined ? " (the model fails: a fraction or an unsafe integer has no exact digits)" : row.leanError === true ? " (the faulting right operand runs: Lean fails)" : ""}\n${guard}`
    })
    const emitted = moduleText(mod).join("\n")
    expect(emitted).not.toMatch(/-- TSL-E5/)
    const result = await lean(`${HEADER([mod])}\n${emitted}\nopen ${translate([mod]).modules.get(mod.path)!.lean}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("`||` over values with no single carrier is refused TSL-E500, never emitted", () => {
    const SPAN = { file: "input.ts", start: 0, end: 0, line: 1, column: 1 }
    const v = (ref: string, type: unknown): unknown => ({ k: "var", ref, type, span: SPAN })
    const mixed = { k: "logic", op: "or", l: v("l:a", { k: "num" }), r: v("l:b", { k: "str" }), type: { k: "opaque" }, span: SPAN }
    const { outcome } = translateOne({ expr: mixed as never }, { params: { a: { k: "num" }, b: { k: "str" } } })
    expect(outcome.status === "refused" ? `${outcome.code}: ${outcome.detail}` : "emitted").toMatch(/TSL-E500/)
  })

  it("`n && p` with a non-boolean left operand and an optional result stays refused TSL-E500 (T-FLOW-32 out of scope)", () => {
    // `0 && p` yields the falsy `0` itself, which is no single constant of the result: its left operand is no flow site.
    const SPAN = { file: "input.ts", start: 0, end: 0, line: 1, column: 1 }
    const OPT: TsirType = { k: "option", some: { k: "num" }, none: "undef" }
    const v = (ref: string, type: unknown): unknown => ({ k: "var", ref, type, span: SPAN })
    const and = { k: "logic", op: "and", l: v("l:a", { k: "num" }), r: v("l:b", OPT), type: OPT, span: SPAN }
    const { outcome } = translateOne({ expr: and as never }, { params: { a: { k: "num" }, b: OPT } })
    expect(outcome.status === "refused" ? `${outcome.code}: ${outcome.detail}` : "emitted").toBe("TSL-E500: `&&` over a `num` and a `option` value with a `option` result has no single Lean carrier")
  })
})

describe("`||` / `&&` with a `boolean` left operand and a `boolean | undefined` right operand (T-BLT-32)", () => {
  it("a left operand with no test over its value where it lands is refused TSL-E500, never emitted ill-typed (T-FLOW-32 review F1-F4)", async () => {
    // `x || s` (both optional) lands `x` at `Option Sum` as an `Option` of an `Option` payload, and a union `x` of `x || b`
    // is rebuilt into the wider union member by member: neither is its own Lean type, an `Option` of it, or the variant
    // of its tag. Main emitted `x || s` ill-typed (a `Sum` tested by `JsNum` patterns).
    const rel = `${DIR}/no-carrier.ts`
    const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
    expect(outcomes.filter((o) => o.decl.startsWith(`v:${rel}#`) && o.status !== "extracted")).toEqual([])
    const translation = translate([program.modules.find((m) => m.path === rel) as TsirModule])
    const rows: ReadonlyArray<readonly [string, string, string, string]> = [
      ["optOrOptStr", "||", "(Option TsLean.JsNum)", "(Option "],
      ["unionOrBool", "||", "Sum_StringOrNumber", "Sum_StringOrNumberOrBoolean"],
    ]
    for (const [fn, op, own, at] of rows) {
      const o = translation.declarations.get(`v:${rel}#${fn}`)
      const verdict = o?.status === "refused" ? `${o.code} ${o.detail}` : `${o?.status}`
      expect(verdict.startsWith(`TSL-E500 the left operand of \`${op}\` (\``), `${fn}: ${verdict}`).toBe(true)
      const [left, landed] = verdict.split(" lands at the result's ")
      expect(left, fn).toContain(own)
      expect(landed, fn).toContain(at)
      expect(verdict, fn).toMatch(/neither its own Lean type, an `Option` of it, nor a variant of a union: no single Lean carrier$/)
    }
  })

  it("emits every `||` and `&&` shape (T-FLOW-32), and the option-on-the-left controls exactly as on main", async () => {
    const { mod } = await fixture()
    const translation = translate([mod])
    for (const fn of ["orIf", "orVal", "orCoal", "shortOr", "andIf", "andVal", "andCoal", "shortAnd", "numOrOpt", "strOrOpt", "zeroOrOpt", ...new Set(UNION_LANDED_ROWS.map((row) => row.fn))]) {
      const o = translation.declarations.get(`v:${REL}#${fn}`)
      expect(o?.status === "refused" ? `${fn}: ${o.code} ${o.detail}` : `${fn}: ${o?.status}`).toBe(`${fn}: emitted`)
    }
    const lines = moduleText(mod)
    // The ill-typed form (`if` over the `Option Bool` the left operand was converted to) is gone.
    expect(lines.join("\n")).not.toMatch(/if or_l_[0-9]+ then or_l_/)
    expect(declText(lines, ["optAndBool", "optAndOpt", "optOrBool", "optOrOpt"]).replaceAll(/_[0-9]+\b/g, "_N")).toBe(CONTROLS_ON_MAIN)
  })

  it("a guard that contradicts Node is rejected by Lean (the rows are not vacuous)", { timeout: 600000 }, async () => {
    const { mod, generic } = await fixture()
    const fn = generic.has("orVal") ? "orVal (ε := Empty)" : "orVal"
    // Node: `true || undefined` is `true`; the guard claims `undefined`.
    const result = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${translate([mod]).modules.get(mod.path)!.lean}\n#guard (match (${fn} true (none : Option Bool)).run with | some (.ok v) => decide (v = (none : Option Bool)) | _ => false)\n`)
    expectRejected(result, FALSE_GUARD)
    // Rejected by the guard itself, in a module that elaborates.
    expect(result.output).toMatch(/did not evaluate to `true`/)
    expect(result.output.match(/error:/g)?.length, result.output).toBe(1)
  })
})

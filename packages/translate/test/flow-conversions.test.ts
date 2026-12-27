import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { NO_LIBRARY_FACTS, programFlows } from "@ts-lean/tsir"
import type { TsirModule, TsirProgram, TsirType } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { siteOf } from "../src/convert.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)
const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

/** T-FLOW-05 (D-02 Decision 6): every flow site converts, or the declaration is refused. Each probe is extracted by
 * the front-end (exactness ENFORCING: a non-exact widening is refused `TSL-E305` before the translator sees it),
 * translated, and run in the real Lean compiler against a fresh Node run of the same TypeScript.
 *
 * `noUncheckedIndexedAccess` is on, so `xs[i]` is `number | undefined` (an `Option`) and `xs[i]!` is the non-null
 * unwrap of C01.10. Before the change `a[xs[0]!]` emitted `getIndex a (getIndex xs 0)`: an `Option JsNum` where a
 * `JsNum` index is required, and Lean reported a type mismatch (the control the handoff records). */

const DIR = "packages/translate/test/fixtures/flow-conversions"
const REL = `${DIR}/input.ts`
/** Without `noUncheckedIndexedAccess`: `xs[i]` has the element type. */
const UNCHECKED_DIR = `${DIR}/unchecked`

type Fn = (...args: unknown[]) => unknown

function num(v: number): string {
  if (Number.isNaN(v)) return "TsLean.JsNum.nan"
  if (!Number.isInteger(v)) return "TsLean.JsNum.frac"
  return `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})`
}
function str(s: string): string {
  return `(TsLean.JsString.ofUnits #[${Array.from({ length: s.length }, (_, k) => s.charCodeAt(k)).join(", ")}])`
}
function term(v: unknown): string {
  if (v === undefined) return "none"
  if (typeof v === "number") return num(v)
  if (typeof v === "string") return str(v)
  if (Array.isArray(v)) return `[${v.map(term).join(", ")}]`
  if (typeof v === "object" && v !== null) return `{ ${Object.entries(v).map(([k, f]) => `${k} := ${term(f)}`).join(", ")} }`
  throw new Error(`no Lean term for ${String(v)}`)
}

/** Which parameters are `T | undefined` (an `Option` in Lean), and whether the result is. */
const OPTIONAL_PARAMS: Readonly<Record<string, readonly number[]>> = {
  qNonNull: [0],
  castOption: [0],
  idxNonNullChain: [0],
  bangRecordDrop: [0],
  logicOperand: [0],
  optParam: [0],
}
const OPTIONAL_RESULT = new Set(["idxNonNull", "idxNonNullChain"])

interface Row {
  readonly fn: string
  readonly args: readonly unknown[]
  /** `"error"`: Lean must NOT produce `.ok` (the ASSUMED fact is violated, a model failure). Node's outcome is
   * recorded in `node`: a throw, or the value the assumption excludes. */
  readonly lean?: "error"
  readonly node?: "throws" | "undefined" | "NaN"
}

const RULE = { condition: "c", effect: "e" }
const NOTED = { condition: "c", effect: "e", note: "n" }

const ROWS: readonly Row[] = [
  // qNonNull
  { fn: "qNonNull", args: [RULE] },
  { fn: "qNonNull", args: [undefined], lean: "error", node: "throws" },
  // castOption: `x as number` is the same unwrap as `x!` (T-FLOW-16, CCR-EL-225; refused TSL-E512 until then).
  { fn: "castOption", args: [3] },
  { fn: "castOption", args: [undefined], lean: "error", node: "undefined" },
  // idxNonNull: `a[xs[0]!]` (C01.10): the index is a JsNum, never an Option.
  { fn: "idxNonNull", args: [[10, 20, 30], [1]] },
  { fn: "idxNonNull", args: [[10, 20, 30], [0]] },
  { fn: "idxNonNull", args: [[10, 20, 30], [5]] },
  { fn: "idxNonNull", args: [[10, 20, 30], [-1]] },
  // `xs = []`: the assertion is violated. Node reads `a[undefined]` (`undefined`); Lean fails as a model failure.
  { fn: "idxNonNull", args: [[10, 20, 30], []], lean: "error", node: "undefined" },
  // idxNonNullField / idxNonNullPlus: `xs[i]!.a`, `xs[i]! + 1`.
  { fn: "idxNonNullField", args: [[{ a: 1 }, { a: 2 }], 0] },
  { fn: "idxNonNullField", args: [[{ a: 1 }, { a: 2 }], 1] },
  { fn: "idxNonNullField", args: [[{ a: 1 }, { a: 2 }], 5], lean: "error", node: "throws" },
  { fn: "idxNonNullPlus", args: [[1, 2, 3], 0] },
  { fn: "idxNonNullPlus", args: [[1, 2, 3], 2] },
  { fn: "idxNonNullPlus", args: [[1, 2, 3], 3], lean: "error", node: "NaN" },
  // idxNonNullChain: `o?.a[xs[0]!]`: the chain short-circuits before the assertion is evaluated.
  { fn: "idxNonNullChain", args: [{ a: [5, 6] }, [1]] },
  { fn: "idxNonNullChain", args: [{ a: [5, 6] }, [9]] },
  { fn: "idxNonNullChain", args: [undefined, [1]] },
  { fn: "idxNonNullChain", args: [undefined, []] },
  { fn: "idxNonNullChain", args: [{ a: [5, 6] }, []], lean: "error", node: "undefined" },
  // bangIdentity: `x!` on a number is a comment only.
  { fn: "bangIdentity", args: [3] },
  { fn: "bangIdentity", args: [-7] },
  // the unwrap and a record rebuild (the payload loses `note`)
  { fn: "bangRecordDrop", args: [NOTED] },
  { fn: "bangRecordDrop", args: [undefined], lean: "error", node: "throws" },
  // variant injection from a separately declared record (exact local), and the whole-local assignment
  { fn: "qTagExact", args: [1] },
  { fn: "qTagExact", args: [0] },
  { fn: "assignExact", args: [1] },
  { fn: "assignExact", args: [0] },
  // spreadMerge `props`, logic operand, array item, optional slot
  { fn: "mergeDrop", args: [NOTED, 5] },
  { fn: "logicOperand", args: [NOTED, { condition: "b", effect: "e" }] },
  { fn: "logicOperand", args: [undefined, { condition: "b", effect: "e" }] },
  { fn: "arrayItem", args: [NOTED] },
  { fn: "optionalSlot", args: ["s"] },
  { fn: "optionalSlot", args: [""] },
  // a function value at a calling type of a differing record type, 1 and 2 parameters
  { fn: "etaOne", args: [1] },
  { fn: "etaOne", args: [-1] },
  { fn: "etaTwo", args: [1] },
  { fn: "etaTwo", args: [0] },
  { fn: "etaShort", args: [1] },
  { fn: "etaShort", args: [-1] },
  // an option of a union narrowed to one variant (the review's F1)
  { fn: "optCond", args: [1] },
  { fn: "optCond", args: [0] },
  { fn: "optLetAssign", args: [1] },
  { fn: "optLetAssign", args: [0] },
  { fn: "optDirect", args: [2] },
  { fn: "optVariantField", args: [3] },
  { fn: "optVariantField", args: [0] },
  { fn: "optBang", args: [4] },
  { fn: "optParam", args: [undefined] },
  // a choice recorded at one type: the same-width cases are extracted and agree (the wider arm is refused by the front)
  { fn: "sameWidthLet", args: [1] },
  { fn: "sameWidthLet", args: [0] },
  { fn: "sameWidthArgument", args: [1] },
  { fn: "sameWidthArgument", args: [0] },
  { fn: "sameWidthAssign", args: [1] },
  { fn: "sameWidthAssign", args: [0] },
  { fn: "bothWide", args: [1] },
  { fn: "bothWide", args: [0] },
]

function run(row: Fn, args: readonly unknown[]): { readonly threw: true } | { readonly value: unknown } {
  try {
    return { value: row(...args) }
  } catch {
    return { threw: true }
  }
}

function guardFor(row: Row, f: Fn): string {
  const optionals = OPTIONAL_PARAMS[row.fn] ?? []
  const args = row.args.map((a, i) => (optionals.includes(i) ? (a === undefined ? "none" : `(some ${term(a)})`) : term(a))).join(" ")
  const call = `(${row.fn} (ε := Empty) ${args})`
  const outcome = run(f, row.args)
  const shown = JSON.stringify(row.args, (_k, v) => (v === undefined ? "undefined" : v))
  if (row.lean === "error") {
    // Node's outcome is the ASSUMED boundary: it is recorded, and it must be the one the row says.
    if (row.node === "throws") expect(outcome).toEqual({ threw: true })
    else if (row.node === "undefined") expect(outcome).toEqual({ value: undefined })
    else expect(Number.isNaN((outcome as { value: number }).value)).toBe(true)
    return `-- ${row.fn}(${shown}) — Node: ${row.node} (the ASSUMED nonNull fact is violated)\n#guard (match ${call}.run with | some (.ok _) => false | _ => true)`
  }
  if ("threw" in outcome) throw new Error(`${row.fn}(${shown}) throws in Node but the row expects a value`)
  const expected = OPTIONAL_RESULT.has(row.fn) ? (outcome.value === undefined ? "none" : `(some ${term(outcome.value)})`) : term(outcome.value)
  return `-- ${row.fn}(${shown}) — Node: ${JSON.stringify(outcome.value) ?? "undefined"}\n#guard (match ${call}.run with | some (.ok v) => decide (v = ${expected}) | _ => false)`
}

async function extracted(dir = DIR): Promise<{ readonly program: TsirProgram; readonly mod: TsirModule; readonly outcomes: readonly { readonly decl: string; readonly status: string; readonly codes?: readonly string[] }[] }> {
  const rel = `${dir}/input.ts`
  const { program, outcomes } = await recorded(`${dir}/tsconfig.json`)
  return { program, mod: program.modules.find((m) => m.path === rel) as TsirModule, outcomes: outcomes.filter((o) => o.decl.startsWith(`v:${rel}#`)) }
}

/** The probes the front-end refuses, with the code (R-Exact: the conversion would read `none` where Node reads an
 * excess own key of a value that is not provably exact). */
const REFUSED_BY_EXACTNESS = [
  "qTagNonExact", // a parameter into a union whose variant has an optional `note`
  "assignNonExact", // the same through a whole-local assignment
  "bangRecord", // `r!` (a parameter) into a record with an optional `note`
  "logicOperandAbsent", // `a ?? b` at a record with an optional `note`
  "arrayItemAbsent", // an item of an array literal (a nested value: a local is not provably deep-exact)
  "mergeExact", // a spreadMerge `props` field (nested: the same)
  "mergeNonExact", // a spreadMerge `props` field, a parameter
]

describe("every flow site converts or is refused (T-FLOW-05)", () => {
  it("the non-exact widenings are refused by exactness (TSL-E305), never converted", async () => {
    const { outcomes } = await extracted()
    for (const name of REFUSED_BY_EXACTNESS) {
      const o = outcomes.find((x) => x.decl === `v:${REL}#${name}`)
      expect({ name, status: o?.status, codes: o?.codes }).toEqual({ name, status: "refused", codes: ["TSL-E305"] })
    }
  })

  it("a record handed to a function value whose body is not in the program is refused by R-External (T-P3-10, TSL-E309)", async () => {
    const { outcomes } = await extracted()
    const o = outcomes.find((x) => x.decl === `v:${REL}#applyShared`)
    expect({ status: o?.status, codes: o?.codes }).toEqual({ status: "refused", codes: ["TSL-E309"] })
  })

  it("every converting probe is extracted and agrees with Node in the real Lean compiler", { timeout: 900000 }, async () => {
    const { mod, outcomes } = await extracted()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>
    const names = [...new Set(ROWS.map((r) => r.fn))]
    for (const name of names) expect({ name, status: outcomes.find((o) => o.decl === `v:${REL}#${name}`)?.status }).toEqual({ name, status: "extracted" })
    const translation = translate([mod])
    for (const name of names) expect({ name, status: translation.declarations.get(`v:${REL}#${name}`)?.status }).toEqual({ name, status: "emitted" })
    const guards = ROWS.map((row) => guardFor(row, exports[row.fn] as Fn))
    const emitted = moduleText(mod).join("\n")
    const result = await lean(`${HEADER([mod])}\n${emitted}\nopen ${namespacePrefix(REL)}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)

    // The non-null unwrap binds the payload (`getDM`: a model failure on `none`) and indexes with it; `!` on a
    // number is the comment alone.
    expect(emitted).toMatch(/let nonNull_\d+ ← \(TsLean\.Array\.getIndex xs \(TsLean\.JsNum\.int 0\)\)\.getDM \(TsLean\.failModel TsLean\.ModelError\.unsupported\)\n\s+-- assumeCast a:nonNull\.\d+\n\s+return TsLean\.Array\.getIndex a nonNull_\d+/)
    expect(emitted).toMatch(/def bangIdentity [^\n]*\n\s+do\n\s+-- assumeCast a:nonNull\.\d+\n\s+return x\n/)
    // `x as number` over an option is the same unwrap, under the cast's own assumption id (T-FLOW-16).
    expect(emitted).toMatch(/def castOption [^\n]*\n\s+do\n\s+let nonNull_\d+ ← x\.getDM \(TsLean\.failModel TsLean\.ModelError\.unsupported\)\n\s+-- assumeCast a:cast\.\d+\n\s+return nonNull_\d+\n/)
    // The variant injection rebuilds the separately declared record as the variant's record and injects it.
    expect(emitted).toMatch(/let u := \(\S+\.Union_Tag\.A \(let x := ra; \(\{ note := none \} : \S+\.Record_TagA\)\)\)/)
    // The whole-local assignment converts like a `let` does.
    expect(emitted).toMatch(/u := \(\S+\.Union_Tag\.A \(let x := ra; \(\{ note := none \} : \S+\.Record_TagA\)\)\)/)
    // The optional slot is wrapped once, by the conversion at its site.
    expect(emitted).toContain("({ inner := (some x.inner) }")
    expect(emitted).not.toContain("(some (some")
    // A function value is adapted over the parameters it declares.
    expect(emitted).toMatch(/applyOne \(fun p_\d+ => f \(let x := p_\d+; /)
    expect(emitted).toMatch(/applyThree \(fun p_\d+ p_\d+ p_\d+ => f \(let x := p_\d+; \(\{ condition := x\.condition, effect := x\.effect \} : \S+\.Record_Rule\)\)\) r/)
    expect(emitted).toMatch(/applyTwo \(fun p_\d+ p_\d+ => f \(let x := p_\d+; \(\{ condition := x\.condition, effect := x\.effect \} : \S+\.Record_Rule\)\) p_\d+\)/)
  })

  it("without noUncheckedIndexedAccess: a read whose use needs the element is refused TSL-E246 (T-P6-27), and `xs[i]!` is the unwrap of the read", { timeout: 900000 }, async () => {
    const rel = `${UNCHECKED_DIR}/input.ts`
    const { mod, outcomes } = await extracted(UNCHECKED_DIR)
    const exports = (await import(pathToFileURL(join(REPO, rel)).href)) as Record<string, Fn>
    // ADR-EL-006 clause (e): the checker's element type of `xs[i]` is not evidence with the flag off. A local declared at
    // another type than the element's (`const r: Rule = xs[i]` over `NotedRule[]`) and the cast (`xs[i] as T`) are refused;
    // one declared at the element's own type holds the option, and its uses are judged (T-P6-90).
    for (const name of ["keptDrop", "castPlain", "castKept"]) {
      const outcome = outcomes.find((o) => o.decl === `v:${rel}#${name}`)
      expect({ name, status: outcome?.status, e246: JSON.stringify(outcome).includes("TSL-E246") }).toEqual({ name, status: "refused", e246: true })
    }
    const rows: readonly Row[] = [
      { fn: "bangPlain", args: [[1, 2, 3], 1] },
      { fn: "bangPlain", args: [[1, 2, 3], 0] },
      { fn: "bangPlain", args: [[1], 5], lean: "error", node: "undefined" },
      { fn: "bangPlain", args: [[], 0], lean: "error", node: "undefined" },
      { fn: "keptSame", args: [[RULE], 0] },
      { fn: "keptSame", args: [[RULE], 1] },
      { fn: "keptSame", args: [[], 0] },
    ]
    for (const name of new Set(rows.map((r) => r.fn))) expect({ name, status: outcomes.find((o) => o.decl === `v:${rel}#${name}`)?.status }).toEqual({ name, status: "extracted" })
    const emitted = moduleText(mod).join("\n")
    const result = await lean(`${HEADER([mod])}\n${emitted}\nopen ${namespacePrefix(rel)}\n${rows.map((row) => guardFor(row, exports[row.fn] as Fn)).join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
    // `!` unwraps the option the read returns.
    expect(emitted).toContain("(TsLean.Array.getIndex xs i).getDM")
  })

  it("control: a guard that asserts the Node outcome for `xs = []` as a value is rejected by the same probe", { timeout: 900000 }, async () => {
    // Lean must NOT produce `.ok` for the violated assertion; this guard claims it does, so the probe rejects it.
    const { mod } = await extracted()
    const wrong = "#guard (match (idxNonNull (ε := Empty) [(TsLean.JsNum.int 10)] []).run with | some (.ok v) => decide (v = none) | _ => false)"
    const result = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL)}\n${wrong}\n`)
    expectRejected(result, FALSE_GUARD)
  })
})

// ---------------------------------------------------------------------------------------------------------------
// T-FLOW-19: the result, thrown, slot and element rules, each end to end (real TypeScript through the front end,
// `emitExpr`, and the real Lean compiler against a fresh Node run). `emitExpr` asks `conversion` once per value at
// the site its rule names, so each probe lands a value of another type at a site of that rule and asserts the
// emitted Lean carries the conversion there (a rule skipped in `emitExpr` leaves the term unconverted: ill-typed
// Lean, or a different text).

const RULES_DIR = "packages/translate/test/fixtures/flow-rule-probes"
const RULES_REL = `${RULES_DIR}/input.ts`

const noted = (condition: string, effect: string, note?: string): { condition: string; effect: string; note?: string } => (note === undefined ? { condition, effect } : { condition, effect, note })
const optTerm = (v: string | undefined): string => (v === undefined ? "none" : `(some ${str(v)})`)
/** A `NotedRule` argument (its optional `note` is an `Option`). */
const notedTerm = (v: { condition: string; effect: string; note?: string }): string => `{ condition := ${str(v.condition)}, effect := ${str(v.effect)}, note := ${optTerm(v.note)} }`
// The emitted records have no `DecidableEq`, so a result is compared field by field (`v` is the Lean value).
/** A `NotedRule` value, with its `note`. */
const isNoted = (v: { condition: string; effect: string; note?: string }): string => `decide (v.condition = ${str(v.condition)} ∧ v.effect = ${str(v.effect)} ∧ v.note = ${optTerm(v.note)})`
/** A `Rule` value: the static type has no `note`, so a value that lands there loses it. */
const isRule = (v: { condition: string; effect: string }): string => `decide (v.condition = ${str(v.condition)} ∧ v.effect = ${str(v.effect)})`
const isSlot = (v: { inner?: string; n: number }): string => `decide (v.inner = ${optTerm(v.inner)} ∧ v.n = ${num(v.n)})`

interface RuleProbes {
  readonly mod: TsirModule
  readonly emitted: string
  readonly exports: Record<string, Fn>
  readonly open: string
}

async function ruleProbes(): Promise<RuleProbes> {
  const { mod, outcomes } = await extracted(RULES_DIR)
  const exports = (await import(pathToFileURL(join(REPO, RULES_REL)).href)) as Record<string, Fn>
  const names = ["resultRule", "resultLambda", "thrownRule", "thrownUnwrap", "slotCond", "elementItem", "elementSpread"]
  for (const name of names) expect({ name, status: outcomes.find((o) => o.decl === `v:${RULES_REL}#${name}`)?.status }).toEqual({ name, status: "extracted" })
  const translation = translate([mod])
  for (const name of names) expect({ name, status: translation.declarations.get(`v:${RULES_REL}#${name}`)?.status }).toEqual({ name, status: "emitted" })
  return { mod, emitted: moduleText(mod).join("\n"), exports, open: namespacePrefix(RULES_REL) }
}

/** The text of one emitted declaration (`def <name> …` up to the next `def` or the namespace end). */
function declOf(emitted: string, name: string): string {
  const start = emitted.indexOf(`def ${name} `)
  expect(start, `def ${name} is emitted`).toBeGreaterThanOrEqual(0)
  const rest = emitted.slice(start + 1)
  const next = rest.search(/\n(def |end )/)
  return emitted.slice(start, next < 0 ? undefined : start + 1 + next)
}

const OK = (call: string, expected: string): string => `#guard (match ${call}.run with | some (.ok v) => ${expected} | _ => false)`
const THROWN = (call: string, expected: string): string => `#guard (match ${call}.run with | some (.error (.thrown v)) => ${expected} | _ => false)`

describe("the result, thrown, slot and element rules convert end to end (T-FLOW-19)", () => {
  it("result: a returned value and a lambda body land at the declared result and are rebuilt there", { timeout: 900000 }, async () => {
    const { mod, emitted, exports, open } = await ruleProbes()
    const rebuild = String.raw`\(let x := nr; \(\{ condition := x\.condition, effect := x\.effect \} : \S+\.Record_Rule\)\)`
    expect(declOf(emitted, "resultRule")).toMatch(new RegExp(String.raw`:=\n\s+do\n\s+return ${rebuild}$`))
    expect(declOf(emitted, "resultLambda")).toMatch(new RegExp(String.raw`pure ${rebuild}\)`))
    const guards: string[] = []
    for (const nr of [noted("c", "e"), noted("c", "e", "n")]) {
      for (const fn of ["resultRule", "resultLambda"]) {
        // Node returns the argument itself (its `note` stays an excess own key); Lean's `Rule` has no `note`.
        const value = (exports[fn] as Fn)(nr) as { condition: string; effect: string }
        expect(value).toBe(nr)
        guards.push(`-- ${fn}(${JSON.stringify(nr)}) — Node: the argument; Lean: the Rule without the note\n${OK(`(${fn} (ε := Empty) ${notedTerm(nr)})`, isRule(value))}`)
      }
    }
    const result = await lean(`${HEADER([mod])}\n${emitted}\nopen ${open}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("thrown: a thrown record and a thrown non-null unwrap land at the declared thrown type", { timeout: 900000 }, async () => {
    const { mod, emitted, exports, open } = await ruleProbes()
    // In extracted programs the thrown type is the type of the thrown value, so the site is the identity: the value is
    // thrown as it is, at the record error type.
    const thrownRule = declOf(emitted, "thrownRule")
    expect(thrownRule).toMatch(/: TsLean\.JsResult \S+\.Record_NotedRule TsLean\.JsNum :=/)
    expect(thrownRule).toContain("throwJs (nr)")
    const unwrap = declOf(emitted, "thrownUnwrap")
    expect(unwrap).toMatch(/let nonNull_\d+ ← nr\.getDM \(TsLean\.failModel TsLean\.ModelError\.unsupported\)\n\s+-- assumeCast a:nonNull\.\d+\n\s+throwJs \(nonNull_\d+\)/)
    const guards: string[] = []
    for (const [nr, n] of [[noted("c", "e", "n"), 1], [noted("c", "e"), 2], [noted("c", "e", "n"), 0], [noted("c", "e"), -1]] as const) {
      const thrown = (() => { try { return { value: (exports.thrownRule as Fn)(nr, n) } } catch (e) { return { threw: e } } })()
      if ("threw" in thrown) {
        expect(thrown.threw).toBe(nr)
        guards.push(THROWN(`(thrownRule ${notedTerm(nr)} ${num(n)})`, isNoted(nr)))
      } else {
        expect(thrown.value).toBe(n)
        guards.push(OK(`(thrownRule ${notedTerm(nr)} ${num(n)})`, `decide (v = ${num(n)})`))
      }
    }
    const some = noted("c", "e", "n")
    expect(() => (exports.thrownUnwrap as Fn)(some)).toThrow()
    try { (exports.thrownUnwrap as Fn)(some) } catch (e) { expect(e).toBe(some) }
    guards.push(THROWN(`(thrownUnwrap (some ${notedTerm(some)}))`, isNoted(some)))
    const result = await lean(`${HEADER([mod])}\n${emitted}\nopen ${open}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("thrown: a thrown value of another record type than the declared thrown type is rebuilt at the throw", { timeout: 900000 }, async () => {
    // The front end never produces this (one thrown type per function, TSL-E240), so the thrown type of the extracted
    // function is re-targeted to `Rule`: the rule must convert the `NotedRule` it throws, and the rebuilt program must
    // run in Lean (the thrown value is the Rule without its note).
    const { mod, exports, open } = await ruleProbes()
    const rule = mod.types.find((t) => t.id === `t:${RULES_REL}#Rule`)
    expect(rule?.k).toBe("record")
    const retargeted = { ...mod, functions: mod.functions.map((f) => (f.name === "thrownRule" ? { ...f, throws: { k: "ref", decl: `t:${RULES_REL}#Rule` } } : f)) } as unknown as TsirModule
    const outcome = translate([retargeted]).declarations.get(`v:${RULES_REL}#thrownRule`)
    expect(outcome).toMatchObject({ status: "emitted" })
    const emitted = moduleText(retargeted).join("\n")
    const decl = declOf(emitted, "thrownRule")
    expect(decl).toMatch(/: TsLean\.JsResult \S+\.Record_Rule TsLean\.JsNum :=/)
    expect(decl).toMatch(/throwJs \(let x := nr; \(\{ condition := x\.condition, effect := x\.effect \} : \S+\.Record_Rule\)\)/)
    const nr = noted("c", "e", "n")
    expect(() => (exports.thrownRule as Fn)(nr, 1)).toThrow()
    const guards = [THROWN(`(thrownRule ${notedTerm(nr)} ${num(1)})`, isRule(nr)), OK(`(thrownRule ${notedTerm(nr)} ${num(0)})`, `decide (v = ${num(0)})`)]
    const result = await lean(`${HEADER([retargeted])}\n${emitted}\nopen ${open}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("slot: a field of a conditional spread lands at the merged record's optional slot as `some`", { timeout: 900000 }, async () => {
    const { mod, emitted, exports, open } = await ruleProbes()
    expect(declOf(emitted, "slotCond")).toMatch(/if gt_\d+ then \(\(\{ inner := \(some s\), n := n \} : \S+\.Record_Slot\)\) else \(\(\{ inner := none, n := n \} : \S+\.Record_Slot\)\)/)
    const guards: string[] = []
    for (const [s, n] of [["x", 1], ["", 5], ["y", 0], ["z", -3]] as const) {
      const v = (exports.slotCond as Fn)(s, n) as { inner?: string; n: number }
      guards.push(`-- slotCond(${JSON.stringify(s)}, ${n}) — Node: ${JSON.stringify(v)}\n${OK(`(slotCond (ε := Empty) ${str(s)} ${num(n)})`, isSlot(v))}`)
    }
    const result = await lean(`${HEADER([mod])}\n${emitted}\nopen ${open}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("element: an array-literal item and an array spread land at an optional element type as `some`", { timeout: 900000 }, async () => {
    const { mod, emitted, exports, open } = await ruleProbes()
    expect(declOf(emitted, "elementItem")).toContain("return (TsLean.List.ofArray [(some s), none])")
    expect(declOf(emitted, "elementSpread")).toContain("let ys := (_root_.List.map (fun x => (some x)) xs)")
    const guards: string[] = []
    for (const s of ["x", ""]) {
      const v = (exports.elementItem as Fn)(s) as (string | undefined)[]
      guards.push(OK(`(elementItem (ε := Empty) ${str(s)})`, `decide (v = ([${v.map(optTerm).join(", ")}] : List (Option TsLean.JsString)))`))
    }
    for (const xs of [[], ["a"], ["a", "b"]]) {
      const v = (exports.elementSpread as Fn)(xs) as (string | undefined)[]
      guards.push(OK(`(elementSpread (ε := Empty) [${xs.map(str).join(", ")}])`, `decide (v = ([${v.map(optTerm).join(", ")}] : List (Option TsLean.JsString)))`))
    }
    const result = await lean(`${HEADER([mod])}\n${emitted}\nopen ${open}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })
})

// ---------------------------------------------------------------------------------------------------------------
// T-FLOW-20: the `castTo` rule, the `spreadReadAt` slot emitter, and the `thrown` equivalence.
//
// Each probe below runs in a Lean module of its own (the extracted module reduced to the one function, `isolate`), so a
// skipped rule fails only its probe, and asserts its emitted text before the Lean step.

const idOf = (name: string): string => `v:${RULES_REL}#${name}`
const ruleType = (name: string): TsirType => ({ k: "ref", decl: `t:${RULES_REL}#${name}` }) as TsirType

/** The extracted module reduced to one function (same types, same constants): its Lean module holds that probe alone. */
function isolate(mod: TsirModule, name: string): { readonly emitted: string; readonly compile: (guards: readonly string[]) => Promise<void> } {
  const only = { ...mod, functions: mod.functions.filter((f) => f.name === name) } as TsirModule
  expect(only.functions.map((f) => f.name), `${name} is extracted`).toEqual([name])
  expect(translate([only]).declarations.get(idOf(name)), `${name} is emitted`).toMatchObject({ status: "emitted" })
  const emitted = moduleText(only).join("\n")
  return {
    emitted,
    compile: async (guards) => {
      const result = await lean(`${HEADER([only])}\n${emitted}\nopen ${namespacePrefix(RULES_REL)}\n${guards.join("\n")}\n`)
      expect(result.output).not.toContain("error")
      expect(result.status).toBe(0)
    },
  }
}

/** Every `assumeCast` of a value, deeply, with `to` replaced: the TSIR a front end that distinguished the cast's target
 * from its type would produce. */
function retargetCasts<T>(value: T, to: TsirType): T {
  if (Array.isArray(value)) return value.map((v) => retargetCasts(v, to)) as T
  if (typeof value !== "object" || value === null) return value
  const entries = Object.entries(value).map(([k, v]) => [k, retargetCasts(v, to)] as const)
  const copy = Object.fromEntries(entries) as Record<string, unknown>
  if (copy.k === "assumeCast") copy.to = to
  return copy as T
}

/** Every flow site of the program whose rule is `castTo`: its declaration, the value's expression kind and target. */
function castToSites(program: TsirProgram): readonly string[] {
  const sites: string[] = []
  for (const [decl, flows] of programFlows(program, NO_LIBRARY_FACTS)) {
    for (const site of flows.sites) if (site.rule === "castTo") sites.push(`${decl}: ${site.value.k} → ${JSON.stringify(site.to)} (checkOnly ${site.checkOnly})`)
  }
  return sites
}

const MUST_REPLACE_CASTTO = "a castTo site now arises from real TypeScript: replace the TSIR-retarget castTo probe in this file with a real-TypeScript probe (T-FLOW-20)"

const optNum = (v: number | undefined): string => (v === undefined ? "none" : `(some ${num(v)})`)
const ruleTerm = (r: { condition: string; effect: string }): string => `{ condition := ${str(r.condition)}, effect := ${str(r.effect)} }`
/** `v.rule` is `some` of a `Rule` with these fields, or `none`; `v.k` is `k`. */
const isHolder = (v: { rule?: { condition: string; effect: string }; k: number }): string =>
  `(decide (v.k = ${num(v.k)}) && (match v.rule with | some r => ${v.rule === undefined ? "false" : `decide (r.condition = ${str(v.rule.condition)} ∧ r.effect = ${str(v.rule.effect)})`} | none => ${v.rule === undefined ? "true" : "false"}))`

describe("castTo, spreadReadAt and the thrown equivalence (T-FLOW-20)", () => {
  it("castTo: no real-TypeScript program has a castTo site (tripwire), and the forms nearest to one convert at the cast's type", { timeout: 900000 }, async () => {
    // `x!` and `x as T` are lowered with `type` equal to `to` (both the type mapped at the node), so `castTo` (the check-only
    // second site of an `assumeCast` operand, present only when `to` differs from `type`) never exists in an extracted
    // program. The fixtures below hold `!` and `as` over options, records and arrays, with and without
    // `noUncheckedIndexedAccess`.
    const { program, mod } = await extracted(RULES_DIR)
    const sites: string[] = [...castToSites(program)]
    for (const dir of [DIR, UNCHECKED_DIR]) sites.push(...castToSites((await extracted(dir)).program))
    expect(sites, MUST_REPLACE_CASTTO).toEqual([])

    // The nearest real forms: the operand lands at the cast's type by the unwrap (the `self` site), then the value lands at the result.
    const exports = (await import(pathToFileURL(join(REPO, RULES_REL)).href)) as Record<string, Fn>
    const guards: string[] = []
    for (const fn of ["castBang", "castRecord"]) {
      const { emitted, compile } = isolate(mod, fn)
      expect(declOf(emitted, fn)).toMatch(new RegExp(String.raw`let nonNull_\d+ ← nr\.getDM \(TsLean\.failModel TsLean\.ModelError\.unsupported\)\n\s+-- assumeCast a:(?:nonNull|cast)\.\d+\n\s+return \(let x := nonNull_\d+; \(\{ condition := x\.condition, effect := x\.effect \} : \S+\.Record_Rule\)\)`))
      guards.length = 0
      for (const nr of [noted("c", "e"), noted("c", "e", "n")]) {
        const value = (exports[fn] as Fn)(nr) as { condition: string; effect: string }
        expect(value).toBe(nr)
        guards.push(OK(`(${fn} (ε := Empty) (some ${notedTerm(nr)}))`, isRule(value)))
      }
      // The ASSUMED fact violated: Node returns `undefined`, Lean fails as a model failure.
      expect((exports[fn] as Fn)(undefined)).toBeUndefined()
      guards.push(`#guard (match (${fn} (ε := Empty) none).run with | some (.ok _) => false | _ => true)`)
      await compile(guards)
    }
  })

  it("castTo: a cast whose target differs from its type is checked, never converted at (TSIR re-targeted)", { timeout: 900000 }, async () => {
    // The front end cannot produce this (above); the TSIR is edited after extraction so that `to` is `Rule` while the
    // operand's cast type stays `NotedRule`: `programFlows` then enumerates a check-only `castTo` site on the operand
    // beside its `self` site, and the translator must ignore the first and convert at the second.
    const { program, mod, outcomes } = await extracted(RULES_DIR)
    expect(outcomes.find((o) => o.decl === idOf("castBang"))?.status).toBe("extracted")
    const baseline = declOf(isolate(mod, "castBang").emitted, "castBang")
    const retargeted = { ...mod, functions: mod.functions.map((f) => (f.name === "castBang" ? retargetCasts(f, ruleType("Rule")) : f)) } as TsirModule
    const edited = { ...program, modules: program.modules.map((m) => (m.path === mod.path ? retargeted : m)) } as TsirProgram
    const sites = programFlows(edited, NO_LIBRARY_FACTS).get(idOf("castBang"))?.sites.filter((s) => s.rule === "castTo" || (s.rule === "self" && s.value.k === "var")) ?? []
    expect(sites.map((s) => [s.rule, s.value.k, (s.to as { decl?: string }).decl?.split("#")[1], s.checkOnly])).toEqual([["self", "var", "NotedRule", false], ["castTo", "var", "Rule", true]])

    const { emitted, compile } = isolate(retargeted, "castBang")
    expect(declOf(emitted, "castBang")).toBe(baseline)
    const exports = (await import(pathToFileURL(join(REPO, RULES_REL)).href)) as Record<string, Fn>
    const nr = noted("c", "e", "n")
    expect((exports.castBang as Fn)(nr)).toBe(nr)
    await compile([OK(`(castBang (ε := Empty) (some ${notedTerm(nr)}))`, isRule(nr)), `#guard (match (castBang (ε := Empty) none).run with | some (.ok _) => false | _ => true)`])
  })

  it("castTo: siteOf never offers a check-only site to the conversion", async () => {
    // The unit under the probes above: the conversion looks a value up by `siteOf`, which skips `checkOnly`, so the
    // `castTo` site of an operand is never a conversion target (the `self` site is).
    const { program, mod } = await extracted(RULES_DIR)
    const retargeted = { ...mod, functions: mod.functions.map((f) => (f.name === "castBang" ? retargetCasts(f, ruleType("Rule")) : f)) } as TsirModule
    const edited = { ...program, modules: program.modules.map((m) => (m.path === mod.path ? retargeted : m)) } as TsirProgram
    const flows = programFlows(edited, NO_LIBRARY_FACTS).get(idOf("castBang"))!
    const castTo = flows.sites.find((s) => s.rule === "castTo")
    expect(castTo?.checkOnly).toBe(true)
    expect(siteOf(flows, castTo!.value)).toMatchObject({ rule: "self", checkOnly: false })
  })

  it("thrown (tripwire): two distinct thrown types are still refused TSL-E240, so the `thrown` rule is the identity on real TypeScript", async () => {
    // A function's thrown type is the union of its thrown value types, and a union of two declarations is refused. While
    // that holds, a skipped `thrown` conversion is an equivalent mutant on real TypeScript, and the `thrown` probe of
    // T-FLOW-19 re-targets the extracted TSIR.
    const { outcomes } = await extracted(RULES_DIR)
    const o = outcomes.find((x) => x.decl === idOf("thrownTwo"))
    expect(
      o?.status === "refused" && o.codes?.includes("TSL-E240") === true,
      `two thrown types are now accepted (thrownTwo: ${o?.status} ${JSON.stringify(o?.codes)}): replace the TSIR-retarget thrown probe in this file with a real-TypeScript probe (T-FLOW-20)`,
    ).toBe(true)
  })

  it("spreadReadAt: a required source field into the merged record's optional slot is `some`, in a conditional spread", { timeout: 900000 }, async () => {
    const { mod } = await extracted(RULES_DIR)
    const exports = (await import(pathToFileURL(join(REPO, RULES_REL)).href)) as Record<string, Fn>
    const { emitted, compile } = isolate(mod, "spreadSome")
    expect(declOf(emitted, "spreadSome")).toMatch(/return \(if c then \(let spread_\d+ := a; \(\{ n := \(some spread_\d+\.n\) \} : \S+\.Record_OptCounter\)\) else \(\(\{ n := none \} : \S+\.Record_OptCounter\)\)\)/)
    const guards: string[] = []
    for (const [c, n] of [[true, 3], [true, 0], [true, -1], [false, 7]] as const) {
      const v = (exports.spreadSome as Fn)(c, { n }) as { n?: number }
      guards.push(`-- spreadSome(${c}, {n: ${n}}) — Node: ${JSON.stringify(v)}\n${OK(`(spreadSome (ε := Empty) ${c} { n := ${num(n)} })`, `decide (v.n = ${optNum(v.n)})`)}`)
    }
    await compile(guards)
  })

  it("spreadReadAt: a required NotedRule field into an optional Rule slot is rebuilt under `some`, in a conditional spread", { timeout: 900000 }, async () => {
    const { mod } = await extracted(RULES_DIR)
    const exports = (await import(pathToFileURL(join(REPO, RULES_REL)).href)) as Record<string, Fn>
    const { emitted, compile } = isolate(mod, "spreadRebuild")
    expect(declOf(emitted, "spreadRebuild")).toMatch(/\(\{ rule := \(some \(let x := spread_\d+\.rule; \(\{ condition := x\.condition, effect := x\.effect \} : \S+\.Record_Rule\)\)\), k := spread_\d+\.k \} : \S+\.Record_Holder\)\)/)
    const guards: string[] = []
    for (const [c, nr, k] of [[true, noted("c", "e", "n"), 1], [true, noted("c", "e"), 2], [false, noted("c", "e"), 3]] as const) {
      const v = (exports.spreadRebuild as Fn)(c, { rule: nr, k }) as { rule?: { condition: string; effect: string }; k: number }
      guards.push(`-- spreadRebuild(${c}, ${JSON.stringify({ rule: nr, k })}) — Node: ${JSON.stringify(v)}; Lean: the rule without its note\n${OK(`(spreadRebuild (ε := Empty) ${c} { rule := ${notedTerm(nr)}, k := ${num(k)} })`, isHolder(v.rule === undefined ? { k: v.k } : { rule: { condition: v.rule.condition, effect: v.rule.effect }, k: v.k }))}`)
    }
    await compile(guards)
  })

  it("spreadReadAt: in a multi-source merge the required base is rebuilt, and a later optional source refines it", { timeout: 900000 }, async () => {
    const { mod } = await extracted(RULES_DIR)
    const exports = (await import(pathToFileURL(join(REPO, RULES_REL)).href)) as Record<string, Fn>
    const { emitted, compile } = isolate(mod, "spreadRebuildMulti")
    expect(declOf(emitted, "spreadRebuildMulti")).toMatch(/\| none => \(let x := spread_\d+\.rule; \(\{ condition := x\.condition, effect := x\.effect \} : \S+\.Record_Rule\)\)\), k := spread_\d+\.k \}/)
    const guards: string[] = []
    const refined = { condition: "r", effect: "f" }
    for (const [nr, o, k] of [[noted("c", "e", "n"), {}, 1], [noted("c", "e"), { rule: refined }, 2], [noted("c", "e", "n"), { rule: refined }, 3]] as const) {
      const v = (exports.spreadRebuildMulti as Fn)({ rule: nr, k }, o) as { rule: { condition: string; effect: string }; k: number }
      const rule = { condition: v.rule.condition, effect: v.rule.effect }
      const optRule = "rule" in o ? `(some ${ruleTerm(o.rule)})` : "none"
      guards.push(`-- spreadRebuildMulti(${JSON.stringify({ rule: nr, k })}, ${JSON.stringify(o)}) — Node: ${JSON.stringify(v)}\n${OK(`(spreadRebuildMulti (ε := Empty) { rule := ${notedTerm(nr)}, k := ${num(k)} } { rule := ${optRule} })`, isHolder({ rule, k: v.k }))}`)
    }
    await compile(guards)
  })

  it("spreadReadAt: two required sources of one type is the read itself", { timeout: 900000 }, async () => {
    const { mod } = await extracted(RULES_DIR)
    const exports = (await import(pathToFileURL(join(REPO, RULES_REL)).href)) as Record<string, Fn>
    const { emitted, compile } = isolate(mod, "spreadSame")
    expect(declOf(emitted, "spreadSame")).toMatch(/\(\{ n := spread_\d+\.n \} : \S+\.Record_Counter\)/)
    const guards: string[] = []
    for (const [a, b] of [[1, 2], [5, -5], [0, 0]] as const) {
      const v = (exports.spreadSame as Fn)({ n: a }, { n: b }) as { n: number }
      guards.push(OK(`(spreadSame (ε := Empty) { n := ${num(a)} } { n := ${num(b)} })`, `decide (v.n = ${num(v.n)})`))
    }
    await compile(guards)
  })

  it("spreadReadAt: two optional sources into an optional slot, the later `some` wins and otherwise the earlier stays", { timeout: 900000 }, async () => {
    const { mod } = await extracted(RULES_DIR)
    const exports = (await import(pathToFileURL(join(REPO, RULES_REL)).href)) as Record<string, Fn>
    const { emitted, compile } = isolate(mod, "spreadOptRefine")
    expect(declOf(emitted, "spreadOptRefine")).toMatch(/n := \(match spread_\d+\.n with \| some (present_\d+) => some \1 \| none => spread_\d+\.n\)/)
    const guards: string[] = []
    for (const [a, o] of [[{ n: 1 }, {}], [{ n: 1 }, { n: 9 }], [{}, { n: 0 }], [{}, {}]] as const) {
      const v = (exports.spreadOptRefine as Fn)(a, o) as { n?: number }
      guards.push(`-- spreadOptRefine(${JSON.stringify(a)}, ${JSON.stringify(o)}) — Node: ${JSON.stringify(v)}\n${OK(`(spreadOptRefine (ε := Empty) { n := ${"n" in a ? `(some ${num(a.n)})` : "none"} } { n := ${"n" in o ? `(some ${num(o.n)})` : "none"} })`, `decide (v.n = ${optNum(v.n)})`)}`)
    }
    await compile(guards)
  })

  it("spreadReadAt: a field whose rebuild would fill an optional slot with `none` is refused TSL-E512 at the spread", async () => {
    // `Rule` into an optional `NotedRule` slot: the rebuild reads `none` where Node reads an excess own key, and the spread's key set is
    // checked at the spread, not at the field (exactness cannot refuse it: the parameter is exact).
    const { mod, outcomes } = await extracted(RULES_DIR)
    expect(outcomes.find((o) => o.decl === idOf("spreadAbsent"))?.status).toBe("extracted")
    expect(translate([mod]).declarations.get(idOf("spreadAbsent"))).toMatchObject({ status: "refused", code: "TSL-E512" })
    expect(JSON.stringify(translate([mod]).declarations.get(idOf("spreadAbsent")))).toContain("slot at sources.spread.rule: the spread's field converts through a position nothing checks for an excess key (note)")
  })

  // T-FLOW-26 (C01.20): the payload of an OPTIONAL source key converts at the slot by the same catalogue, under the
  // `match`'s `some v` arm. Before it, `some v => v` / `some v => some v` (and, with nothing earlier, the raw read) left a
  // `NotedRule` payload where a `Rule` is expected, and Lean rejected the module (`Type mismatch`). The binder is a fresh
  // `present_<n>` of the declaration's supply since T-P2-116 (it was a fixed `v`).
  const REBUILT = String.raw`\(let x := present_\d+; \(\{ condition := x\.condition, effect := x\.effect \} : \S+\.Record_Rule\)\)`
  type R = { condition: string; effect: string }
  type N = { condition: string; effect: string; note?: string }
  const optNoted = (v: N | undefined): string => (v === undefined ? "none" : `(some ${notedTerm(v)})`)
  const optRule = (v: R | undefined): string => (v === undefined ? "none" : `(some ${ruleTerm(v)})`)
  const isRuleHolder = (v: { rule: R; k: number }): string => `(decide (v.k = ${num(v.k)}) && decide (v.rule.condition = ${str(v.rule.condition)} ∧ v.rule.effect = ${str(v.rule.effect)}))`
  const strip = (r: R | undefined): R | undefined => (r === undefined ? undefined : { condition: r.condition, effect: r.effect })
  const holder = (rule: R | undefined, k: number): { rule?: R; k: number } => (rule === undefined ? { k } : { rule, k })
  const BASE: R = { condition: "c", effect: "e" }
  const OPT_NOTED: readonly (N | undefined)[] = [undefined, noted("r", "f", "n"), noted("r", "f")]
  const OPT_RULE: readonly (R | undefined)[] = [undefined, { condition: "s", effect: "g" }]

  it("an optional NotedRule source refines a required Rule base, rebuilt under `some v` (the C01.20 repro)", { timeout: 900000 }, async () => {
    const { mod } = await extracted(RULES_DIR)
    const exports = (await import(pathToFileURL(join(REPO, RULES_REL)).href)) as Record<string, Fn>
    const { emitted, compile } = isolate(mod, "spreadOptRebuild")
    const text = declOf(emitted, "spreadOptRebuild")
    expect(text).toMatch(new RegExp(String.raw`rule := \(match spread_\d+\.rule with \| some present_\d+ => ${REBUILT} \| none => spread_\d+\.rule\)`))
    expect(text).toMatch(/\(\{ rule := \(some x\.rule\), k := x\.k \} : \S+\.Record_Holder\)/)
    const guards: string[] = []
    for (const o of OPT_NOTED) {
      const v = (exports.spreadOptRebuild as Fn)({ rule: BASE, k: 1 }, holder(o, 2)) as { rule?: N; k: number }
      expect(v.rule, "Node keeps the optional source's own object when present (its note included)").toBe(o ?? BASE)
      guards.push(`-- spreadOptRebuild(${JSON.stringify({ rule: BASE, k: 1 })}, ${JSON.stringify(holder(o, 2))}) — Node: ${JSON.stringify(v)}; Lean: the rule without its note\n${OK(`(spreadOptRebuild (ε := Empty) { rule := ${ruleTerm(BASE)}, k := ${num(1)} } { rule := ${optNoted(o)}, k := ${num(2)} })`, isHolder(holder(strip(v.rule), v.k)))}`)
    }
    await compile(guards)
  })

  it("the same merge at a required Rule slot: `some v => <rebuild v>`", { timeout: 900000 }, async () => {
    const { mod } = await extracted(RULES_DIR)
    const exports = (await import(pathToFileURL(join(REPO, RULES_REL)).href)) as Record<string, Fn>
    const { emitted, compile } = isolate(mod, "spreadOptRebuildReq")
    expect(declOf(emitted, "spreadOptRebuildReq")).toMatch(new RegExp(String.raw`rule := \(match spread_\d+\.rule with \| some present_\d+ => ${REBUILT} \| none => spread_\d+\.rule\)`))
    const guards: string[] = []
    for (const o of OPT_NOTED) {
      const v = (exports.spreadOptRebuildReq as Fn)({ rule: BASE, k: 1 }, holder(o, 2)) as { rule: N; k: number }
      guards.push(`-- spreadOptRebuildReq(${JSON.stringify({ rule: BASE, k: 1 })}, ${JSON.stringify(holder(o, 2))}) — Node: ${JSON.stringify(v)}\n${OK(`(spreadOptRebuildReq (ε := Empty) { rule := ${ruleTerm(BASE)}, k := ${num(1)} } { rule := ${optNoted(o)}, k := ${num(2)} })`, isRuleHolder({ rule: strip(v.rule)!, k: v.k }))}`)
    }
    await compile(guards)
  })

  it("the optional-slot twin: an optional NotedRule source refines an optional Rule slot, `some v => some <rebuild v>`", { timeout: 900000 }, async () => {
    const { mod } = await extracted(RULES_DIR)
    const exports = (await import(pathToFileURL(join(REPO, RULES_REL)).href)) as Record<string, Fn>
    const { emitted, compile } = isolate(mod, "spreadOptRebuildOpt")
    expect(declOf(emitted, "spreadOptRebuildOpt")).toMatch(new RegExp(String.raw`rule := \(match spread_\d+\.rule with \| some present_\d+ => some ${REBUILT} \| none => spread_\d+\.rule\)`))
    const guards: string[] = []
    for (const o of OPT_NOTED) {
      for (const r of OPT_RULE) {
        const v = (exports.spreadOptRebuildOpt as Fn)(holder(r, 1), holder(o, 2)) as { rule?: N; k: number }
        guards.push(`-- spreadOptRebuildOpt(${JSON.stringify(holder(r, 1))}, ${JSON.stringify(holder(o, 2))}) — Node: ${JSON.stringify(v)}\n${OK(`(spreadOptRebuildOpt (ε := Empty) { rule := ${optRule(r)}, k := ${num(1)} } { rule := ${optNoted(o)}, k := ${num(2)} })`, isHolder(holder(strip(v.rule), v.k)))}`)
      }
    }
    await compile(guards)
  })

  it("an optional slot whose first source is an optional NotedRule: nothing earlier, `none => none`", { timeout: 900000 }, async () => {
    const { mod } = await extracted(RULES_DIR)
    const exports = (await import(pathToFileURL(join(REPO, RULES_REL)).href)) as Record<string, Fn>
    const { emitted, compile } = isolate(mod, "spreadOptFirst")
    expect(declOf(emitted, "spreadOptFirst")).toMatch(new RegExp(String.raw`rule := \(match spread_\d+\.rule with \| some (present_\d+) => some \1 \| none => \(match spread_\d+\.rule with \| some present_\d+ => some ${REBUILT} \| none => none\)\)`))
    const guards: string[] = []
    for (const a of OPT_NOTED) {
      for (const r of OPT_RULE) {
        const v = (exports.spreadOptFirst as Fn)(holder(a, 1), holder(r, 2)) as { rule?: N; k: number }
        guards.push(`-- spreadOptFirst(${JSON.stringify(holder(a, 1))}, ${JSON.stringify(holder(r, 2))}) — Node: ${JSON.stringify(v)}\n${OK(`(spreadOptFirst (ε := Empty) { rule := ${optNoted(a)}, k := ${num(1)} } { rule := ${optRule(r)}, k := ${num(2)} })`, isHolder(holder(strip(v.rule), v.k)))}`)
      }
    }
    await compile(guards)
  })

  it("the optional-slot twin under a conditional spread: the branch that spreads the optional NotedRule source rebuilds it", { timeout: 900000 }, async () => {
    const { mod } = await extracted(RULES_DIR)
    const exports = (await import(pathToFileURL(join(REPO, RULES_REL)).href)) as Record<string, Fn>
    const { emitted, compile } = isolate(mod, "spreadOptWhen")
    expect(declOf(emitted, "spreadOptWhen")).toMatch(new RegExp(String.raw`if c then \(let spread_\d+ := a; let spread_\d+ := o; \(\{ rule := \(match spread_\d+\.rule with \| some present_\d+ => some ${REBUILT} \| none => spread_\d+\.rule\)`))
    const guards: string[] = []
    for (const c of [true, false]) {
      for (const o of OPT_NOTED) {
        const v = (exports.spreadOptWhen as Fn)(c, holder(BASE, 1), holder(o, 2)) as { rule?: N; k: number }
        guards.push(`-- spreadOptWhen(${c}, ${JSON.stringify(holder(BASE, 1))}, ${JSON.stringify(holder(o, 2))}) — Node: ${JSON.stringify(v)}\n${OK(`(spreadOptWhen (ε := Empty) ${c} { rule := ${optRule(BASE)}, k := ${num(1)} } { rule := ${optNoted(o)}, k := ${num(2)} })`, isHolder(holder(strip(v.rule), v.k)))}`)
      }
    }
    await compile(guards)
  })

  it("identity control: an optional source of the slot's own type is the payload itself (`some v => v`; `some v => some v` unchanged)", { timeout: 900000 }, async () => {
    const { mod } = await extracted(RULES_DIR)
    const exports = (await import(pathToFileURL(join(REPO, RULES_REL)).href)) as Record<string, Fn>
    const { emitted, compile } = isolate(mod, "spreadOptSame")
    expect(declOf(emitted, "spreadOptSame")).toMatch(/rule := \(match spread_\d+\.rule with \| some (present_\d+) => \1 \| none => spread_\d+\.rule\)/)
    expect(declOf(isolate(mod, "spreadOptRefine").emitted, "spreadOptRefine")).toMatch(/n := \(match spread_\d+\.n with \| some (present_\d+) => some \1 \| none => spread_\d+\.n\)/)
    const guards: string[] = []
    for (const r of OPT_RULE) {
      const v = (exports.spreadOptSame as Fn)({ rule: BASE, k: 1 }, holder(r, 2)) as { rule: R; k: number }
      guards.push(`-- spreadOptSame(${JSON.stringify({ rule: BASE, k: 1 })}, ${JSON.stringify(holder(r, 2))}) — Node: ${JSON.stringify(v)}\n${OK(`(spreadOptSame (ε := Empty) { rule := ${ruleTerm(BASE)}, k := ${num(1)} } { rule := ${optRule(r)}, k := ${num(2)} })`, isRuleHolder(v))}`)
    }
    await compile(guards)
  })

  it("an optional source's Rule payload into a NotedRule slot is refused TSL-E512 at the spread (the `absent` rule)", async () => {
    // Real TypeScript cannot type such a merge at the `NotedRule` slot (tripwire: the front refuses `spreadOptAbsent` TSL-E305), so
    // the probe retargets the `spreadOptFirst` merge (`a.rule: NotedRule?`, then `o.rule: Rule?`) to `OptNotedHolder`: the payload
    // of `o.rule` would rebuild a `NotedRule` with `note := none`, where Node keeps an excess own key nothing checks.
    const { mod, outcomes } = await extracted(RULES_DIR)
    const absent = outcomes.find((o) => o.decl === idOf("spreadOptAbsent"))
    expect(absent?.status === "refused" && absent.codes?.includes("TSL-E305") === true, `spreadOptAbsent is now extracted (${absent?.status}): replace the TSIR retarget below with it (T-FLOW-26)`).toBe(true)
    const retype = <T,>(value: T): T => {
      if (Array.isArray(value)) return value.map(retype) as T
      if (typeof value !== "object" || value === null) return value
      const copy = Object.fromEntries(Object.entries(value).map(([k, v]) => [k, retype(v)] as const)) as Record<string, unknown>
      if (copy.k === "spreadMerge") copy.type = ruleType("OptNotedHolder")
      return copy as T
    }
    const retargeted = { ...mod, functions: mod.functions.filter((f) => f.name === "spreadOptFirst").map(retype) } as TsirModule
    const outcome = translate([retargeted]).declarations.get(idOf("spreadOptFirst"))
    expect(outcome).toMatchObject({ status: "refused", code: "TSL-E512" })
    expect(JSON.stringify(outcome)).toContain("slot at sources.spread.rule: the spread's field converts through a position nothing checks for an excess key (note)")
    // the same function, not retargeted, is emitted (the refusal is the slot's, not the module's)
    expect(translate([{ ...mod, functions: mod.functions.filter((f) => f.name === "spreadOptFirst") } as TsirModule]).declarations.get(idOf("spreadOptFirst"))).toMatchObject({ status: "emitted" })
  })
})

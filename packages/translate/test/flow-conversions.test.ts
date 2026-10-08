import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { extractProgram } from "../../front/src/extract.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"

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

async function extracted(dir = DIR): Promise<{ readonly mod: TsirModule; readonly outcomes: readonly { readonly decl: string; readonly status: string; readonly codes?: readonly string[] }[] }> {
  const rel = `${dir}/input.ts`
  const { program, outcomes } = await extractProgram(`${dir}/tsconfig.json`, { repoRoot: REPO })
  return { mod: program.modules.find((m) => m.path === rel) as TsirModule, outcomes: outcomes.filter((o) => o.decl.startsWith(`v:${rel}#`)) }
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

  it("without noUncheckedIndexedAccess: a kept index Option converts under the option, and `xs[i]!` is the unwrap of the read", { timeout: 900000 }, async () => {
    const rel = `${UNCHECKED_DIR}/input.ts`
    const { mod, outcomes } = await extracted(UNCHECKED_DIR)
    const exports = (await import(pathToFileURL(join(REPO, rel)).href)) as Record<string, Fn>
    const rows: readonly Row[] = [
      { fn: "keptDrop", args: [[NOTED], 0] },
      { fn: "keptDrop", args: [[NOTED], 3] },
      { fn: "keptDrop", args: [[NOTED], -1] },
      { fn: "keptDrop", args: [[], 0] },
      { fn: "keptSame", args: [[RULE], 0] },
      { fn: "keptSame", args: [[RULE], 1] },
      { fn: "bangPlain", args: [[1, 2, 3], 1] },
      { fn: "bangPlain", args: [[1], 5], lean: "error", node: "undefined" },
      // `xs[i] as T` without `noUncheckedIndexedAccess`: the read unwraps itself, exactly as under `!` (T-FLOW-16).
      { fn: "castPlain", args: [[1, 2, 3], 1] },
      { fn: "castPlain", args: [[1], 5], lean: "error", node: "undefined" },
      { fn: "castKept", args: [[RULE], 0] },
      { fn: "castKept", args: [[RULE], 3], lean: "error", node: "throws" },
    ]
    for (const name of new Set(rows.map((r) => r.fn))) expect({ name, status: outcomes.find((o) => o.decl === `v:${rel}#${name}`)?.status }).toEqual({ name, status: "extracted" })
    const emitted = moduleText(mod).join("\n")
    const result = await lean(`${HEADER([mod])}\n${emitted}\nopen ${namespacePrefix(rel)}\n${rows.map((row) => guardFor(row, exports[row.fn] as Fn)).join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
    // The kept Option is mapped to the declared record; the same-type case is the read itself.
    expect(emitted).toMatch(/let r := \(_root_\.Option\.map \(fun x => \(let x := x; \(\{ condition := x\.condition, effect := x\.effect \} : \S+\.Record_Rule\)\)\) \(TsLean\.Array\.getIndex xs i\)\)/)
    expect(emitted).toContain("let r := TsLean.Array.getIndex xs i")
  })

  it("control: a guard that asserts the Node outcome for `xs = []` as a value is rejected by the same probe", { timeout: 900000 }, async () => {
    // Lean must NOT produce `.ok` for the violated assertion; this guard claims it does, so the probe rejects it.
    const { mod } = await extracted()
    const wrong = "#guard (match (idxNonNull (ε := Empty) [(TsLean.JsNum.int 10)] []).run with | some (.ok v) => decide (v = none) | _ => false)"
    const result = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL)}\n${wrong}\n`)
    expect(result.status).not.toBe(0)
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

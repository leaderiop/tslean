// T-P2-155 (D-16 decision 2b, KPI-GATES P2 row 11): the front refusal-guard census selector and verdict, on small
// fixture sources and hand-written enumerations. No Stryker runs here (PROTOCOL §14): an enumeration is the T-P2-94
// shape built from the fixture text, and a census "run" is a report whose statuses the test sets. The selector parses
// with the TypeScript 7 API, which starts the native compiler: a SPAWNING_TESTS entry (vitest.config.ts).
import { execFileSync } from "node:child_process"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { mutantKey } from "../scripts/mutation-enumerate.mjs"
import { gitSource } from "../scripts/mutation-ledger.mjs"
import { pin } from "../scripts/mutation-equivalents.mjs"
import {
  CONDITION_MUTATORS,
  FORMAT,
  censusVerdict,
  equivalentKeys,
  guardSites,
  isDetected,
  lineStarts,
  main,
  parseArgs,
  positionOf,
  resolveImport,
  selectGuardMutants,
  selects,
  sourcesAt,
} from "../scripts/mutation-guard-census.mjs"
import { runCommand } from "./support/run-command.mjs"

type Json = any
type Location = { start: { line: number; column: number }; end: { line: number; column: number } }

const FIXTURES = path.join(import.meta.dirname, "fixtures", "mutation-guard-census")
const REPO = path.resolve(import.meta.dirname, "..")
const G = "packages/front/src/census/guarded.ts"
const P = "packages/front/src/census/predicates.ts"
const TEXT: Record<string, string> = {
  [G]: readFileSync(path.join(FIXTURES, "guarded.ts"), "utf8"),
  [P]: readFileSync(path.join(FIXTURES, "predicates.ts"), "utf8"),
}
const SOURCES = new Map(Object.entries(TEXT))

/** The report location of the `occurrence`-th `snippet` in `file`'s text (1-based, end-exclusive). */
function loc(file: string, snippet: string, occurrence = 0): Location {
  const text = TEXT[file]!
  let at = -1
  for (let i = 0; i <= occurrence; i++) {
    at = text.indexOf(snippet, at + 1)
    if (at < 0) throw new Error(`no occurrence ${occurrence} of ${JSON.stringify(snippet)} in ${file}`)
  }
  const starts = lineStarts(text)
  return { start: positionOf(starts, at), end: positionOf(starts, at + snippet.length) }
}

/** An enumeration mutant (the T-P2-94 shape) of `file` at `snippet`. */
function m(file: string, snippet: string, mutator: string, replacement: string, occurrence = 0) {
  const location = loc(file, snippet, occurrence)
  return { file, mutator, replacement, location, key: mutantKey(file, { location, mutatorName: mutator, replacement }), static: false, tests: 1, plan: "Run" }
}

/** A tsl-mutation-plan/1 enumeration of front from mutants. */
function plan(mutants: ReturnType<typeof m>[]) {
  const files: Record<string, { mutants: Json[] }> = {}
  for (const { file, ...mutant } of mutants) (files[file] ??= { mutants: [] }).mutants.push(mutant)
  return { format: "tsl-mutation-plan/1", package: "front", mutate: [], ignoreStatic: false, counts: {}, files }
}

const IF_BLOCK = '{\n    return "TSL-E101"\n  }'
const BODY = (first: string) => TEXT[G]!.slice(TEXT[G]!.indexOf(first), TEXT[G]!.indexOf("\n}\n", TEXT[G]!.indexOf(first)) + 2)

// Every mutant the tests reason about, named.
const M = {
  // guarded: `if (x > 10 && x !== 99) { return "TSL-E101" }`
  condFalse: m(G, "x > 10 && x !== 99", "ConditionalExpression", "false"),
  condTrue: m(G, "x > 10 && x !== 99", "ConditionalExpression", "true"),
  andToOr: m(G, "x > 10 && x !== 99", "LogicalOperator", "x > 10 || x !== 99"),
  neq: m(G, "x !== 99", "EqualityOperator", "x === 99"),
  gt: m(G, "x > 10", "EqualityOperator", "x >= 10"),
  ifBlock: m(G, IF_BLOCK, "BlockStatement", "{}"),
  guardedBody: m(G, BODY('{\n  if (x > 10'), "BlockStatement", "{}"),
  emptied: m(G, '"TSL-E101"', "StringLiteral", '""'),
  arith: m(G, "x > 10 && x !== 99", "MethodExpression", "x"),
  // elseEmission
  flagTrue: m(G, "flag", "ConditionalExpression", "true", 1),
  elseBlock: m(G, '{\n    return "TSL-E102"\n  }', "BlockStatement", "{}"),
  thenBlock: m(G, '{\n    return "ok"\n  }', "BlockStatement", "{}"),
  // earlyReturn
  zeroEq: m(G, "x === 0", "EqualityOperator", "x !== 0"),
  zeroTrue: m(G, "x === 0", "ConditionalExpression", "true"),
  zeroBlock: m(G, '{\n    return "zero"\n  }', "BlockStatement", "{}"),
  // earlyReturn: an `if` that does not exit, and one whose only return is in a nested function, guard nothing
  sevenEq: m(G, "x === 7", "EqualityOperator", "x !== 7"),
  nineEq: m(G, "x === 9", "EqualityOperator", "x !== 9"),
  // predicate isOdd: its return expression, not the nested helper's
  oddEq: m(G, "n % 2 === 1", "EqualityOperator", "n % 2 !== 1"),
  helperEq: m(G, "n === 77", "EqualityOperator", "n !== 77"),
  // predicate: isEmpty (same file, arrow body) and isNegative (imported), and isNegative's own callee isTiny (not followed)
  emptyEq: m(G, "s.length === 0", "EqualityOperator", "s.length !== 0"),
  negLt: m(P, "n < 0", "EqualityOperator", "n <= 0"),
  negAnd: m(P, "n < 0 && isTiny(n)", "LogicalOperator", "n < 0 || isTiny(n)"),
  tinyGt: m(P, "n > -1", "EqualityOperator", "n >= -1"),
  orToAnd: m(G, "isEmpty(s) || isNegative(n)", "LogicalOperator", "isEmpty(s) && isNegative(n)"),
  // always: an arrow with an expression body
  alwaysArrow: m(G, '(): string => "TSL-E105"', "ArrowFunction", "() => undefined"),
  alwaysString: m(G, '"TSL-E105"', "StringLiteral", '""'),
  // viaConstant: `x < 0 ? REFUSAL : undefined`, REFUSAL imported from predicates.ts
  ternary: m(G, "x < 0", "EqualityOperator", "x >= 0"),
  // insideCondition: only its function body guards the literal in its `if` condition
  insideBody: m(G, TEXT[G]!.slice(TEXT[G]!.indexOf("{\n  if (out.includes"), TEXT[G]!.lastIndexOf("}") + 1), "BlockStatement", "{}"),
}

const siteOf = (selection: Json, code: string) => selection.sites.find((site: Json) => site.code === code)

describe("T-P2-155: the front refusal-guard census selector (D-16 decision 2b)", () => {
  const { sites } = guardSites(SOURCES)

  it("finds the TSL-E emission sites in functions: literals and references to a module-level TSL-E constant, never a type, a property name or a constant's own literal", () => {
    expect(sites.map((site: Json) => [site.code, site.function])).toEqual([
      ["TSL-E101", "guarded"],
      ["TSL-E102", "elseEmission"],
      ["TSL-E103", "earlyReturn"],
      ["TSL-E104", "predicate"],
      ["TSL-E105", "always"],
      ["TSL-E106", "viaConstant"],
      ["TSL-E107", "insideCondition"],
    ])
    // Not sites: the literal type of a parameter (TSL-E192) and an object key (TSL-E193) inside a function.
    expect(sites.map((site: Json) => site.code)).not.toContain("TSL-E192")
    expect(sites.map((site: Json) => site.code)).not.toContain("TSL-E193")
    expect(sites[0].id).toBe(`${G}:${loc(G, '"TSL-E101"').start.line}:${loc(G, '"TSL-E101"').start.column} TSL-E101`)
    // The imported constant's site is the reference in viaConstant, at the identifier.
    expect(sites[5]).toMatchObject({ file: G, line: loc(G, "REFUSAL :").start.line, column: loc(G, "REFUSAL :").start.column })
  })

  it("a guarded emission: the condition's remove/invert mutants, the branch block and the function body; not a string emptied or a method swapped", () => {
    const selection = selectGuardMutants({ enumeration: plan(Object.values(M)), sources: SOURCES })
    expect(selection.format).toBe(FORMAT)
    expect(siteOf(selection, "TSL-E101").mutants).toEqual([M.condFalse, M.condTrue, M.andToOr, M.neq, M.gt, M.ifBlock, M.guardedBody].map((x) => x.key).sort())
    expect(selection.mutants).not.toContain(M.emptied.key)
    expect(selection.mutants).not.toContain(M.arith.key)
  })

  it("an else emission is guarded by the if's condition and its else block, not the then block", () => {
    const selection = selectGuardMutants({ enumeration: plan(Object.values(M)), sources: SOURCES })
    const site = siteOf(selection, "TSL-E102").mutants
    expect(site).toContain(M.flagTrue.key)
    expect(site).toContain(M.elseBlock.key)
    expect(site).not.toContain(M.thenBlock.key)
  })

  it("an early-return guard: an `if` before the site whose branch exits controls it (its condition and its exiting block)", () => {
    const selection = selectGuardMutants({ enumeration: plan(Object.values(M)), sources: SOURCES })
    expect(siteOf(selection, "TSL-E103").mutants).toEqual(expect.arrayContaining([M.zeroEq.key, M.zeroTrue.key, M.zeroBlock.key]))
    // An `if` that does not exit, or exits only inside a nested function, guards nothing after it.
    expect(siteOf(selection, "TSL-E103").mutants).not.toContain(M.sevenEq.key)
    expect(siteOf(selection, "TSL-E103").mutants).not.toContain(M.nineEq.key)
    // The early exit of one function never guards another function's site.
    expect(siteOf(selection, "TSL-E101").mutants).not.toContain(M.zeroEq.key)
  })

  it("a predicate called in a guard is followed one level deep: its return expressions, in its file or an imported front file; not its own callees", () => {
    const selection = selectGuardMutants({ enumeration: plan(Object.values(M)), sources: SOURCES })
    const site = siteOf(selection, "TSL-E104").mutants
    expect(site).toEqual(expect.arrayContaining([M.orToAnd.key, M.emptyEq.key, M.negLt.key, M.negAnd.key, M.oddEq.key]))
    // A return inside a function nested in the predicate is not the predicate's.
    expect(site).not.toContain(M.helperEq.key)
    // isTiny is called by the predicate, not by the guard: two levels deep.
    expect(site).not.toContain(M.tinyGt.key)
    expect(selection.mutants).not.toContain(M.tinyGt.key)
  })

  it("a conditional expression guards its arms; a module-level constant's reference is the site, not a property of the same name", () => {
    const selection = selectGuardMutants({ enumeration: plan(Object.values(M)), sources: SOURCES })
    expect(siteOf(selection, "TSL-E106").mutants).toContain(M.ternary.key)
    expect(sites.filter((site: Json) => site.code === "TSL-E106")).toHaveLength(1)
  })

  it("a literal inside an `if` condition is not guarded by that `if`", () => {
    const site = sites.find((x: Json) => x.code === "TSL-E107")
    const body = TEXT[G]!.slice(TEXT[G]!.indexOf("{\n  if (out.includes"), TEXT[G]!.lastIndexOf("}") + 1)
    expect(site.regions).toEqual([{ file: G, kind: "block", location: loc(G, body) }])
  })

  it("every TSL-E site of the real front sources has at least one guard region (no site fails by construction)", () => {
    const real = guardSites(sourcesAt(REPO, "HEAD", gitSource(REPO))).sites
    expect(real.length).toBeGreaterThan(300)
    expect(real.filter((site: Json) => site.regions.length === 0).map((site: Json) => site.id)).toEqual([])
  })

  it("a site with no selected guard mutant is a census failure; an arrow's ArrowFunction mutant guards an expression-bodied emission", () => {
    const without = selectGuardMutants({ enumeration: plan(Object.values(M).filter((x) => x !== M.alwaysArrow)), sources: SOURCES })
    expect(siteOf(without, "TSL-E105").mutants).toEqual([])
    expect(without.failures).toEqual([`site ${siteOf(without, "TSL-E105").id} (in always) has no selected guard mutant: its guard is unmeasured`])
    const withArrow = selectGuardMutants({ enumeration: plan(Object.values(M)), sources: SOURCES })
    expect(siteOf(withArrow, "TSL-E105").mutants).toEqual([M.alwaysArrow.key])
    expect(withArrow.failures).toEqual([])
    // R is the union over the sites, sorted, each key once.
    const union = [...new Set(withArrow.sites.flatMap((site: Json) => site.mutants))].sort()
    expect(withArrow.mutants).toEqual(union)
  })

  it("selects: a condition mutant inside the region, a block/case/logical/arrow mutant exactly at it", () => {
    const region = { file: G, kind: "condition", location: loc(G, "x > 10 && x !== 99") }
    expect(CONDITION_MUTATORS).toEqual(["BooleanLiteral", "ConditionalExpression", "EqualityOperator", "LogicalOperator"])
    expect(selects(region, { mutator: "EqualityOperator", location: loc(G, "x !== 99") })).toBe(true)
    expect(selects(region, { mutatorName: "BooleanLiteral", location: loc(G, "x !== 99") })).toBe(true)
    expect(selects(region, { mutator: "StringLiteral", location: loc(G, "x !== 99") })).toBe(false)
    expect(selects(region, { mutator: "EqualityOperator", location: loc(G, "x === 0") })).toBe(false)
    const block = { file: G, kind: "block", location: loc(G, IF_BLOCK) }
    expect(selects(block, { mutator: "BlockStatement", location: loc(G, IF_BLOCK) })).toBe(true)
    expect(selects(block, { mutator: "BlockStatement", location: loc(G, 'return "TSL-E101"') })).toBe(false)
    expect(selects(block, { mutator: "ConditionalExpression", location: loc(G, IF_BLOCK) })).toBe(false)
    expect(selects({ ...block, kind: "case" }, { mutator: "ConditionalExpression", location: loc(G, IF_BLOCK) })).toBe(true)
    expect(selects({ ...block, kind: "logical" }, { mutator: "LogicalOperator", location: loc(G, IF_BLOCK) })).toBe(true)
    expect(selects({ ...block, kind: "logical" }, { mutator: "ConditionalExpression", location: loc(G, IF_BLOCK) })).toBe(true)
    expect(selects({ ...block, kind: "logical" }, { mutator: "EqualityOperator", location: loc(G, IF_BLOCK) })).toBe(false)
    expect(selects({ ...block, kind: "arrow" }, { mutator: "ArrowFunction", location: loc(G, IF_BLOCK) })).toBe(true)
    expect(selects({ ...block, kind: "other" }, { mutator: "BlockStatement", location: loc(G, IF_BLOCK) })).toBe(false)
  })

  it("switch cases, loops, short-circuits and try blocks guard what they hold", () => {
    const F = "packages/front/src/census/shapes.ts"
    const text = [
      "export function shapes(k: number, xs: number[], ok: boolean): string[] {",
      "  const out: string[] = []",
      "  switch (k) {",
      "    case 1:",
      '      out.push("TSL-E111")',
      "      break",
      "    default:",
      "      break",
      "  }",
      "  while (k > 0) {",
      '    out.push("TSL-E112")',
      "    k--",
      "  }",
      "  for (const x of xs) {",
      '    out.push(x > 0 ? "a" : "TSL-E113")',
      "  }",
      "  for (let i = 0; i < k; i++) {",
      '    out.push("TSL-E118")',
      "  }",
      '  const v = ok && "TSL-E114"',
      "  try {",
      '    out.push("TSL-E115")',
      "  } catch {",
      '    out.push("TSL-E116")',
      "  }",
      "  return out.concat(v || [])",
      "}",
      "",
    ].join("\n")
    const at = (snippet: string, after = "") => {
      const index = text.indexOf(snippet, text.indexOf(after))
      const starts = lineStarts(text)
      return { start: positionOf(starts, index), end: positionOf(starts, index + snippet.length) }
    }
    const regionsOf = (code: string) => guardSites(new Map([[F, text]])).sites.find((site: Json) => site.code === code)!.regions.map((r: Json) => [r.kind, r.location])
    expect(regionsOf("TSL-E111")).toContainEqual(["case", at('case 1:\n      out.push("TSL-E111")\n      break')])
    expect(regionsOf("TSL-E112")).toEqual(expect.arrayContaining([["condition", at("k > 0")], ["block", at('{\n    out.push("TSL-E112")\n    k--\n  }')]]))
    expect(regionsOf("TSL-E113")).toEqual(expect.arrayContaining([["condition", at("x > 0")], ["block", at('{\n    out.push(x > 0 ? "a" : "TSL-E113")\n  }')]]))
    expect(regionsOf("TSL-E114")).toEqual(expect.arrayContaining([["condition", at("ok", "const v")], ["logical", at('ok && "TSL-E114"')]]))
    expect(regionsOf("TSL-E118")).toEqual(expect.arrayContaining([["condition", at("i < k")], ["block", at('{\n    out.push("TSL-E118")\n  }')]]))
    expect(regionsOf("TSL-E115")).toContainEqual(["block", at('{\n    out.push("TSL-E115")\n  }')])
    expect(regionsOf("TSL-E116")).toContainEqual(["block", at('{\n    out.push("TSL-E116")\n  }')])
    // Only files under packages/front/src are read.
    expect(guardSites(new Map([["packages/translate/src/x.ts", text]])).sites).toEqual([])
  })

  it("early exits by throw, continue and break guard what follows them; an exit after the site, an outer function's guard, a callback's callee and a non-code literal do not; default clauses and do loops guard what they hold", () => {
    const F = "packages/front/src/census/exits.ts"
    const text = [
      "export function exitsThrow(x: number): string {",
      "  if (x === 1) {",
      '    throw new Error("one")',
      "  }",
      '  return "TSL-E121"',
      "}",
      "",
      "export function exitsLoop(xs: number[]): string[] {",
      "  const out: string[] = []",
      "  for (const x of xs) {",
      "    if (x === 2) {",
      "      continue",
      "    }",
      "    if (x === 3) {",
      "      break",
      "    }",
      '    out.push("TSL-E122")',
      "  }",
      "  return out",
      "}",
      "",
      "export function exitAfter(x: number): string[] {",
      "  const out: string[] = []",
      '  out.push("TSL-E123")',
      "  if (x === 4) {",
      "    return out",
      "  }",
      "  return out",
      "}",
      "",
      "export function outer(x: number): () => string {",
      "  if (x === 5) {",
      '    return () => "TSL-E124"',
      "  }",
      '  return () => "ok"',
      "}",
      "",
      "export function viaCallback(xs: number[]): string | undefined {",
      "  if (xs.some((x) => isSix(x))) {",
      '    return "TSL-E125"',
      "  }",
      "  return undefined",
      "}",
      "",
      "function isSix(n: number): boolean {",
      "  return n === 6",
      "}",
      "",
      "export function fallback(k: number): string {",
      "  switch (k) {",
      "    case 1:",
      '      return "one"',
      "    default:",
      '      return "TSL-E126"',
      "  }",
      "}",
      "",
      "export function repeat(k: number): string[] {",
      "  const out: string[] = []",
      "  do {",
      '    out.push("TSL-E127")',
      "    k--",
      "  } while (k > 0)",
      "  return out",
      "}",
      "",
      "export function notCodes(): string[] {",
      '  return ["TSL-E1234", "TSL-E12", "TSL-W123", "xTSL-E128"]',
      "}",
      "",
    ].join("\n")
    const at = (snippet: string, after = "") => {
      const index = text.indexOf(snippet, text.indexOf(after))
      if (index < 0) throw new Error(`no ${JSON.stringify(snippet)}`)
      const starts = lineStarts(text)
      return { start: positionOf(starts, index), end: positionOf(starts, index + snippet.length) }
    }
    const found = guardSites(new Map([[F, text]])).sites
    const regionsOf = (code: string) => found.find((site: Json) => site.code === code)!.regions.map((r: Json) => [r.kind, r.location])
    // A code is exactly `TSL-E` and three digits: four digits, two digits, another letter or a prefix are no site.
    expect(found.map((site: Json) => site.code)).toEqual(["TSL-E121", "TSL-E122", "TSL-E123", "TSL-E124", "TSL-E125", "TSL-E126", "TSL-E127"])
    // throw, continue and break are exits: the `if` before the site guards it (condition and exiting block).
    expect(regionsOf("TSL-E121")).toEqual(expect.arrayContaining([["condition", at("x === 1")], ["block", at('{\n    throw new Error("one")\n  }')]]))
    expect(regionsOf("TSL-E122")).toEqual(
      expect.arrayContaining([
        ["condition", at("x === 2")],
        ["block", at("{\n      continue\n    }")],
        ["condition", at("x === 3")],
        ["block", at("{\n      break\n    }")],
      ]),
    )
    // An exiting `if` AFTER the site does not control reaching it.
    const body123 = at('{\n  const out: string[] = []\n  out.push("TSL-E123")\n  if (x === 4) {\n    return out\n  }\n  return out\n}')
    expect(regionsOf("TSL-E123")).toEqual([["block", body123]])
    // A site in a nested arrow is guarded by that arrow only, not by the outer function's `if`.
    expect(regionsOf("TSL-E124")).toEqual([["arrow", at('() => "TSL-E124"')]])
    // A call inside a callback in a guard condition is two levels deep: isSix's return is not a region; the
    // condition itself (callback included) is.
    expect(regionsOf("TSL-E125")).toContainEqual(["condition", at("xs.some((x) => isSix(x))")])
    expect(regionsOf("TSL-E125")).not.toContainEqual(["condition", at("n === 6")])
    // A `default:` clause is a case region like any `case`.
    expect(regionsOf("TSL-E126")).toContainEqual(["case", at('default:\n      return "TSL-E126"')])
    // A `do … while` guards its body: its condition and its block.
    expect(regionsOf("TSL-E127")).toEqual(expect.arrayContaining([["condition", at("k > 0")], ["block", at('{\n    out.push("TSL-E127")\n    k--\n  }')]]))
  })

  it("an `if` whose else branch exits guards what follows; a site in a ternary's own condition or a short-circuit's left operand is not guarded by it; a case clause's early exit guards its later statements; export specifiers and class property names are not sites", () => {
    const F = "packages/front/src/census/edges.ts"
    const text = [
      'const NAMED = "TSL-E149"',
      "",
      "export function elseExits(x: number): string {",
      "  if (x === 1) {",
      "    x = 2",
      "  } else {",
      '    return "no"',
      "  }",
      '  return "TSL-E141"',
      "}",
      "",
      "export function inTernaryCondition(s: string): number {",
      '  return s === "TSL-E142" ? 1 : 2',
      "}",
      "",
      "export function inLeftOperand(s: string, ok: boolean): boolean {",
      '  return s !== "TSL-E143" && ok',
      "}",
      "",
      "export function caseExit(k: number, x: number): string[] {",
      "  const out: string[] = []",
      "  switch (k) {",
      "    case 1:",
      "      if (x === 3) {",
      "        break",
      "      }",
      '      out.push("TSL-E144")',
      "      break",
      "  }",
      "  return out",
      "}",
      "",
      "export function exported(): void {",
      // The parser accepts an export declaration in a function body (only the checker refuses it): the one way an
      // ExportSpecifier of a TSL-E constant can sit inside a function.
      "  export { NAMED }",
      "}",
      "",
      "export function classes(): number {",
      "  class Fields {",
      '    "TSL-E145" = 1',
      "    NAMED = 2",
      '    value = "TSL-E146"',
      "  }",
      "  return new Fields().NAMED",
      "}",
      "",
    ].join("\n")
    const at = (snippet: string, after = "") => {
      const index = text.indexOf(snippet, text.indexOf(after))
      if (index < 0) throw new Error(`no ${JSON.stringify(snippet)}`)
      const starts = lineStarts(text)
      return { start: positionOf(starts, index), end: positionOf(starts, index + snippet.length) }
    }
    const body = (header: string) => at(text.slice(text.indexOf("{", text.indexOf(header)), text.indexOf("\n}\n", text.indexOf(header)) + 2))
    const found = guardSites(new Map([[F, text]])).sites
    const regionsOf = (code: string) => found.find((site: Json) => site.code === code)!.regions.map((r: Json) => [r.kind, r.location])
    // Neither the `export { NAMED }` specifier nor a class property name (a literal or a constant's name) is a site;
    // a class field's value inside a function is.
    expect(found.map((site: Json) => `${site.function} ${site.code}`)).toEqual([
      "elseExits TSL-E141",
      "inTernaryCondition TSL-E142",
      "inLeftOperand TSL-E143",
      "caseExit TSL-E144",
      "classes TSL-E146",
    ])
    // An `if` whose ELSE branch exits is an early exit: its condition and the exiting else block, not the then block.
    expect(regionsOf("TSL-E141")).toEqual([
      ["condition", at("x === 1")],
      ["block", at('{\n    return "no"\n  }')],
      ["block", body("function elseExits")],
    ])
    // A literal in a ternary's condition, or in the left operand of `&&`, is not guarded by that ternary or `&&`.
    expect(regionsOf("TSL-E142")).toEqual([["block", body("function inTernaryCondition")]])
    expect(regionsOf("TSL-E143")).toEqual([["block", body("function inLeftOperand")]])
    // An early exit earlier in the same `case` clause guards a later statement of that clause.
    expect(regionsOf("TSL-E144")).toEqual(expect.arrayContaining([["condition", at("x === 3")], ["block", at("{\n        break\n      }")]]))
  })

  it("an early exit guards a later site across other statements; a default clause's early exit guards its later statements; a case label, a for initializer or condition and a parameter default are not guarded by their clause, loop or body; a for incrementor is guarded by the condition; a finally block guards what it holds", () => {
    const F = "packages/front/src/census/scan.ts"
    const text = [
      "export function separated(x: number, ok: boolean): string[] {",
      "  const out: string[] = []",
      "  if (!ok) {",
      "    return out",
      "  }",
      "  const y = x + 1",
      "  out.push(String(y))",
      '  out.push("TSL-E150")',
      "  return out",
      "}",
      "",
      "export function defaultExit(k: number, x: number): string[] {",
      "  const out: string[] = []",
      "  switch (k) {",
      "    case 1:",
      "      break",
      "    default:",
      "      if (x === 3) {",
      "        break",
      "      }",
      '      out.push("TSL-E151")',
      "  }",
      "  return out",
      "}",
      "",
      "export function inLabel(s: string, x: number): string[] {",
      "  const out: string[] = []",
      "  switch (s) {",
      '    case "TSL-E152":',
      "      if (x === 4) {",
      "        break",
      "      }",
      '      out.push("seen")',
      "      break",
      "  }",
      "  return out",
      "}",
      "",
      "export function forParts(k: number): string[] {",
      "  const out: string[] = []",
      '  for (let c = "TSL-E153"; c !== "TSL-E154" && out.length < k; c = "TSL-E155") {',
      "    out.push(c)",
      "  }",
      "  return out",
      "}",
      "",
      "export function withFinally(out: string[]): void {",
      "  try {",
      '    out.push("a")',
      "  } finally {",
      '    out.push("TSL-E156")',
      "  }",
      "}",
      "",
      'export function paramDefault(code = "TSL-E157"): string {',
      "  return code",
      "}",
      "",
      'export const arrowDefault = (code = "TSL-E158"): string => code',
      "",
    ].join("\n")
    const at = (snippet: string, after = "") => {
      const index = text.indexOf(snippet, text.indexOf(after))
      if (index < 0) throw new Error(`no ${JSON.stringify(snippet)}`)
      const starts = lineStarts(text)
      return { start: positionOf(starts, index), end: positionOf(starts, index + snippet.length) }
    }
    const body = (header: string) => at(text.slice(text.indexOf("{", text.indexOf(header)), text.indexOf("\n}\n", text.indexOf(header)) + 2))
    const found = guardSites(new Map([[F, text]])).sites
    const regionsOf = (code: string) => found.find((site: Json) => site.code === code)!.regions.map((r: Json) => [r.kind, r.location])
    expect(found.map((site: Json) => site.code)).toEqual(["TSL-E150", "TSL-E151", "TSL-E152", "TSL-E153", "TSL-E154", "TSL-E155", "TSL-E156", "TSL-E157", "TSL-E158"])
    // The early-exit scan passes over statements that are no `if`: an exiting `if` two statements before the site
    // still guards it (its condition and its exiting block). 263 of the real front sites rely on this.
    expect(regionsOf("TSL-E150")).toEqual([
      ["condition", at("!ok")],
      ["block", at("{\n    return out\n  }")],
      ["block", body("function separated")],
    ])
    // An early exit earlier in a `default:` clause guards a later statement of that clause.
    expect(regionsOf("TSL-E151")).toEqual([
      ["case", at('default:\n      if (x === 3) {\n        break\n      }\n      out.push("TSL-E151")')],
      ["condition", at("x === 3")],
      ["block", at("{\n        break\n      }")],
      ["block", body("function defaultExit")],
    ])
    // A site in a `case` label is evaluated before its clause runs: neither the clause nor an early exit in it guards it.
    expect(regionsOf("TSL-E152")).toEqual([["block", body("function inLabel")]])
    // A `for` initializer and condition run before any check of the condition holds: only the function body guards
    // them. The incrementor runs only after the condition held, so the condition guards it (the body block does not hold it).
    const forBody = body("function forParts")
    expect(regionsOf("TSL-E153")).toEqual([["block", forBody]])
    expect(regionsOf("TSL-E154")).toEqual([["block", forBody]])
    expect(regionsOf("TSL-E155")).toEqual([["condition", at('c !== "TSL-E154" && out.length < k')], ["block", forBody]])
    // A `finally` block is a region of what it holds.
    expect(regionsOf("TSL-E156")).toEqual([["block", at('{\n    out.push("TSL-E156")\n  }')], ["block", body("function withFinally")]])
    // A parameter default is outside the function body: emptying the body does not remove it. A function
    // declaration's default has no region; an arrow's has the arrow.
    expect(regionsOf("TSL-E157")).toEqual([])
    expect(regionsOf("TSL-E158")).toEqual([["arrow", at('(code = "TSL-E158"): string => code')]])
  })

  it("`||` and `??` guard their right operand; a site in a loop's own condition or iterated expression is not guarded by that loop", () => {
    const F = "packages/front/src/census/operands.ts"
    const text = [
      "export function either(a: string | undefined, b: string | null): string[] {",
      '  return [a || "TSL-E170", b ?? "TSL-E171"]',
      "}",
      "",
      "export function loops(k: number, xs: string[]): number {",
      '  while (xs.includes("TSL-E172")) {',
      "    k--",
      "  }",
      "  do {",
      "    k++",
      '  } while (xs.indexOf("TSL-E173") > k)',
      '  for (const x of xs.concat("TSL-E174")) {',
      "    k += x.length",
      "  }",
      '  for (const key in xs.concat("TSL-E175")) {',
      "    k += key.length",
      "  }",
      "  return k",
      "}",
      "",
    ].join("\n")
    const at = (snippet: string, after = "") => {
      const index = text.indexOf(snippet, text.indexOf(after))
      if (index < 0) throw new Error(`no ${JSON.stringify(snippet)}`)
      const starts = lineStarts(text)
      return { start: positionOf(starts, index), end: positionOf(starts, index + snippet.length) }
    }
    const body = (header: string) => at(text.slice(text.indexOf("{", text.indexOf(header)), text.indexOf("\n}\n", text.indexOf(header)) + 2))
    const found = guardSites(new Map([[F, text]])).sites
    const regionsOf = (code: string) => found.find((site: Json) => site.code === code)!.regions.map((r: Json) => [r.kind, r.location])
    expect(found.map((site: Json) => site.code)).toEqual(["TSL-E170", "TSL-E171", "TSL-E172", "TSL-E173", "TSL-E174", "TSL-E175"])
    // The right operand of `||` and `??` runs only when the left operand allows it (3 real front sites today:
    // lower/expr.ts TSL-E100 twice after `||`, TSL-E201 after `??`).
    expect(regionsOf("TSL-E170")).toEqual([["condition", at("a", "return [")], ["logical", at('a || "TSL-E170"')], ["block", body("function either")]])
    expect(regionsOf("TSL-E171")).toEqual([["condition", at("b", '"TSL-E170", ')], ["logical", at('b ?? "TSL-E171"')], ["block", body("function either")]])
    // A `while`/`do` condition and a `for…of`/`for…in` iterated expression are evaluated whatever the loop decides:
    // neither the loop's condition nor its body block guards them.
    for (const code of ["TSL-E172", "TSL-E173", "TSL-E174", "TSL-E175"]) expect(regionsOf(code)).toEqual([["block", body("function loops")]])
  })

  it("an early exit nested in a preceding statement (a loop, block, `if`, `switch`, labelled statement or `try`) guards the site when it leaves that statement past its end; a break that leaves only a nested loop or switch, and a throw its own try catches, do not", () => {
    const F = "packages/front/src/census/nested.ts"
    const text = [
      'const isBad = (x: string): boolean => x === ""',
      "",
      "export function looped(xs: string[]): string {",
      "  for (const x of xs) {",
      "    if (isBad(x)) {",
      "      return x",
      "    }",
      "  }",
      '  return "TSL-E180"',
      "}",
      "",
      "export function innerBreak(rows: number[][]): string[] {",
      "  const out: string[] = []",
      "  for (const row of rows) {",
      "    for (const x of row) {",
      "      if (x === 0) {",
      "        break",
      "      }",
      "    }",
      "    switch (row.length) {",
      "      case 1:",
      "        if (row[0] === 1) {",
      "          break",
      "        }",
      "        break",
      "      case 2:",
      "        if (row[0] === 2) {",
      "          continue",
      "        }",
      "    }",
      '    out.push("TSL-E181")',
      "  }",
      "  return out",
      "}",
      "",
      "export function labelled(rows: number[][]): string[] {",
      "  const out: string[] = []",
      "  outer: for (const row of rows) {",
      "    inner: for (const x of row) {",
      "      if (x === 0) {",
      "        continue outer",
      "      }",
      "    }",
      '    out.push("TSL-E182")',
      "  }",
      "  return out",
      "}",
      "",
      "export function nested(x: number, k: number): string {",
      "  {",
      "    if (x === 1) {",
      '      return "one"',
      "    }",
      "  }",
      "  if (k > 0) {",
      "    if (x === 2) {",
      '      throw new Error("two")',
      "    }",
      "  }",
      "  try {",
      "    if (x === 3) {",
      '      throw new Error("three")',
      "    }",
      "  } catch {",
      "    if (x === 5) {",
      '      throw new Error("five")',
      "    }",
      "  }",
      "  try {",
      "    if (x === 4) {",
      '      throw new Error("four")',
      "    }",
      "  } finally {",
      "    k--",
      "  }",
      "  ;[k].forEach((y) => {",
      "    if (y === 6) {",
      "      return",
      "    }",
      "  })",
      '  return "TSL-E183"',
      "}",
      "",
    ].join("\n")
    const at = (snippet: string, after = "") => {
      const index = text.indexOf(snippet, text.indexOf(after))
      if (index < 0) throw new Error(`no ${JSON.stringify(snippet)}`)
      const starts = lineStarts(text)
      return { start: positionOf(starts, index), end: positionOf(starts, index + snippet.length) }
    }
    const body = (header: string) => at(text.slice(text.indexOf("{", text.indexOf(header)), text.indexOf("\n}\n", text.indexOf(header)) + 2))
    /** The block of the outer loop of `fn` (its first `for (const row of rows)`), closed at two spaces. */
    const outerLoop = (fn: string) => {
      const open = text.indexOf("{", text.indexOf("for (const row of rows)", text.indexOf(fn)))
      return at(text.slice(open, text.indexOf("\n  }\n", open) + 4), fn)
    }
    const found = guardSites(new Map([[F, text]])).sites
    const regionsOf = (code: string) => found.find((site: Json) => site.code === code)!.regions.map((r: Json) => [r.kind, r.location])
    expect(found.map((site: Json) => site.code)).toEqual(["TSL-E180", "TSL-E181", "TSL-E182", "TSL-E183"])
    // A loop holding `if (isBad(x)) return x` before the site: inverting the check returns before the site, so its
    // condition (and the predicate's return, one level deep) and its exiting block guard the site.
    expect(regionsOf("TSL-E180")).toEqual([
      ["condition", at("isBad(x)", "function looped")],
      ["condition", at('x === ""')],
      ["block", at("{\n      return x\n    }")],
      ["block", body("function looped")],
    ])
    // A `break` that leaves only the inner loop, or only the `switch`, resumes before the site: no guard. A
    // `continue` inside the `switch` targets the enclosing loop, so it skips the site: a guard.
    expect(regionsOf("TSL-E181")).toEqual([
      ["condition", at("row[0] === 2")],
      ["block", at("{\n          continue\n        }")],
      ["block", outerLoop("function innerBreak")],
      ["block", body("function innerBreak")],
    ])
    // A labelled `continue outer` from the (labelled) inner loop skips the rest of the outer body: a guard.
    expect(regionsOf("TSL-E182")).toEqual([
      ["condition", at("x === 0", "function labelled")],
      ["block", at("{\n        continue outer\n      }")],
      ["block", outerLoop("function labelled")],
      ["block", body("function labelled")],
    ])
    // A bare block's return, a nested `if`'s throw (with the enclosing `if`), a throw from a `catch` and a throw a
    // `try` with only `finally` lets through are guards; a throw its own `try` catches and a return in a callback are not.
    expect(regionsOf("TSL-E183")).toEqual([
      ["condition", at("x === 1")],
      ["block", at('{\n      return "one"\n    }')],
      ["condition", at("k > 0")],
      ["block", at('{\n    if (x === 2) {\n      throw new Error("two")\n    }\n  }')],
      ["condition", at("x === 2")],
      ["block", at('{\n      throw new Error("two")\n    }')],
      ["condition", at("x === 5")],
      ["block", at('{\n      throw new Error("five")\n    }')],
      ["condition", at("x === 4")],
      ["block", at('{\n      throw new Error("four")\n    }')],
      ["block", body("function nested")],
    ])
  })

  it("an unlabelled `break` or `continue` of a preceding classic `for`, `while`, `do…while` or `for…in` loop only leaves that loop: no guard for a later site; a `return` in such a loop is one", () => {
    const F = "packages/front/src/census/loop-kinds.ts"
    const text = [
      "export function classicFor(n: number): string {",
      "  for (;;) {",
      "    if (n === 1) {",
      "      break",
      "    }",
      "  }",
      "  for (let i = 0; i < n; i++) {",
      "    if (i === 2) {",
      "      continue",
      "    }",
      "  }",
      '  return "TSL-E190"',
      "}",
      "",
      "export function whileLoop(n: number): string {",
      "  while (n > 3) {",
      "    if (n === 4) {",
      "      break",
      "    }",
      "    if (n === 5) {",
      "      continue",
      "    }",
      "  }",
      '  return "TSL-E191"',
      "}",
      "",
      "export function doLoop(n: number): string {",
      "  do {",
      "    if (n === 6) {",
      "      break",
      "    }",
      "    if (n === 7) {",
      "      continue",
      "    }",
      "  } while (n > 8)",
      '  return "TSL-E192"',
      "}",
      "",
      "export function forInLoop(xs: string[]): string {",
      "  for (const key in xs) {",
      '    if (key === "9") {',
      "      break",
      "    }",
      '    if (key === "10") {',
      "      continue",
      "    }",
      "  }",
      '  return "TSL-E193"',
      "}",
      "",
      "export function whileReturn(n: number): string {",
      "  while (n > 11) {",
      "    if (n === 12) {",
      '      return "twelve"',
      "    }",
      "  }",
      '  return "TSL-E194"',
      "}",
      "",
    ].join("\n")
    const at = (snippet: string, after = "") => {
      const index = text.indexOf(snippet, text.indexOf(after))
      if (index < 0) throw new Error(`no ${JSON.stringify(snippet)}`)
      const starts = lineStarts(text)
      return { start: positionOf(starts, index), end: positionOf(starts, index + snippet.length) }
    }
    const body = (header: string) => at(text.slice(text.indexOf("{", text.indexOf(header)), text.indexOf("\n}\n", text.indexOf(header)) + 2))
    const found = guardSites(new Map([[F, text]])).sites
    const regionsOf = (code: string) => found.find((site: Json) => site.code === code)!.regions.map((r: Json) => [r.kind, r.location])
    expect(found.map((site: Json) => site.code)).toEqual(["TSL-E190", "TSL-E191", "TSL-E192", "TSL-E193", "TSL-E194"])
    // Each loop kind is the target of its own unlabelled `break` and `continue`: they resume at or before the site
    // (lower/module-init.ts:1269/1277/1280 rely on this for a `for (;;)` with `if (!grew) break` at 1249).
    expect(regionsOf("TSL-E190")).toEqual([["block", body("function classicFor")]])
    expect(regionsOf("TSL-E191")).toEqual([["block", body("function whileLoop")]])
    expect(regionsOf("TSL-E192")).toEqual([["block", body("function doLoop")]])
    expect(regionsOf("TSL-E193")).toEqual([["block", body("function forInLoop")]])
    // The loop kind does not hide a real exit: a `return` in a `while` guards the later site.
    expect(regionsOf("TSL-E194")).toEqual([
      ["condition", at("n === 12")],
      ["block", at('{\n      return "twelve"\n    }')],
      ["block", body("function whileReturn")],
    ])
  })

  it("a short-circuit region is selected by its LogicalOperator and its ConditionalExpression mutants exactly at it (the site in a right operand outside any condition)", () => {
    const F = "packages/front/src/census/logical.ts"
    const text = 'export function lazy(ok: boolean): string | false {\n  return ok && "TSL-E131"\n}\n'
    const starts = lineStarts(text)
    const at = (snippet: string) => {
      const index = text.indexOf(snippet, text.indexOf("return"))
      return { start: positionOf(starts, index), end: positionOf(starts, index + snippet.length) }
    }
    const mutant = (snippet: string, mutatorName: string, replacement: string) => {
      const location = at(snippet)
      return { mutator: mutatorName, replacement, location, key: mutantKey(F, { location, mutatorName, replacement }), static: false, tests: 1, plan: "Run" }
    }
    const asFalse = mutant('ok && "TSL-E131"', "ConditionalExpression", "false")
    const asOr = mutant('ok && "TSL-E131"', "LogicalOperator", 'ok || "TSL-E131"')
    const okTrue = mutant("ok", "ConditionalExpression", "true")
    const emptied = mutant('"TSL-E131"', "StringLiteral", '""')
    const selection = selectGuardMutants({ enumeration: { format: "tsl-mutation-plan/1", package: "front", files: { [F]: { mutants: [asFalse, asOr, okTrue, emptied] } } }, sources: new Map([[F, text]]) })
    expect(selection.sites[0].mutants).toEqual([asFalse.key, asOr.key, okTrue.key].sort())
  })

  it("resolveImport: relative specifiers with .ts, .js or no extension, and index files; bare specifiers resolve to nothing", () => {
    const known = new Set(["packages/front/src/a/b.ts", "packages/front/src/c/index.ts"])
    expect(resolveImport("packages/front/src/a/x.ts", "./b.ts", known)).toBe("packages/front/src/a/b.ts")
    expect(resolveImport("packages/front/src/a/x.ts", "./b.js", known)).toBe("packages/front/src/a/b.ts")
    expect(resolveImport("packages/front/src/a/x.ts", "./b", known)).toBe("packages/front/src/a/b.ts")
    expect(resolveImport("packages/front/src/a/x.ts", "../c", known)).toBe("packages/front/src/c/index.ts")
    expect(resolveImport("packages/front/src/a/x.ts", "@ts-lean/tsir", known)).toBeNull()
    expect(resolveImport("packages/front/src/a/x.ts", "./missing.ts", known)).toBeNull()
  })

  it("refuses an enumeration that is not a front tsl-mutation-plan/1", () => {
    expect(() => selectGuardMutants({ enumeration: { format: "x", package: "front", files: {} }, sources: SOURCES })).toThrow(/needs a tsl-mutation-plan\/1 enumeration/)
    expect(() => selectGuardMutants({ enumeration: { ...plan([]), package: "translate" }, sources: SOURCES })).toThrow(/selects in front, not translate/)
  })
})

describe("T-P2-155: the census verdict (100 % or fail; no Stryker)", () => {
  const selection = selectGuardMutants({ enumeration: plan(Object.values(M)), sources: SOURCES })
  const T1 = "packages/front/test/census.test.ts@guarded refuses above 10"
  const T2 = "packages/front/test/census.test.ts@everything else"
  /** The census run's results: every target Killed by T2, the guarded if-block Killed only by T1. */
  const killedBy = (key: string) => (key === M.ifBlock.key ? [T1] : [T2])
  const resultsWith = (tests: Set<string>) =>
    new Map(
      selection.mutants.map((key: string) => {
        const killers = killedBy(key).filter((test) => tests.has(test))
        return [key, killers.length > 0 ? { status: "Killed", killedBy: killers } : { status: "Survived" }]
      }),
    )

  it("is complete when every selected mutant is detected", () => {
    const verdict = censusVerdict({ selection, results: resultsWith(new Set([T1, T2])) })
    expect(verdict).toMatchObject({ complete: true, targets: selection.mutants.length, detected: selection.mutants.length, equivalent: 0, survivors: [], failures: [] })
    expect(verdict.sites.find((site: Json) => site.code === "TSL-E101")).toMatchObject({ mutants: 7, detected: 7, survivors: [] })
  })

  it("a planted test deletion that leaves a guard untested makes the census fail, naming the survivor and its site", () => {
    // Delete T1: the only test that kills the emptied guard block of `guarded` (the refusal TSL-E101 is no longer asserted).
    const verdict = censusVerdict({ selection, results: resultsWith(new Set([T2])) })
    expect(verdict.complete).toBe(false)
    expect(verdict.survivors).toEqual([M.ifBlock.key])
    expect(verdict.failures).toEqual([`guard mutant ${M.ifBlock.key} is neither detected nor a registered equivalent`])
    expect(verdict.sites.find((site: Json) => site.code === "TSL-E101")).toMatchObject({ detected: 6, survivors: [M.ifBlock.key] })
    // A registered equivalent (applicable at the commit) counts; nothing else does.
    expect(censusVerdict({ selection, results: resultsWith(new Set([T2])), equivalents: new Set([M.ifBlock.key]) })).toMatchObject({ complete: true, equivalent: 1, survivors: [] })
  })

  it("a site with no guard mutant fails the census even when every selected mutant is detected", () => {
    const without = selectGuardMutants({ enumeration: plan(Object.values(M).filter((x) => x !== M.alwaysArrow)), sources: SOURCES })
    const verdict = censusVerdict({ selection: without, results: new Map(without.mutants.map((key: string) => [key, { status: "Killed", killedBy: [T2] }])) })
    expect(verdict.complete).toBe(false)
    expect(verdict.failures).toEqual(without.failures)
  })

  it("detected: Killed (not by known-flaky tests only) or a Hit-limit Timeout; a time-based Timeout, a survivor, NoCoverage or a missing result is not", () => {
    expect(isDetected({ status: "Killed", killedBy: [T1] })).toBe(true)
    expect(isDetected({ status: "Killed", killedBy: ["packages/front/test/scale-sweep.test.ts@sweep"] })).toBe(false)
    expect(isDetected({ status: "Timeout", statusReason: "Hit limit reached (5/5)" })).toBe(true)
    expect(isDetected({ status: "Timeout", statusReason: "timed out" })).toBe(false)
    expect(isDetected({ status: "Survived" })).toBe(false)
    expect(isDetected({ status: "NoCoverage" })).toBe(false)
    expect(isDetected(undefined)).toBe(false)
  })
})

describe("T-P2-155: the equivalence register the census applies", () => {
  const COMMIT = "c".repeat(40)
  const readSource = (_commit: string, file: string) => TEXT[file] ?? null
  const entry = (overrides: Json = {}) => {
    const key = { file: G, location: M.ifBlock.location, mutator: "BlockStatement", replacement: "{}" }
    return { commit: COMMIT, enclosingSourceSha256: pin(readSource, COMMIT, key), key, reason: "equivalent: the fixture says so", reviewedBy: "reviewer", ...overrides }
  }

  it("a valid register applies its entries at the commit; an invalid one (here an empty reviewedBy) applies none of them", () => {
    expect([...equivalentKeys({ entries: [entry()] }, COMMIT, readSource)]).toEqual([M.ifBlock.key])
    expect([...equivalentKeys({ entries: [entry({ reviewedBy: "" })] }, COMMIT, readSource)]).toEqual([])
    expect([...equivalentKeys({ entries: [entry()], extra: true }, COMMIT, readSource)]).toEqual([])
    expect([...equivalentKeys(null, COMMIT, readSource)]).toEqual([])
    // An entry whose enclosing source changed is void at the commit.
    expect([...equivalentKeys({ entries: [entry({ enclosingSourceSha256: "0".repeat(64) })] }, COMMIT, readSource)]).toEqual([])
  })
})

describe("T-P2-155: the selector CLI", () => {
  it("parses --plan or --sites, with --commit, --root and --json", () => {
    expect(parseArgs(["--plan", "p.json"])).toEqual({ json: false, sites: false, plan: "p.json" })
    expect(parseArgs(["--sites", "--json", "--commit", "abc"])).toEqual({ json: true, sites: true, commit: "abc" })
    expect(() => parseArgs([])).toThrow(/exactly one of --plan and --sites/)
    expect(() => parseArgs(["--plan", "p", "--sites"])).toThrow(/exactly one of --plan and --sites/)
    expect(() => parseArgs(["--plan"])).toThrow(/--plan needs a value/)
    expect(() => parseArgs(["--bogus"])).toThrow(/unknown argument "--bogus"/)
    const err: string[] = []
    expect(main(["--bogus"], { stdout: { write: () => true }, stderr: { write: (s: string) => err.push(s) } } as Json)).toBe(2)
    expect(err.join("")).toMatch(/usage: node scripts\/mutation-guard-census.mjs/)
  })

  /** A throwaway git repository holding the census fixtures under packages/front/src; returns its root and HEAD. */
  const fixtureRepo = () => {
    const root = mkdtempSync(path.join(tmpdir(), "tsl-guard-census-"))
    for (const [file, text] of Object.entries(TEXT)) {
      mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
      writeFileSync(path.join(root, file), text)
    }
    const run = (...args: string[]) => execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim()
    run("init", "-q", "-b", "main")
    run("config", "user.name", "t")
    run("config", "user.email", "t@t")
    run("add", "-A")
    run("commit", "-q", "-m", "fixture")
    return { root, commit: run("rev-parse", "HEAD") }
  }
  const capture = () => {
    const out: string[] = []
    const err: string[] = []
    return { io: { stdout: { write: (s: string) => out.push(s) }, stderr: { write: (s: string) => err.push(s) } } as Json, out, err }
  }

  it("--plan: exit 0 with every site measured, exit 1 naming a site with no selected guard mutant; --json carries the commit", () => {
    const { root, commit } = fixtureRepo()
    try {
      const full = path.join(root, "full.json")
      const partial = path.join(root, "partial.json")
      writeFileSync(full, JSON.stringify(plan(Object.values(M))))
      writeFileSync(partial, JSON.stringify(plan(Object.values(M).filter((x) => x !== M.alwaysArrow))))
      const green = capture()
      expect(main(["--plan", full, "--root", root, "--json"], green.io)).toBe(0)
      const selection = JSON.parse(green.out.join(""))
      expect(selection).toMatchObject({ format: FORMAT, package: "front", commit, failures: [] })
      expect(selection.mutants).toEqual(selectGuardMutants({ enumeration: plan(Object.values(M)), sources: SOURCES }).mutants)
      const red = capture()
      expect(main(["--plan", partial, "--root", root], red.io)).toBe(1)
      expect(red.out.join("")).toMatch(/; 1 site\(s\) with no guard mutant\n$/)
      expect(red.err.join("")).toMatch(/^mutation-guard-census: site packages\/front\/src\/census\/guarded\.ts:\d+:\d+ TSL-E105 \(in always\) has no selected guard mutant/)
      const redJson = capture()
      expect(main(["--plan", partial, "--root", root, "--json"], redJson.io)).toBe(1)
      expect(JSON.parse(redJson.out.join(""))).toMatchObject({ commit, failures: [expect.stringContaining("TSL-E105")] })
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it("a piped stdout gets the whole output: --sites --json over the real front sources (more than 64 KiB) parses", () => {
    // The child's stdout is a pipe here; a process.exit() right after the write used to cut it at the 64 KiB pipe buffer.
    const { code, stdout: text, stderr } = runCommand(process.execPath, [path.join(REPO, "scripts", "mutation-guard-census.mjs"), "--sites", "--json"], { cwd: REPO })
    expect(code, stderr).toBe(0)
    expect(text.length).toBeGreaterThan(64 * 1024 * 4)
    const parsed = JSON.parse(text)
    expect(parsed).toMatchObject({ format: FORMAT, package: "front", commit: execFileSync("git", ["rev-parse", "HEAD"], { cwd: REPO, encoding: "utf8" }).trim() })
    expect(parsed.sites.length).toBeGreaterThan(300)
  })
})

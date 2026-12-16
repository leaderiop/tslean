// T-P2-155 (D-16 decision 2b, KPI-GATES P2 row 11): the front refusal-guard census selector and verdict, on small
// fixture sources and hand-written enumerations. No Stryker runs here (PROTOCOL §14): an enumeration is the T-P2-94
// shape built from the fixture text, and a census "run" is a report whose statuses the test sets. The selector parses
// with the TypeScript 7 API, which starts the native compiler: a SPAWNING_TESTS entry (vitest.config.ts).
import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { mutantKey } from "../scripts/mutation-enumerate.mjs"
import { gitSource } from "../scripts/mutation-ledger.mjs"
import {
  CONDITION_MUTATORS,
  FORMAT,
  censusVerdict,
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
})

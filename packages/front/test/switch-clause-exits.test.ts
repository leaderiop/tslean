import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { afterAll, beforeEach, describe, expect, it } from "vitest"
import { extractProgram } from "../src/extract.ts"
import { canFallOut, DEFAULT_STRIDE, generateSweep, RANDOM_COUNT, SEED, type Stmt } from "./fixtures/switch-clause-exits/sweep-generator.ts"
import { extractCached, type Extraction } from "./support/extract-cache.ts"
import { programConfig } from "./support/program-config.ts"
import { shareChecker } from "./support/kept-checker.ts"

shareChecker()

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const DIR = "packages/front/test/fixtures/switch-clause-exits"
const REL = `${DIR}/input.ts`

type Fn = (...args: number[]) => number

/** T-CHK-34 (C09.34): `completesNormally` answers "can control reach the end of this switch clause" for the three callers
 * that refuse a fall-through with TSL-E235 (a non-empty case, a `default` above another clause). It used to know only a
 * trailing jump and an `if` whose two branches jump, so a `try` that returns in both arms, a nested `switch` whose clauses
 * all jump and a `while (true)` that returns were refused "this case falls through" although no path reaches their end.
 *
 * SOUNDNESS is the point: a wrong "cannot complete" lowers a clause that falls through in JavaScript as one that does not,
 * and the next clause's body silently does not run. So the tests are in three layers:
 *  1. named shapes (`input.ts`): what extracts and what is refused, with the diagnostic located on the clause;
 *  2. Node as the oracle: an extracted function never reaches the fall-through marker (`case 2` adds 7000), and every
 *     refusal that is not the documented conservative one does reach it;
 *  3. a generated sweep (`sweep-generator.ts`, exhaustive over short clauses, seeded-random over deep ones) judged by the
 *     same Node oracle and by an outcome-set model of the grammar written without the TSIR.
 *
 * The Node-vs-Lean rows of the extracted shapes are in `packages/translate/test/switch-default-only.test.ts` (it spawns Lean). */
describe("T-CHK-34 a switch clause whose every path leaves is not a fall-through", () => {
  let outcomes!: Extraction["outcomes"], program!: Extraction["program"]
  let names!: string[]
  let REFUSED!: string[]
  let EXTRACTED!: string[]
  beforeEach(async () => {
    ;({ outcomes, program } = await extractCached(`${DIR}/tsconfig.json`, repositoryRoot()))
    names = outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "typeOnly").map((o) => o.decl.slice(`v:${REL}#`.length)).filter((n) => n !== "guard" && n !== "items")
    REFUSED = names.filter((n) => n.startsWith("refused"))
    EXTRACTED = names.filter((n) => !n.startsWith("refused"))
  })
  const outcomeOf = (name: string) => outcomes.find((o) => o.decl === `v:${REL}#${name}`)
  const fixtureLines = (): string[] => readFileSync(`${repositoryRoot()}/${REL}`, "utf8").split("\n")

  it("the fixture holds the shapes the task names (a guard against an emptied fixture)", () => {
    expect(REFUSED).toEqual([
      "refusedTryCatchFalls", "refusedTryBodyFalls", "refusedTryFinallyFalls", "refusedTryInIfNoElse",
      "refusedNestedNoDefault", "refusedNestedBreakClause", "refusedNestedBreakInIf", "refusedNestedLastFalls", "refusedNestedEmptyDefault", "refusedNestedBreakInTry",
      "refusedWhileCond", "refusedWhileTrueBreak", "refusedWhileTrueBreakInTry", "refusedWhileTrueBreakInCatch", "refusedNestedBreakInElse", "refusedLabelledBreakOwn", "refusedBreakOwnLabelInForOf", "refusedWhileTrueBreakInFinallyIf", "refusedForOf", "refusedDoWhileFalse", "refusedMiddleDefaultTry",
    ])
    expect(EXTRACTED).toEqual([
      "tryBothReturn", "tryBothReturnMiddleDefault", "tryReturnThrow", "tryBreakBoth", "tryFinallyReturns", "tryNoCatchReturns", "tryCatchFinallyReturns", "tryInTry", "tryHandlerIfElse",
      "nestedAllReturn", "nestedAllReturnMiddleDefault", "nestedMixedJumps", "nestedDefaultMiddle", "nestedThreeDeep", "tryAroundNested",
      "whileTrueReturn", "forEverReturn", "doWhileTrueReturn", "whileTrueContinue", "whileTrueInnerSwitchBreak", "whileTrueInnerLoopBreak", "whileTrueBreakOuter", "whileTrueDeadBreak", "whileTrueFinallyOverridesBreak",
      "ifChainLeaves", "ifTryNested", "deadAfterReturn", "deadAfterLoop", "braceTry",
    ])
  })

  it("extracts a case and a middle default ending in a `try` that returns in both arms, a `finally` that returns, a nested `switch` with a default whose clauses all jump, and a loop only a jump leaves", () => {
    for (const name of EXTRACTED) expect(outcomeOf(name), name).toMatchObject({ status: "extracted" })
  })

  it("refuses (TSL-E235) a `try` whose handler or block falls out, a `try` without a catch whose block falls out, a nested `switch` without a default, with a `break` clause, with a `break` under an `if` or a `try`, whose last clause falls out or is empty, and a loop that can end", () => {
    for (const name of REFUSED) expect(outcomeOf(name), name).toMatchObject({ status: "refused", codes: ["TSL-E235"] })
  })

  it("the refusal is located on the clause that can fall, with the hint of its kind", () => {
    const lines = fixtureLines()
    const diagnostics = program.diagnostics.filter((d) => d.code === "TSL-E235" && d.span.file === REL)
    expect(diagnostics).toHaveLength(REFUSED.length)
    const fnLine = (name: string): number => lines.findIndex((l) => l.startsWith(`export const ${name} =`)) + 1
    const ordered = [...names].sort((a, b) => fnLine(a) - fnLine(b))
    for (const name of REFUSED) {
      const from = fnLine(name)
      const to = fnLine(ordered[ordered.indexOf(name) + 1] ?? "") || lines.length + 1
      const mine = diagnostics.filter((d) => d.span.line > from && d.span.line < to)
      expect(mine, name).toHaveLength(1)
      const text = lines[mine[0]!.span.line - 1]!.trimStart()
      if (name === "refusedMiddleDefaultTry") {
        expect(text).toMatch(/^default:/)
        expect(mine[0]!.message).toContain("this default falls through into the next case")
      } else {
        expect(text).toMatch(/^case 1:/)
        expect(mine[0]!.message).toContain("this case falls through")
      }
    }
  })

  /** The entry of the clause: `case 1` (or the loop's iteration 1), a middle `default` (`x = 3`), `y` is the throw/branch switch. */
  const entryArgs = (name: string, y: number): number[] =>
    name === "nestedMixedJumps" || name === "whileTrueBreakOuter" ? [2, y] : /MiddleDefault/.test(name) ? [3, y] : [1, y]
  /** Does any input run `case 2` after the clause (its marker is >= 777)? Thrown outcomes are not a fall. */
  const falls = (fn: Fn, name: string): boolean =>
    [0, 1, 2].some((y) => {
      try {
        return fn(...entryArgs(name, y)) >= 777
      } catch {
        return false
      }
    })

  it("the Node oracle: no extracted function reaches the fall-through marker, and every refusal but the conservative one does", async () => {
    const exports = (await import(pathToFileURL(`${repositoryRoot()}/${REL}`).href)) as Record<string, Fn>
    for (const name of EXTRACTED) expect(falls(exports[name]!, name), `${name} was extracted but runs the next clause`).toBe(false)
    const conservative = REFUSED.filter((name) => !falls(exports[name]!, name))
    // `do { return y } while (false)` cannot reach its end in JavaScript either; the predicate decides a `do … while` only for the literal `true`
    expect(conservative).toEqual(["refusedDoWhileFalse"])
  })

  it("a try that returns in both arms lowers to one `try` statement as the whole case body, a nested switch to one `switch`", () => {
    type Node = { k: string; cases?: { body: { k: string }[] }[] }
    /** The first `switch` of the function, wherever it is. */
    const firstSwitch = (name: string): Node => {
      const walk = (node: unknown): Node | undefined => {
        if (Array.isArray(node)) return node.map(walk).find((n) => n !== undefined)
        if (typeof node !== "object" || node === null) return undefined
        if ((node as Node).k === "switch") return node as Node
        return Object.values(node).map(walk).find((n) => n !== undefined)
      }
      return walk(program.modules.find((m) => m.path === REL)!.functions.find((f) => f.name === name)!.body)!
    }
    const clauseOf = (name: string, index: number): { k: string }[] => firstSwitch(name).cases![index]!.body
    expect(clauseOf("tryBothReturn", 0).map((s) => s.k)).toEqual(["try"])
    expect(clauseOf("nestedAllReturn", 0).map((s) => s.k)).toEqual(["switch"])
    expect(clauseOf("whileTrueReturn", 0).map((s) => s.k)).toEqual(["loop"])
    // the clause keeps its dead statements (the lowering drops nothing): `return 2` then `r = 99`
    expect(clauseOf("deadAfterReturn", 0).map((s) => s.k)).toEqual(["if", "return", "assign"])
  })

  // --- the generated sweep ------------------------------------------------------------------------------------------------

  const dirs: string[] = []
  afterAll(() => {
    for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
  })

  const SWEEP_TSCONFIG = programConfig({
    compilerOptions: { strict: true, noEmit: true, module: "nodenext", moduleResolution: "nodenext", target: "es2022", types: [], allowImportingTsExtensions: true },
    files: ["sweep.ts"],
  })

  const FLAGS = [false, true]
  const flagCombos = FLAGS.flatMap((p) => FLAGS.flatMap((q) => FLAGS.map((s) => [p, q, s] as const)))

  it("the sweep is deterministic and large enough to mean something", () => {
    const first = generateSweep()
    expect(generateSweep().source).toBe(first.source)
    expect(SEED).toBe(34034)
    expect(first.functions.length).toBeGreaterThanOrEqual(1000)
    const clauses = first.functions.filter((f) => f.template === "case").length
    // every clause in the `case` template, every DEFAULT_STRIDE-th also in the `default` template
    expect(first.functions.length).toBe(clauses + Math.ceil(clauses / DEFAULT_STRIDE))
    expect(RANDOM_COUNT).toBeGreaterThanOrEqual(300)
    // every construct is present, at both outcomes
    const kinds = (clause: readonly Stmt[]): Set<string> => {
      const found = new Set<string>()
      const walk = (list: readonly Stmt[]): void => {
        for (const stmt of list) {
          found.add(stmt.t === "loop" ? `loop:${stmt.kind}` : stmt.t === "brk" && stmt.label !== null ? "brk:label" : stmt.t === "cont" && stmt.label !== null ? "cont:label" : stmt.t)
          if (stmt.t === "if") (walk(stmt.a), stmt.b !== null && walk(stmt.b))
          if (stmt.t === "try") (walk(stmt.body), stmt.handler !== null && walk(stmt.handler), stmt.fin !== null && walk(stmt.fin))
          if (stmt.t === "switch") (stmt.cases.forEach((c) => walk(c.body)), stmt.def !== null && walk(stmt.def.body))
          if (stmt.t === "loop") walk(stmt.body)
        }
      }
      walk(clause)
      return found
    }
    const accepted = new Set<string>()
    const refused = new Set<string>()
    for (const f of first.functions) for (const kind of kinds(f.clause)) (canFallOut(f.clause) ? refused : accepted).add(kind)
    for (const kind of ["try", "switch", "if", "throw", "ret", "brk", "cont", "brk:label", "cont:label", "loop:while-true", "loop:for-ever", "loop:do-true"]) {
      expect(accepted.has(kind), `no accepted clause holds a ${kind}`).toBe(true)
      expect(refused.has(kind), `no refused clause holds a ${kind}`).toBe(true)
    }
    for (const kind of ["loop:while-p", "loop:for-of"]) expect(refused.has(kind), kind).toBe(true)
  })

  it("every generated clause is extracted or refused TSL-E235; an extracted one never runs the next clause in Node; an extracted one is exactly a clause the model says cannot complete", { timeout: 300000 }, async () => {
    const { functions, source } = generateSweep()
    const dir = mkdtempSync(join(tmpdir(), "tslean-switch-clause-exits-"))
    dirs.push(dir)
    writeFileSync(join(dir, "tsconfig.json"), SWEEP_TSCONFIG)
    writeFileSync(join(dir, "sweep.ts"), source)
    const extracted = await extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir })
    const byName = new Map(extracted.outcomes.map((o) => [o.decl.slice(o.decl.lastIndexOf("#") + 1), o] as const))
    const exports = (await import(pathToFileURL(join(dir, "sweep.ts")).href)) as Record<string, (...a: unknown[]) => number>

    const unexpected: string[] = []
    const unsound: string[] = []
    const disagree: string[] = []
    const conservative: string[] = []
    let acceptedCount = 0
    for (const f of functions) {
      const o = byName.get(f.name)
      if (o === undefined || (o.status !== "extracted" && !(o.status === "refused" && o.codes.join() === "TSL-E235"))) {
        unexpected.push(`${f.name}: ${o === undefined ? "missing" : `${o.status} ${o.codes.join()}`}`)
        continue
      }
      const accepted = o.status === "extracted"
      let ran = false
      for (const [p, q, s] of flagCombos) {
        try {
          if (exports[f.name]!(f.entry, p, q, s) >= 7000) ran = true
        } catch {
          // a thrown outcome is not a fall-through
        }
      }
      if (accepted) acceptedCount += 1
      if (accepted && ran) unsound.push(f.name)
      if (accepted === canFallOut(f.clause)) disagree.push(f.name)
      if (!accepted && !ran) conservative.push(f.name)
    }
    expect(unexpected).toEqual([])
    // SOUNDNESS: nothing extracted falls through
    expect(unsound).toEqual([])
    // EXACTNESS: the predicate and the model agree on every clause
    expect(disagree).toEqual([])
    expect(acceptedCount).toBeGreaterThanOrEqual(800)
    // A refusal Node never falls through: the model reads every condition as either, so a clause whose only way out needs
    // two conditions that cannot both hold (the same flag twice), or `for…of` over a non-empty literal, is refused. Each
    // is a clause the MODEL says can complete, never a rule the predicate lacks (it agrees with the model on all of them).
    expect(conservative.length).toBeGreaterThan(0)
    expect(conservative.length).toBeLessThanOrEqual(80)
    for (const name of conservative) expect(canFallOut(functions.find((f) => f.name === name)!.clause), name).toBe(true)
  })

  it("deeply nested loops, tries and switches are decided without exponential work (the predicate memoizes per statement)", { timeout: 120000 }, async () => {
    const DEPTH = 40
    const indent = (n: number): string => "  ".repeat(n + 3)
    const nest = (open: (i: number) => string, close: string, inner: string): string => {
      const lines: string[] = []
      for (let i = 0; i < DEPTH; i += 1) lines.push(`${indent(i)}${open(i)}`)
      lines.push(`${indent(DEPTH)}${inner}`)
      for (let i = DEPTH - 1; i >= 0; i -= 1) lines.push(`${indent(i)}${close}`)
      return lines.join("\n")
    }
    const fn = (name: string, clause: string): string =>
      `export const ${name} = (x: number, p: boolean): number => {\n  let r = 0\n  switch (x) {\n    case 1:\n${clause}\n    case 2:\n      r = 777\n      break\n    default:\n      r = 5\n  }\n  return r\n}\n`
    const source = [
      // every loop is infinite and only a `return` leaves: the clause cannot complete
      fn("loopsReturn", nest(() => "while (true) {", "}", "return r")),
      // the innermost `break` names the OUTERMOST loop: that loop can end, the clause completes
      fn("loopsBreakOutermost", nest((i) => `l${i}: while (true) {`, "}", "break l0")),
      // the innermost `break` names the INNERMOST loop only: the loops around it never end
      fn("loopsBreakInnermost", nest((i) => `l${i}: while (true) {`, "}", `break l${DEPTH - 1}\n${indent(DEPTH)}return r`)),
      fn("triesReturn", nest(() => "try {", "} catch {\n" + indent(0) + "return 1\n" + indent(0) + "}", "return r")),
      fn("switchesReturn", nest(() => "switch (r) {\n" + indent(0) + "default:", "}", "return r")),
    ].join("\n")
    const dir = mkdtempSync(join(tmpdir(), "tslean-switch-clause-exits-deep-"))
    dirs.push(dir)
    writeFileSync(join(dir, "tsconfig.json"), SWEEP_TSCONFIG)
    writeFileSync(join(dir, "sweep.ts"), source)
    const { outcomes: results } = await extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir })
    const status = (name: string) => results.find((o) => o.decl.endsWith(`#${name}`))
    expect(status("loopsReturn")).toMatchObject({ status: "extracted" })
    expect(status("loopsBreakOutermost")).toMatchObject({ status: "refused", codes: ["TSL-E235"] })
    expect(status("loopsBreakInnermost")).toMatchObject({ status: "extracted" })
    expect(status("triesReturn")).toMatchObject({ status: "extracted" })
    expect(status("switchesReturn")).toMatchObject({ status: "extracted" })
  })
})

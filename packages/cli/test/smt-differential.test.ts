// Differential soundness harness for the bounded SMT analyzer (T-PS-10,
// TSL-S8, ADR-EL-015). Every verdict the analyzer gives on this fixture set
// is checked against real execution under Node:
//
// - BOUNDED: the claim is re-checked on a deterministic input grid (inputs
//   inside the bound: array lengths ≤ N, loop trip counts ≤ N) — every grid
//   input that satisfies the requires must satisfy the goal (the ensures for
//   `spec`, a safe-integer result for `no-fail`). A single violating input
//   is a false BOUNDED: the test fails.
// - exact counterexample (no havoc value on its path): replayed with the
//   production replay (`replayCounterexample`: decode, requires, isolated
//   runner, goal); it MUST be REFUTED. A non-confirming exact counterexample
//   is an encoder bug: the test fails. Every REFUTED is re-checked with the
//   harness's own evaluator.
// - havoc counterexample: may be an over-approximation artifact; it is
//   replayed and the outcome recorded (never asserted).
// - unknown: no claim, nothing to check.
//
// The pinned verdict table below also fixes, per function, which verdict the
// encoder must reach, so a regression to `unknown` or to a missed bug is
// caught. The TSIR, specs included, comes from the real front-end: each
// function carries its `//@ requires` / `//@ ensures` lines (T-PS-12).

import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import type { TsirExpr, TsirFunction, TsirModule, TsirType } from "@ts-lean/tsir"
import { extractProgram } from "@ts-lean/front"
import { replayCounterexample, solveQueries } from "@ts-lean/smt"

const DEPTH = 3
// Generous per-query budget: verdicts must not depend on machine load
// (T-M0-21 precedent). The fixture's queries solve in milliseconds.
const SOLVER_TIMEOUT_MS = 60_000

const SOURCE = `
//@ ensures __result > 0
export function earlyReturn(a: number, b: number): number {
  if (a === 6546435456) return -1
  return 1
}
//@ ensures __result === 1 || __result === -1
export function earlyReturnBoth(a: number, b: number): number {
  if (a === 6546435456) return -1
  return 1
}
//@ ensures __result > 0
export function nested(a: number, b: number): number {
  if (a) { if (b) return 0 }
  return 1
}
//@ ensures __result > 0
export function forEarly(n: number): number {
  for (let i = 0; i < 3; i = i + 1) { if (i === 1) return n }
  return 1
}
//@ ensures __result > 0
export function forOfEarly(xs: readonly number[]): number {
  for (const x of xs) { if (x === 7) return -1 }
  return 1
}
//@ ensures __result > 0
export function whileEarly(n: number): number {
  let i = 0
  while (i < 3) { if (i === n) return -1; i = i + 1 }
  return 1
}
//@ ensures __result === 1 || __result === -1
export function whileEarlyBoth(n: number): number {
  let i = 0
  while (i < 3) { if (i === n) return -1; i = i + 1 }
  return 1
}
//@ ensures __result > 0
export function breakLoop(n: number): number {
  let i = 0
  while (true) { if (i >= n) break; i = i + 1 }
  return i === 2 ? -1 : 1
}
//@ ensures __result <= 2
export function countSevens(xs: readonly number[]): number {
  let c = 0
  for (const x of xs) { if (x !== 7) continue; c = c + 1 }
  return c
}
//@ ensures __result >= 0
export function countNonNegative(xs: readonly number[]): number {
  let c = 0
  for (const x of xs) { if (x !== 7) continue; c = c + 1 }
  return c
}
//@ ensures __result < 13
export function labeled(n: number): number {
  let r = 0
  outer: while (r < 5) {
    while (true) { r = r + 1; if (r === n) break outer; if (r > 2) break }
    r = r + 10
  }
  return r
}
//@ ensures __result <= 2
export function doWhile(n: number): number {
  let i = 0
  do { i = i + 1 } while (i < n)
  return i
}
//@ ensures __result !== 20
export function switchInLoop(k: number): number {
  while (true) {
    switch (k) {
      case 1: return 10
      case 2: break
      default: return 30
    }
    return 20
  }
}
//@ ensures __result === 10 || __result === 20 || __result === 30
export function switchValues(k: number): number {
  while (true) {
    switch (k) {
      case 1: return 10
      case 2: break
      default: return 30
    }
    return 20
  }
}
//@ ensures __result > 0
export function deadCode(a: number): number {
  return a === 3 ? -1 : 1
  a = 5
}
//@ ensures __result === 1 || __result === -1
export function deadCodeBoth(a: number): number {
  return a === 3 ? -1 : 1
  a = 5
}
//@ ensures __result > 0
export function selfNe(a: number): number {
  if (a !== a) return -1
  return 1
}
//@ ensures __result > 0
export function infMinus(a: number): number {
  if (a - a !== 0) return -1
  return 1
}
//@ ensures __result > 0
export function rounding(a: number): number {
  if (a * a + 1 === a * a) return -1
  return 1
}
//@ ensures __result > 0
export function unitInterval(a: number): number {
  if (a > 0 && a < 1) return -1
  return 1
}
//@ ensures __result > 0
export function strNe(s: string): number {
  return s !== "x" ? 1 : -1
}
//@ ensures __result === a || __result === b
export function orValue(a: number, b: number): number {
  return a || b
}
//@ ensures __result === 1 || __result === -1
export function shortCircuit(xs: readonly number[]): number {
  return xs.length > 0 && xs[0]! > 5 ? -1 : 1
}
// In JavaScript first([]) is undefined + 0 = NaN; the requires holds for []
// (undefined === undefined), so the out-of-bounds escape must block BOUNDED.
//@ requires xs[0]! === xs[0]!
//@ ensures __result === __result
export function first(xs: readonly number[]): number {
  return xs[0]! + 0
}
// Two ensures: a violation of either one is a counterexample.
//@ ensures __result > 0
//@ ensures __result < 10
export function identity(x: number): number {
  return x
}
// A fraction input makes x > 0 depend on an erased magnitude (havoc); the
// havoc of the requires and of the ensures is the same function of the same
// value, so this stays BOUNDED.
//@ requires x > 0
//@ ensures __result > 0
export function identityPositive(x: number): number {
  return x
}
//@ ensures __result < b || __result !== __result
export function modulo(a: number, b: number): number {
  return a % b
}
`

/** JavaScript evaluation of a spec expression (the real semantics the
 * analyzer's model must agree with). */
function evalJs(expr: TsirExpr, env: ReadonlyMap<string, unknown>): unknown {
  switch (expr.k) {
    case "lit":
      return expr.value
    case "var": {
      const ref = String(expr.ref)
      if (!env.has(ref)) throw new Error(`spec reads unknown binding ${ref}`)
      return env.get(ref)
    }
    case "num": {
      const [a, b] = expr.args.map((arg) => evalJs(arg, env) as number)
      switch (expr.op) {
        case "add": return a! + b!
        case "sub": return a! - b!
        case "mul": return a! * b!
        case "div": return a! / b!
        case "mod": return a! % b!
        case "neg": return -a!
        case "lt": return a! < b!
        case "le": return a! <= b!
        case "gt": return a! > b!
        case "ge": return a! >= b!
        case "eq": return a === b
        case "ne": return a !== b
        default: throw new Error(`spec op ${expr.op}`)
      }
    }
    case "assumeCast":
      return evalJs(expr.arg, env)
    case "index":
      return (evalJs(expr.arr, env) as readonly unknown[])[evalJs(expr.index, env) as number]
    case "logic":
      if (expr.op === "and") return evalJs(expr.l, env) && evalJs(expr.r, env)
      if (expr.op === "or") return evalJs(expr.l, env) || evalJs(expr.r, env)
      throw new Error("nullish in spec")
    case "not":
      return !evalJs(expr.arg, env)
    case "eq": {
      const eq = evalJs(expr.l, env) === evalJs(expr.r, env)
      return expr.negate ? !eq : eq
    }
    default:
      throw new Error(`spec form ${expr.k}`)
  }
}

// --- input grids and pinned verdicts ------------------------------------------

type Pinned = "exact" | "havoc" | "cex" | "bounded" | "unknown"
interface Case {
  /** Per-parameter grid override (keeps loop trip counts within DEPTH). */
  readonly grid?: Readonly<Record<string, readonly unknown[]>>
  readonly pinned: Readonly<Record<string, Pinned>>
}

const NUM_GRID: readonly number[] = [0, 1, -1, 2, 3, 5, 7, 0.5, -0.5, 1.5, NaN, Infinity, -Infinity, 6546435456, 2 ** 27, 2 ** 53, -(2 ** 31)]
const STR_GRID: readonly string[] = ["", "x", "a", "xy"]
const ARR_GRID: readonly (readonly number[])[] = [[], [0], [7], [0, 7], [7, 7], [7, 7, 7], [1, 2, 3], [NaN], [6], [0.5, 7]]
// Loop-bound parameters: every value keeps the trip count ≤ DEPTH (NaN would
// make \`i >= n\` never hold: an unbounded execution the BOUNDED claim excludes).
const SMALL: readonly number[] = [0, 1, 2, 3, -1, 0.5, 2.5, -Infinity]

// The acceptance shapes of T-PS-10, the audited control-flow and expression
// forms (break/continue, labels, do…while, switch, short-circuit, conditional,
// dead code, NaN/infinity/fraction semantics, escapes), and the controls that
// must stay BOUNDED (the fix must not over-approximate).
const CASES: Readonly<Record<string, Case>> = {
  earlyReturn: { pinned: { spec: "exact", "no-fail": "bounded" } },
  earlyReturnBoth: { pinned: { spec: "bounded" } },
  nested: { pinned: { spec: "exact", "no-fail": "bounded" } },
  forEarly: { pinned: { spec: "exact" } },
  forOfEarly: { pinned: { spec: "exact", "no-fail": "bounded" } },
  whileEarly: { pinned: { spec: "exact", "no-fail": "bounded" } },
  whileEarlyBoth: { pinned: { spec: "bounded" } },
  breakLoop: { grid: { n: SMALL }, pinned: { spec: "exact", "no-fail": "bounded" } },
  countSevens: { pinned: { spec: "exact", "no-fail": "bounded" } },
  countNonNegative: { pinned: { spec: "bounded" } },
  labeled: { grid: { n: SMALL }, pinned: { spec: "exact", "no-fail": "bounded" } },
  doWhile: { grid: { n: SMALL }, pinned: { spec: "exact", "no-fail": "bounded" } },
  switchInLoop: { pinned: { spec: "exact", "no-fail": "bounded" } },
  switchValues: { pinned: { spec: "bounded" } },
  deadCode: { pinned: { spec: "exact", "no-fail": "bounded" } },
  deadCodeBoth: { pinned: { spec: "bounded" } },
  selfNe: { pinned: { spec: "exact", "no-fail": "bounded" } },
  infMinus: { pinned: { spec: "exact", "no-fail": "bounded" } },
  rounding: { pinned: { spec: "cex", "no-fail": "bounded" } },
  unitInterval: { pinned: { spec: "havoc", "no-fail": "bounded" } },
  strNe: { pinned: { spec: "exact", "no-fail": "bounded" } },
  orValue: { pinned: { spec: "exact", "no-fail": "cex" } },
  shortCircuit: { pinned: { spec: "bounded", "no-fail": "bounded" } },
  first: { pinned: { spec: "unknown", "no-fail": "cex" } },
  identity: { pinned: { spec: "exact", "no-fail": "cex" } },
  identityPositive: { pinned: { spec: "bounded" } },
  modulo: { pinned: { spec: "exact", "no-fail": "cex" } },
}

// --- grid ----------------------------------------------------------------------

function gridFor(fn: TsirFunction, override: Case["grid"]): readonly (readonly unknown[])[] {
  const axes = fn.params.map((p) => {
    const custom = override?.[p.name]
    if (custom !== undefined) return custom
    if (p.type.k === "num") return NUM_GRID
    if (p.type.k === "str") return STR_GRID
    if (p.type.k === "array") return ARR_GRID
    throw new Error(`no grid for ${p.type.k}`)
  })
  let rows: unknown[][] = [[]]
  for (const axis of axes) rows = rows.flatMap((row) => axis.map((value) => [...row, value]))
  return rows
}

// --- harness ---------------------------------------------------------------

interface Row {
  readonly name: string
  readonly query: string
  readonly verdict: string
  readonly note?: string
}

let dir = ""
let mod: TsirModule
let diagnostics: readonly string[] = []
let exportsOf: Record<string, (...args: unknown[]) => unknown>
const rows: Row[] = []

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), "tslean-smt-diff-"))
  writeFileSync(
    join(dir, "tsconfig.json"),
    JSON.stringify({
      compilerOptions: { target: "esnext", strict: true, module: "esnext", moduleResolution: "bundler", noEmit: true, allowUnreachableCode: true },
      include: ["./**/*.ts"],
    }),
  )
  writeFileSync(join(dir, "index.ts"), SOURCE)
  const { program } = await extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir })
  mod = program.modules.find((m) => m.path === "index.ts")!
  diagnostics = program.diagnostics.map((d) => d.code)
  exportsOf = (await import(pathToFileURL(join(dir, "index.ts")).href)) as typeof exportsOf
}, 120_000)

afterAll(() => {
  if (dir !== "") rmSync(dir, { recursive: true, force: true })
})

function specEnv(fn: TsirFunction, args: readonly unknown[], result?: unknown): Map<string, unknown> {
  const env = new Map<string, unknown>([["__result", result], ["l:__result", result]])
  fn.params.forEach((p, i) => env.set(p.id, args[i]))
  return env
}

function goalHolds(query: string, fn: TsirFunction, args: readonly unknown[], result: unknown): boolean {
  if (query === "no-fail") return typeof result === "number" && Number.isSafeInteger(result)
  return (fn.specs?.ensures ?? []).every((e) => Boolean(evalJs(e, specEnv(fn, args, result))))
}

function requiresHold(fn: TsirFunction, args: readonly unknown[]): boolean {
  return (fn.specs?.requires ?? []).every((e) => Boolean(evalJs(e, specEnv(fn, args))))
}

async function check(label: string, fnName: string, c: Case): Promise<void> {
  const target = mod.functions.find((f) => f.name === fnName)
  expect(target, `${fnName} must be extracted`).toBeDefined()
  if (target === undefined) return
  // The spec comes from the function's //@ annotations (T-PS-12).
  expect(target.specs, `${fnName} must carry its //@ spec`).not.toBeNull()
  const run = exportsOf[fnName]!
  const solved = await solveQueries(mod, fnName, DEPTH, { timeoutMs: SOLVER_TIMEOUT_MS })
  for (const result of solved) {
    if (result.kind === "bounded") {
      for (const args of gridFor(target, c.grid)) {
        if (!requiresHold(target, args)) continue
        const out = run(...args)
        expect(goalHolds(result.name, target, args, out), `${label}/${result.name}: BOUNDED contradicted by ${fnName}(${args.map(String).join(", ")}) = ${String(out)}`).toBe(true)
      }
      rows.push({ name: label, query: result.name, verdict: "bounded" })
    } else if (result.kind === "counterexample") {
      // The production replay (T-PS-11): decode the model (defaults for
      // unbound parameters, fraction representatives), check the requires,
      // run the real module in the isolated runner, check the goal.
      const evidence = await replayCounterexample(join(dir, "index.ts"), mod, fnName, {
        model: result.model,
        depth: result.depth,
        query: result.name === "no-fail" ? "no-fail" : "spec",
        exact: result.exact,
      })
      const args = evidence.args
      const out = evidence.replay.detail
      const confirmed = evidence.verdict === "REFUTED"
      if (confirmed && evidence.replay.status === "ok") {
        // Independent re-check of the confirmation with the harness evaluator.
        expect(requiresHold(target, args) && !goalHolds(result.name, target, args, out), `${label}/${result.name}: replay confirmed what the harness evaluator does not`).toBe(true)
      }
      if (result.exact) {
        expect(confirmed, `${label}/${result.name}: exact counterexample ${fnName}(${args.map(String).join(", ")}) = ${String(out)} not confirmed by execution (${evidence.reason ?? ""})\n${result.model}`).toBe(true)
      }
      rows.push({ name: label, query: result.name, verdict: result.exact ? "exact" : "havoc", note: `${fnName}(${args.map(String).join(", ")}) = ${String(out)}${confirmed ? " confirmed" : " not confirmed"}` })
    } else {
      rows.push({ name: label, query: result.name, verdict: "unknown", note: result.reason })
    }
    const pinned = c.pinned[result.name]
    if (pinned !== undefined) {
      const got = result.kind === "counterexample" ? (result.exact ? "exact" : "havoc") : result.kind
      const ok = pinned === "cex" ? got === "exact" || got === "havoc" : got === pinned
      expect(ok, `${label}/${result.name}: pinned ${pinned}, got ${got}${result.kind === "unknown" ? ` (${result.reason})` : ""}`).toBe(true)
    }
  }
}

describe("SMT verdicts agree with execution (differential harness)", () => {
  for (const [name, c] of Object.entries(CASES)) {
    it(name, async () => {
      await check(name, name, c)
    }, 180_000)
  }
  it("covers every fixture function, with no spec annotation left unattached", () => {
    expect(mod.functions.map((f) => f.name).sort()).toEqual(Object.keys(CASES).sort())
    expect(diagnostics.filter((d) => /^TSL-E26[0-3]$/.test(d))).toEqual([])
  })
})

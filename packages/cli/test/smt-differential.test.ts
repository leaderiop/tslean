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
import { RESULT_LOCAL } from "@ts-lean/tsir"
import { replayCounterexample, solveQueries } from "@ts-lean/smt"
import { openReplayTarget } from "../src/replay-target.ts"
import { recordings } from "../../translate/test/support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

const DEPTH = 3
// Generous per-query budget: verdicts must not depend on machine load
// (T-M0-21 precedent). The fixture's queries solve in milliseconds.
// It bounds every solver call, `solveQueries` and the block-and-re-solve rounds of
// `replayCounterexample` alike (T-TRK-26); smt's test/support/solver-bound.ts is not
// importable from cli, so the constant stays here (at least that file's 30_000).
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
// --- reviewer shapes (omp-reviewer, T-PS-10/12/11 review) -------------------
// Nested loops: an inner unlabeled break and a labeled break of the outer loop.
//@ ensures __result !== 4
export function nestedLabeled(n: number): number {
  let acc = 0
  outer: for (let i = 0; i < 3; i = i + 1) {
    for (let j = 0; j < 3; j = j + 1) {
      if (j === n) break
      if (i + j === 3) break outer
      acc = acc + 1
    }
  }
  return acc
}
// continue in a for loop jumps to the update.
//@ ensures __result !== 2
export function continueFor(n: number): number {
  let c = 0
  for (let i = 0; i < 3; i = i + 1) { if (i === n) continue; c = c + 1 }
  return c
}
// continue in a do…while jumps to the condition; break leaves it.
//@ ensures __result > 0
export function doWhileContinue(n: number): number {
  let i = 0
  let c = 0
  do { i = i + 1; if (i === 1) continue; c = c + 1 } while (i < n)
  return c === 1 ? -1 : 1
}
//@ ensures __result > 0
export function doWhileBreak(n: number): number {
  let i = 0
  do { if (i === n) break; i = i + 1 } while (i < 3)
  return i === 2 ? -1 : 1
}
// A loop bound from a parameter, at the unroll limit: n = 3 needs exactly
// DEPTH iterations and must be found; n = 4 needs one more, which BOUNDED(3)
// does not cover (bounded model checking, ADR-EL-015).
//@ ensures __result < 3
export function countToEdge(n: number): number {
  let i = 0
  while (i < n) i = i + 1
  return i
}
//@ ensures __result < 4
export function countToBeyond(n: number): number {
  let i = 0
  while (i < n) i = i + 1
  return i
}
//@ ensures __result < 6
export function nestedParamLoops(n: number): number {
  let c = 0
  for (let i = 0; i < 3; i = i + 1) {
    let j = 0
    while (j < n) { j = j + 1; c = c + 1 }
  }
  return c
}
// Remainder with negative operands, zero and infinities.
//@ ensures __result >= 0 || __result !== __result
export function modNeg(a: number, b: number): number {
  return a % b
}
// −0: equal to 0 under ===, but 1 / -0 is -Infinity.
//@ ensures __result > 0
export function negZeroDiv(a: number, b: number): number {
  if (a === 0 && b === 0 && 1 / a !== 1 / b) return -1
  return 1
}
//@ ensures __result > 0
export function negZeroLit(a: number): number {
  const z = -0
  return 1 / z === 1 / 0 ? 1 : -1
}
// The sign of a zero that a sum, a product and a remainder give.
//@ ensures __result > 0
export function negZeroSum(a: number, b: number): number {
  if (a === 0 && b === 0 && 1 / a < 0 && 1 / b > 0 && 1 / (a + b) < 0) return -1
  return 1
}
//@ ensures __result > 0
export function negZeroTimes(a: number): number {
  return a === 0 && 1 / a > 0 && 1 / (a * -1) < 0 ? -1 : 1
}
//@ ensures __result > 0
export function negZeroRest(a: number): number {
  return a === -4 && 1 / (a % 2) < 0 ? -1 : 1
}
//@ ensures __result > 0
export function negZeroCmp(a: number): number {
  const z = -0
  if (a === z && !(a < 0) && !(a > 0) && a === 0) return -1
  return 1
}
// !(a < b) is not a >= b under NaN.
//@ ensures __result > 0
export function notLt(a: number, b: number): number {
  if (!(a < b) && !(a >= b)) return -1
  return 1
}
//@ requires a === a && b === b
//@ ensures __result > 0
export function notLtControl(a: number, b: number): number {
  if (!(a < b) && !(a >= b)) return -1
  return 1
}
// String concatenation and length (UTF-16 units) in conditions.
//@ ensures __result > 0
export function strLen(s: string): number {
  const t = s + "ab"
  if (t.length === 3 && t !== "xab") return -1
  return 1
}
// Unsafe integers: a + 1 === a + 2 for a = Infinity (and 2^55).
//@ ensures __result > 0
export function unsafeAdd(a: number): number {
  if (a > 9007199254740991 && a + 1 === a + 2) return -1
  return 1
}
// A shadowing let is block-scoped (TSIR ids are source names).
//@ ensures __result === 1
export function shadow(a: number): number {
  let x = 5
  if (a > 0) { let x = 1; x = x + 0 }
  if (a > 0) return x
  return 1
}
//@ ensures __result > 0
export function forOfShadow(xs: readonly number[]): number {
  const x = 5
  for (const x of xs) { if (x === 1) break }
  return x === 5 ? 1 : -1
}
//@ ensures __result > 0
export function loopBodyShadow(n: number): number {
  let x = 5
  let i = 0
  while (i < 2) { let x = 1; x = x + 1; i = i + 1 }
  return x === 5 ? 1 : -1
}
// A fraction literal against an input: the model cannot say which fraction.
//@ ensures __result > 0
export function fracLit(x: number): number {
  return x === 1.5 ? -1 : 1
}
// Out-of-bounds read at i === xs.length: an escape, never BOUNDED.
//@ ensures __result === __result
export function sumIdx(xs: readonly number[]): number {
  let s = 0
  for (let i = 0; i <= xs.length; i = i + 1) s = s + xs[i]!
  return s
}
// Unsupported forms end unknown: try/finally, Math.sin, Math.floor (Date.now() reads the clock and is refused at
// extraction since T-P6-32, TSL-E214: it has no verdict to pin).
//@ ensures __result > 0
export function tryFinally(a: number): number {
  try { if (a === 3) return -1 } finally { a = a + 1 }
  return 1
}
//@ ensures __result > 0
export function sineUse(a: number): number {
  return Math.sin(a) < 2 ? 1 : -1
}
//@ ensures __result <= x
export function floorX(x: number): number {
  return Math.floor(x)
}
// --- T-PS-15 precision shapes ------------------------------------------------
// Order duality: a <= b && b <= a is a === b for non-NaN operands.
//@ ensures __result > 0
export function eqLe(a: number, b: number): number {
  if (a <= b && b <= a && a !== b) return -1
  return 1
}
//@ ensures __result > 0
export function eqLeBug(a: number, b: number): number {
  if (a <= b && b <= a) return -1
  return 1
}
//@ requires x === x
//@ ensures __result > 0
export function leSelf(x: number): number {
  if (!(x <= x)) return -1
  return 1
}
// Record inputs decode for replay.
interface P { readonly x: number }
interface Q { readonly y: number }
//@ ensures __result > 0
export function recField(p: P, q: Q): number {
  if (p.x === q.y) return -1
  return 1
}
//@ ensures __result > 0
export function recFieldOk(p: P, q: Q): number {
  if (p.x === q.y && p.x !== q.y) return -1
  return 1
}
interface R { readonly a: number; readonly s: string; readonly f: boolean; readonly xs: readonly number[] }
//@ ensures __result > 0
export function recMixed(r: R): number {
  if (r.f && r.s === "hi" && r.xs.length === 2 && r.a > 3) return -1
  return 1
}
// Math.floor/ceil/trunc/round of one number.
//@ requires x === x
//@ ensures __result <= x
export function floorOk(x: number): number {
  return Math.floor(x)
}
//@ requires x === x
//@ ensures __result >= x
export function ceilOk(x: number): number {
  return Math.ceil(x)
}
//@ requires x === x
//@ ensures (x >= 0 && __result <= x) || (x < 0 && __result >= x)
export function truncOk(x: number): number {
  return Math.trunc(x)
}
//@ requires x === x
//@ ensures __result >= x
export function floorBug(x: number): number {
  return Math.floor(x)
}
//@ ensures __result === x
export function truncBug(x: number): number {
  return Math.trunc(x)
}
//@ ensures __result !== 3
export function roundBug(x: number): number {
  return Math.round(x)
}
// Adversarial controls: a fraction's floor can be 0; Math.ceil(-0.5) is −0
// (1 / −0 is −Infinity); a < b < c < a is unreachable for non-NaN numbers
// (T-PS-17: the order of the failing rows is the real order, transitive);
// x + 1 is a havoc (the true property stays an unconfirmed havoc answer).
//@ requires x > 0 && x < 1
//@ ensures __result !== 0
export function floorZero(x: number): number {
  return Math.floor(x)
}
//@ requires x < 0 && x > -1
//@ ensures __result > 0
export function ceilNegZero(x: number): number {
  return 1 / Math.ceil(x)
}
//@ requires a === a && b === b
//@ ensures __result > 0
export function ltBoth(a: number, b: number): number {
  if (a < b && b < a) return -1
  return 1
}
//@ requires a === a && b === b && c === c
//@ ensures __result > 0
export function ltCycle(a: number, b: number, c: number): number {
  if (a < b && b < c && c < a) return -1
  return 1
}
//@ requires x - x === 0
//@ ensures __result <= x + 1
export function roundNear(x: number): number {
  return Math.round(x)
}
// Block and re-solve: {a fraction, b = 6} decodes to inputs Node does not
// confirm, {a fraction, b = 5} to (0.5, 5), which it does.
//@ ensures __result > 0
export function band(a: number, b: number): number {
  if ((a > 1 && a < 2 && b === 6) || (a > 0 && a < 1 && b === 5)) return -1
  return 1
}
// --- reviewer shapes (omp-reviewer-2, T-PS-15) -------------------------------
// x <= x is false for NaN only: without a requires the bug is real.
//@ ensures __result > 0
export function rvLeSelfNaN(x: number): number {
  if (!(x <= x)) return -1
  return 1
}
// x < x never holds, fraction or NaN.
//@ ensures __result > 0
export function rvLtSelf(x: number): number {
  if (x < x) return -1
  return 1
}
// The same fraction compared with itself is exact (identity).
//@ requires x > 0 && x < 1
//@ ensures __result > 0
export function rvFracSelf(x: number): number {
  if (!(x <= x) || x < x || x !== x) return -1
  return 1
}
// a < b && b < a without a requires: NaN makes both false; still true.
//@ ensures __result > 0
export function rvLtAsym(a: number, b: number): number {
  if (a < b && b < a) return -1
  return 1
}
// Totality holds for non-NaN operands only: NaN is a real bug.
//@ ensures __result > 0
export function rvTotalNaN(a: number, b: number): number {
  if (!(a <= b || b <= a)) return -1
  return 1
}
// Transitivity-dependent true claim: BOUNDED since T-PS-17 (the grid, NaN
// included, re-checks it; before, an unconfirmed havoc model).
//@ ensures __result > 0
export function rvTrans(a: number, b: number, c: number): number {
  if (a < b && b < c && c <= a) return -1
  return 1
}
// Transitivity-dependent false claim with integers: an exact bug.
//@ ensures __result > 0
export function rvTransBug(a: number, b: number, c: number): number {
  if (a < b && b < c && a < c) return -1
  return 1
}
// Math.round(0.5) is 1: a real bug the fraction representatives reach.
//@ requires x > 0 && x < 1
//@ ensures __result !== 1
export function rvRoundHalf(x: number): number {
  return Math.round(x)
}
// Math.round(-0.25) is −0, so 1 / it is −Infinity: a TRUE property the
// −0 fold must not refute.
//@ requires x > -0.5 && x < 0
//@ ensures __result < 0
export function rvRoundNegZero(x: number): number {
  return 1 / Math.round(x)
}
// Math.trunc(-0.5) is −0: 1 / it is −Infinity (true property).
//@ requires x > -1 && x < 0
//@ ensures __result < 0
export function rvTruncNegZero(x: number): number {
  return 1 / Math.trunc(x)
}
// Math.floor(-0) is −0: 1 / it is −Infinity, a real bug that replay cannot
// reach (inputs decode +0), so never BOUNDED (the grid holds −0).
//@ ensures __result > 0
export function rvFloorNegZero(x: number): number {
  return 1 / Math.floor(x)
}
// floor(x) < x < ceil(x) for a fraction: floor and ceil never meet.
//@ requires x > 0 && x < 1
//@ ensures __result > 0
export function rvFloorCeil(x: number): number {
  if (Math.floor(x) === Math.ceil(x)) return -1
  return 1
}
// floor(x) >= x never holds for a fraction in (0, 1).
//@ requires x > 0 && x < 1
//@ ensures __result > 0
export function rvFloorBelow(x: number): number {
  if (Math.floor(x) >= x) return -1
  return 1
}
// Math.floor(x) === x for an integer: a real bug.
//@ ensures __result > 0
export function rvFloorFix(x: number): number {
  if (Math.floor(x) === x) return -1
  return 1
}
// Only 0.5 + 0.5 === 1 in (0, 1), and it is excluded: re-solving exhausts
// its rounds without a confirmed model (true property).
//@ requires x > 0 && x < 1 && x !== 0.5
//@ ensures __result > 0
export function rvExhaust(x: number): number {
  if (x + x === 1) return -1
  return 1
}
// Records: nested records and arrays in replay.
interface RvN { readonly p: P; readonly xs: readonly number[] }
//@ ensures __result > 0
export function rvNested(n: RvN): number {
  if (n.p.x === 2 && n.xs.length === 1 && n.xs[0]! === 7) return -1
  return 1
}
//@ ensures __result > 0
export function rvRecArr(ps: readonly P[]): number {
  if (ps.length === 2 && ps[1]!.x === 5) return -1
  return 1
}
// A record with an optional field: never a wrong verdict.
interface RvO { readonly a?: number; readonly b: number }
//@ ensures __result > 0
export function rvOpt(o: RvO): number {
  if (o.b === 3) return -1
  return 1
}
// --- T-PS-17 precision shapes ------------------------------------------------
// (1) Fraction magnitudes. The only counterexamples are fractions inside
// (0.25, 0.5), outside both representative sets: replay decodes the model's
// own magnitude (Node: Math.round(0.375) === 0).
//@ requires x > 0.25 && x < 0.5
//@ ensures __result !== 0
export function roundQuarter(x: number): number {
  return Math.round(x)
}
// rvRoundNegZero's range with a false claim: 1 / Math.round(-0.25) is
// −Infinity (Node), reached only by a fraction in (−0.5, 0).
//@ requires x > -0.5 && x < 0
//@ ensures __result > 0
export function negZeroBand(x: number): number {
  return 1 / Math.round(x)
}
// A fraction literal the model now knows exactly (0.1 is not 1/10).
//@ ensures __result > 0
export function fracTenth(x: number): number {
  return x === 0.1 ? -1 : 1
}
// Fractions inside an array and a record decode with their magnitudes.
//@ ensures __result > 0
export function fracArr(xs: readonly number[], p: P): number {
  if (xs.length === 1 && xs[0]! > 0.25 && xs[0]! < 0.5 && p.x > 2.25 && p.x < 2.5) return -1
  return 1
}
// (2) Transitivity. NaN is unordered: !(a < b) && !(b < c) does not give
// !(a < c). With a in (0, 1) and c in (1, 2) the only counterexample has
// b = NaN (Node: transNaN(0.5, NaN, 1.5) === -1): an order axiom over NaN
// would make this a false BOUNDED.
//@ requires a > 0 && a < 1 && c > 1 && c < 2
//@ ensures __result > 0
export function transNaN(a: number, b: number, c: number): number {
  if (!(a < b) && !(b < c) && a < c) return -1
  return 1
}
// The same chain through <=: false for NaN, so the true claim is BOUNDED.
//@ ensures __result > 0
export function leChainNaN(a: number, b: number, c: number): number {
  if (a <= b && b <= c && !(a <= c)) return -1
  return 1
}
// A chain mixing exact integer rows and fraction rows.
//@ requires b === 2
//@ ensures __result > 0
export function mixedCycle(a: number, b: number, c: number): number {
  if (a < b && b <= c && c < a) return -1
  return 1
}
// (3) A fraction literal against an integer: -0.5 < x < 0.5 holds for x = 0
// and for fractions only (an unsafe integer is below -0.5), and every such
// x rounds to ±0 (Node: Math.round(0.49999999999999994) === 0).
//@ requires x > -0.5 && x < 0.5
//@ ensures __result === 0
export function roundSmall(x: number): number {
  return Math.round(x)
}
//@ requires x > -0.5 && x < 0.5
//@ ensures __result > -1 && __result < 1
export function fracLitInt(x: number): number {
  return x
}
// Negative literals are exact: -0.1 is below the next double up. Computing
// -0.1's part in binary64 (-0.1 + 1 rounds) would order them backwards and
// answer BOUNDED on this false claim (Node: 1). The literal type reaches the
// encoder as the literal -0.1 (source \`-0.1\` is a negation of 0.1).
//@ ensures __result < 0
export function negLit(x: -0.1): number {
  return x < -0.09999999999999999 ? 1 : -1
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
  /** Queries whose counterexample must end REFUTED by the production
   * replay (havoc ones included: pins a precision gain, T-PS-15). */
  readonly refuted?: readonly string[]
}

// −0 and 2^55 (reviewer): −0 separates 1 / a from 1 / b for a === b === 0,
// 2^55 absorbs + 1 and + 2 alike.
const NUM_GRID: readonly number[] = [0, -0, 1, -1, 2, 3, 5, 7, 0.5, -0.5, 1.5, NaN, Infinity, -Infinity, 6546435456, 2 ** 27, 2 ** 53, 2 ** 55, -(2 ** 31)]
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
  unitInterval: { pinned: { spec: "havoc", "no-fail": "bounded" }, refuted: ["spec"] },
  strNe: { pinned: { spec: "exact", "no-fail": "bounded" } },
  orValue: { pinned: { spec: "exact", "no-fail": "cex" } },
  shortCircuit: { pinned: { spec: "bounded", "no-fail": "bounded" } },
  first: { pinned: { spec: "unknown", "no-fail": "cex" } },
  identity: { pinned: { spec: "exact", "no-fail": "cex" } },
  identityPositive: { pinned: { spec: "bounded" } },
  modulo: { pinned: { spec: "exact", "no-fail": "cex" } },
  // Reviewer shapes (T-PS-10/12/11 review). Loop-bound parameters use SMALL.
  nestedLabeled: { grid: { n: SMALL }, pinned: { spec: "bounded", "no-fail": "bounded" } },
  continueFor: { grid: { n: SMALL }, pinned: { spec: "exact", "no-fail": "bounded" } },
  doWhileContinue: { grid: { n: SMALL }, pinned: { spec: "exact", "no-fail": "bounded" } },
  doWhileBreak: { grid: { n: SMALL }, pinned: { spec: "exact", "no-fail": "bounded" } },
  countToEdge: { grid: { n: SMALL }, pinned: { spec: "exact", "no-fail": "bounded" } },
  countToBeyond: { grid: { n: SMALL }, pinned: { spec: "bounded", "no-fail": "bounded" } },
  nestedParamLoops: { grid: { n: SMALL }, pinned: { spec: "exact", "no-fail": "bounded" } },
  modNeg: { pinned: { spec: "exact", "no-fail": "cex" } },
  negZeroDiv: { pinned: { spec: "exact", "no-fail": "bounded" } },
  negZeroLit: { pinned: { spec: "exact", "no-fail": "bounded" } },
  negZeroSum: { pinned: { spec: "bounded", "no-fail": "bounded" } },
  negZeroTimes: { pinned: { spec: "exact", "no-fail": "bounded" } },
  negZeroRest: { pinned: { spec: "exact", "no-fail": "bounded" } },
  negZeroCmp: { pinned: { spec: "exact", "no-fail": "bounded" } },
  notLt: { pinned: { spec: "exact", "no-fail": "bounded" } },
  // T-PS-15: `<`, `>=` and `===` agree (one order; since T-PS-17 the exact
  // real order of the operands' values).
  notLtControl: { pinned: { spec: "bounded", "no-fail": "bounded" } },
  strLen: { pinned: { spec: "exact", "no-fail": "bounded" } },
  unsafeAdd: { pinned: { spec: "exact", "no-fail": "bounded" } },
  shadow: { pinned: { spec: "exact", "no-fail": "bounded" } },
  forOfShadow: { pinned: { spec: "bounded", "no-fail": "bounded" } },
  loopBodyShadow: { grid: { n: SMALL }, pinned: { spec: "bounded", "no-fail": "bounded" } },
  fracLit: { pinned: { spec: "havoc", "no-fail": "bounded" }, refuted: ["spec"] },
  sumIdx: { pinned: { spec: "unknown", "no-fail": "unknown" } },
  tryFinally: { pinned: { spec: "unknown", "no-fail": "unknown" } },
  sineUse: { pinned: { spec: "unknown", "no-fail": "unknown" } },
  // T-PS-15: Math.floor(x) is encoded; x = NaN violates __result <= x.
  floorX: { pinned: { spec: "exact", "no-fail": "exact" } },
  eqLe: { pinned: { spec: "bounded", "no-fail": "bounded" } },
  eqLeBug: { pinned: { spec: "exact", "no-fail": "bounded" } },
  leSelf: { pinned: { spec: "bounded", "no-fail": "bounded" } },
  recField: { pinned: { spec: "exact", "no-fail": "bounded" } },
  recFieldOk: { pinned: { spec: "bounded", "no-fail": "bounded" } },
  recMixed: { pinned: { spec: "exact", "no-fail": "bounded" } },
  floorOk: { pinned: { spec: "bounded", "no-fail": "exact" } },
  ceilOk: { pinned: { spec: "bounded", "no-fail": "exact" } },
  truncOk: { pinned: { spec: "bounded", "no-fail": "exact" } },
  floorBug: { pinned: { spec: "havoc", "no-fail": "exact" }, refuted: ["spec"] },
  truncBug: { pinned: { spec: "exact", "no-fail": "exact" } },
  roundBug: { pinned: { spec: "exact", "no-fail": "exact" } },
  band: { pinned: { spec: "havoc", "no-fail": "bounded" }, refuted: ["spec"] },
  floorZero: { pinned: { spec: "havoc", "no-fail": "bounded" }, refuted: ["spec"] },
  ceilNegZero: { pinned: { spec: "cex" }, refuted: ["spec"] },
  ltBoth: { pinned: { spec: "bounded", "no-fail": "bounded" } },
  ltCycle: { grid: { a: [0, 1, 0.5, -0.5, NaN], b: [0, 1, 0.5, -0.5, NaN], c: [0, 1, 0.5, -0.5, 2, NaN] }, pinned: { spec: "bounded", "no-fail": "bounded" } },
  roundNear: { pinned: { spec: "havoc" } },
  rvLeSelfNaN: { pinned: {}, refuted: ["spec"] },
  rvLtSelf: { pinned: {} },
  rvFracSelf: { pinned: {} },
  rvLtAsym: { pinned: {} },
  rvTotalNaN: { pinned: {}, refuted: ["spec"] },
  rvTrans: { grid: { a: [0, 1, 0.5, -0.5, NaN], b: [0, 1, 0.5, -0.5, NaN], c: [0, 1, 0.5, -0.5, 2, NaN] }, pinned: { spec: "bounded", "no-fail": "bounded" } },
  rvTransBug: { pinned: {}, refuted: ["spec"] },
  rvRoundHalf: { grid: { x: [0.5, 0.25, 0.75, 0.49999999999999994] }, pinned: {} },
  rvRoundNegZero: { grid: { x: [-0.25, -0.49999999999999994, -1e-300] }, pinned: {} },
  rvTruncNegZero: { grid: { x: [-0.5, -0.25, -0.999] }, pinned: {} },
  rvFloorNegZero: { pinned: {} },
  rvFloorCeil: { grid: { x: [0.5, 0.25, 0.999, 1e-300] }, pinned: {} },
  rvFloorBelow: { grid: { x: [0.5, 0.25, 0.999, 1e-300] }, pinned: {} },
  rvFloorFix: { pinned: {}, refuted: ["spec"] },
  rvExhaust: { grid: { x: [0.25, 0.5, 0.75, 0.1, 0.3] }, pinned: {} },
  rvNested: { grid: { n: [{ p: { x: 2 }, xs: [7] }, { p: { x: 2 }, xs: [] }, { p: { x: 0 }, xs: [7] }] }, pinned: {}, refuted: ["spec"] },
  rvRecArr: { grid: { ps: [[], [{ x: 5 }], [{ x: 0 }, { x: 5 }], [{ x: 5 }, { x: 0 }]] }, pinned: {}, refuted: ["spec"] },
  rvOpt: { grid: { o: [{ b: 3 }, { a: 1, b: 3 }, { b: 0 }] }, pinned: {} },
  // T-PS-17: fraction magnitudes (1), transitivity (2), literals vs integers (3).
  roundQuarter: { grid: { x: [0.3, 0.375, 0.49, 0.26] }, pinned: { spec: "havoc" }, refuted: ["spec"] },
  negZeroBand: { pinned: { spec: "havoc" }, refuted: ["spec"] },
  fracTenth: { pinned: { spec: "havoc", "no-fail": "bounded" }, refuted: ["spec"] },
  fracArr: { grid: { xs: [[0.3], [0.5], []], p: [{ x: 2.3 }, { x: 2 }] }, pinned: { spec: "havoc", "no-fail": "bounded" }, refuted: ["spec"] },
  transNaN: { grid: { a: [0.5, 0.25], b: [NaN, 0, 1, 0.5, 1.5, 2, Infinity, -Infinity], c: [1.5, 1.25] }, pinned: { spec: "havoc", "no-fail": "bounded" }, refuted: ["spec"] },
  leChainNaN: { pinned: { spec: "bounded", "no-fail": "bounded" } },
  mixedCycle: { grid: { a: [0, 1, 0.5, 1.5, 2.5, 3, NaN, Infinity], b: [2], c: [0, 1.5, 2, 2.5, 3, NaN, Infinity] }, pinned: { spec: "bounded", "no-fail": "bounded" } },
  roundSmall: { grid: { x: [0, -0, 0.25, -0.25, 0.49999999999999994, -0.49999999999999994, 1e-300, -0.5, 0.5] }, pinned: { spec: "bounded" } },
  negLit: { grid: { x: [-0.1] }, pinned: { spec: "havoc", "no-fail": "bounded" }, refuted: ["spec"] },
  fracLitInt: { grid: { x: [0, -0, 0.25, -0.25, 0.49999999999999994, -0.49999999999999994, 1e-300, -(2 ** 53), 2 ** 53] }, pinned: { spec: "bounded" } },
}

// --- grid ----------------------------------------------------------------------

function product(axes: readonly (readonly unknown[])[]): unknown[][] {
  let rows: unknown[][] = [[]]
  for (const axis of axes) rows = rows.flatMap((row) => axis.map((value) => [...row, value]))
  return rows
}

/** The grid values of one type; a record input is the product of its
 * fields' grids (T-PS-15). */
function axisOf(type: TsirType): readonly unknown[] {
  if (type.k === "num") return NUM_GRID
  if (type.k === "str") return STR_GRID
  if (type.k === "bool") return [false, true]
  if (type.k === "array") return ARR_GRID
  if (type.k === "ref") {
    const record = mod.types.find((t) => t.id === type.decl)
    if (record?.k === "record") {
      return product(record.fields.map((f) => axisOf(f.type))).map((values) => Object.fromEntries(record.fields.map((f, i) => [f.name, values[i]])))
    }
  }
  throw new Error(`no grid for ${type.k}`)
}

function gridFor(fn: TsirFunction, override: Case["grid"]): readonly (readonly unknown[])[] {
  return product(fn.params.map((p) => override?.[p.name] ?? axisOf(p.type)))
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
// The production adapter: the real module in drt's isolated runner.
const replayTarget = openReplayTarget({ timeoutMs: 5000 })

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
  const { program } = await recorded(join(dir, "tsconfig.json"), { root: dir })
  mod = program.modules.find((m) => m.path === "index.ts")!
  diagnostics = program.diagnostics.map((d) => d.code)
  exportsOf = (await import(pathToFileURL(join(dir, "index.ts")).href)) as typeof exportsOf
}, 120_000)

afterAll(() => {
  replayTarget.close()
  if (dir !== "") rmSync(dir, { recursive: true, force: true })
})

function specEnv(fn: TsirFunction, args: readonly unknown[], result?: unknown): Map<string, unknown> {
  const env = new Map<string, unknown>([[RESULT_LOCAL, result]])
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
      }, { target: replayTarget, timeoutMs: SOLVER_TIMEOUT_MS })
      const args = evidence.args
      const out = evidence.replay.detail
      const confirmed = evidence.confirmed
      if (confirmed && evidence.replay.status === "ok") {
        // Independent re-check of the confirmation with the harness evaluator.
        expect(requiresHold(target, args) && !goalHolds(result.name, target, args, out), `${label}/${result.name}: replay confirmed what the harness evaluator does not`).toBe(true)
      }
      if (c.refuted?.includes(result.name)) {
        expect(confirmed, `${label}/${result.name}: must be REFUTED by replay (${evidence.reason ?? ""})`).toBe(true)
      }
      if (result.exact) {
        expect(confirmed, `${label}/${result.name}: exact counterexample ${fnName}(${args.map(String).join(", ")}) = ${String(out)} not confirmed by execution (${evidence.reason ?? ""})\n${result.model}`).toBe(true)
      }
      rows.push({ name: label, query: result.name, verdict: result.exact ? "exact" : "havoc", note: `${fnName}(${args.map((a) => JSON.stringify(a) ?? String(a)).join(", ")}) = ${String(out)}${confirmed ? " confirmed" : " not confirmed"}${evidence.refinements === undefined ? "" : ` after ${evidence.refinements} re-solve(s)`}` })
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
  it("BOUNDED(N) is bounded: countToBeyond violates its ensures one iteration past the unroll depth", () => {
    // BOUNDED(3) above says nothing about n = 4 (ADR-EL-015: "no counterexample
    // up to bound N"); Node shows the violation there.
    expect(exportsOf.countToBeyond!(DEPTH + 1)).toBe(DEPTH + 1)
  })
  it("covers every fixture function, with no spec annotation left unattached", () => {
    expect(mod.functions.map((f) => f.name).sort()).toEqual(Object.keys(CASES).sort())
    expect(diagnostics.filter((d) => /^TSL-E26[0-3]$/.test(d))).toEqual([])
  })
})

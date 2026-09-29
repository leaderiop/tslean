---
id: T-PS-10
title: "SMT encoder: early returns guard the rest of the body (a false BOUNDED today)"
phase: PS
lane: smt
status: done
owner: omp-smt
claimed_at: 2026-09-29T19:05:00Z
size: M
priority: critical-path
depends_on: [T-PS-03]
human_gate: null
touches:
  - "packages/smt/src/encode.ts"
  - "packages/smt/src/plan.ts"
  - "packages/smt/src/solve.ts"
  - "packages/smt/test/**"
  - "packages/cli/test/smt-differential.test.ts"
  - "spec/components/010-smt-analyzer.md"
  - "spec/README.md"
  - ".plan/phases/P0-front-end/tasks/T-P0-52-for-update-compound-assignment-crash.md"
kpis: [TSL-C6, TSL-S8]
adrs: [ADR-EL-015]
evidence: []
ccr: CCR-EL-155
---

# T-PS-10 — SMT encoder: early returns guard the rest of the body (a false BOUNDED today)

> **Status:** `done` · **Size:** M · **Lane:** smt · **Priority:** critical-path
> **Depends on:** [T-PS-03](T-PS-03-smt-planner.md)
> **Unblocks:** [T-PS-07](T-PS-07-claim-levels.md), [T-PS-EXIT](T-PS-EXIT-ps-exit.md)

## Goal

A `return` inside a branch ends that path: statements after it are encoded only under the negation of the path that returned. A function whose early-return branch violates its `ensures` is REFUTED, not BOUNDED.

## Why

This is a soundness defect in the analyzer's "no counterexample" answer, the one direction TSL-S8 does not police (TSL-S8 only rejects *unconfirmed counterexamples*). Measured 2026-09-29 while building the TSLean intro page:

```ts
export function earlyReturn(a: number, b: number): number {
  if (a === 6546435456) return -1
  return 1
}
// ensures __result > 0
```

`solveQueries` returns **BOUNDED** for the `spec` query. The planned script contains:

```smt
(assert (=> (numEq l_a (jsInt 6546435456)) (= result (ite (is-jsInt (jsInt 1)) (jsInt (- (payload (jsInt 1)))) jsNaN))))
(assert (= result (jsInt 1)))
(assert (not (numGt result (jsInt 0))))
```

The fall-through `return 1` is asserted **unconditionally**, so any model with `a = 6546435456` must satisfy both `result = -1` and `result = 1`, which is unsat. The early-return path is silently removed from the search space, and the report says the function is safe. The same function written with `if … { return -1 } else { return 1 }` or as a ternary is found (`a = 6546435456`), which confirms the fault is the missing path guard, not the solver.

Root cause: `lowerStatement` `case "return"` (`packages/smt/src/encode.ts`, the `this.assertions.push(\`(assert (= result …))\`)` line) has no notion of "this path has already returned"; `case "if"` forks the then/else branches but the statements **after** the `if` are lowered into the parent with no guard.

## Read first

- `packages/smt/src/encode.ts`: `lowerStatement` (`return`, `if`), `fork`, `absorbImplications`, `mergeStates`, `lowerLoop`, `lowerForOf`
- `packages/smt/src/plan.ts` header comment (the `spec` and `no-fail` query shapes)
- spec 010 §5–§6 (bounded analysis), ADR-EL-015

## Deliverables

- `packages/smt/src/encode.ts`: a path-condition / has-returned guard. Every `return` asserts `(=> <live-path> (= result v))`; after a statement that may return, the live path becomes `(and <live-path> (not <returned-here>))`, and every later assertion, state merge and `return` is guarded by it. Loops and `for…of` bodies that contain a `return` get the same treatment per unrolled iteration.
- Tests under `packages/smt/test/` that pin each shape below.

## Instructions

1. Add a path-condition term to the encoder state (start `true`). Thread it through `fork` so branch forks start from `(and parent cond)` / `(and parent (not cond))`.
2. `return`: assert `(=> live (= result v))`, then record the branch as returned so the enclosing block's live path excludes it.
3. After `if`: the parent's live path becomes `live ∧ ¬(then-returned-path) ∧ ¬(else-returned-path)`.
4. Every `assertions.push` that encodes a statement's effect must be guarded by the current live path (assignments, `let`, nested returns). `mergeStates` must merge only the branches that did not return.
5. Loops: a `return` in iteration *i* ends the path for iterations *i+1…depth*; keep the `bound-exceeded` rule unchanged.
6. Unguarded statements after a guaranteed return (dead code) must not constrain `result`.

## Acceptance criteria

- [x] `earlyReturn` above with `ensures __result > 0` → `spec` query is a counterexample with `a = 6546435456`, and `replayCounterexample` returns `REFUTED` (real result `-1`) — new test in `packages/smt/test/`
- [x] the same function with `ensures __result === 1 || __result === -1` → BOUNDED (the fix does not over-approximate)
- [x] nested early return (`if (a) { if (b) return 0 } return 1`, ensures `__result > 0`) → REFUTED with `a` and `b` truthy
- [x] early return inside a `for` loop body at iteration 2 of 3 → found within `--depth 3`
- [x] dead code after an unconditional `return` does not make a sat query unsat
- [x] `pnpm ts-lean analyze --bench` still confirms at least the two seeded bugs it confirms today (`wrong-arithmetic-op`, `off-by-one-bound`)
- [x] `pnpm check` exits 0

## Pitfalls

- Guarding only `return` is not enough: an assignment after the `if` also must not constrain the state on a path that already returned.
- The `no-fail` query shares the encoding; re-check that its safe-integer disjunction is guarded the same way.
- Do not "fix" this by asserting `bound-exceeded` whenever a branch returns. That turns a soundness bug into a coverage regression.

## Out of scope

- Replay failures on unused parameters or NaN inputs (T-PS-11).
- Attaching `//@` annotations during extraction (T-PS-12).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-29 · Claude (owner session) · created
- Found while recording a real `ts-lean analyze` run for the TSLean intro page (`docs/tslean-intro.html`). Repro scripts called `extractProgram`, attached the ensures by hand (see T-PS-12), then `planQueries` / `solveQueries` / `replayCounterexample` directly. Four shapes tested: early return → BOUNDED (wrong); if/else and ternary → counterexample found (replay then fails on the unused `b`, see T-PS-11).

### 2026-09-29T20:30Z · omp-smt · claimed → review
- Did: rewrote `packages/smt/src/encode.ts` as a guarded symbolic executor (live-path guards; `return` asserts `(=> live (= result v))` and ends its path; `if`/`switch`/`for`/`while`/`do…while`/`for…of` fork and merge only normally-completing paths with `ite` over mutually exclusive guards; `break`/`continue` with labels; dead code not lowered; one shared `unsupported` list, counter and memo across branches). Audit of the other constructs, each fixed: fork-lost unsupported entries (a `call` inside a branch excluded the branch → false BOUNDED); `for…of` bodies ran past the array length; `switch` unsupported → now encoded; `!==` ignored `negate`; `&&`/`||`/`?:` narrow the evaluation guard (escapes/failures only where evaluated) and return the deciding operand for non-Bool values; `??` is unsupported (not `or`); comparisons were `false` for every non-integer operand (`NaN !== NaN` false, `Infinity > 0` false, `0.5 > 0` false) → all operators now follow the spec 006 tables with **havoc** on the `fail` rows (an uninterpreted function per operator of the operand values: congruent, so `requires x > 0` / `ensures __result > 0` over `return x` stays BOUNDED for a fraction `x`) (`jsFrac` carries an identity witness `fid`, no magnitude); unsafe integer arithmetic was exact (`2^54 + 1 === 2^54`) → havoc; negative literals were `(jsInt -5)`; the spec query negated each ensures separately (needed a violation of all of them) → negates the conjunction; out-of-bounds reads are **model escapes**; local reassignment (`x = x + 1`) is now supported; field/index writes, `throw`, `try`, calls, type tests, object/array literals, object `===` stay unsupported (→ `unknown`). `plan.ts`: specs lowered in the encoder context; `solve.ts`: exact → havoc → escape tiers, `exact` flag on counterexamples, solver errors → `unknown`.
- Touches added (no overlap with in-flight tasks at claim time): `packages/smt/src/plan.ts`, `packages/smt/src/solve.ts` (spec lowering and the tiers live there), `packages/cli/test/smt-differential.test.ts` (needs the real front-end), `spec/components/010-smt-analyzer.md` + `spec/README.md` (CCR-EL-155), and the follow-up task file below.
- Probes (real extraction, `ensures __result > 0` attached, depth 3; Node confirms each input violates): before → earlyReturn, forOfEarly, callInBranch, selfNe (`a !== a`), infMinus (`a - a !== 0`), unitInterval (`0 < a && a < 1`), rounding (`a*a + 1 === a*a`) all **BOUNDED** (7 false BOUNDED); nested/whileEarly/breakLoop crashed Z3 (sort error / unknown constant); strNe gave a wrong counterexample. After → every one a counterexample (exact except unitInterval: havoc, confirmed by replay at 0.5), callInBranch `unknown`.
- Differential harness `packages/cli/test/smt-differential.test.ts`: 21 fixture functions + 6 must-stay-BOUNDED controls; BOUNDED re-checked on a deterministic in-bound input grid under Node, exact counterexamples decoded and replayed (isolated runner, 10 s cap) and MUST confirm, pinned verdict per query. On the 1.0 encoder it fails 24/27 (7 "BOUNDED contradicted by execution"); now 28/28 (≈25 s).
- Acceptance: `pnpm vitest run packages/smt` → 49 passed; `pnpm vitest run packages/cli/test/smt-differential.test.ts` → 28 passed; `pnpm tsc -p packages/tsconfig.json` → exit 0; spec gates (`check-registries`, `check-links`, `check-ccr`: 150 registered/cited) → exit 0; `node scripts/check-plan.mjs` → OK; `pnpm check` → exit 0 (127 files / 3642 tests, all Lean steps).
- Deviations: (1) criterion 1's `replayCounterexample` REFUTED is pinned on the one-parameter form (`early-return.test.ts`): with the two-parameter form the unused `b` is absent from Z3's model and `reifyArgs` refuses it — that defaulting is T-PS-11's deliverable; the harness already confirms `(6546435456, 0)` → `-1` by execution. (2) `analyze --bench` now confirms wrong-arithmetic-op and **emod-vs-tmod** (was `unknown`: `numMod` undefined); off-by-one-bound's counterexample is now an *exact* `x = NaN` (`NaN - 1 >= NaN` is false: a genuine JavaScript counterexample the old encoding could not see), which `decodeInt` rejects until T-PS-11. Both criteria close with T-PS-11 stacked on this branch: review/merge T-PS-10 and T-PS-11 together.
- Semantics change reviewers should know: fraction inputs are in the domain (spec 006 §1), so `requires |x| <= 2^51` no longer makes `x + x` no-fail BOUNDED (only a havoc counterexample exists: `plan.test.ts` updated); BOUNDED is correspondingly stronger (all JavaScript numbers).
- Follow-up filed: T-P0-52 (front): `for (…; …; i += 1)` makes `extractProgram` throw `TypeError: node.getStart is not a function` (and `i++` there is refused E215).
- Open: none for soundness. Record writes and aliasing stay unsupported by design (P3/P8 territory).

### 2026-09-29T21:05Z · omp-smt · review (addendum)
- Havoc is now an uninterpreted function per operator of the operand values (commit 283f288): congruent across the body and the spec, so `requires x > 0` / `ensures __result > 0` over `return x` stays BOUNDED for a fraction `x` (harness control `identityPositive`). `pnpm check` on 283f288 → exit 0 (127 files / 3643 tests).
- Deviations (1) and (2) above close on the stack tip `tsl/T-PS-11-replay-unbound-and-nan-inputs` (T-PS-12 and T-PS-11 stacked on this branch): `score(a, b)` → REFUTED at `(6546435456, 0)` through `replayCounterexample`, and `ts-lean analyze --bench` confirms 4/4 seeded bugs by execution. Correction to criterion 6's baseline: the bench's "2 confirmed today" on main were never executed — the TS runner reported the import failure of the non-existent `bench.ts` as a throw and replay confirms throws (fixed in T-PS-11).

### 2026-09-30T00:20Z · omp-reviewer · review → done (approved with reviewer fixes)
- Rebased onto main 14d9b1c (spec/README revision renumbered 1.156 → **1.158**, after T-P5-02's 1.157; CCR-EL-155 unique). Stacked review of T-PS-10 → T-PS-12 → T-PS-11; criterion 6 (bench) is closed by T-PS-11 on the same stack (bench on main never executed its modules).
- Adversarial probes (29 new shapes, real front-end, depth 3, each input checked under Node): nested loops with labelled break, continue in for/do…while, break in do…while, loop bound from a parameter at the unroll limit (n = 3 found; n = 4 is outside BOUNDED(3), as ADR-EL-015 says), `%` with negative/NaN/±Infinity operands, `!(a < b)` vs `a >= b` under NaN, −0 against 0, string concatenation/length, unsafe integers (`a + 1 === a + 2`), out-of-bounds index at `i === xs.length` (unknown), try/finally, `Math.random`, `Date.now`, `Math.floor(x)` (all unknown), shadowing in if/loop/for…of. Switch fall-through and labelled blocks/switches are refused by the front-end (E235/E236, E230 "break outside a loop").
- **Three false BOUNDED found and fixed** (reviewer commit d831c6e, regression tests `packages/smt/test/review-soundness.test.ts`: 8/8 fail on the reviewed encoder, pass after):
  1. a `let` in a branch that shadows an outer local leaked past the block (TSIR ids are source names): `let x = 5; if (a > 0) { let x = 1 }; if (a > 0) return x` — Node `shadow(1) === 5`, analyzer said BOUNDED for `__result === 1`. `execBlock` now restores the outer binding on every path leaving a block; `for` init and `for…of` bindings leave scope with the loop.
  2. `1 / a !== 1 / b` with `a = 0, b = -0`, and 3. `1 / -0 === 1 / 0`: the congruent `hv_div` identified both zeros (`jsInt 0` folds ±0). A zero divisor (`/` and floor division) now takes a per-occurrence havoc.
- Exactness fixes (non-reproducible "exact" counterexamples, TSL-S8 labels): `x === 1.5` was an exact cex decoded as 0.5 (the solver chose the identities) → fraction–fraction comparisons are model-fail; an unsafe-integer input (possibly unrepresentable, 2^53+1) → model-fail. Precision: finite `x % ±Infinity` is exact. Driver asks the havoc tier first (one call for BOUNDED). Spec 010 §2/§5/§6 amended under CCR-EL-155 (also: array inputs are dense by definition of the domain — `new Array<number>(2)` is `number[]`).
- (b) Havoc per operator: JS `+ − × / %`, comparisons and `Math.floor(a / b)` are deterministic functions of their operand values, so congruence is sound except where `jsInt 0` hides the sign (only a zero divisor observes it: fixed). `Math.random`/`Date.now` are external calls → unknown.
- Gates on d831c6e (load 2.7 → 10.8): `pnpm check` → 0 (131 files / 3781 tests, 254 s); `pnpm tsc -p packages/tsconfig.json` → 0; `gen-tsir-goldens --check` ×2 → 48 identical; `gen-corpus-lean --check` ×2 → 128 identical; `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests tsl-oracle` → 227 jobs OK; `check-lean-axioms` TsLean/TsLeanCorpus/TsLeanCorpus.Oracle/TsLeanProofs → clean; `check-registries`/`check-links`/`check-ccr` (154/154)/`check-dod-table` → OK; `check-plan` → OK.
- Follow-ups filed on main: T-P0-58 (a bare block `{ let x … }` is spliced into its parent: TSIR and the emitted Lean return the inner value — a miscompilation on main), T-PS-15 (precision). T-P0-52 (this task's follow-up) duplicates T-P0-55 filed by T-P2-32 on its branch (same `i += 1` / `i++` for-update crash): whoever merges second should drop one.

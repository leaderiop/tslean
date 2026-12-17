---
id: T-P6-58
title: "Computed `Math` member call over a literal-union key (`Math[method](value)` in tempo's `diffRound`)"
phase: P6
lane: front
status: done
owner: wf97-impl-T-P6-58
claimed_at: 2026-12-16T18:12:11Z
size: M
priority: normal
depends_on: [T-P6-23]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/math-computed-member.test.ts"
  - "packages/translate/test/math-computed-member.test.ts"
  - "packages/translate/test/fixtures/math-computed-member/**"
  - "spec/components/016-construct-coverage.md"
  - "spec/README.md"
  - ".reports/tsl/census/generality/**"
kpis: [TSL-C3, TSL-S3]
adrs: [ADR-EL-005, ADR-EL-008]
evidence: []
ccr: CCR-EL-324
---

# T-P6-58 — Computed `Math` member call over a literal-union key

> **Status:** `done` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P6-23](T-P6-23-literal-union-keyed-record-access.md) (literal-union keyed record access)
> **Filed by:** D-17 (H-17 resolved, option (a) amended, owner-delegated agent panel wf_33cfb128-c40, 2026-12-15). The panel sized it S/M; filed as M.
> **Unblocks:** [T-P6-03b](T-P6-03b-generality-proofs-b.md), [T-P6-EXIT](T-P6-EXIT-p6-exit.md)

## Goal

`Math[method](value)` with `method: "trunc" | "round" | "floor" | "ceil"` (tempo's `diffRound`, on `diffDays`'s path) lowers to a match over the key that calls each modelled `Math` row, recognised by origin (ADR-EL-005), never by callee text.

## Why

D-17: needed for D-13 §6 property 4 (`diffDays` rounds through `diffRound`); no task covers it.

## Read first

- `fixtures/generality/tempo@e80e7f2/src/diffRound.ts`; T-P6-23's handoff; the `Math` catalogue rows

## Acceptance criteria

- [x] Node-vs-Lean rows for each key over negative, half-way, NaN, ±0 and ±Infinity values — `pnpm vitest run packages/translate/test/math-computed-member.test.ts` → exit 0
- [x] a key type that is `string`, or that names a member without a modelled row, stays refused with its code
- [x] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 after regeneration
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- `diffRound` also returns `r == 0 ? 0 : r` (loose equality, `-0` → `0`): measure whether that line is refused and name its code in the handoff; file a task if it lies on the D-13 §6 path.
- `Math.round` rounds half toward +∞ (`Math.round(-2.5) === -2`).

## Out of scope

- Any other computed member over a namespace object.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-15T21:48Z · orchestrator (plan editor, D-19) · todo → todo (re-filed, D-19)
- Re-filed by [D-19](../../../../.tasks/decisions/D-19-touch-granularity-and-hubs.md) (owner-delegated panel, 2026-12-15: file-granular touches and shared hubs): `touches` set to the file-granular list of PROTOCOL §5.1. Reason (judge): The Math floor, ceil, trunc and round rows already exist in `es/math.ts` (verified). `Math[m](v)` over a literal union lowers in the front end to a `cond` chain of existing `Math.*` libCalls, the same way `**` lowers to `MATH_POW`. The globs `tsir/src/builtins/**` and `translate/src/**` and the mutation-catalogue fixture are dropped. If a new form turns out to be needed, that is a §6.3 amendment on main (`forms.ts` is a hub).

### 2026-12-16T18:57Z · wf97-impl-T-P6-58 · in-progress → review
- Claim: `df4152146` (hub `packages/front/src/lower/expr.ts` shared 2/2 with T-P6-62; CCR-EL-324 reserved). No touches amendment (the refused-side fixture lives under the listed `packages/translate/test/fixtures/math-computed-member/**`; the front test reads it from there).
- Did: `lowerMathKeyedCall` in `packages/front/src/lower/expr.ts`, called from `lowerCall` for a non-`new` callee with no origin. `Math[k](a…)`, `Math` the library's own global by symbol (`esGlobalName`, ADR-EL-005) and `k`'s checker type a union of string literals (`literalUnionMembers`, T-P6-23's) each naming a `Math` property (`builtinRefOfOrigin({ k: "lib", name: "es/Math#m" })`) whose row has a form admitting the call (`selectForm`, as the named-call path), lowers to `k === m₁ ? <libCall Math.m₁> : … : assumeCast(undefined)`: strict `eq` per member, arms in code-unit order, the arguments lowered once and evaluated in the arm that runs, the fallback a recorded TSL-S4 `cast` assumption (a model failure, as T-P6-23's match). No new TSIR form, no translator change, no new code. Every other computed `Math` call stays `TSL-E213` (its code before this task), with a located detail naming the reason: a `string` key, a number-literal member, a member outside the catalogue grammar, a member with no form (`random`, `sqrt`) or whose form does not admit the call (arity), an optional chain, a constant key (`Math["trunc"](x)`), a key expression that is not a plain read. A local named `Math`, `Math.nope(x)` and `new Math[k](x)` never reach it (tests).
- Spec: EL-COMP-016 revision 1.16 (`CallExpression` row) and `spec/README.md` 1.326, CCR-EL-324.
- Pitfall 1 (measured, probe `.tmp/probe` with `ts-lean extract --json`): `r == 0 ? 0 : r` is refused **`TSL-E200`** ("Loose equality is outside the verified subset: loose equality"). It lies on the D-13 §6 path (`diffDays` → `diffRound`, property 4), so it is filed as **T-P6-68** (plan commit `83bfbdc33`; T-P6-03b and T-P6-EXIT now depend on it). In the census tempo's `diffRound` moves from `TSL-E213` (callee does not resolve) to `TSL-E200`; the extracted counts are unchanged (it is still refused).
- Pitfall 2: half-way values are the model's opaque `frac` (EL-COMP-006 §2/§3.1: every rounding row fails `nonIntegral` on it), so the half-way rows (2.5, -2.5, 0.5, -0.5, -2.7 under each key, Node's answers recorded, `Math.round(-2.5) === -2` included) are model-FAILURE rows, never a value; `-0` folds to `int 0` (§2). The control test shows a frac row answering `3` is rejected.
- Acceptance:
  - `pnpm vitest run packages/translate/test/math-computed-member.test.ts` → exit 0, 3 passed (Node against the real Lean compiler: `rounded` and `diffRound` (spelled `===`) for trunc/round/floor/ceil over 3, -3, 0, -0, NaN, ±Infinity and the five half-way/fractional values; `extreme` (`Math.max`/`Math.min`); `signOrAbs`; `viaPredicate` with a lying predicate (`"abs"`, `"sign"`: Node answers, the model fails); control: 6 wrong answers rejected)
  - refusals: `npx vitest run packages/front/test/math-computed-member.test.ts` → exit 0, 12 passed (`byString`, `withRandom`, `withSqrt`, `noArgument`, `numericKey`, `oddKey`, `optionalCall`, `constantKey`, `keyedByCall` → `TSL-E213` with their details; `refusedKey` refused once by its own refusal; `undeclaredMember` keeps the old `TSL-E213` detail; `newKeyed` → `TSL-E205`; `shadowed` never this lowering)
  - `node scripts/tsl-census.mjs --corpus generality` (regenerated) then `--check` → exit 0 (byte-identical on rerun)
  - `pnpm check` exits 0: deferred to §9 step 5
- Pre-review gate (load 27-52 throughout): `npx vitest run packages/front` → exit 0, 163 files, 8789 passed; `npx vitest run packages/translate` → exit 0, 193 files, 3263 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` one at a time → exit 0 each for 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 88-census-generality-fresh (no corpus or golden program holds a computed `Math` call: goldens unchanged).
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0 (ok); `node scripts/check-plan.mjs` → 0; `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → 0 (316 registered, 316 cited); `node scripts/check-lean-axioms.mjs TsLean` → 0; `node scripts/check-plan.mjs --touches-diff T-P6-58` → 0 (12 paths, all inside touches on main).
- hub packages/front/src/lower/expr.ts: clean (`git merge-tree --write-tree --name-only tsl/T-P6-62-record-class-literal-extra-members HEAD` → exit 0, no conflict, after rebasing onto main `bb4054381`).
- Implementer mutations (`mutation → killing test`; front = `packages/front/test/math-computed-member.test.ts`, translate = `packages/translate/test/math-computed-member.test.ts`):
  - M1 element-access guard removed → front (`undeclaredMember`: `Math.nope(x)` would be taken as a computed call)
  - M2 global-`Math` guard removed → front (`shadowed`)
  - M3 optional-chain refusal disabled → front (`optionalCall`)
  - M4 constant-key refusal disabled → front (`constantKey`)
  - M5 non-literal-union refusal disabled → front (`byString`)
  - M6 number-member refusal disabled → front (`numericKey`)
  - M7 unparsable-member refusal disabled → front (`oddKey`)
  - M8 no-form refusal disabled → front (`withRandom`, `withSqrt`, `noArgument`)
  - M9 not-plain-read refusal disabled → front (`keyedByCall`)
  - M10 arm test negated → front (3 tests) and translate (2 tests)
  - M11 fail-open fallback (last arm unguarded) → front (3 tests) and translate (3 tests: `viaPredicate("abs")`, control)
  - M14 `!isNew` removed from the hook → front (`newKeyed`)
  - M16 key-diagnostic return removed → front (`refusedKey`: a second refusal)
  - M17 the hook removed → front (8 tests)
  - Equivalent on every reachable input (survivors, justified): M12 arm sort removed: this checker (tsgo) already orders a string-literal union by value (`signOrAbs`, spelled `"sign" | "abs"`, gives `abs, sign` without the sort); the sort stays so the arm order never depends on a checker's union order (TSIR determinism). M13 `isDiagnostic(call)` return removed: `lowerOpaqueCall`'s only refusal (`libraryCallFlowRefusal`) relates arguments to the resolved signature's parameters, and an arm is built only after `selectForm` admitted the `Math` form, whose arguments are numbers (or a number list), which relate without refusal. M15 `origin === undefined` removed from the hook: `resolveOrigin` of an element-access callee on `Math` is always `undefined` (the checker gives a computed member, and the constant-key `Math["trunc"]`, no symbol: the `constantKey` case reaches this lowering's refusal), so the guard only keeps a future origin-resolved callee on the library path.
- Open: T-P6-68 (same-type loose equality) is what keeps `diffRound` refused. No Stryker run (§14: spool only).

### 2026-12-16T20:45Z · wf97-rev-T-P6-58 (reviewer) · review → review (approved (train))
- §9 step 1: diff read against Goal, Acceptance, Pitfalls and Out of scope. `lowerMathKeyedCall` recognises `Math` by symbol (`esGlobalName`) and each row by origin `es/Math#m` (ADR-EL-005), never by callee text. It uses no new TSIR form and makes no translator change. Arms test the key with strict `eq` in code-unit order. The fallback is an `assumeCast` under a TSL-S4 `cast` assumption, so the model fails closed. Arguments are evaluated after the key, in the arm that runs, which matches JS order. Hub `packages/front/src/lower/expr.ts`: local edits only (one new function and one new branch in `lowerCall`, no existing symbol renamed or re-signed), per §8.1 rule 2. Tracker diff vs main is empty. `--touches-diff T-P6-58` → 0 (12 paths, touches block identical to main's). Deviations judged: (1) the fresh claim matched the real state (status `todo`, no branch), so it is accepted; (2) T-P6-68 filed in plan commit `83bfbdc33` (task file plus the depends_on edges on T-P6-03b and T-P6-EXIT), as Pitfall 1 requires, so it is accepted; (3) the refused fixture sits under the listed translate fixture glob, inside touches, so it is accepted; (4) the non-admitted cases keep `TSL-E213` with located details, which matches the acceptance line "stays refused with its code", so it is accepted. Pitfall 1 reproduced: the census shows tempo `diffRound` moving from TSL-E213 to TSL-E200 ("loose equality").
- Throwaway probes (`.tmp/rprobe`, `ts-lean extract --json`): `k?: R` narrowed by `k === undefined ?` gives a match inside the else branch. `"floor"` as a single-literal parameter gives a one-arm match plus the fallback. `"max" | "floor"` with one argument, an `o.k` field key, `"pow" | "max"` with (a, b) (argument order kept: `pow(l:a,l:b)`) and an impure argument `g()` (evaluated only in the chosen arm) are all admitted. These are refused, and each refusal is sound: `Math[k!]` (TSL-E213, not a plain read), a generic `K extends R` (TSL-E122), `"PI" | "floor"` (TSL-E100, checker error type), `(Math)[k]` and `(Math as Math)[k]` (TSL-E213, old detail, conservative) and `Math[k](...xs)` (TSL-E214).
- §9 step 2 (re-run from the branch): `pnpm vitest run packages/translate/test/math-computed-member.test.ts packages/front/test/math-computed-member.test.ts` → exit 0, 15 passed (3 + 12). Refusals for a `string` key and for members without a row (`random`, `sqrt`) are checked by the front tests above. `node scripts/tsl-census.mjs --corpus generality --check` → exit 0, before and after the rebase.
- §9 step 3, reviewer mutations (independent of the implementer's list):
  - R1, arm sort comparator inverted → killed by front (3 tests)
  - R2, `strict: false` in the arm test → killed by front (3)
  - R3, assumption kind `cast`→`nonNull` → killed by front (3)
  - R4, call-node `?.` check dropped (access-level check kept) → killed by front (`optionalCall`)
  - R11, only one arm built → killed by front (3) and translate (2)
  - R14, every member mapped to the first member's row → killed by front (4) and translate (3)
  - R15, number-member check disabled → killed by front (`numericKey`)
  - R17, hook ignores the refusal and falls through → killed by front (`refusedKey`: double refusal)
  - R6 SURVIVED: arguments reversed in each arm's `libCall`. No two-argument row in the fixtures is non-commutative (only `max`/`min`), and the front test pins argument kinds, not refs. Non-blocking: the implementation passes `[...args]` through unchanged, and the `pow(a, b)` probe above shows the order is kept. A follow-up test could add a `"pow" | "atan2"` row.
  - Test mutations: a documented Node answer changed (`signOrAbs(-3,"sign")` to 1) → killed ("every row agrees with Node"); the fixture's `signOrAbs` replaced by a named `Math.abs` → killed by front (2) and translate (2).
- §9 step 4, cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 0; spec `check-registries && check-links && check-ccr` → 0 (316 registered, 316 cited); `node scripts/check-lean-axioms.mjs TsLean` → clean.
- §9 step 5 pre-merge gate, on main `bb4054381`, load 23-80: `npx vitest run packages/front` → exit 0 (163 files, 8789 passed); `npx vitest run packages/translate` → exit 0 (193 files, 3263 passed). `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`, one step at a time → exit 0 for each of 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean and 88-census-generality-fresh. Main then moved to `595853e27`, a plan-only commit that changes only the T-P5-03b task file. I rebased onto it (clean) and re-ran what it can affect: `check-plan` → 0, `--touches-diff` → 0, census `--check` → 0.
- R4: the only regenerated artifact listed is `.reports/tsl/census/generality/**`. Its generator `--check` is byte-identical on the rebased tree, so there is no regeneration commit. No TSIR golden, Lean corpus or digest is listed or changed (step 72/74 green).
- hub packages/front/src/lower/expr.ts: clean (`git merge-tree --write-tree --name-only tsl/T-P6-62-record-class-literal-extra-members HEAD` → exit 0 after the rebase). Note for the train (§8.1 rule 5): T-P6-62 is also `train: ready` and holds this hub shared. Board both only if they are rebased onto each other and pass the pre-merge gate together.
- baseline-only: n/a. Under the train I ran no full check; the train's full gate ticks "`pnpm check` exits 0".
- verdict: approved (train)

train: ready

### 2026-12-17T00:50Z · wf97-impl-T-P6-58 · in-progress → review (train wf97-train-1 bounce fixed)
- Findings (train wf97-train-1, reboard):
  - [x] no full gate ran on exactly this task's prefix (it ran on the stack top): not a code finding; the branch goes back to review so the next train boards it and gates it.
  - [x] stack conflict in `spec/README.md`: rebased onto main `19de8e7b7` (T-P6-63's CCR-EL-323 is Change History 1.326 there). Resolved the append-only cell per §8: both entries kept in merge order, CCR-EL-324 renumbered to **1.327** and placed above 1.326, Revision bumped to **1.327**. No other conflict (hub `packages/front/src/lower/expr.ts` rebased clean over T-P6-62/T-P6-66). Branch head before: `9e49399ce`.
- Pre-review gate on the rebased tree (load 40-127): `npx vitest run packages/front` → exit 0 (165 files, 8813 passed); `npx vitest run packages/translate` → exit 0 (193 files, 3263 passed); `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`, one at a time → exit 0 for 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 88-census-generality-fresh.
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 0; `node scripts/check-plan.mjs --touches-diff T-P6-58` → 0 (12 paths inside touches on main); `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → 0 (317 registered, 317 cited); `node scripts/check-lean-axioms.mjs TsLean` → clean; `node scripts/tsl-census.mjs --corpus generality --check` → 0 (census byte-identical after the rebase, no regeneration needed).
- hub packages/front/src/lower/expr.ts: clean (`git merge-tree --write-tree --name-only tsl/T-P6-67-record-class-wider-value HEAD` → exit 0; T-P6-62 is merged).
- Implementer mutations: none new (no code changed; the earlier list stands).
- `pnpm check` exits 0: deferred to §9 step 5 / the merge train's full gate.

### 2026-12-17T01:40Z · wf97-rev-T-P6-58 (reviewer, re-review after train wf97-train-1) · review → review (approved (train))
- §9 step 1: the branch is on main `19de8e7b7` (merge-base = main), head `d5cc066ba`. `git range-diff 9e49399ce~7..9e49399ce main..HEAD`: commits 1, 2, 4, 5 and 6 are identical (`=`). Commit 3 differs only in the `spec/README.md` Change History cell. Both entries are kept: CCR-EL-324 is 1.327 above T-P6-63's CCR-EL-323 1.326, and Revision is 1.327 (§8 append-only rule). The code (`lowerMathKeyedCall` and the hook in `lowerCall`) is byte-identical to the approved version, and the hub edit is still local only (§8.1 rule 2). Tracker diff vs main is empty. `node scripts/check-plan.mjs --touches-diff T-P6-58` → 0 (12 paths). Deviations judged: (1) the implementer's own rebase and append-only resolution is accepted, because main's block wins, the registers are consistent and check-ccr passes; (2) no status flip was needed (the branch already said `review`), so that is accepted.
- §9 step 2: `npx vitest run packages/translate/test/math-computed-member.test.ts packages/front/test/math-computed-member.test.ts` → exit 0, 15 passed. `node scripts/tsl-census.mjs --corpus generality --check` → exit 0.
- §9 step 3, reviewer mutations (new ones, applied to the rebased hub function; front + translate math-computed-member tests):
  - P1 not-plain-read refusal disabled → killed (front `optionalCall/constantKey/keyedByCall` test)
  - P3 arm `then`/`else` swapped → killed (5: front and translate "every row agrees with Node", control, lying predicate)
  - P5 first arm dropped → killed (5)
  - P7 fallback `assumeCast` replaced by a bare `undefined` → killed (5)
  - P2 SURVIVED (already recorded as R6 in the earlier review): arguments reversed in each arm. Non-blocking, because the code passes `[...args]` unchanged; a test with a two-argument row that is not commutative is still missing.
  - P4 SURVIVED: `esGlobalName(...) !== "Math"` loosened to "any ES global". A probe (`.tmp/r2probe`, `ts-lean extract --json`) shows `Number[k](x)` with `k: "isFinite" | "isInteger"` is still refused `TSL-E213` with and without the mutation. The key must name a `Math` member, and a non-`Math` global keyed by one is a checker error, so admission is equivalent on well-typed inputs. Non-blocking test gap (only the refusal detail would differ).
  - P6 SURVIVED: the `typeAt` refusal returns `undefined` instead of refusing. The old path still refuses the call, so admission is equivalent; only the code or detail differs.
- §9 step 4, cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 0 (742 tasks valid); `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → 0 (317 registered, 317 cited); `node scripts/check-lean-axioms.mjs TsLean` → clean.
- §9 step 5 pre-merge gate on main `19de8e7b7`, at load 55-129: `npx vitest run packages/front` → exit 0 (165 files, 8813 passed); `npx vitest run packages/translate` → exit 0 (193 files, 3263 passed). `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`, one at a time → exit 0 for each of 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean and 88-census-generality-fresh. Main did not move during the gate.
- R4: the only regenerated artifact listed is `.reports/tsl/census/generality/**`. `--check` is byte-identical on the rebased tree, so there is no regeneration commit.
- hub packages/front/src/lower/expr.ts: clean. `git merge-tree --write-tree --name-only tsl/T-P6-67-record-class-wider-value HEAD` → exit 0. T-P6-67 is the other active holder. Train note (§8.1 rule 5): board both only if they are rebased onto each other and pass the pre-merge gate together.
- baseline-only: n/a. Under the train I ran no full check; the train's full gate ticks "`pnpm check` exits 0".
- verdict: approved (train)

train: ready

### 2026-12-17T10:20Z · wf97-train-2 (merge train) · review → in-progress (changes requested)
- Train wf97-train-2 boarded this branch alone at head `388ba32f3` on main `0b02d7c86`. The stack top was `c087c471b`.
- Stack: the cherry-pick of `fa4802ea4` stopped on `spec/README.md` only, an §8 append-only file. The train resolved it: Change History keeps T-P6-69's 1.328 entry (CCR-EL-326), this task's CCR-EL-324 is renumbered **1.329**, and Revision is **1.329**. `check-registries`/`check-links`/`check-ccr` → 0 (319 registered, 319 cited). That resolution exists only on the discarded stack. This branch is unchanged, so redo it when you rebase onto main.
- R4: `node scripts/tsl-census.mjs --corpus generality --check` → 0 on the stack top (byte-identical), so there is no regeneration commit.
- Full gate on the stack top, at load 23-46: `pnpm check` → exit 1. `ratchet: 17107 tests, 1 unexpected failure(s), 3 known failure(s) still failing`. The 3 known failures are the baseline evaluate-decision.differential tests. The unexpected one is:
  - `tests/vitest-projects.test.ts > vitest project classification > (d) a test file outside the list must not reach a child-process API (classify it as spawning)`: `"packages/translate/test/math-computed-member.test.ts (reaches a child-process API via packages/translate/test/support/lean-probe.ts): add it to SPAWNING_TESTS in vitest.config.ts"`.
- Bisect: the stack holds only this task, and the file does not exist on main, so the failure is this task's. A targeted rerun on the stack top (`npx vitest run tests/vitest-projects.test.ts -t '(d)'`, load 12.5) failed the same way, so it is deterministic and not a load flake.
- Changes requested:
  - [x] Add `packages/translate/test/math-computed-member.test.ts` to `SPAWNING_TESTS` in `vitest.config.ts`. `vitest.config.ts` is outside touches, so amend touches per §6.3. Then confirm `npx vitest run tests/vitest-projects.test.ts` → exit 0.
  - [x] Rebase onto main and redo the `spec/README.md` append-only resolution above.

### 2026-12-17T11:15Z · wf97-impl-T-P6-58 · in-progress → review (train wf97-train-2 bounce fixed)
- Findings (train wf97-train-2):
  - [x] rule (d) of `tests/vitest-projects.test.ts`: added `packages/translate/test/math-computed-member.test.ts` to `SPAWNING_TESTS` in `vitest.config.ts` (commit "classify ... as spawning"). The front test `packages/front/test/math-computed-member.test.ts` reaches no child-process API and stays unit. **Deviation from the checklist (protocol wins):** no §6.3 touches amendment for `vitest.config.ts` was made, because PROTOCOL §8 ("The `SPAWNING_TESTS` list", owner decision 2026-12-01) says a task whose only change to the vitest config adds `SPAWNING_TESTS` entries does not list the config in `touches`, and §7 counts that hunk as inside; `node scripts/check-plan.mjs --touches-diff T-P6-58` → exit 0 ("13 changed path(s), all inside its touches on main"). §7 exception (b) does not apply (membership-only change), so the implementer ran the membership check instead of a full check.
  - [x] rebased onto main (`daa0e8c60`, then `3b0ab320b` after a plan-only amend commit landed). `spec/README.md` stopped on the Change History cell (§8 append-only): both entries kept, T-P6-69's 1.328 (CCR-EL-326) and T-P5-03b's 1.327 (CCR-EL-325) stay below, this task's CCR-EL-324 is renumbered **1.329** (2026-12-17) and placed at the top, Revision bumped to **1.329**. No other conflict; hub `packages/front/src/lower/expr.ts` rebased clean.
- Membership check (§7 (b) form): `npx vitest run tests/vitest-projects.test.ts packages/translate/test/math-computed-member.test.ts packages/front/test/math-computed-member.test.ts` → exit 0, 3 files, 22 passed (load 14.9).
- Mutation: SPAWNING_TESTS entry removed → killed by `tests/vitest-projects.test.ts > (d) a test file outside the list must not reach a child-process API` (1 failed | 6 passed); entry restored.
- Pre-review gate on the rebased tree (load 17-25): `npx vitest run packages/front` → exit 0 (167 files, 8824 passed); `npx vitest run packages/translate` → exit 0 (194 files, 3267 passed); `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`, one at a time → exit 0 for 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 88-census-generality-fresh.
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 0 (745 tasks valid); `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → 0 (319 registered, 319 cited); `node scripts/check-lean-axioms.mjs TsLean` → clean; `node scripts/tsl-census.mjs --corpus generality --check` → 0 (byte-identical after the rebase, no regeneration).
- Implementer mutations on the code: none new (no source change; the earlier list stands).
- `pnpm check` exits 0: deferred to §9 step 5 / the merge train's full gate.

### 2026-12-17T11:25Z · wf97-rev-T-P6-58 (reviewer, re-review after train wf97-train-2) · review → review (approved (train))
- §9 step 1: branch head `dff6d3dbf`, merge-base = main `3b0ab320b`. `git range-diff 388ba32f3~8..388ba32f3 main..HEAD`: commits 1, 2 and 4 to 8 identical (`=`); commit 3 differs only in the `spec/README.md` Change History cell (CCR-EL-324 now 1.329 above T-P6-69's 1.328 and T-P5-03b's 1.327, Revision 1.329, both entries kept per §8). New commits: the train's bounce entry, `1fe9b2f90` (one `SPAWNING_TESTS` line in `vitest.config.ts`), the implementer handoff. The code is byte-identical to the approved version. Tracker diff vs main: empty. `node scripts/check-plan.mjs --touches-diff T-P6-58` → exit 0 (13 paths inside touches on main). Deviation judged: no §6.3 amendment for `vitest.config.ts` — accepted, PROTOCOL §8 (`SPAWNING_TESTS` list, owner 2026-12-01) says a membership-only hunk is not listed in touches and counts as inside; the train's checklist item was wrong on that point, and the protocol wins. §7 exception (b) does not apply (membership-only), so this is not a solo exception.
- §9 step 2: `npx vitest run tests/vitest-projects.test.ts packages/translate/test/math-computed-member.test.ts packages/front/test/math-computed-member.test.ts` → exit 0, 3 files, 22 passed. `node scripts/tsl-census.mjs --corpus generality --check` → exit 0.
- §9 step 3, reviewer mutations: Q1 the new `SPAWNING_TESTS` entry removed → killed by `tests/vitest-projects.test.ts` (d) (1 failed | 6 passed); Q2 arm test `negate: true` on the rebased hub function → killed (5 failed, front + translate). Probe: adding the front `math-computed-member.test.ts` to `SPAWNING_TESTS` too → rule tests still pass (over-classification is not checked, only a cost); the front test reaches no child-process API (rule (d) green with it unlisted), so leaving it unit is right. Earlier survivors (R6/P2 argument order, P4, P6) stand as recorded, non-blocking.
- §9 step 4, cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 0 (745 tasks valid); `check-registries && check-links && check-ccr` → 0 (319 registered, 319 cited); `node scripts/check-lean-axioms.mjs TsLean` → clean.
- §9 step 5 pre-merge gate on main `3b0ab320b` (no rebase needed: merge-base = main), load 22-27: `npx vitest run packages/front` → exit 0 (167 files, 8824 passed); `npx vitest run packages/translate` → exit 0 (194 files, 3267 passed); `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`, one at a time → exit 0 for 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 88-census-generality-fresh. Main did not move during the gate.
- R4: only `.reports/tsl/census/generality/**` is listed; `--check` byte-identical, no regeneration commit.
- hub packages/front/src/lower/expr.ts: clean (`git merge-tree --write-tree --name-only tsl/T-P6-70-record-class-argument-unobservable HEAD` → exit 0; T-P6-70 is the other active holder). Train note (§8.1 rule 5): board both only if rebased onto each other and gated together.
- baseline-only: n/a (no full check under the train; the train's full gate ticks "`pnpm check` exits 0").
- verdict: approved (train)

train: ready

### 2026-12-17T11:05Z · wf97-train-3 (merge train) · review → done
- Train wf97-train-3 boarded this branch alone at head `75463411e` on main `07ff03385` (after train wf102-train-1 merged T-P5-04d and T-P5-04b). Stack: cherry-pick of `3b0ab320b..75463411e` onto `07ff03385` applied clean; stack top `51f0f47d5`. `check-registries && check-links && check-ccr` → 0 (319 registered, 319 cited; Revision 1.329).
- R4: only `.reports/tsl/census/generality/**` is listed; `node scripts/tsl-census.mjs --corpus generality --check` → 0 on the stack top (byte-identical), no regeneration commit.
- full gate: train wf97-train-3, `pnpm check` → exit 0 on `51f0f47d5` ("run-check: all steps passed"; `ratchet: 17107 tests, 0 unexpected failure(s), 3 known failure(s) still failing`: the 3 baseline evaluate-decision.differential tests, baseline-only), load 12-52 during the run. Main did not move during the gate.
- Ticks "`pnpm check` exits 0". Status done.

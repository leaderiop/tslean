---
id: T-FLOW-23
title: "Lower the angle-bracket type assertion `<T>x` through the same `assumeCast` as `x as T` (spec 016 lists `TypeAssertionExpression` as modelled; `lowerExpr` refuses it TSL-E214)"
phase: FLOW
lane: front
status: review
owner: wf5-impl-T-FLOW-23
claimed_at: "2026-11-29T19:59:54Z"
size: S
priority: normal
depends_on: [T-FLOW-16, T-FLOW-17, T-BLT-24, T-BLT-31, T-CHK-13, T-CHK-25, T-PIPE-07]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/type-assertion-lowering.test.ts"
  - "packages/front/test/fixtures/type-assertion/**"
  - "packages/translate/test/cast-option-unwrap.test.ts"
  - "packages/translate/test/fixtures/cast-option-unwrap/input.ts"
  - "packages/cli/test/cast-assumption-report.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-02]
findings: [C01.17]
fulfils: []
relates: [T-FLOW-16, T-FLOW-05]
---

# T-FLOW-23 — Lower `<T>x` like `x as T`

> **Filed 2026-10-08 under PROTOCOL §6.5** from the T-FLOW-16 implementation and review (`[claude-reviewer-T-FLOW-16]`). T-FLOW-16 pins the current outcome in its sweep (`angle`: `<number>xs[i]` is refused `TSL-E214` at the front) and records the gap under Open. It does **not** block T-FLOW-17 (a call on an `Option`-typed callee does not involve a type assertion). Order is by V8 on `packages/front/src/lower/expr.ts`: after T-FLOW-17, which also edits that file.

## Goal
`<number>x` (a `TypeAssertionExpression`) lowers to the same `assumeCast` with a recorded `cast` assumption as `x as number`, so it takes the T-FLOW-16 unwrap over an option and every other outcome of an `as` cast. Either that, or the `TypeAssertionExpression` row of spec 016 is changed to the truth (`refused (TSL-E214)`); the row and the code must not disagree. The default, and the task's deliverable, is the lowering: the construct is the same assertion with a different spelling, and `tsconfig` files without JSX are the only place it parses.

## Why
- `spec/components/016-construct-coverage.md` row `TypeAssertionExpression`: `modelled` — "`assumeCast` (cast assumption recorded)". `packages/front/src/lower/expr.ts` `lowerExpr` (`case SyntaxKind.AsExpression: return lowerAsCast(ctx, node)`, `:108`) has no `TypeAssertionExpression` case, so `<number>xs[i]` falls to the default refusal `TSL-E214`; the only mentions of the kind are the two wrapper-stripping lists (`stripValueWrappers`, `:1289-1290`, and `module-init.ts:182,1121`), which treat it as an erased wrapper. The front's own wrapper list therefore knows it is a cast while the lowering refuses it.
- A refusal is sound (located, loud). Normal priority: an idiom of older TypeScript, not of Effect code.
- `packages/translate/test/cast-option-unwrap.test.ts` (`angle` in `SWEEP`) pins the refusal today; this task rewrites that one row.

## Findings addressed
- **C01.17** (new, `.tasks/FINDINGS.md`): closed in full by the Deliverables.

## Decision
- **D-02 (one conversion point):** `<T>x` is an `assumeCast` like any other; the translator's unwrap is T-FLOW-16's, selected by the (from, to) types. No second site and no translator change.

## Read first
- `packages/front/src/lower/expr.ts` `lowerExpr` (`:100-115`), `lowerAsCast` (`:1670`), `stripValueWrappers` (`:1284`), `lowerNonNull`.
- `packages/front/src/lower/module-init.ts:175-190,1115-1125` (the wrapper lists a new lowering must stay consistent with).
- `spec/components/016-construct-coverage.md` rows `AsExpression`, `TypeAssertionExpression`.
- `packages/translate/test/cast-option-unwrap.test.ts` (`SWEEP`, `angle`) and its fixture.

## Deliverables
1. **`lowerExpr`:** `case SyntaxKind.TypeAssertionExpression` lowers through `lowerAsCast` (the node's `type` child is the target, as for `AsExpression`; one new case, no copy of `lowerAsCast`).
2. **Tests:** `packages/front/test/type-assertion-lowering.test.ts` (+ fixture): `<number>xs[i]`, `<Rule>r` (`r: Rule | undefined`), `<number[]>xs`, `<const>[1, 2]` (the `const` form is `as const`'s: record the outcome), each lowered to an `assumeCast` with a `cast` assumption and the same TSIR as the `as` spelling (compare the two spellings structurally).
3. **`cast-option-unwrap.test.ts`:** the `angle` row moves from `extraction: "TSL-E214"` to `extracted`/`emitted` and joins `CONVERTING`; one Node-vs-Lean row pair (defined value, violated cast), like `okAt`.

## Interface
```ts
// packages/front/src/lower/expr.ts
// lowerExpr: SyntaxKind.TypeAssertionExpression -> lowerAsCast(ctx, node)   // an assumeCast with a recorded "cast" assumption
```

## Instructions
1. After T-FLOW-16 and T-FLOW-17 are `done`: rebase; reproduce `angle` refused TSL-E214 (record it).
2. Write `type-assertion-lowering.test.ts` first; the `<T>x` rows must fail (refused) before the change.
3. Add the case; run the new test, `cast-option-unwrap.test.ts`, `pnpm exec vitest run packages/front`.
4. `gen-tsir-goldens --check` and `gen-corpus-lean --check` (expected unchanged unless a corpus function uses `<T>x`: list any); the census `cmp` (the diff touches `packages/front`); DRT `pr`; `pnpm check` once.

## Tests replaced (deleted / moved)
- **New at the interface:** `type-assertion-lowering.test.ts`.
- **Deleted:** none. The `angle` sweep row is rewritten to the converting outcome (listed in the handoff).
- **Kept unchanged (regression guards):** every other `SWEEP` row; the `as` rows.

## Acceptance criteria
- [x] `<number>xs[i]` extracts and translates and agrees with Node for a defined value; Lean fails as a model failure where Node returns `undefined` (the documented class "assumed cast violated") — `pnpm exec vitest run packages/translate/test/cast-option-unwrap.test.ts`.
- [x] Mutation proof, KILLED/SURVIVED: the new case removed (E214 again) -> KILLED; the case lowered to `lowerNonNull` (a `nonNull` id instead of `cast`) -> KILLED by the assumption-kind assertion; the `<const>` form lowered as a plain cast -> KILLED.
- [x] The report lists the cast ASSUMED (same assertion as `cast-assumption-report.test.ts`).
- [x] Census `cmp` of `qadi.json` against a clean `main` worktree (the diff touches `packages/front`); TSIR goldens and corpus byte-identical or each change justified; DRT `pr` 0 divergences.
- [x] `pnpm check` exits 0
- [x] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- **`<T>x` in a `.tsx` file** is JSX, not an assertion; the checker never produces the kind there, so no handling is needed.
- **A second wrapper list.** `stripValueWrappers` and `module-init.ts` already treat the kind as a wrapper; do not add a third list. Keep their behaviour.
- **The `<const>` form.** `<const>[1, 2]` is the angle spelling of `as const`; lowering it as an ordinary cast would record a cast assumption `as const` does not have. Record whichever `as const` does.

## Out of scope
- The translator and the unwrap (T-FLOW-16).
- A type assertion's JSX ambiguity.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-29T20:28Z · wf5-impl-T-FLOW-23 · in-progress → review
- Did: `packages/front/src/lower/expr.ts` `lowerExpr`: `case SyntaxKind.TypeAssertionExpression` added beside `case SyntaxKind.AsExpression`, both `return lowerAsCast(ctx, node)` (one case label, no copy; the node has the same `expression`/`type` children). The two wrapper lists (`stripValueWrappers`, `module-init.ts` `strip`/`isWrapper`) are unchanged and already list the kind. New interface test `packages/front/test/type-assertion-lowering.test.ts` + fixture `packages/front/test/fixtures/type-assertion/{input.ts,tsconfig.json}`: four `<T>x` / `x as T` pairs (`<number>xs[i]`, `<Rule>r` with `r: Rule | undefined`, `<number[]>xs`, `<const>[1, 2]`), each extracted, exactly one `assumeCast` whose assumption is `a:cast.N`, the recorded assumption equal to the `as` spelling's (kind `cast`, same note), and the whole function TSIR structurally equal to the `as` spelling (spans, own id/name and assumption numbers erased); plus the cast targets (option→num, a `ref`, the array, the literal tuple). `cast-option-unwrap.test.ts`: `angle` left `SWEEP` (was `extraction: "TSL-E214"`) and joined `CONVERTING`; two `ROWS` (`angle([10,20,30],1)` = 20 agrees with Node; `angle([10,20,30],3)`: Node `undefined`, Lean not `.ok`, the "assumed cast violated" class); a new `it` pins that the emitted `angle` body equals `okAt`'s up to the assumption number (one conversion point, D-02). Fixture comment of `angle` updated. `packages/cli/test/cast-assumption-report.test.ts`: the probe gains `angle` (`return <number>xs[i]`) and a theorem about it; a new `it` asserts it is translated, lists exactly one `a:cast.*` entry `kind: cast, level: ASSUMED, decls: [angle]`, source line 8, not `okAt`'s, and the theorem rests on it.
- Pre-change reproduction (Instructions 1-2): on the branch before the `expr.ts` commit, `pnpm exec vitest run packages/front/test/type-assertion-lowering.test.ts` -> 5 failed / 5 (every `angle*` outcome `refused` `TSL-E214`; probe run: `angleAt`, `angleRule`, `angleArr`, `angleConst` all `{"status":"refused","codes":["TSL-E214"]}`, their `as` twins `extracted`). Commit `T-FLOW-23: type-assertion-lowering test (red ...)` holds the red state.
- Acceptance:
  - `<number>xs[i]` agrees with Node / model failure where Node returns `undefined`: `pnpm exec vitest run packages/translate/test/cast-option-unwrap.test.ts` -> exit 0, 7 passed (real Lean compiler; `angle` in `CONVERTING`, its two `ROWS`, the `angle` = `okAt` body test).
  - Mutations (each run against `type-assertion-lowering.test.ts`, M1 also against `cast-option-unwrap.test.ts` and `cast-assumption-report.test.ts`), source restored after each (`git status` clean): M1 the new case label removed (E214 again) -> KILLED (front 5/5 fail; translate 4 of 7 fail; cli report file fails in `beforeAll`). M2 the kind lowered through `lowerNonNull` (a `nonNull` id) -> KILLED (4 of 5 fail on `a:cast.\d+` and the recorded-kind equality). M3 as worded, "`<const>` lowered as a plain cast" (an `assumeCast` to the checker type of the operand) -> SURVIVED, EQUIVALENT: `x as const` itself lowers through `lowerAsCast` to an `assumeCast` with a recorded `cast` assumption (probe: `asConst` body `let t := assumeCast [1,2] to tuple[lit 1, lit 2] a:cast.4`), and the operand `[1, 2]` under a const assertion already has the literal-tuple type, so the mutant produces the same TSIR. Two non-equivalent `<const>` mutants instead: M3b `<const>x` erased to its operand (no `assumeCast`) -> KILLED (2 fail); M3c `<const>x` cast to a widened `number[]` target -> KILLED (2 fail). M4 a different assumption note for the angle spelling -> KILLED (4 fail: recorded-assumption equality).
  - The report lists the cast ASSUMED: `pnpm exec vitest run packages/cli/test/cast-assumption-report.test.ts` -> exit 0, 5 passed (the new `angle` test with the same assertions as the `okAt` one).
  - Census: `node --experimental-strip-types scripts/tsl-census.mjs` on the branch and on a clean detached worktree of the base `13fe2076` (removed after): `cmp .reports/tsl/census/qadi.json` -> IDENTICAL (qadi uses no `<T>x`). The branch's rewritten tracked `qadi.json` was restored with `git checkout`. TSIR goldens: `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` -> exit 0, 49 byte-identical. Corpus: `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` -> exit 0, 132 byte-identical (no corpus function uses `<T>x`). DRT `pr` (check-step 80 in the full run): `88 functions, 17003 cases ... divergences 0, flaky 0, harness 0`, PASS.
  - `pnpm check` (worktree, detached, tree `d621b51c`, base `13fe2076`) -> exit 0, `run-check: all steps passed`; `ratchet: 10783 tests, 0 unexpected failure(s), 3 known failure(s) still failing` (exactly the three `evaluate-decision.differential` KNOWN-FAILURE lines).
  - `node scripts/check-plan.mjs` -> exit 0 (`525 tasks valid`, 2 warnings: the two trackers stale on the branch, by design).
  - Cheap gates: `pnpm typecheck:packages` -> exit 0; `node scripts/check-front-hygiene.mjs` -> exit 0 (`front hygiene: ok`); `node scripts/check-lean-seam.mjs` -> exit 0; `pnpm exec vitest run packages/front` -> exit 0, 88 files, 5901 passed.
- Tree: `d621b51c329ab2d9982ed82aae4a935f874c4255` (before this handoff commit); base `13fe207604a3ce3a62722fb4b4ac6e693ab43f39`.
- Baseline-only: yes.
- Probes: M1, M2, M3b, M3c, M4 killed; M3 (as worded) survived as an equivalent mutant (above).
- Regenerated artifacts: unchanged (TSIR goldens and Lean corpus byte-identical; the digest's inputs did not move, digest generator not run; `verify.test.ts` green in the full run).
- Flakes: none. Load average 10-20 during the full run (shared machine).
- Evidence: the commits on `tsl/T-FLOW-23-type-assertion`.
- Deviations:
  1. Scope amendment (§6.3): `packages/cli/test/cast-assumption-report.test.ts` added to `touches`. The "report lists the cast ASSUMED" criterion was first placed in `cast-option-unwrap.test.ts` by importing `packages/cli/src/{corpus,commands/verify}.ts`; the first full `pnpm check` failed check-step 82 (`check-lean-seam` rule (c): a test outside `packages/cli` must not import `packages/cli/src`, except `lean/index.ts`). The assertion moved into the file the criterion names. No claimed/in-progress/review task lists that path (checked); T-FLOW-24 (todo, depends on this task) only runs it. The second full run is the green one.
  2. The `<const>` pitfall assumed `as const` records no cast assumption; on this tree `as const` does record one (`lowerAsCast`, kind `cast`, target the literal tuple). Following "record whichever `as const` does", `<const>x` records the same, pinned by structural equality with `asConst`. The angle spelling's assumption note stays "`as` cast recorded for TSL-S4" (the same `lowerAsCast`, no copy; M4 pins that both spellings record the same entry).
  3. No `spec/` change: spec 016's `TypeAssertionExpression` row already says `modelled`, `assumeCast` (cast assumption recorded), which is now true; no CCR.
- Open: none.
- Next: T-FLOW-24 (depends on this task) edits the same `cast-option-unwrap` test/fixture; `angle` is now a `CONVERTING` row.

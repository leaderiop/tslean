---
id: T-P6-192
title: "`(o?.n ?? 0) || i` at a union, and `o?.a ?? p?.a ?? d`, are emitted and rejected by Lean"
phase: P6
lane: translate
status: done
owner: wf167-impl-T-P6-192
claimed_at: 2026-12-25T06:40Z
size: S
priority: normal
depends_on: [T-P6-187]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/untyped-chain-in-nullish.test.ts"
  - "packages/translate/test/fixtures/untyped-chain-in-nullish/**"
  - "packages/translate/test/nested-option.test.ts"
  - "packages/translate/test/union-logical-if-decidable.test.ts"
  - "packages/translate/test/union-value-binding-type.test.ts"
  - "packages/translate/test/mutation-expr-s07.test.ts"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-192 — an optional chain under `??` that Lean cannot type

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf163-rev-T-P6-187`.

## Goal
Each function below elaborates.

## Why
Each is emitted, and the real compiler rejects it, on main and on T-P6-187's branch. Loud, never a wrong value:

```ts
type Text = string | number | boolean
interface O { readonly a: string; readonly n: number; readonly t: Text }
// The left operand's own test is a bare `match or_l_N with …`: a `Bool` where the `if` asks for a `Prop`.
export function left(o: O | null, i: Text): number { if ((o?.n ?? 0) || i) return 1; return 0 }
export function leftValue(o: O | null, i: Text): Text { return (o?.n ?? 0) || i }
// "Invalid field notation: Type of o": the chain of the second operand, whatever reads the value.
export function nested(o: O | null, p: O | null): string { return o?.a ?? p?.a ?? "" }
export function nestedHead(o: string | null, p: O | null): string { return o ?? p?.a ?? "" }
export function nestedLength(o: O | null, p: O | null): number { return (o?.a ?? p?.a ?? "").length }
export function nestedNumber(o: O | null, p: O | null): number { if (o?.n ?? p?.n ?? 0) return 1; return 0 }
export function nestedUnion(o: O | null, p: O | null, i: Text): number { if (o?.t ?? p?.t ?? i) return 1; return 0 }
```

Two places, one cause: the chain is `_root_.Option.map (fun o => o.a) o`, whose binder has no type, so Lean postpones its body.
- `landedTest` builds its own bare `match` over the union for a left operand that landed in it. T-P6-187 applied the `match` of `truthiness` only.
- `a ?? b` with an optional `b` is `match a with | some x => some x | none => b` inside `TsLean.Logic.nullish`, and nothing gives `b` its type before its field is looked up.

`(o?.a ?? "") || i`, `!o?.a || i` and `o?.a ?? p?.a` with no default elaborate.

## Read first
- `truthiness`, `optionTest` and `landedTest` in `packages/translate/src/expr.ts` (T-P6-182, T-P6-187), and there the emission of a `??` with an optional right operand
- T-P6-187's handoff: a typed binder on the chain itself changes the corpus file `InlineObjectParam.lean`, and then D-22 asks for a complete DRT mutation run

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/untyped-chain-in-nullish.test.ts` → exit 0, against the real Lean compiler: each function above elaborates and gives Node's values for a present, a falsy and an absent operand
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` and `scripts/gen-loop-examples.mjs --check` → exit 0 (a changed output is added to `touches` first)
- [x] Hand-applied mutants of the new branches are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- An `||` / `&&` with a `T | null | undefined` operand (T-P6-184).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T06:55Z · wf167-impl-T-P6-192 · in-progress → review
- Did: `packages/translate/src/expr.ts`, two forms. (1) `nullishOf`: the `match` of a `a ?? b` over options carries its type, `(match a with | some x => some x | none => b : Option T)`, when an operand is a compound term. Two names or constants keep their text, so `x ?? null` in the corpus file `JsonKeys.lean` is unchanged. (2) `landedTest`: a left operand of `||` / `&&` that lands in a union is tested as `Option.any (fun (present : Sum) => …) (some or_l)`. New test, fixture, provenance row, `SPAWNING_TESTS` entry; pinned text updated in 4 test files.
- The *Why* is wrong about the `||` half: it is not the chain. `(n ?? 0) || i` with `n: number | null` fails on the emitted form of `main` too, and so does the Lean `let l := S.number (int 0); if (match l with …)`. A typed binder on the chain, a typed `let`, a `: Bool` ascription and the applied `match` of T-P6-187 were each tried in Lean and fail; `Option.any` elaborates. My reading, inferred from those trials and not traced in Lean: the `match` is reduced into the value of the `let`. Rows `plain`, `plainTest`, `leftUnion`, `leftUnionPlain` cover it.
- Acceptance:
  - `npx vitest run packages/translate/test/untyped-chain-in-nullish.test.ts` → exit 0, 3 tests: 37 functions (the 7 of *Why* and 30 more), each row Node against a `#guard`, and a control
  - `gen-corpus-lean.mjs --check` → exit 0; `gen-loop-examples.mjs --check` → exit 0
  - `pnpm check`: deferred to the sentinel (§9.2), box left open
- Cheap gates on the rebased tree, each exit 0: `pnpm typecheck:packages`; `check-front-hygiene.mjs`; `check-plan.mjs`; `check-plan.mjs --touches-diff T-P6-192`; `drt-mutation.mjs --check-fresh`; check-step 74. The static steps 10 11 12 13 60 70 82 83 84 85 → exit 3 (their pass)
- Tests on the rebased tree: the 124 other files of `packages/translate/test` that pin option, `??` or left-operand text, with the new one and `tests/vitest-projects.test.ts` → exit 0, 126 files, 2213 tests (1-minute load 50). `packages/drt/test/zone-window.test.ts`, the only such file outside translate → exit 0, before the rebase. No whole package suite (§9.2: the reviewer's)
- Tree: `535e35f75028a75e9c17de538be0c4557f7f2b6e` before this entry; base `a8f138e34`
- Baseline-only: not measured (no full check, §9.2)
- Probes: 8 mutants, 8 killed, run before the rebase on T-P6-191 (which did not touch these functions; the rebase of `expr.ts` had no conflict). "new" = the new file, "s07" = `mutation-expr-s07`:
  - M1 no type on the `match` → new, s07, `nested-option`; M2 a type always → `mutation-expr-s06`, s07; M3 only for a compound right operand → new, s07, `nested-option`; M4 only for a compound left one → new
  - M5 the left value of a union tested directly → new, s07; M6 every left value through `Option.any` → s07; M7 no `some` → new, s07; M8 a `T | null | undefined` `match` read as an option → `narrowed-to-nil`
- Exploration: about 95 functions through the real compiler. None that is emitted fails. Two are refused TSL-E500, with or without this change's concern: `(o?.n ?? 0) && i` at a union, and `(o?.n ?? 0) || (p?.a ?? "") || i`.
- Regenerated artifacts: unchanged
- hub packages/translate/src/expr.ts: clean (shared 2/2 with T-P6-197, `git merge-tree`; its branch has no commit of its own yet)
- Flakes: none
- Evidence: the commits of `tsl/T-P6-192-untyped-chain-in-nullish`
- Deviations:
  1. The hub was full at launch (T-P6-184, T-P6-191). The fix was drafted in the detached worktree `../tsl-T-P6-192`, on T-P6-184's branch because it rewrote `landedTest`; the claim came after T-P6-184 merged.
  2. `touches` amended twice on `main` for the 4 pinning test files; `mutation-expr-s07.test.ts` only after T-P6-191 merged.
  3. **My claim ran while the orchestrator's revert of T-P6-167 was open in the primary checkout.** `git switch main` was refused, my script hid its exit code behind a pipe and went on, where the §5 snippet stops. The commits 2abb7510e and 364224afe hold only this task's file and the trackers, and the staged and conflicted files stayed as they were; `REVERT_HEAD` was gone afterwards, most likely removed by my commit. The orchestrator then committed the revert as 897c3b9ae: it should check that commit is complete. The script now stops on a failed switch, an operation in progress, unmerged paths or foreign staged changes.
- Open: none
- Next: the reviewer runs the `packages/translate` suite once. A test that pins the left test of a `||` at a union writes the `Option.any` form from now on.

### 2026-12-25T07:12Z · wf167-rev-T-P6-192 · review → done
- Verdict: approved, merged under §9.2.
- Did: read the diff; re-ran the acceptance; added 3 rows and 1 text pin to the task's test and fixture for a `??` whose result is `T | null | undefined` (`bothTail`, `bothResult`, `bothOther`). No test covered the type of that `match`.
- Acceptance:
  - `npx vitest run packages/translate/test/untyped-chain-in-nullish.test.ts` → exit 0, 3 tests, now 40 functions; run again in the suite below
  - `gen-corpus-lean.mjs --check`, `gen-loop-examples.mjs --check` → exit 0, and `gen-tsir-goldens.mjs --check` → exit 0
  - `pnpm check`: deferred to the sentinel (§9.2)
- Pre-merge gate on the rebased tree: `heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 278 files, 4040 tests (record 1512eedad56407c8, not reused); the source guards → exit 0, 13 files, 259 tests; the 8 files the wave names → exit 0, 312 tests; `packages/drt/test/zone-window.test.ts` → exit 0; the static steps 10 11 12 13 60 70 82 83 84 85 → exit 3 (their pass); check-step 74 → exit 0; `typecheck:packages`, `check-front-hygiene`, `check-plan`, `--touches-diff`, `drt-mutation --check-fresh` → exit 0. `main` moved after that by plan commits only.
- Tree: `2a51b8c83603f12be057b5058377388ec107f761` before this entry; base `5b16b9c61`
- Baseline-only: not measured (no full check, §9.2)
- Probes: 53 more functions in one throwaway fixture. All 42 emitted ones elaborate in Lean, and 32 of them agree with Node over 1768 `#guard` rows; the rest are refused, and the 5 the translator refuses are refused on `main`'s `expr.ts` too. On `main`'s `expr.ts` the same fixture has at least 12 elaboration errors in the definitions.
- Mutations (independent, 8): R1 a type only when both operands are compound; R3 `&&` tested directly; R4 a left operand already of a union tested directly; R5 the binder at the left operand's own type; R6 `none` tested; R7 the payload's type; R8 `none` in the nil arm: killed. R2, no type at `T | null | undefined`: survived, killed by the new pin on `bothResult` (Lean elaborates that form without the type, so only the text shows it).
- Regenerated artifacts: unchanged
- Flakes: none
- Deviations: 1 and 2 accepted. 3: the revert 897c3b9ae is complete: against the parent of 2f8ebc6a5 the files it covers differ only by the later commits 481447e2e and 3f92c8d31 and by the README note on the trial; the two plan commits hold only the task file and the trackers.
- Open: none
- Next: none

---
id: T-P2-116
title: "Fixed `v` binder in the emitted `match` arms shadows a mutable source local named `v`"
phase: P2
lane: translate
status: review
owner: wf47-impl-T-P2-116
claimed_at: 2026-12-12T01:50:11Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/convert.ts"
  - "packages/translate/test/nullish-binder.test.ts"
  - "packages/translate/test/fixtures/nullish-binder/**"
  - "packages/translate/test/alias-lens.test.ts"
  - "packages/translate/test/convert.test.ts"
  - "packages/translate/test/flow-conversions.test.ts"
  - "packages/translate/test/mutation-expr-s03.test.ts"
  - "packages/translate/test/mutation-expr-s06.test.ts"
  - "packages/translate/test/mutation-expr-s07.test.ts"
  - "packages/translate/test/nullish-non-option-left.test.ts"
  - "packages/translate/test/spread-merge.test.ts"
  - "packages/translate/test/truthiness.test.ts"
kpis: [TSL-C1]
adrs: []
evidence: []
---

# T-P2-116 — Fresh binders in emitted `match` arms

> **Status:** `todo` · **Size:** S · **Lane:** translate · **Found by:** T-P0-61 (wf39-impl-T-P0-61, 2026-12-03).

## Goal

No emitted `match … with | some v => …` arm can capture or shadow a source local: every such binder is a fresh name from the declaration's name supply (`ctx.names.fresh`), as `nullishOf` already does (`present_<n>`).

## Why

`a ?? b` whose right operand is fallible, over a `let` local named `v`, emits (`packages/translate/src/expr.ts` near line 587):

```lean
let mut v := (if gt_1 then (some x) else none)
let nullish_3 ← match v with
  | some v => pure v
  | none => do …
```

Lean rejects the module: `error: mutable variable `v` cannot be shadowed`. Repro (found by T-P0-61 while adding `??=` rows; the source uses no T-P0-61 form):

```ts
export interface Zero { readonly _tag: "Zero" }
function failNum(): number { throw { _tag: "Zero" } as Zero }
export const plainNullish = (x: number): number => {
  let v: number | undefined = x > 0 ? x : undefined
  const r = v ?? failNum()
  v = 2
  return r + v
}
```

Both declarations extract; the emitted Lean fails to elaborate (`Probe.lean:73:13: error: mutable variable `v` cannot be shadowed`). The same fixed `v` binder appears at `expr.ts` ~1198, ~1442, ~1505–1506 and `convert.ts` ~656; each is either the same loud failure or, where the arm's body mentions a source `v`, a silent capture.

## Read first
- `packages/translate/src/expr.ts` `case "logic"` (the `nullish` arm with fallible `r`), `nullishOf` (already fresh), the `match … | some v` sites listed above
- `packages/translate/src/convert.ts` ~656
- `packages/translate/test/support/lean-probe.ts` (real-Lean `#guard` harness)

## Deliverables
- every fixed `some v` binder in emitted Lean replaced by a fresh name from the declaration's name supply
- `packages/translate/test/nullish-binder.test.ts`: the repro above (and one per other site that a source can reach), compiled by the real Lean with a Node-checked `#guard`

## Instructions
1. Write the failing real-Lean test from the repro first.
2. Replace each fixed binder with `ctx.names.fresh(...)` (or the site's scope equivalent); keep emitted text otherwise byte-identical.
3. Regenerate the Lean corpus and confirm it is unchanged unless a corpus function had a local named `v` reaching one of these sites (justify any change).

## Acceptance criteria
- [x] the repro elaborates and its `#guard` rows agree with a fresh Node run — `npx vitest run packages/translate/test/nullish-binder.test.ts` → exit 0
- [x] `rg -n '\| some v =>' packages/translate/src` prints nothing
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` exits 0 (or the corpus change is justified)
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls
- A binder inside a pure term (`(match t with | some v => … )`) must still be fresh: the arm's body may mention a source `v`.

## Out of scope
- Any other naming change in the emission.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-12T02:20Z · wf47-impl-T-P2-116 · in-progress → review
- Did: `packages/translate/src/expr.ts` (the `??` arm with a fallible right operand, `truthiness` of an option, `landedTest`'s `inOption`, `stringPart` of an option) and `packages/translate/src/convert.ts` (`spreadReadAt`): each fixed `some v` binder is now `ctx.names.fresh("present")` (`scope.names.fresh` in convert.ts), the base `nullishOf` already uses; the arm text is otherwise unchanged. New `packages/translate/test/nullish-binder.test.ts` + fixture `packages/translate/test/fixtures/nullish-binder/` (the task's repro `plainNullish` plus one probe per other reachable site: `optTruthy`, `optOr`, `optTemplate`, `optSpread`; each keeps a `let mut v`), real Lean, 16 `#guard` rows from a fresh Node run, plus a control guard Lean must reject. Written first and red on the branch base (`Probe.lean:127:13: error: mutable variable `v` cannot be shadowed`, commit 5fd01121), green after 4e2cf5c4. Test classified in `vitest.config.ts` `SPAWNING_TESTS` (membership-only, §8). Nine existing tests pinned the old text and were updated (commit 2c4395ea): exact texts now name `present_<n>` (unit tests with a shared scope normalise its number to `present_N`).
- Acceptance:
  - `npx vitest run packages/translate/test/nullish-binder.test.ts` exit 0, 4/4 passed (real Lean ran; the red run on 5fd01121 failed 2/4 with the shadowing error).
  - `rg -n '\| some v =>' packages/translate/src` prints nothing (exit 1).
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` exit 0, "142 corpus files byte-identical" (no corpus function reaches these sites: `grep -r "some v =>" lean/TsLeanCorpus` had no `| some v =>` arm before the change).
  - `pnpm check` exits 0: deferred to §9 step 5 (no §7 exception: no scripts/**, package.json, lockfile, lakefile, toolchain or schema.ts change; the vitest.config.ts hunk is SPAWNING_TESTS membership only).
  - Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0 ("front hygiene: ok"); `node scripts/check-plan.mjs` exit 0 (652 tasks valid, 1 warning: stale tracker, by design on a branch); `npx vitest run tests/vitest-projects.test.ts packages/translate/test/nullish-binder.test.ts` exit 0 (11 passed).
  - Pre-review gate: `npx vitest run packages/translate` exit 0, 167 files, 3143 tests passed; check-step `74-corpus-lean` exit 0 (142 byte-identical); check-step `75-lake-corpus` exit 0 (build ok, check-lean-axioms clean). Steps 71-73 and 76 have no input this diff can change (translator emission only; no front-end, TSIR, assumption or Lean-library change).
- Tree: 72a7bc65c1e5398848d7d5d780176ea1c052796b before this handoff commit; base main 82d37814.
- Baseline-only: n/a (no full run by the implementer; §9 step 5 is the reviewer's).
- Probes: implementer mutations, each site reverted to the fixed `"v"` binder alone, all killed: nullish (expr.ts `case "logic"`) → nullish-binder "every probe elaborates…" (real Lean shadowing error) + "no emitted arm binds `some v`…" + mutation-expr-s03 "runs a fallible right operand only in the none arm"; truthiness → nullish-binder "no emitted arm…", mutation-expr-s06 option truthiness (3 tests), mutation-expr-s03 "value operators"; landedTest inOption → mutation-expr-s03 (2) and mutation-expr-s07 (3); stringPart → nullish-binder "no emitted arm…", alias-lens "stringPart: alias of an option", mutation-expr-s07 "an option is its payload's string…"; spreadReadAt → nullish-binder "no emitted arm…", convert.test.ts (3), mutation-expr-s06 spread. Survivors: none.
- Regenerated artifacts: unchanged (Lean corpus byte-identical; TSIR goldens and the digest have no input in this diff).
- Flakes: none (load 1.7-4.9 throughout).
- Evidence: commits 5fd01121 (red test), 4e2cf5c4 (fix), 2c4395ea (pinned tests).
- Deviations:
  1. §6.3 scope amendment: `touches` gains the probe fixture `packages/translate/test/fixtures/nullish-binder/**` (the real-Lean test needs a front-end-extracted source) and nine tests that pinned the old `some v` text or the fresh-name counter after it (`alias-lens`, `convert`, `flow-conversions`, `mutation-expr-s03/s06/s07`, `nullish-non-option-left`, `spread-merge`, `truthiness`). The module's fresh supply is one counter (`LeanNames.moduleFresh`), so a fresh binder also moves the numbers of names handed out after it in the same module (`or_2` → `or_3`, `str_1` → `str_2` in those unit tests); instruction 2's "byte-identical otherwise" holds for the arm text and for every module that reaches none of these sites (the whole Lean corpus). No active task touches any of these paths (checked against claimed/in-progress/review tasks at amendment time: only T-P0-74, disjoint). Keeps the Goal and the decision; for the reviewer.
- Open: finding for the record, no task filed: in the real-Lean probe only the do-level `match` (the `??` site) failed to elaborate; the pure-term `(match … with | some v => …)` sites elaborated with a fixed `v` over a `let mut v`, and their bodies only ever read the binder, so before the fix they were latent rather than loud; they are fresh now per the Goal. The union-arm binders `| .<tag> v =>` (`truthiness` of a union, `landedTest`'s `asHeld`, `typeof-unions.ts`) are not `some v` arms and stay out of scope ("Any other naming change"). T-P2-117 depends on this task (same `truthiness` site).
- Next: reviewer: §9 step 5 full run; the nullish-binder test spawns Lean (spawning project).

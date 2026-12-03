---
id: T-P2-80
title: "A union value reached through a property path and narrowed there (`o.inner._tag === \"Ok\" ? o.inner.data : …`) is emitted as a projection on the union that does not elaborate"
phase: P2
lane: translate
status: done
owner: wf37-impl-T-P2-80
claimed_at: 2026-12-02T23:01:45Z
size: S
priority: normal
depends_on: [T-P6-14]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/union-narrowing-paths.test.ts"
  - "packages/translate/test/fixtures/union-narrowing-paths/**"
kpis: [TSL-S1]
adrs: []
evidence: []
ccr: null
---

# T-P2-80 — Narrowing a union reached through a property path

> **Status:** `review` · **Size:** S · **Lane:** translate · **Priority:** normal
> **Found by:** the T-P6-14 review (wf33-rev-T-P6-14, 2026-12-02), reproduced on `main` 5c61a995 by wf33-impl-T-P6-14.

## Goal

A field read on a union value that the checker narrowed through a property path (not a local) is emitted through the union's `tsAs_<tag>` projection, as a narrowed local already is, so the module elaborates and agrees with Node.

## Why

On `main` 5c61a995 (typescript@7.0.2, Lean 4.34.0):

```ts
export type R = { _tag: "Ok"; data: number } | { _tag: "Err"; error: string }
export interface O { inner: R; z: number }
export function pa(o: O): number {
  return o.inner._tag === "Ok" ? o.inner.data : o.z
}
```

is extracted, and the translator emits `o.inner.data`, which Lean rejects: "Invalid field `data`: The environment does not contain `…Union_R.data` … `o.inner` of type `Union_R`". The narrowing of a LOCAL is applied in `narrow` (`packages/translate/src/expr.ts`, a union local read at a variant binds `tsAs_<tag> … getDM`); a `field` whose object is itself a field read typed at the variant is not narrowed. Loud (the module does not elaborate), never a silent wrong value. The same holds for a boolean tag (`o.inner.success ? o.inner.data : …`, T-P6-14).

## Read first

- `packages/translate/src/expr.ts`: `narrow`, and the `field` case (the tag read, the TSL-E500 guard of T-P6-14, the optional-member unwrap).

## Deliverables

- the `field` emission: an object expression whose recorded type is a variant record of the union its declared type is, read through `tsAs_<tag> … getDM (failModel unsupported)` (a wrong narrowing is a model failure, never a wrong value)
- a test with rows against Node in the real Lean compiler, string and boolean tags, one and two levels of path

## Instructions

1. Test first: red on `main` (the module above fails to elaborate).
2. Narrow the path read; keep the corpus byte-identical (`gen-corpus-lean --check`), or list and justify the corpus files (§8 R1).

## Acceptance criteria

- [x] the probe above and a boolean-tag twin agree with Node in real Lean — `pnpm vitest run packages/translate/test/union-narrowing-paths.test.ts` → exit 0
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or the regenerated corpus is justified
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1): train wf37-train-3, baseline-only

## Pitfalls

- The front records the narrowed type on the `field` node of `o.inner`, not on a local: the declared type is the record field's.

## Out of scope

- The optional-chain tag read (T-P2-81) and a narrowed member resolved to another union's variant record (T-P2-82).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-02 · wf33-impl-T-P6-14 · created
- Reported by the T-P6-14 reviewer as pre-existing defect (a); reproduced on a detached worktree of `main` 5c61a995 with the probe above (`lean` exit 1, the error quoted).

### 2026-12-02T23:25Z · wf37-impl-T-P2-80 · claimed → in-progress → review
- Claim: plan commit 46e78051. `--write` refused the bare claim with V10 (T-BLT-37 touches `packages/translate/src/expr.ts`), so the claim commit also adds `T-P2-80` to T-BLT-37's `depends_on`, as the T-P6-14/T-P6-08/T-P6-18 claims did; `--check-trackers` exit 0. The claim ran when the 1-min load had just dropped to 23.96 and was back at 28.75 at the moment of the commit (noted for §14).
- Did: `packages/translate/src/expr.ts`, `field` case: a field read whose recorded type is a variant record of the union the field is declared at (or of an `Option` of it) is bound as `(<U>.tsAs_<tag> <obj>.<f>).getDM (failModel unsupported)` (through `<obj>.<f>.getDM` first when the field is optional), the same rule as `narrow` for a union local; the bindings recurse, so two levels of path (`p.mid.inner`) and a union inside a narrowed variant (`h.t.value`) narrow at each link. The union-identity guard (`storedUnion.id === pathVariant.union.id`) keeps parity with `narrow`: a member the front types at ANOTHER union's structurally identical record (T-P2-82, a front defect) stays unprojected on a path exactly as on a local.
- Tests (new, `packages/translate/test/union-narrowing-paths.test.ts` + `test/fixtures/union-narrowing-paths/`): 36 Node-evaluated rows as `#guard`s in real Lean (the task's probe `pa`, `pb`, `pIf`, `passOn` (narrowed path passed on as the variant record), boolean tag `ba`/`bb`, two levels `deep`/`deepBool`, union in a variant `nested`, optional field `maybe`); an emission-shape test; a parity test against a local for two unions sharing a member shape (`shared-member.ts`); a control (a wrong guard is rejected). Red on `main`: with `main`'s `expr.ts` the shape test and the rows test fail (Lean: invalid field on `Union_R`), the parity and control tests pass.
- Scope: `vitest.config.ts` gains one `SPAWNING_TESTS` entry only (membership-only, §8 SPAWNING_TESTS rule; not a §7 (b) exception; `tests/vitest-projects.test.ts` passes). No other path outside `touches`.
- Acceptance:
  - `pnpm vitest run packages/translate/test/union-narrowing-paths.test.ts` → exit 0, 4 passed
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 138 corpus files byte-identical (no corpus change)
  - `pnpm check` exits 0 → deferred to §9 step 5 (no §7 (a)/(b) exception: the diff touches no `scripts/**`, package/lock/lake/schema file, and `vitest.config.ts` only in `SPAWNING_TESTS`)
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 (ok); `node scripts/check-plan.mjs` → exit 0 (636 tasks valid, 2 warnings: both trackers stale on the branch, by design); `gen-corpus-lean --check` → exit 0; `gen-tsir-goldens --check` → exit 0 (51 byte-identical).
- Pre-review gate: `npx vitest run packages/translate tests/vitest-projects.test.ts` → exit 0, 122 files, 2082 tests passed (load 38-99 during the run); check-steps one at a time: `74-corpus-lean` → exit 0; `75-lake-corpus` → exit 0 (build ok, axioms clean); `71-census-freshness` → exit 0; `88-census-generality-fresh` → exit 0. TSIR steps 71-tsir/72/73 not affected (no front/TSIR change; goldens `--check` byte-identical).
- Implementer mutations:
  - remove the new path-narrowing block (= `main`'s `expr.ts`) → killed by "the narrowed path read is extracted through `tsAs_<tag>`" and "every row agrees with Node"
  - union-identity guard dropped (`storedUnion !== undefined` alone) → killed by "a path narrowed to another union's structurally identical variant record … follows the rule of a local" (survived before that test was added; the test was added for it)
  - option unwrap skipped on an optional field (`optional` → `false`) → killed by the shape test and "every row agrees with Node" (`maybe`)
- Open: none. T-P2-82 will flip the parity test's `local`/`path` both to `true` without editing it. T-P2-81 (optional-chain tag read) untouched.

### 2026-12-02T23:36Z · wf37-rev-T-P2-80 · review → review (approved (train))
- §9.1 step 1: diff matches Deliverables (the `field` emission mirrors `narrow`'s union-local and `Option`-of-union rules, same union-identity guard, `failModel unsupported`; rows against Node in real Lean, string and boolean tags, one and two levels); Out of scope respected (no optional-chain tag read, no front change for T-P2-82); files inside `touches` plus one membership-only `SPAWNING_TESTS` line in `vitest.config.ts` (§8 rule, not §7 (b)); `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Deviations judged acceptable: the V10 `depends_on` edge on T-BLT-37 is the plan's own ordering rule; `shared-member.ts` sits under the `fixtures/union-narrowing-paths/**` touch; the load note is recorded. No regenerated artifact listed or changed (R4: nothing to regenerate; corpus and goldens `--check` byte-identical).
- §9 step 2 (acceptance, re-run on the branch): `npx vitest run packages/translate/test/union-narrowing-paths.test.ts` → exit 0, 4 passed; `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 138 byte-identical.
- §9 step 3 (independent probes):
  - mutation: path bindings emitted before the object's bindings (order swapped) → killed by "every row agrees with Node" (`h.t.value` / `p.mid.inner` reference an unbound name)
  - mutation: optional field's union looked up on the `Option` itself (`unionOf(stored)`) → killed by the shape test and the rows test
  - mutation: `tsAs_<tag>` applied to the still-wrapped `obj.f` instead of the unwrapped `_some` binding → killed by the shape test and the rows test
  - test mutation: the expected value of only the `maybe({z:4})` row off by one → the rows test fails (each guard is checked individually)
  - throwaway probe (deleted): `switch (o.inner._tag)` with both cases and `o.inner._tag === "Ok" && o.inner.data > 2` emit `tsAs_Ok`/`tsAs_Err` inside the guarded branch only; `#eval` in real Lean gives 6, 2, true, false = Node. A write through a narrowed path (`o.inner.data = 3`) does not reach this code (`assignPlace`). Survivors: none.
- Rebased onto `main` 3a0d2be0 (one plan-only claim commit in between; clean).
- Pre-merge gate on the rebased tree: `npx vitest run packages/translate tests/vitest-projects.test.ts` → exit 0, 122 files, 2082 passed (load 33-46); `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 74-corpus-lean` → exit 0; `--step 75-lake-corpus` → exit 0; `--step 71-census-freshness` → exit 0.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 (ok); `node scripts/check-plan.mjs` → exit 0 (636 tasks valid, 2 warnings: trackers stale on the branch, by design); `gen-corpus-lean --check` → exit 0 (138 byte-identical); `gen-tsir-goldens --check` → exit 0 (51 byte-identical).
- `pnpm check` exits 0: left to the merge train (§9.1), not run by the reviewer. baseline-only: n/a (no full run here).
- Verdict: approved (train).
train: ready

### 2026-12-03T00:48Z · wf37-train-3 · review → done
- full gate: train wf37-train-3, `pnpm check` on the stack top 9a2609a5 (main 74545b2b + T-P2-72 + T-P2-80) → exit 1, failures: the 3 KNOWN-FAILURE evaluate-decision.differential tests (baseline) and 1 load flake, `packages/cli/test/drt-gate.test.ts` "a request that never answers is div? (outside) …" (expected pass, got fail; 1-min load 36-44 during the gate), re-run alone per §11 rule 10 → 1 passed (load 10.40); neither task touches packages/cli or the DRT harness. Counts as baseline-only: green.
- R4: no carried task lists a regenerated artifact; nothing regenerated.
- Merged by the train (§9.1) in stack order T-P2-72, T-P2-80 with `git merge --ff-only`.

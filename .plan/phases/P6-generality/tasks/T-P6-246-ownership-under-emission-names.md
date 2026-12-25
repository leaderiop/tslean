---
id: T-P6-246
title: "A written parameter named by an emitter word (`some`) is refused as not uniquely owned: the renaming for emission leaves the ownership facts at the old id"
phase: P6
lane: translate
status: done
owner: wf183-impl-T-P6-246
claimed_at: 2026-12-25T22:21Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/translate/src/scoped-names.ts"
  - "packages/translate/test/ownership-under-emission-names.test.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-246 — the ownership facts under the emission names

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf177-impl-T-P6-216, from finding F2 of the review of T-P6-216. Older than that task. Loud: a refusal of a function that has an emission.

## Goal
Every fact of a function that names a local names it by the id its emission uses.

## Why
`withEmissionNames` gives a parameter whose name is a word of the emitter another id (`l:some` → `l:some#0`). It renames `params`, the body and `effects.mutatesParams`, and leaves `ownership.ownedLocals`, `borrowedLocals` and `escapingLocals` at the old id. Its comment says a parameter keeps its id; that is false for such a word. `backwardModeOf` reads the renamed function (`funs.ts`, `scope.ts`), so it does not find the parameter among the owned ones.

Measured on the module of `packages/translate/test/support/backward-module.ts` with the id `l:c` replaced everywhere:
- by `l:there`: `bump` and `useBump` are emitted;
- by `l:some`: `bump` is refused TSL-E501 "writes its parameter `c` (l:some#0), which is not proven uniquely owned at every call site", and `useBump` TSL-E507.

The front end refuses `there.x = 1` on a parameter today (TSL-E314), so the probe is TSIR built by hand. The same stale id makes `name-capture.test.ts` report "local `some` is emitter vocabulary" for a translator fixture with a borrowed parameter of that name (`borrowedLocals`), though its Lean is right.

## Read first
- `packages/translate/src/scoped-names.ts`: `withEmissionNames`, `bind`
- `packages/translate/src/backward-mode.ts`: `backwardModeOf`
- `packages/translate/test/name-capture.test.ts`: the scan of the renamed function

## Instructions
1. Red first: the measured case, for an owned and for an escaping parameter (its refusal must be the one of an escaping parameter), and for two parameters of which one is renamed.
2. Rename the three lists. They also name top-level locals of the body, whose emitted ids the walk of the body gives: a list with only its parameters renamed is half a fix. Correct the comment.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/ownership-under-emission-names.test.ts packages/translate/test/backward-mode.test.ts packages/translate/test/name-capture.test.ts` → exit 0, the first red before the fix
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- Which writes to a parameter the front end admits (TSL-E314).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T22:28Z · wf183-impl-T-P6-246 · in-progress → review
- Did: `scoped-names.ts`: the walk records every binding it makes with its emitted id; `withEmissionNames` builds `ownedLocals`, `borrowedLocals` and `escapingLocals` from that record (`factsUnderEmissionNames`). The false comment is gone. New test `ownership-under-emission-names.test.ts` (11 tests).
- The rule is wider than the instruction. The front end lists every binding of a function, nested ones too (`ownership/local.ts` 774, 818, 866), not only top-level locals. Two bindings of sibling scopes can be emitted under one name (`l:x`, `l:x#2` → `x`) and have different facts. So a name is owned (borrowed) when every binding of it is, and escapes when one does: the lists stay disjoint and allow nothing the source facts did not. An id nothing binds is dropped from the lists.
- Acceptance:
  - `npx vitest run packages/translate/test/ownership-under-emission-names.test.ts packages/translate/test/backward-mode.test.ts packages/translate/test/name-capture.test.ts` → exit 0, 50 passed. Before the fix the new file had 10 failures, `bump` refused as measured.
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - `pnpm check`: not run, deferred to the sentinel (§9.2)
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0; `node scripts/check-plan.mjs --touches-diff T-P6-246` exit 0; `node --experimental-strip-types scripts/gen-loop-examples.mjs --check` exit 0; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 74-corpus-lean` exit 0.
- Affected tests: shadowing, mutation-names-scoped, declaration-scope, mutation-stmt-constants, oracle-post-state, core-name-guard, constant-calls-function and mutation-expr-s01 to s10 → exit 0, 426 passed; mutation-stmt-backward and -emit → exit 0, 65 passed; `tests/vitest-projects.test.ts` → exit 0, 7 passed.
- Tree: code commit 832829c45, tree 7e11e4ddf; base 3182ac0e2
- Baseline-only: no failure seen; whole suites not run (§9.2)
- Probes: 10 mutants, 10 killed, all by the new file. owned `every`→`some`, borrowed `every`→`some`, escaping `some`→`every` → "is not owned when one is not, and escapes when one does"; lists left at the old ids → "an owned one is emitted"; null guard removed → "no facts stay no facts"; dedupe removed → "is owned when both are"; `denied` inverted → "an owned one is emitted"; only parameters recorded → "renames each of the three lists"; bindings undone with the scope → "follows every form of binding"; source id recorded as the emitted one → "an owned one is emitted".
- Throwaway probe, not committed: the backward module with `c`, `o`, `a`, `b` respelled `some`, `none`, `pure`, `throwJs` compiles in Lean, and `useBump` = 84, `useSetBoth` = 1020, `useTwice` = 707 hold by `#guard`.
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: none beyond the tests
- Deviations: none
- Open: T-P6-252 (filed): some refusals print the emission id of a local (`some#0`) to the user.
- Next: the reviewer runs the §9.2 pre-merge gate.

### 2026-12-25T22:58Z · wf183-rev-T-P6-246 · review → done
- Verdict: approved, merged under PROTOCOL §9.2.
- Did: read the diff against the task: inside the touches, no tracker edit, comment corrected. The wider rule (every binding, not only top-level locals) is right: `backwardModeOf` reads parameters, a parameter is visible in the whole function, so no other binding shares its emitted name and its facts are exact; for a name of sibling bindings the lists only allow less. `specs` keep the source ids, as before; the emission reads them only for an assignment, which a spec cannot contain.
- Acceptance:
  - `npx vitest run packages/translate/test/ownership-under-emission-names.test.ts packages/translate/test/backward-mode.test.ts packages/translate/test/name-capture.test.ts` → exit 0, 50 passed; with the source of the merge base the new file has 10 failures of 11
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - `pnpm check`: deferred to the sentinel (§9.2)
- Pre-merge gate, rebased tree: `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 4232 passed, 301 files (record 7d6a4beefcf6bcd4); `pnpm typecheck:packages` exit 0; static steps of §9.2 rule 3 exit 3 (their pass); source guards exit 0, 267 passed. On the previous rebase (before T-P6-244, which changes only the translate package): `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-246`, `gen-loop-examples --check` exit 0; the 8 cross-package files of the wave prompt exit 0, 312 passed; the digest test of `verify.test.ts` exit 0, 1 passed; check-step 88 exit 0.
- Tree: d5aa3ea82ad38260e5f5ba6c795de3f3bf9f5bcd; base 6630a78dd
- Baseline-only: no failure seen
- Probes: 14 own mutants of `scoped-names.ts`, 14 killed by the new file: owned, borrowed as `some`; escaping as `every`; escaping read from borrowed; borrowed read from owned; no `denied` filter; `denied` by source id; no dedupe; listed by emitted id; only the first binding of a repeated id; bindings undone with the scope; null facts as empty lists; parameters only; `mutatesParams` not renamed. Throwaway probe in Lean: the backward module with `c`, `o`, `a`, `b` respelled `throwJs`, `pure`, `none`, `some` has the outcomes of the plain one and compiles; `useBump` 84, `useSetInner` 7, `useSetBoth` 1020, `useFresh` 2, `useTwice` 707 hold by `#guard`; the control `useBump` 85 fails.
- Regenerated artifacts: unchanged (R4: nothing listed)
- Flakes: none
- Evidence: none beyond the tests
- Deviations: none
- Open: T-P6-252 (a refusal prints the emission id), a separate cause.
- Next: none

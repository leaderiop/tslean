---
id: T-BLT-11
title: "Admit modelled-form constructors: `new Map()`/`new Set(xs)` are no throw site, an opaque `new X()` is a fresh temporary"
phase: BLT
lane: front
status: review
owner: impl-T-BLT-11
claimed_at: 2026-10-07T15:39Z
size: S
priority: normal
depends_on: [T-BLT-02, T-SRC-04]
human_gate: null
touches:
  - "packages/front/src/ownership/params.ts"
  - "packages/front/src/lower/receiver-mutation.ts"
  - "packages/front/test/ownership-params.test.ts"
  - "packages/front/test/receiver-mutation.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-03]
findings: [C03.1]
fulfils: []
relates: [T-BLT-02, T-SRC-04]
---

# T-BLT-11 — Admit modelled-form constructors

## Goal
Two acceptance widenings that T-BLT-02 found and deliberately did NOT make (it is behaviour-preserving):
1. `externalMayThrow` (`ownership/params.ts`): an ES `libCall` the registry does not know (today only `lib:es/Map#constructor`, `lib:es/Set#constructor`) is a throw site. `libCallThrows` (the selected call form) says `new Map()`, `new Set()` and `new Set(array)` never throw. Use it, so a function that mutates a parameter and then builds a `Set` is no longer TSL-E307.
2. `isFreshTemporary` (`lower/receiver-mutation.ts`): an `extCall` whose row has `placement: "constructor"` is not proven fresh (the old code only proved a `libCall` constructor). The front lowers only `new Map`/`new Set` (a `libCall`) today, so this matters once T-BLT-08 admits more constructors.

## Why
Found by T-BLT-02's old-vs-new differential: the 5 `Set#constructor` libCalls of the goldens are the only reachable difference. Each is a soundness-bearing loosening, so it gets its own probe and review.

## Instructions
Probe first (a corpus of functions mutating a parameter then constructing a collection; Node agrees nothing throws), then switch the two sites, replace the tests that pin the conservative answer, and record the verdict changes in the handoff.

## Acceptance criteria
- [ ] `pnpm vitest run packages/front/test/ownership-params.test.ts packages/front/test/receiver-mutation.test.ts` passes with the new cases.
- [ ] Goldens, corpus and digest: `--check` exit 0 (or each change justified).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-07T16:15Z · impl-T-BLT-11 · claimed → review
- Did: (1) `ownership/params.ts` `externalMayThrow`: the `placement === "constructor"` special case is deleted; an ES `libCall` constructor is judged by its selected form like every other ES `libCall` (`libCallThrows`). `new Map()`, `new Set()`, `new Set(xs)`, `new Map(m)`, `new Map(entries)`, `new Set(s)` (all six forms of the two rows record no error) are no longer throw sites; a constructor call no form accepts (`form: null`), a model the registry does not know and a call with no registry stay throw sites; the opaque `extCall` constructor keeps the row's `always`. `builtinRow` import dropped, doc updated. (2) `lower/receiver-mutation.ts` is UNCHANGED: `isFreshTemporary` no longer exists (T-SRC-04 replaced it by `isFreshStorage`, driven by the row's `result: fresh`; every constructor row is `fresh`, so an `extCall` constructor, an unlisted owner's included, is already a fresh temporary; value-sources.test.ts "an opaque constructor (extCall) is fresh" and receiver-mutation.test.ts row "opaque constructor (extCall)" pin it since T-SRC-04). I added what T-SRC-04 did not pin: every mutating writer on a modelled constructor of every form with arguments, on an `extCall` constructor of every catalogue constructor row plus an unlisted owner (with and without an argument), and controls that the same names spelled as members are not fresh. (3) Probe fixture (`fixtures/ownership-params/input.ts`): 7 functions that mutate a parameter and then build a collection (`emptySet/emptyMap/setOfArray/setCopy/mapCopy/mapEntries/setInLoop AfterMut`) and a control with a real throw site (`setThenRepeatAfterMut`). RED on base (all 8 TSL-E307), GREEN after the switch (the 7 accepted, the control still TSL-E307). (4) `ownership-params.test.ts`: the test that pinned the conservative answer is replaced (6 modelled forms x before/after/loop-back-edge; form-ignored, `form: null`, unknown model, no registry, `extCall` constructor and a real throw site next to a constructor all still refuse), the extracted-probes test lists the new functions, and a Node test imports the fixture and shows each constructor-after-mutation returns normally with the write kept (and the control throws RangeError keeping it).
- Acceptance: `pnpm vitest run packages/front/test/ownership-params.test.ts packages/front/test/receiver-mutation.test.ts` exit 0, 2 files, 862 passed (before the final commit; included in the broad runs below); `pnpm vitest run packages/front packages/tsir` exit 0, 89 files, 6287 passed; `node scripts/gen-corpus-lean.mjs --check` exit 0 (129 byte-identical); `gen-tsir-goldens --check` exit 0 (48); `gen-loop-examples --check` exit 0; `gen-lean-grids --check` exit 0; `gen-lean-tokens --check` exit 0; `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` exit 0 (verdict pass, 252 extracted/252 built, 586 theorems PROVEN), digest file unchanged (`git status` clean); `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-builtin-ids.mjs` exit 0 (no id literal added under packages/*/src); `node scripts/check-plan.mjs` exit 0. Census: `node --experimental-strip-types scripts/tsl-census.mjs` on the branch exit 0 and on a clean detached main worktree (97a1e739, plan commits only since the base) exit 0, back to back at the same qadi state, `cmp .reports/tsl/census/qadi.json` branch vs main exit 0 (identical); both differ from the committed file by the live-qadi drift (known, T-TRK-16/T-TRK-29), restored with `git checkout`, not committed. Full `pnpm check` (run although the diff touches no scripts/vitest/package/schema: lead's instruction) at load 16-22: exit 0, 15m20s, exactly the 3 evaluate-decision KNOWN-FAILURE lines (a fourth match is the self-test "control: the listed failing test alone is a KNOWN-FAILURE"), `STEP 14-determinism`, `53-loop-examples`, `80-drt-pr`, `83-builtin-ids` all ran and passed.
- Tree: `git rev-parse HEAD^{tree}` of the code commit b8ff7f84 is 123e431d82550eac48e4696f748dfd19a9b11065; base main c4d7533b (claim commit).
- Baseline-only: no.
- Probes: 10 mutations against `ownership-params`, `receiver-mutation`, `value-sources` tests. Killed 9: M1 constructor always throws (7 tests), M2 constructor never throws with the form ignored (the `form: null` control), M3 an unknown model is not a throw site, M4 no registry is not a throw site, M6 `result: fresh` of a constructor turned into `other` (15), M7 only the `extCall` constructor not fresh (4), M8 only an unlisted owner's constructor not fresh (1), M9 a fresh constructor with arguments refused as receiver (2), M10 the control fixture loses its throw site (2). 1 survivor, M5 (`libCallThrows(...) !== null` -> `=== "unknown"`): equivalent today, no form records a `throws` (`rg "throws:" packages/tsir/src/builtins/forms.ts` empty), so `libCallThrows` never returns a named error; it is not new code (the line was already there for non-constructors).
- Regenerated artifacts: unchanged (goldens, corpus, digest `--check`/verify exit 0 with no diff). The translation output is byte-identical, so no DRT report can move: `ts-lean drt --profile pr` ran in `pnpm check` step 80 (exit 0) and nightly was not run (nothing it reads changed); the tracked `.reports/tsl/drt/*.json` are untouched.
- Flakes: none. `packages/cli/test/report.test.ts`-style wall-clock failures did not occur (load 16-22).
- Evidence: commit b8ff7f84; fixture and tests above. Census wrote under ../qadi only `node_modules/.cache/tsl-census/*.json` (the known T-TRK-16 cache: 66 files now, 62 rewritten by the two runs, 4 new); nothing else.
- Deviations: (1) `lower/receiver-mutation.ts` has no code change: widening 2 of the task text (`isFreshTemporary`) was already made by T-SRC-04 (the predicate is deleted); this task adds the missing tests for it instead of code (in `touches`; accepted by construction, reviewer to confirm). (2) A Node import test lives in `ownership-params.test.ts` (imports the fixture; no process spawn, no write, so not in SPAWNING_TESTS). (3) The task's "replace the tests that pin the conservative answer" refers to the `ownership-params.test.ts` constructor test (replaced); the `receiver-mutation.test.ts` conservative pin (M15 of the T-BLT-02 review) had already been replaced by T-SRC-04.
- Open: soundness note for the reviewer: `new Set(xs)` / `new Map(m)` are not a throw site under realm assumption 1 (builtins unmodified; `Symbol.iterator` / `Set.prototype.add` are the user-code paths) and the front admitting only array/Set/Map/entries arguments (a string, iterator or other iterable is TSL-E205); an out-of-memory RangeError is outside the model, as for every other allocation. `x:es/Proxy#constructor` is `result: fresh` in the catalogue although a Proxy wraps its target; `new Proxy` is refused TSL-E310 upstream so it is unreachable, but the row is not honest (candidate for T-BLT-05, which owns the realm-refused rows); not filed here. Nothing needs filing for this task.
- Next: reviewer rebases (main moved by plan commits only), reruns the two vitest files and the generators' `--check`; no regenerated artifact is expected. Tick the criteria and flip `done` at merge.

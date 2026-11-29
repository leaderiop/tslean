---
id: T-OUT-19
title: "A constant that calls a module function using a library call (`Math.floor`, `reduce`, `filter`, `some`, `sort`) is refused as a \"library effect\" although the call is total and pure"
phase: OUT
lane: translate
status: done
owner: wf2-impl-T-OUT-19
claimed_at: 2026-11-29T11:22:35Z
size: S
priority: normal
depends_on: [T-OUT-15, T-OUT-16, T-OUT-17, T-OUT-18, T-OUT-20]
human_gate: null
touches:
  - "packages/translate/src/funs.ts"
  - "packages/translate/test/constant-calls-function.test.ts"
  - "packages/translate/test/fixtures/constant-calls-function/**"
  - "packages/translate/test/constant-initialiser-17.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-05]
findings: [C10.16]
fulfils: []
relates: [T-OUT-15, T-OUT-17, T-OUT-18]
---

# T-OUT-19 — A constant that calls a module function using a pure library call

> **Filed 2026-10-10** from the T-OUT-15 review (`[reviewer-out15]`). Coverage (conservative over-refusal), not soundness.

## Goal
`export function half(n: number): number { return Math.floor(n / 2) }; export const H: number = half(10)` and its `reduce`/`filter`/`some`/`sort` relatives elaborate and agree with Node, or the refusal says exactly which library call has no value Lean can compute. A pure library call in a callee is judged as it already is when written directly in the initialiser.

## Why
- Reproduced on `main` plus T-OUT-15 (verified 2026-10-10: front + `translate` + Node): `half(10)` -> `H:refused/TSL-E502`, `total([1,2,3])` (`xs.reduce(...)`) -> `T:refused/TSL-E502`, `evens([1,2,3,4])` (`xs.filter(...)`) -> `E:refused/TSL-E502`, while `export const F: number = Math.floor(10 / 2)` written directly is emitted. Node loads all of them.
- `evaluationBlocker` (`funs.ts`) refuses any callee whose `fn.effects.libEffects` is non-empty ("it calls X, which uses the library effect ..."). A library call that is pure and total (a modelled `Math` function, an array method with a pure callback) carries a non-empty `libEffects` without being an effect of the kind the rule fears (randomness, time, I/O), so most real callees stay `TSL-E502` while the same call in the initialiser is accepted. Conservative, not unsound.

## Findings addressed
- **C10.16**: closed by Deliverables.

## Decision
- **D-05:** the choice is the implementer's, recorded in the handoff: refuse only the library effects that are impure or unmodelled (an allow-list from the builtins table, or a `pure` fact on the entry) and let the pure ones through, keeping the `rfl` proof as the guard.

## Read first
- `packages/translate/src/funs.ts#evaluationBlocker` (the `libEffects` line); T-OUT-15 handoff and review (gap (c)); T-OUT-17 (model failures such as `Math.floor(1.5)` are its class and must stay loud/located); the builtins registry for which entries are pure.

## Deliverables
1. The narrowed `libEffects` rule in `funs.ts`.
2. Tests in `constant-calls-function.test.ts` + fixtures, Node vs real Lean: a callee using `Math.floor`, `reduce`, `filter`, `some`, `sort`; a callee using an impure/unmodelled library call (still refused, detail names it); the direct-call control unchanged.

## Instructions
1. Reproduce. 2. Test first (rows fail on `main`), then the fix; `pnpm exec vitest run packages/translate`; five `scripts/gen-*.mjs --check`; `pnpm check` once. Extend the registered test file (no `vitest.config.ts` edit).

## Tests replaced (deleted / moved)
- **New at the interface:** the rows above. **Kept:** the T-OUT-15 `external`/`thrower` refusals.

## Acceptance criteria
- [x] The shapes agree with Node in real Lean; the impure ones are refused with a detail naming the call — `pnpm exec vitest run packages/translate/test/constant-calls-function.test.ts`.
- [x] Mutation proof, KILLED/SURVIVED, at least 10.
- [x] Corpus and TSIR goldens byte-identical or each change justified.
- [x] `pnpm check` exits 0 (baseline-only: the run's only failures are the 3 known `evaluate-decision.differential` tests and the oracle T-TRK-03 test known failing on main; see the handoff)
- [x] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- A library call that is partial in the model (`Math.floor(1.5)`, array index past the end) is T-OUT-17's class: it must not turn into silently different values.

## Out of scope
- Model failures (T-OUT-17); the order of constants (T-OUT-13, T-OUT-18).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-29T09:58Z · claude-orchestrator · claimed → todo
- stale-claim released by claude-orchestrator: no branch `tsl/T-OUT-19-*` and none 48 h after claimed_at (PROTOCOL §5); no worktree, no commits to recover.

### 2026-11-29T12:20Z · wf2-impl-T-OUT-19 · in-progress → review
- Did: `packages/translate/src/funs.ts#evaluationBlocker`: the blanket `fn.effects.libEffects.length > 0` refusal is gone (D-05 choice: an allow-list from the builtins table). A callee's `libCall` is allowed when its `form` is one of the catalogue's facade forms (`@ts-lean/tsir/builtins#FORM_IDS`, new `PURE_LIBRARY_FORMS`): each is a deterministic function of its operands with a `TsLean` row, so it is judged exactly as the same call written in the initialiser (the T-OUT-17 reference run `checkConstant`, then Lean's `rfl`). A `libCall` with `form: null` (an adapter operation, e.g. Effect's) is refused, naming the model (`unmodelledLibraryCall`). Impure calls (`Math.random`, `Date.now`) are not `libCall`s but opaque `extCall`s: the external check now runs BEFORE the throw check (an extCall is also counted as a possible throw, which hid the call behind "may throw") and names the operation (`firstExternal`, DFS over call/value edges); the direct-initialiser external detail names it too. `sort`, the only writing form, writes a parameter only as `mutatesParams` (refused on its own) and is reduced by Lean only for ≤1 element (T-OUT-17's `fails` otherwise), so no mutation of a module constant can become observable.
- Tests: new describe "T-OUT-19, C10.16" in `constant-calls-function.test.ts` + fixtures `constant-calls-function/library` (H `Math.floor`, T `reduce`, E `filter`, S/NO `some`, SORTED `sort(cmp)` of one element, D `map`, B `Math.max`+`Math.abs`, HT through two callees, F the direct-call control) and `library-impure` (ROLL `Math.random`, STAMP `Date.now`, VIA_ROLL transitive, DIRECT, FRAC `Math.floor(7/2)`, SORTED/DIRECT_SORTED `sort` of 3 elements, in a callee and directly: the same refusal). Rows: emitted with `rfl`; real Lean vs Node values; a wrong-value control; impure refused with the call named; a TSIR-level row (form erased) for the `form: null` rule. Red on main: 5 of 6 rows failed at b47d7381 before the fix. Kept: T-OUT-15 `external`/`thrower` refusals (pass unchanged); FLOORED in `refused` now refuses via the model run (`non-integral`) instead of the libEffects rule.
- Acceptance:
  - `pnpm exec vitest run packages/translate/test/constant-calls-function.test.ts` → exit 0, 65 passed
  - Mutation proof (`python3 /tmp/claude-1002/-home-yopu-Project-Perso-tslean/540e1bc2-431b-4713-9ed8-e31893399757/scratchpad/wf2-impl-T-OUT-19/mutate-out19.py`, 12 mutants of funs.ts, the T-OUT-19/refused/external/thrower rows): M1 empty allow-list, M2 no form check, M3 firstExternal null, M4 no transitive external, M5 external after throw, M6 old libEffects rule restored, M7 model-run `fails` not refused, M8 direct external unnamed, M9 `x:` prefix kept, M10 scan extCall instead of libCall, M11 `form: null` allowed, M12 no call/value edges in firstExternal → 12 KILLED, 0 SURVIVED
  - `node --experimental-strip-types scripts/gen-{tsir-goldens,corpus-lean,lean-grids,lean-tokens,loop-examples}.mjs --check` → each exit 0 (byte-identical; the digest's inputs are unchanged)
  - `pnpm check` (detached, worktree) → exit 1, baseline-only: ratchet "10367 tests, 1 unexpected failure(s), 3 known failure(s)"; the unexpected one is `oracle.test.ts` "no request that Node diverged on was answered by the oracle within the old 20 s window (T-TRK-03)", named as failing on main by the orchestrator (under diagnosis elsewhere). All check-steps 01..90 ran and passed (vitest is the last step).
  - `node scripts/check-plan.mjs` → exit 0, 520 tasks valid (2 warnings: both trackers stale, by design on a branch)
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 ("front hygiene: ok")
  - `pnpm exec vitest run packages/translate` → 937 passed, 2 failed before the scope amendment: `constant-initialiser-17.test.ts` (LAST_OF, fixed below, then `-t "library forms, statements"` → 2 passed) and the oracle T-TRK-03 test
- Tree: 8e3632b5 (HEAD 06144577 before this entry); base 44add0ff (main has moved since: reviewer rebases)
- Baseline-only: yes (3 KNOWN-FAILURE evaluate-decision.differential + the oracle T-TRK-03 test known on main)
- Probes: 12 mutants, 12 killed, 0 survivors
- Regenerated artifacts: unchanged (all generators --check byte-identical)
- Flakes: oracle T-TRK-03 test failed in the translate run and the full check, passed alone once (`-t "old 20 s window"`, loadavg 35.75 37.62 33.88); it is the known main failure.
- Evidence: commits b47d7381 (tests red), 9690720d (fix), 06144577 (scope amendment)
- Deviations:
  1. Scope amendment (§6.3): `packages/translate/test/constant-initialiser-17.test.ts` added to `touches`. Its `REFUSED_OTHERWISE` list pinned `LAST_OF` (`lastOf([1, 2, 3])`, a callee using `xs.at(-1)`) as refused by the old libEffects rule; it is now emitted and the same test's step 1 elaborates it in real Lean with Node's value (3). Only the list and its comment changed. No open task touches the file (T-OUT-17, T-PIPE-07 are done).
  2. `sort` cannot be a value beyond one element: it is the model's limit (T-OUT-17: Lean's `rfl` does not unfold the merge sort), so the sort row of the Goal is a one-element value plus a located refusal naming `sort(compare)` of 3 elements, identical in a callee and directly (the Goal's "or the refusal says exactly which library call").
  3. The external detail now names the operation and is checked before "may throw": `IDX` in `external` now says "reaches an external library operation that has no model: `es/String#prototype.indexOf`" (its existing regex accepts both).
- Open: none.
- Next: no `fixtures/README.md` provenance row added: the `packages/translate/test/fixtures/constant-calls-function/*` directories have none and that file is outside touches.


### 2026-11-29T13:30Z · wf2-rev-T-OUT-19 · review → in-progress (changes requested)
- Reviewed: diff `main...tsl/T-OUT-19-pure-lib-callee` (base 44add0ff) against Deliverables / Out of scope / Pitfalls / D-05 and §7. Tracker diff on the branch: empty. Files changed: all inside `touches` (with the §6.3 amendment).
- Deviations judged: (1) scope amendment for `constant-initialiser-17.test.ts`: accepted (LAST_OF is now emitted and the same test elaborates it with Node's value; no open task touches the file). (2) `sort` of >1 element as a located refusal: accepted (T-OUT-17's model limit; the Goal's "or the refusal says exactly which library call"; SORTED and DIRECT_SORTED give the same detail). (3) external named and checked before "may throw": accepted (IDX regex still matches). (4) no `fixtures/README.md` row: accepted (no constant-calls-function fixture has one; outside touches). (5) rebase: not done (no approval).
- Re-run (clean branch, HEAD 63c60fb6, no local changes):
  - `pnpm exec vitest run packages/translate/test/constant-calls-function.test.ts` → exit 0, 65 passed
  - `pnpm exec vitest run packages/translate` → 938 passed, 1 failed: only the oracle T-TRK-03 test known failing on main (loadavg 25.33 20.17 20.27)
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; `node scripts/check-plan.mjs` → 520 tasks valid (2 warnings: trackers stale, by design on a branch)
  - `node --experimental-strip-types scripts/gen-{tsir-goldens,corpus-lean,lean-grids,lean-tokens,loop-examples}.mjs --check` → each exit 0
- Probes (throwaway fixtures, removed): a callee sorting / assigning a module-level capture is not extracted at all (no def, so no wrong value); `lastOf([])` (`at` past the end) and `Math.round/trunc/ceil` in a callee are emitted and agree with Node in real Lean; `apply(roll)` (value edge), recursive `rec` and mutually recursive `ping/pong` reaching `Math.random`/`Date.now`, and `Math.floor(2.5) + Math.random()` are all refused naming the call. The implementation behaves correctly on every probe.
- Mutations (reviewer's own, `funs.ts`, run against constant-calls-function + constant-initialiser-17, 76 tests): M1 empty allow-list KILLED; M2 `e.form === null ||` dropped SURVIVED (equivalent: `PURE_LIBRARY_FORMS.has(null)` is false); M3 unmodelled check removed KILLED; M4 `x:` kept KILLED; M5 no recursion in firstExternal KILLED; M6 `value` edge dropped from firstExternal SURVIVED; M7 external after throw KILLED; M8 direct detail unnamed KILLED; M9 old libEffects rule restored KILLED; M10 unmodelledLibraryCall keeps the last call, not the first SURVIVED (minor); M11 `seen` guard of firstExternal removed SURVIVED; M12 allow-list membership dropped (form !== null only) SURVIVED (equivalent: the schema forces `form` into FORM_IDS or null, and the set is all of FORM_IDS). 12 run, 7 killed, 5 survived (2 equivalent).
- Findings (fix, then back to review):
  - [ ] **F1 (M11, non-equivalent survivor):** the cycle guard of `firstExternal` has no test. Removing `if (seen.has(current)) return null` makes `translate()` recurse without end (stack overflow) on a recursive callee that reaches an external, since `firstExternal` runs before the recursion check. Add to `library-impure` a self-recursive callee (`export function rec(n: number): number { return n <= 0 ? Math.random() : rec(n - 1) }; export const RC: number = rec(2)`) and a mutually recursive pair (`ping` → `Date.now()` / `pong` → `ping`; `export const PP: number = pong(1)`), each asserted refused TSL-E502 with the detail naming `es/Math#random` / `es/DateConstructor#now`. Re-run M11: it must be KILLED.
  - [ ] **F2 (M6, non-equivalent survivor):** the `value`-edge branch of `firstExternal` has no test. With it dropped, a callee that passes an impure function as a value (`export function apply(f: () => number): number { return f() }; export function viaValue(): number { return apply(roll) }; export const VV: number = viaValue()`) falls through to "may throw" and no longer names the call (the Acceptance's "a detail naming the call"). Add that row to `library-impure`, asserting `/calls \`viaValue\`, which reaches an external library operation that has no model: \`es\/Math#random\`/`. Re-run M6: it must be KILLED.
  - [ ] **F3 (optional, M10):** `unmodelledLibraryCall` says "the first library call"; no row has two formless calls, so "first" is not pinned. Either add a second formless call to the erased-form row and assert the first is named, or drop "first" from the doc comment.
  - [ ] Update the handoff: the new rows, the mutation re-runs for M6 and M11, the test count.
- Baseline-only: not evaluated (no full run: changes requested before §9 step 5).

### 2026-11-29T13:50Z · wf2-impl-T-OUT-19 · in-progress → review
- Did (review findings of wf2-rev-T-OUT-19, test-only, no change to `funs.ts`):
  - [x] **F1 (M11):** `library-impure` gains `rec` (self-recursive, `Math.random()` at its base) with `RC = rec(2)`, and `ping` (`Date.now()` at its base) / `pong` (calls `ping`) with `PP = pong(1)`; asserted refused TSL-E502 naming `es/Math#random` / `es/DateConstructor#now`. Deviation from the review's wording: the recursive call is written FIRST (`n > 0 ? rec(n - 1) : Math.random()`, same for `ping`). With the review's order (external first), `firstExternal` meets the external before re-entering the cycle, and M11 still SURVIVED (76 passed, measured); with the recursive edge first the walk re-enters the cycle, so without the guard `translate()` recurses without end.
  - [x] **F2 (M6):** `library-impure` gains `apply(f)` / `viaValue()` (`apply(roll)`) with `VV = viaValue()`; asserted `/calls \`viaValue\`, which reaches an external library operation that has no model: \`es\/Math#random\`/`.
  - [x] **F3 (M10, optional, done):** the formless-call row also erases the forms of `biggest` (`Math.max(a, Math.abs(b))`, two formless calls) and asserts the detail names the first, `lib:es/Math#max`; control: `B` is emitted with the forms.
  - [x] Handoff updated (this entry).
- Acceptance:
  - `pnpm exec vitest run packages/translate/test/constant-calls-function.test.ts packages/translate/test/constant-initialiser-17.test.ts` → exit 0, 76 passed (65 + 11; the new rows are assertions inside the existing `it`s, so the count is unchanged)
  - Mutation re-runs (`python3 /tmp/claude-1002/-home-yopu-Project-Perso-tslean/540e1bc2-431b-4713-9ed8-e31893399757/scratchpad/wf2-impl-T-OUT-19-fix/mutate-fix.py`, against the two files above): M6 `value` edge dropped from firstExternal → KILLED (1 failed); M10 unmodelledLibraryCall keeps the last call → KILLED (1 failed); M11 `seen` guard of firstExternal removed → KILLED (1 failed). With the reviewer's 12: 10 killed, 2 survivors, both equivalent (M2, M12).
  - `pnpm exec vitest run packages/translate` → 938 passed, 1 failed: only the oracle T-TRK-03 test known failing on main (loadavg 17.93 16.85 18.04)
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; `node scripts/check-plan.mjs` → exit 0, 520 tasks valid (2 warnings: trackers stale, by design on a branch)
  - `node --experimental-strip-types scripts/gen-{tsir-goldens,corpus-lean,lean-grids,lean-tokens,loop-examples}.mjs --check` → each exit 0 (byte-identical)
- Baseline-only: not re-run in full (test and fixture change only; the full run is the reviewer's, §9 step 5)
- Files: `packages/translate/test/constant-calls-function.test.ts`, `packages/translate/test/fixtures/constant-calls-function/library-impure/input.ts` (both inside touches)
- Open: none.

### 2026-11-29T14:20Z · wf2-rev-T-OUT-19 · review → done (approved)
- Reviewed (second round): fix commit (now 1388c474 before the final rebase) against F1–F3 of the change request; test and fixture only, `funs.ts` unchanged since the first review. Tracker diff on the branch: empty. Files changed: all inside `touches`.
- Deviation judged: F1 fixture order (recursive call before the external). Accepted, reproduced: with the review's order (`n <= 0 ? Math.random() : rec(n - 1)`, same for `ping`) and the `seen` guard removed, `constant-calls-function.test.ts` → 65 passed (M11 SURVIVED); with the implementer's order the same mutant is KILLED. The review's text was wrong, the fixture is right.
- Re-run (clean branch):
  - `pnpm exec vitest run packages/translate/test/constant-calls-function.test.ts packages/translate/test/constant-initialiser-17.test.ts` → exit 0, 76 passed
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; `node scripts/check-plan.mjs` → exit 0 (2 warnings: trackers stale, by design on a branch)
  - `node --experimental-strip-types scripts/gen-{tsir-goldens,corpus-lean,lean-grids,lean-tokens,loop-examples}.mjs --check` → each exit 0 (byte-identical)
- Mutations (reviewer, round 2, against the two files above): R6 `value` edge dropped from firstExternal KILLED; R11 `seen` guard removed KILLED; R10 unmodelledLibraryCall keeps the last call KILLED; R13 external check moved after the throw check KILLED; T1 (test mutation) F1 fixture with the external first SURVIVED as a fixture, and with R11 applied too → 65 passed (confirms the deviation). Combined with round 1: of the 12 implementation mutants, 10 killed, 2 survivors both equivalent (M2, M12).
- Rebase: onto main ddac64c3, then again onto 0c0025c0 (main moved during the full run: T-VAL-09 and a T-RUN-14 filing; the only code change is `packages/tsir/src/value.ts`, a rename not referenced by translate). R4: the task lists no regenerated artifact; all generators `--check` byte-identical after each rebase.
- Full gate (once, on the tree rebased onto ddac64c3, detached in the worktree): `pnpm check` → exit 1; ratchet "10403 tests, 1 unexpected failure(s), 3 known failure(s)". The 3 known are `evaluate-decision.differential`. The unexpected one is `packages/cli/test/oracle-build.test.ts` "processProgramOracleAsync (SIGTERM ignored: the adapter escalates to SIGKILL)": under load the toolchain probe saw an empty `lake env lean --version` (timing; cli package, not touched by this task). Re-run alone (§11.10): `pnpm exec vitest run packages/cli/test/oracle-build.test.ts` → 20 passed, loadavg 9.97 17.24 19.08. The oracle T-TRK-03 test passed in this run. All check-steps other than vitest passed.
- After main moved (re-run of what the new commits can affect): `pnpm typecheck:packages` → exit 0; the five generators `--check` → exit 0; `pnpm exec vitest run packages/tsir packages/translate/test/constant-calls-function.test.ts packages/translate/test/constant-initialiser-17.test.ts` → 26 files, 1856 passed; `node scripts/check-plan.mjs` → exit 0.
- Baseline-only: yes (the 3 known `evaluate-decision.differential` failures; one load flake in `oracle-build.test.ts` outside this task's packages, which passed alone, loadavg recorded above)
- Open: none.

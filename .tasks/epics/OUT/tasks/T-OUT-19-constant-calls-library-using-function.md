---
id: T-OUT-19
title: "A constant that calls a module function using a library call (`Math.floor`, `reduce`, `filter`, `some`, `sort`) is refused as a \"library effect\" although the call is total and pure"
phase: OUT
lane: translate
status: review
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


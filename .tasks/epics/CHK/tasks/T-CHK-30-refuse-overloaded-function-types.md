---
id: T-CHK-30
title: "A type with more than one call signature (an overload set) is refused by kind in the type mapper, so a later rest overload is never hidden"
phase: CHK
lane: front
status: done
owner: wf4-impl-T-CHK-30
claimed_at: "2026-11-29T17:47:55Z"
size: S
priority: critical-path
depends_on: [T-CHK-29, T-CHK-24, T-CHK-13, T-CHK-25, T-CHK-26]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/test/overloaded-function-types.test.ts"
  - "packages/front/test/fixtures/overloaded-function-types/**"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-09]
findings: [C09.30]
fulfils: []
relates: [T-CHK-24, T-CHK-29]
---

# T-CHK-30 — Refuse overload sets in the type mapper

> **Filed 2026-10-06 under PROTOCOL §6.5** from the T-CHK-24 reviewer's gap (2). **Checked first:** no open task covers `callSignatures[0]`; `rg --hidden "callSignatures\[0\]" .tasks .plan` only hits merged handoffs. `depends_on` T-CHK-29 is the V8 order on `types.ts` and `mapType`'s signature branch (same lines); T-CHK-13/25/26 are the other open editors of `types.ts`. Pre-existing on `main`.

## Goal
`mapType` no longer maps only `callSignatures[0]`. A type with more than one call signature is refused by kind (the overload set is outside the model: TSIR has one signature per function type), so a later rest overload (or any overload) is never silently hidden behind the first.

## Why
For `type F = { (a: number): number; (...xs: number[]): number }` or a declared overloaded function used as a value, `types.ts` maps the first signature to a fixed-arity `fn` type. A call resolving to the later rest overload is refused at the call (`TSL-E230`), but the TYPE hides the overload, so a function value, parameter or field of that type is typed as if only the first signature existed (soundness-adjacent, critical-path; no silent wrong value found yet). T-CHK-24 refused every rest function type, but only the one it saw first.

## Findings addressed
- C09.30: closed (overload sets are refused; real overload support, if ever wanted, is a separate decision).

## Decision
- D-09 (a shape the mapper cannot model is refused by kind). Choice made here: refuse (not "map all and refuse any rest"), because TSIR has no overload representation, so even a non-rest second signature would be dropped. Code: `TSL-E230` as in T-CHK-24 (read spec 008 first; if a better existing row fits, use it and say so). No new code, no CCR.

## Read first
- `packages/front/src/types.ts` `mapType` call-signature branch, `mapSignature`; T-CHK-24 and T-CHK-29 handoffs and test shapes.
- How an overloaded function DECLARATION is lowered (`function f(a: number): number; function f(a: any): any {...}`): the implementation signature is not visible to callers; make sure only the call-visible overload list is counted and that existing extracted overloaded declarations (search the corpus and fixtures) are handled deliberately: if some now flip, report each as an acceptance change.

## Deliverables
- `types.ts`: in `mapType`'s call-signature branch, `callSignatures.length > 1` returns a located diagnostic naming the overload count; `length === 1` is unchanged. Reads stay `certain`.
- `packages/front/test/overloaded-function-types.test.ts` + fixture `overloaded-function-types/input.ts`: a two-signature call-signature type (fixed then rest, rest then fixed, fixed then fixed), an overloaded function used as a parameter or field value (`typeof overloaded`), an interface/alias holding an overload set, `xs.map(overloaded)`; each refused with its code and location; single-signature controls (fixed, optional, generic-refused-before) still extract and an overloaded function that is only CALLED (resolving to one overload, never used as a value) keeps its pre-existing result (pin it, whatever it is on `main`).
- Census `cmp` and generators as in T-CHK-29; library overload sets reached by the corpus (`Array.prototype.concat`, `String.prototype.replace`) are read as call signatures by `lowerOpaqueCall`/externals, not mapped here: verify with the census and report any flip.

## Interface
```ts
// No new export. Behaviour: callSignatures.length > 1 -> Diagnostic (TSL-E230), located; length 1 unchanged.
```

## Instructions
1. Fixture and tests first; record the baseline on `main` (which cases extract today).
2. Add the length check before `mapSignature`; do not change `mapSignature`.
3. Run the front and drt suites, `lower-panic` and sweep tests, generators in check form, census `cmp`.

## Tests replaced (deleted / moved)
- **New at the interface:** `overloaded-function-types.test.ts`.
- **Deleted:** none. **Kept unchanged:** `rest-function-types.test.ts`, `callable-object-types.test.ts` (T-CHK-29), goldens, corpus (unless a flip is justified).

## Acceptance criteria
- [x] Overload sets are refused, located; controls extract — `npx vitest run packages/front/test/overloaded-function-types.test.ts` exit 0.
- [x] Mutation: `> 1` to `> 2`, drop the check, check only when a later signature is rest, check only the first two: each fails a named test; report killed/survivors.
- [x] Corpus, goldens and census unchanged, or each change justified (R3); generators `--check` exit 0; census `cmp` exit 0 (report `../qadi` writes, T-TRK-16).
- [x] `node scripts/check-plan.mjs` exits 0.

## Pitfalls
- Do not confuse the implementation signature of a declaration overload with a visible overload.
- Do not touch call lowering or `mapSignature`'s rest rule (T-CHK-24 owns it).

## Out of scope
- Callable object types: T-CHK-29. Real rest or overload support: T-CHK-25.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-29T18:05Z · wf4-impl-T-CHK-30 · in-progress → review
- Did: fixture `packages/front/test/fixtures/overloaded-function-types/{input.ts,tsconfig.json}` and `packages/front/test/overloaded-function-types.test.ts` (22 tests). Refused `TSL-E230`, located at the use line, message pinned to `<label> with N call signatures: an overload set is outside v0 (one signature per function type)`: fixed-then-rest, rest-then-fixed, fixed-then-fixed, three and four signatures (the four-signature one ends in a rest overload), a generic-plus-fixed overload alias, an inline overload object type, `typeof ov` (an overloaded declaration) as a parameter, as a return type and as a field of an inline record, `xs.map(ov)` (refused at the call line), the interface `OverloadIface` (refused at its declaration, named) and its uses directly and through an alias, a record `HoldsOverloads` whose field is an overload set (refused as a whole, naming the field). Controls: single fixed signature (arrow and object-literal form), optional, single rest: still extract with the pinned `fn`. A single generic signature keeps `TSL-E111`. `typeof oneVisible` (one overload plus an implementation) maps to `fn` of its one visible overload, so the implementation signature is not counted. Pinned as on `main`: `callsOv` (only CALLS `ov`) is refused `TSL-E217` (its overload signatures have no body, `TSL-E230` "function ov has no body"; the one-row question is T-CHK-46), and no overload refusal is reported on the `ov(1)` line.
- **Deviation (plan drift, no code change needed):** the Deliverable (`callSignatures.length > 1` refused, located, naming the count; length 1 unchanged; reads `certain`) is already on `main` since T-CHK-29 (`callableShape` admits a plain function type only with `calls.length === 1`, `callableObjectRefusal` refuses `calls > 1` first, with the count; recorded there as an accepted deviation, with a note handing the tests and mutations to this task). So Instruction 2 ("add the length check before `mapSignature`") is satisfied by the existing check; adding a second count check in `mapObject` would duplicate it at three call sites (`mapObject`, `mapIntersection`, interface pass 1) for no behaviour change. The only `types.ts` edit is the comment on that branch (points at this task and test; states that only the call-visible list counts). The T-CHK-29 note (the "drop the check" mutation is masked unless the tests pin the message) is handled: every refusal test pins the overload message and the count, so dropping the branch is killed (below). `mapSignature` and call lowering untouched.
- Baseline: on `main` (`types.ts` of `main`, this fixture): 22/22 pass (identical behaviour: comment-only diff). Before T-CHK-29 (`types.ts` of `d7b61266`): 17 failed, 5 passed: every overload set EXTRACTED as `fn` of the first signature (C09.30); only the controls, `TSL-E111`, `callsOv` and the `ov(1)` line passed.
- Code choice: `TSL-E230` (as T-CHK-24/T-CHK-29); no better row in spec 008; no new code, no CCR.
- Acceptance:
  - `npx vitest run packages/front/test/overloaded-function-types.test.ts` → exit 0, 22 passed
  - Mutations (`mutate-T-CHK-30.py` in my scratch dir, each restores `types.ts`; `git diff` empty after): `gt1-to-gt2` (`shape.calls > 1` → `> 2`) KILLED (12 failed); `drop-overload-check` (branch disabled) KILLED (14); `only-when-later-rest` (an overload set is plain unless a later signature is rest, overload branch off) KILLED (15); `only-first-two-exactly-2` (refuse only exactly 2; 3+ admitted as plain) KILLED (3); `only-first-two-count-capped` (count `min(calls, 2)`) KILLED (2); `plain-allows-overloads` (`calls.length === 1` → `>= 1`, the T-CHK-29 survivor) KILLED (14); `count-dropped-from-message` KILLED (14). 7/7 killed, no survivors.
  - Generators `--check` (`TMPDIR=$PWD/.tmp`): `gen-tsir-goldens` exit 0 (49 byte-identical), `gen-corpus-lean` exit 0 (132 byte-identical), `gen-loop-examples` exit 0, `gen-lean-grids` exit 0, `gen-lean-tokens` exit 0. Corpus, goldens, digest inputs unchanged (no regenerated artifact listed or changed).
  - Census: `node scripts/tsl-census.mjs` on `../qadi` (a3ac039a) with the branch's `types.ts` and with `main`'s → `cmp` exit 0 (byte-identical). No census row carries the overload message (`grep -c "overload set"` → 0): the library overload sets the corpus reaches (`concat`, `replace`) are read as call signatures by call lowering, never mapped here; no flip. The committed `qadi.json` is stale against `../qadi` (sha c75220e committed vs a3ac039 live, as T-CHK-29 recorded): `cmp` against it exits 1 for that reason only; it was restored (`git checkout`), not in touches. `../qadi` writes (T-TRK-16): none, `git -C ../qadi status --porcelain` identical before and after (its own pre-existing `.planning/` changes untouched).
  - `node scripts/check-plan.mjs` → exit 0 (524 tasks valid; 2 warnings: both trackers stale, by design on a branch)
- Read-first check: no extracted overloaded declaration exists in `fixtures/` or `packages/*/test/fixtures` (grep for body-less `function` signatures finds only two single-signature `.d.ts` declarations in `panic-packages/rest`), so nothing flips.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 ("front hygiene: ok"); `npx vitest run packages/front` → exit 0, 85 files, 5756 tests (includes `lower-panic`, `internal-error-sweep`, `scale-sweep`, `rest-function-types`, `callable-object-types`, unchanged; load 11.08 → 89.64 during the run); `npx vitest run packages/drt` → exit 0, 9 files, 302 tests (load 88.30).
- Full `pnpm check`: not run (no §7 full-run path in the diff); the reviewer's §9 step 5 run is pending. baseline-only: n/a.
- `git diff --stat main...HEAD`: `packages/front/src/types.ts` (comment, 3 lines), the test, `fixtures/overloaded-function-types/{input.ts,tsconfig.json}`, this task file; all inside `touches`; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` prints nothing.
- Open: none. No `fixtures/README.md` row, as for the sibling front fixtures (T-CHK-29 precedent). Next: T-CHK-46 (overloaded DECLARATIONS: the duplicate `v:…#ov` rows visible in this fixture's outcomes) can start from this fixture.

### 2026-11-29T18:29Z · wf4-rev-T-CHK-30 · review → done
- Reviewed (§9, a different agent from the implementer) on a branch already based on `main` 413e729d (no rebase needed; nothing touched by `main` since the claim).
- Diff vs Deliverables / Out of scope / Pitfalls: `git diff --stat main...HEAD` = the task file, `packages/front/src/types.ts` (comment only, 3 lines), the test and the fixture; all inside `touches`. `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` prints nothing. `mapSignature` and call lowering untouched.
- Deviation (no length check added in this task) **accepted**: reproduced on `main` that `callableShape` admits a plain function only with `calls.length === 1` and `callableObjectRefusal` refuses `calls > 1` first, located, with the count; it is the single funnel for `mapObject` (line 1651), intersection members (1492) and interface pass 1 (2093), so a second check would duplicate it. The other `callSignatures` readers outside `types.ts` (`mono.ts`, `lower/module.ts returnTypeAt`) already require exactly one signature.
- Acceptance re-run: `npx vitest run packages/front/test/overloaded-function-types.test.ts` → exit 0, 22 passed. Generators `--check`: `gen-tsir-goldens` exit 0 (49 byte-identical), `gen-corpus-lean` exit 0 (132 byte-identical), `gen-loop-examples` exit 0, `gen-lean-grids` exit 0, `gen-lean-tokens` exit 0. Census: `node scripts/tsl-census.mjs` on `../qadi` (a3ac039a) with the branch's and with `main`'s `types.ts` → `cmp` exit 0; `grep -c "overload set"` in the census → 0; committed `qadi.json` restored; `../qadi` porcelain status identical before/after (no writes). `node scripts/check-plan.mjs` → exit 0 (524 tasks, 2 stale-tracker warnings by design).
- Reviewer mutations (own script, `types.ts` restored, `git status` clean after): `calls > 1`→`> 2` KILLED (12 failed); branch disabled KILLED (14); `=== 2` only KILLED (3); plain admits `calls >= 1` KILLED (14); plain admits `>= 1` and maps the LAST signature KILLED (14); count off by one in the message KILLED (15); count capped at 2 KILLED (2); label replaced by a constant KILLED (1); overload branch deleted (falls to the callable-object message) KILLED (14). 9/9 killed, no survivors.
- Probes at the interface (throwaway fixture, deleted): an interface with an overloaded METHOD (`m(a: number); m(a: string)`) refused `TSL-E230` naming the field and 2 signatures; a generic interface overload set `G<number>` refused with the overload message; an intersection of two function types refused (callable intersection member); `Array<{overload set}>` refused; `const g = ov` refused with the overload message; a union with an overload set refused `TSL-E103`. Nothing extracts as `fn` of one overload.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `npx vitest run packages/front` → exit 0, 85 files, 5756 tests.
- R4: no regenerated artifact listed or changed; nothing to regenerate.
- Full `pnpm check` (once, detached, on 22a29333 = rebased tree) → exit 0, `run-check: all steps passed`; vitest 3 failed | 10599 passed, the 3 failures are the KNOWN-FAILURE `evaluate-decision.differential` tests only. No timing flakes (load 86 → 23 during the run). **baseline-only: yes.**
- Verdict: approved; merged `--ff-only` from the primary checkout under the lock, trackers regenerated on `main`.

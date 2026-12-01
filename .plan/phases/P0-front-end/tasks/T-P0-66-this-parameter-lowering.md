---
id: T-P0-66
title: "A function expression's `this` parameter is lowered as a real lambda parameter: refuse it (or drop it) instead of emitting Lean that does not elaborate"
phase: P0
lane: front
status: done
owner: wf17-impl-T-P0-66
claimed_at: 2026-12-01T04:15:30Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/this-parameter.test.ts"
  - "packages/front/test/fixtures/this-parameter/**"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: [TSL-M2]
adrs: []
evidence: []
ccr: null
---

# T-P0-66 — `this` parameters of function expressions

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** normal
> **Found by:** the T-P2-30 reviewer (claude-reviewer-p230, 2026-09-30), probing callback shapes.

## Goal

`xs.every(function (this: void, x: number, i: number) { return x === i })` is extracted (status `extracted`) and lowered to a `libCall` whose callback lambda carries THREE TSIR params (`l:this : void`, `l:x`, `l:i`), while the lambda's own `fn` type (and the checker's signature, which excludes the `this` pseudo-parameter) has two. The translator emits `TsLean.Array.everyIdxM (fun (this : Unit) (x : JsNum) (i : JsNum) => ..) xs`, which does not elaborate (application type mismatch). The same holds for any function expression declaring `this` (a call `f(1)` of `const f = function (this: void, x: number) {..}`), and for the index-free rows (a `function (this: void, x)` callback becomes `fun this x`). It is loud (a Lean build error, never a wrong answer), but the declaration is counted as extracted and fails later (TSL-M2 mismatch).

A `this` parameter is a type annotation only (it is not an argument in JavaScript). Either drop it from the lowered lambda params (the `fn` type already omits it), or refuse it with a located diagnostic. Decide by what the body may do with `this` (the front end has no `this` model, so a body that reads `this` must stay refused).

## Acceptance criteria

- [x] the probe above is either extracted with a two-parameter lambda (and its emitted Lean elaborates and agrees with Node on a few rows) or refused with a located code; the same for a standalone function expression with a `this` parameter
- [x] a front test that fails before the change
- [x] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30 · claude-reviewer-p230 · created
- Filed by the T-P2-30 reviewer. Pre-existing (the index-free rows show it as well); not introduced by T-P2-30.

### 2026-12-01T04:25Z · wf17-impl-T-P0-66 · in-progress → review
- Did: chose "drop", not "refuse" (no new code, so no spec/ change and no CCR; `spec/components/008-tsl-diagnostics.md` and `spec/README.md` stay untouched). `lowerLambda` (`packages/front/src/lower/expr.ts`) skips a parameter named `this`. `this` is a reserved word, so only the this-parameter can have that name, and the checker allows it only first. A body that reads `this`, directly or through a nested arrow, is still refused at the read by the existing `ThisKeyword` arm (TSL-E211). New fixture `packages/front/test/fixtures/this-parameter/` and test `packages/front/test/this-parameter.test.ts` (6 tests; unit project, in-process `extractCached`, no spawn: `tests/vitest-projects.test.ts` → 7 passed).
- Scope amendment (claim commit 27f1fc2d): touches `packages/front/test/**` narrowed to `packages/front/test/this-parameter.test.ts` + `packages/front/test/fixtures/this-parameter/**`. The glob made the claim fail V10 against open `.tasks` tasks T-TRK-15, T-FLOW-31 and T-BLT-22 (`check-plan: error: ... add it to depends_on (D-01 V10)`). It was narrowed rather than adding edges to their plans.
- Acceptance:
  - probe extracted with a two-parameter lambda, elaborating and agreeing with Node. Front test: `npx vitest run packages/front/test/this-parameter.test.ts` → 6 passed (everyIndexed params `[x,i]`, mapThis `[x]`, standalone `[x]`, plain `[x,i]`; each `fn` type arity equal; readsThis/arrowReadsThis refused TSL-E211 at lines 21/26). Lean: throwaway probe (private scratch script, mirrors `packages/translate/test/array-index-callbacks.test.ts`: `translate([module])` + header + `#guard` rows computed by running the fixture in Node, `lake env lean` through `processToolchain(...).elaborate`). It printed `everyIdxM (fun (x : TsLean.JsNum) (i : TsLean.JsNum) => ...`, `mapM (fun (x ...`, `let f := (fun (x ...`, then `rows 25 elaborate exit 0` (7 arrays x everyIndexed/plain/mapThis + 4 standalone). Control: one inverted expectation → `did not evaluate to true` (rejected). Pre-fix tree (guard removed): elaboration errors `cannot evaluate code because '...everyIndexed' uses 'sorry' and/or contains errors` (also mapThis, standalone). The same holds for the standalone function expression (`standalone`).
  - front test fails before the change: guard removed → `Tests 3 failed | 3 passed` (`expected [ 'this', 'x', 'i' ] to deeply equal [ 'x', 'i' ]`).
  - `pnpm check` exits 0: deferred to §9 step 5 (no §7 exception (a)/(b): no scripts/, package.json, lockfile, lakefile, toolchain, schema.ts or vitest.config change).
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`, exit 0; `node scripts/check-plan.mjs` → exit 0 (`572 tasks valid`, 1 warning: stale tracker on branch, by design).
- Pre-review gate: `npx vitest run packages/front` → exit 0, 97 files, 7186 tests passed (load 2.51). Check-steps, one at a time: 71-census-freshness exit 0 (fresh); 71-tsir-determinism exit 0; 72-tsir-goldens exit 0 (51 byte-identical); 73-assumptions exit 0 (0 undeclared); 74-corpus-lean exit 0 (138 byte-identical). 75/76 not run: 74 shows the translator output is byte-identical and no Lean library or proof changed, so their inputs are unchanged.
- Implementer mutations (`npx vitest run packages/front/test/this-parameter.test.ts`):
  - `if (name === "this") continue` removed → 3 failed (everyIndexed, mapThis, standalone)
  - inverted to `name !== "this"` → 4 failed (+ plain)
  - An earlier positional form `index === 0 && name === "this"` let the "drop the index test" mutation survive (equivalent: a reserved word, only first), so the index test was removed (commit fbc450ae). No survivors.
- `git diff --stat main...HEAD`: task file, `packages/front/src/lower/expr.ts`, `packages/front/test/this-parameter.test.ts`, `packages/front/test/fixtures/this-parameter/{input.ts,tsconfig.json}`, all inside touches. No tracker diff.
- baseline-only: n/a (no implementer full run).
- Filed: T-P0-71 (plan commit b54188b0 on main). A function DECLARATION's `this` parameter has the same defect (`function declThis(this: void, x)` → extracted, params `["this","x"]`, probe via `extractProgram`). The fix is in `packages/front/src/lower/module.ts`, outside touches.
- Open: none.


### 2026-12-01T04:45Z · wf17-rev-T-P0-66 · review → in-progress (changes requested)
- §9.1: diff vs the Goal and acceptance: in scope; files changed are all inside touches (task file, `packages/front/src/lower/expr.ts`, `packages/front/test/this-parameter.test.ts`, `packages/front/test/fixtures/this-parameter/{input.ts,tsconfig.json}`); `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Deviations: (1) touches narrowed in the claim commit 27f1fc2d instead of adding V10 edges: accepted (the files touched are inside the narrowed globs); (2) spec/ entries unused: accepted ("drop" needs no new code); (3) T-P0-71 filed (b54188b0): accepted, a real pre-existing defect outside touches.
- §9.2 acceptance, re-run: `npx vitest run packages/front/test/this-parameter.test.ts` → 6 passed. Independent Lean probe (own fixture in `.tmp/rev-probe/`, not the implementer's: `some` with `this: unknown`, `filter` with an index, a two-argument standalone `const g = function (this: void, p, q)`, `every` indexed; `extractProgram` → `translate` → `processToolchain(...).elaborate`, expected values computed by running the fixture in Node): all 4 extracted, emitted `everyIdxM (fun (x …) (i …)`, `filterIdxM (fun (_x …) (i …)`, `someIdxM (fun (x …) (i …)`, `let g := (fun (p …) (q …)`; `rows 25 exit 0`. Control: 3 inverted expectations → exit 1 (rejected). Pre-fix (guard commented out): `fun (this : Unit) (x …)`, `Application type mismatch` at the definitions, exit 1.
- §9.3 reviewer mutations (`npx vitest run packages/front/test/this-parameter.test.ts`):
  - guard narrowed to `name === "this" && parameter.type?.kind === SyntaxKind.VoidKeyword` (drop only a `this: void`) → **SURVIVES** (6 passed). Not equivalent: every positive fixture case uses `this: void`; the only non-void `this` (`readsThis`, `this: { k: number }`) is refused for reading `this` anyway. Under this mutation `function (this: unknown, x, i) { return x > i }` (no read of `this`) keeps a `this` param again (the original defect for any non-void `this` type; the probe's `someGt` shows such a case extracts with the fix).
  - guard removed → killed by the Lean probe (above) and by the test (3 failed, as the implementer reported).
- §9.4 cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → exit 0 (572 tasks valid, stale-tracker warning by design on a branch); `npx vitest run tests/vitest-projects.test.ts` → 7 passed.
- Findings (changes requested):
  - [ ] Add a positive case whose `this` parameter has a non-`void` type and whose body does not read `this` (e.g. `xs.some(function (this: unknown, x: number, i: number) { return x > i })` and/or `function (this: { k: number }, x: number) { return x + 1 }`), asserting `extracted`, params without `this`, and `fn` arity equal; show it kills the mutation `name === "this" && parameter.type?.kind === SyntaxKind.VoidKeyword` (it must fail under that mutation and pass on the fix).
- Not run (bounce before §9.5): rebase, full `pnpm check`.

### 2026-12-01T05:35Z · wf17-impl-T-P0-66 · in-progress → review
- Did (reviewer finding 1): two positive cases with a non-`void` `this` type and a body that does not read `this`, appended at the end of `packages/front/test/fixtures/this-parameter/input.ts` (the located lines 21/26 of the refusal cases are unchanged): `someUnknown` (`xs.some(function (this: unknown, x: number, i: number) { return x > i })`) and `unknownStandalone` (`const f = function (this: unknown, x: number): number { return x + 1 }; return f(n)`). Both are rows of the positive `it.each` in `packages/front/test/this-parameter.test.ts`: status `extracted`, one lambda, params `[x, i]` / `[x]`, `fn` type arity equal. A `this: { k: number }` standalone was tried first but needs `f.call(..)` to typecheck, which the front end refuses on its own; not used. No source change in this round.
  - [x] Finding 1 fixed.
- Acceptance / finding tests: `npx vitest run packages/front/test/this-parameter.test.ts` → exit 0, 8 passed.
- Mutations (`npx vitest run packages/front/test/this-parameter.test.ts`, source restored after each, `git diff` on expr.ts empty):
  - reviewer's survivor, guard narrowed to `name === "this" && parameter.type?.kind === SyntaxKind.VoidKeyword` → **killed**, 2 failed | 6 passed (someUnknown, unknownStandalone)
  - guard removed → 5 failed (everyIndexed, mapThis, standalone, someUnknown, unknownStandalone)
  - guard inverted `name !== "this"` → 6 failed (all positive rows)
  - load 2.46 4.02 5.39
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → exit 0 (572 tasks valid, stale-tracker warning by design on a branch); `npx vitest run tests/vitest-projects.test.ts` → 7 passed (in-process test, no spawn; classification unchanged).
- Pre-review gate: `npx vitest run packages/front` → exit 0, 97 files, 7188 tests passed (load 4.42). Check-steps one at a time: 71-census-freshness exit 0 (fresh); 71-tsir-determinism exit 0; 72-tsir-goldens exit 0 (51 byte-identical); 73-assumptions exit 0 (0 undeclared); 74-corpus-lean exit 0 (138 byte-identical). 75/76 not run: translator output byte-identical (74), no Lean change.
- `pnpm check` exits 0: deferred to §9 step 5 (no §7 exception).
- `git diff --stat main...HEAD`: only touches paths + the task file; no tracker diff.
- baseline-only: n/a (no implementer full run).
- Open: none.

### 2026-12-01T06:30Z · wf17-rev-T-P0-66 · review → done (approved)
- §9.1 (re-review of the round-2 diff, commit 72b00716, rebased as 856f2a00): only `packages/front/test/fixtures/this-parameter/input.ts` (two cases appended; the located lines 21/26 unchanged) and `packages/front/test/this-parameter.test.ts` (two rows) plus the task file; no source change. All inside touches; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Deviation (`this: { k: number }` standalone replaced by `this: unknown` standalone, since a non-void object `this` needs `f.call`, which the front end refuses for its own reason): accepted; the round-1 finding asked for either, and the object-typed case is covered by the reviewer probe below. Not running 75/76 in the pre-review gate: accepted (they ran green in the full check below).
- §9.2: `npx vitest run packages/front/test/this-parameter.test.ts` → 8 passed. Round-1 Lean probe (4 shapes, 25 rows, exit 0; inverted control rejected) stands: no source change since.
- §9.3 reviewer mutations (`npx vitest run packages/front/test/this-parameter.test.ts`, source restored with `git checkout --` after each):
  - void-only guard (`name === "this" && parameter.type?.kind === SyntaxKind.VoidKeyword`) → killed, 2 failed (someUnknown, unknownStandalone): round-1 finding fixed.
  - guard removed → killed, 5 failed.
  - over-drop (`name === "this" || name === "i"`) → killed, 3 failed (everyIndexed, plain, someUnknown).
  - void-or-unknown guard (`... VoidKeyword || ... UnknownKeyword`) → survives (8 passed). Not blocking: a mutation crafted against the two `this` types the fixture uses; the real guard is type-independent (`name === "this"`). Throwaway probe at the public interface (`extractProgram` on `.tmp/rev-probe2`, tsc exit 0): `xs.some(function (this: { k: number }, x) {..})` → extracted, params `[x]`, fn arity 1; `xs.map(function (this: string, x, i) {..})` → extracted, params `[x, i]`, fn arity 2.
- §9.4 cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → exit 0 (572 tasks valid, stale-tracker warning by design on a branch); `npx vitest run tests/vitest-projects.test.ts` → 7 passed.
- §9.5: rebased onto main 3cc9d2a8 (only plan commits in between). R4: the task lists no regenerated artifact. Full `pnpm check` once on the rebased tree 856f2a00: exit 0, `run-check: all steps passed`; vitest 340 files, 12371 passed, 3 failed = the 3 KNOWN-FAILURE `evaluate-decision.differential` tests; check-steps 70–79 all ok (74 corpus-lean, 75 lake-corpus, 76 lake-proofs, 77 regeneration included). Load during the run up to 27.4 (other wave agents); no flake.
- baseline-only: yes
- Acceptance line `pnpm check` exits 0 ticked from this run.

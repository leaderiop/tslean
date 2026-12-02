---
id: T-P0-57
title: "A module's externals omit the opaque external a modelled library entry falls back to"
phase: P0
lane: front
status: done
owner: wf31-impl-T-P0-57
claimed_at: 2026-12-01T23:43:48Z
size: S
priority: normal
depends_on: [T-P0-54]
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/tsir-scope.ts"
  - "packages/front/test/externals-from-lowered-calls.test.ts"
  - "packages/front/test/fixtures/externals-from-lowered-calls/**"
  - "packages/front/test/scope.test.ts"
  - "packages/front/test/lower-module.test.ts"
  - "fixtures/golden/tsir/**"
  - ".reports/tsl/drt/pr.json"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P0-57 — Externals from the lowered calls

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** normal
> **Found by:** T-P0-54 (omp-front-54, 2026-09-29): the first draft of the TSIR well-scopedness check also required every `extCall.ext` to be declared by its module, and it failed on the corpus.

## Goal

Every `extCall` of a module names an external that module declares (`TsirModule.externals`), and the scope check of `packages/front/src/tsir-scope.ts` enforces it.

## Why

`collectExternals` (`lower/module.ts`) walks the SOURCE calls and skips every callee whose origin has a registry entry. A `modelled` entry whose call SHAPE the facade does not model (`xs.every((s, i) => …)`: the callback observes the index) is lowered to the opaque external instead (`unmodelledCallShape`, T-P0-29/T-P0-30), so the TSIR calls `x:es/ReadonlyArray#prototype.every` while the module's `externals` does not list it: `fixtures/golden/tsir/apps__field-path-shape.tsir.json` (`samePath`, `isStrictPrefix`) lists only `x:es/ReadonlyArray#prototype.slice`. The Lean corpus is unaffected (`gen-corpus-lean.mjs` derives `External.lean` from the call sites), but a consumer that reads `module.externals` (signatures, trust assumptions, reports) misses the external.

## Instructions

1. Derive a module's externals from the lowered TSIR `extCall`s (one entry per id, the signature from the call site as today), or add the fallback's external where the fallback is chosen.
2. Add the check to `scopeViolations`: an `extCall.ext` not declared by its module is a violation.
3. Regenerate the goldens; list the changed `externals`.

## Acceptance criteria

- [x] `apps__field-path-shape` lists `x:es/ReadonlyArray#prototype.every` (superseded, deviation 1 of the 2026-12-02 handoff: that `every` is no longer an `extCall`; the fallback case is pinned on `x:es/ReadonlyArray#prototype.map` in `externals-from-lowered-calls.test.ts`)
- [x] the scope check rejects an undeclared external (unit test) and passes on the corpus
- [x] `node scripts/gen-tsir-goldens.mjs --check` and `node scripts/gen-corpus-lean.mjs --check` after regeneration
- [x] `pnpm check` exits 0
- [x] `.reports/tsl/drt/pr.json` re-pinned (not needed: the corpus TSIR is byte-identical, PROTOCOL §8 R1; deviation 2) in this change, after the other generators it runs (TSIR goldens → Lean corpus → digest) (EL-COMP-009 §8.6, T-P4-14): `pnpm ts-lean drt --profile pr --out .tmp/drt-repin`, copy only `pr.json`; check-step 80 (`node -e 'import("./scripts/check-steps/80-drt-pr.mjs").then(async m=>process.exit(await m.run()))'`) → exit 0 with `0 stale module(s)`, and `pnpm vitest run packages/cli/test/drt-gate.test.ts` ("the committed pin is fresh") → exit 0; every rise and every changed per-declaration count of the re-pin is justified in the handoff

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-30T08:54Z · wf13-hygiene · todo (plan amendment, PROTOCOL §6.3)
- Scope: `.reports/tsl/drt/pr.json` added to `touches`, and one acceptance criterion (the re-pin). Reason: T-P4-14 pin freshness: re-pin after changing corpus TSIR. Since T-P4-14 (EL-COMP-009 revision 1.12 §8.6, CCR-EL-251) `ts-lean drt --pin` (check-step 80) and the drt-gate freshness test fail on a pin whose `modules` (`{path, tsirHash}`) differ from the run's; this task changes corpus TSIR (its `touches` include the TSIR goldens or a new corpus module), so it re-pins in the same change.
- `pr.json` is not a D-11 regenerated artifact (D-11 lists it as excluded; T-P4-14 decision (3) keeps it outside the closed class), so it is listed here and concurrent re-pinning tasks do not run together (§3.4). No ordering edge is added: V8 binds `.tasks` pairs only. On a rebase onto a `main` that re-pinned, regenerate the pin on the rebased tree; never merge it by hand.

### 2026-12-01T04:42Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- touches narrowed (plan, wf-plan-touches): `packages/front/test/**` → `packages/front/test/externals-from-lowered-calls.test.ts`, `packages/front/test/fixtures/externals-from-lowered-calls/**`, `packages/front/test/scope.test.ts`, `packages/front/test/lower-module.test.ts`, `packages/front/test/externals-register.test.ts`

### 2026-12-01T23:43Z · wf31-impl-T-P0-57 · todo → claimed (plan amendment, PROTOCOL §6.3)
- touches narrowed at claim: `packages/front/test/externals-register.test.ts` removed. Reason: it is in the `touches` of T-P3-10 (claimed, wf23-impl-T-P3-10), so §3 rule 4 made this task ineligible with it; this task does not need to edit it (the register is already derived from the lowered `extCall`s since T-BUG-06, 36969c51).

### 2026-12-02T00:10Z · wf31-impl-T-P0-57 · in-progress → review
- Did: `packages/front/src/tsir-scope.ts`: `scopeViolations` builds each module's declared external ids (`module.externals`) and the `Checker` reports an `extCall` whose `ext` is not among them (`… is not an external its module declares (spec 005 §2 …)`), in function bodies, spec expressions and constant initializers, per module (another module's declaration does not cover it); `assertWellScoped` therefore fails every extraction that breaks it. New `packages/front/test/externals-from-lowered-calls.test.ts` (8 tests: 5 unit on hand-built TSIR, 2 on the new fixture `packages/front/test/fixtures/externals-from-lowered-calls/` (a `map(f, undefined)` fallback, nested `slice`/`isSafeInteger`, a constant's `slice`), 1 over all 51 TSIR goldens). Instruction 1 needed no code: `collectExternals` already derives the register from the lowered `extCall`s since T-BUG-06 (36969c51, CCR-EL-185).
- Acceptance:
  - (1) superseded, see deviation 1; the fallback external is declared: `npx vitest run packages/front/test/externals-from-lowered-calls.test.ts` "lists the opaque external a modelled entry falls back to" → passed
  - (2) `npx vitest run packages/front/test/externals-from-lowered-calls.test.ts packages/front/test/scope.test.ts` → exit 0, 36 passed (unit rejections + corpus test + every-extraction test)
  - (3) `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0, 51 goldens byte-identical; `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 138 corpus files byte-identical (no regeneration needed: nothing changed)
  - (4) `pnpm check` exits 0: deferred to §9 step 5 (left unticked)
  - (5) pin: no re-pin (TSIR byte-identical); check-step 80 (`80-drt-pr.mjs`, one module) → exit 0, `0 rise(s), 0 stale module(s), 0 unpinned`, drt PASS; `npx vitest run packages/cli/test/drt-gate.test.ts -t "the committed pin is fresh"` → exit 0, 1 passed
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 (ok); `node scripts/check-plan.mjs` → exit 0 (601 tasks valid, 1 warning: stale tracker on the branch, by design); generators `--check` as in (3).
- Pre-review gate: `npx vitest run packages/front` → exit 0, 109 files, 7353 passed; check-steps, one module per command: `71-census-freshness` exit 0 (qadi fresh, 49/986), `71-tsir-determinism` exit 0, `72-tsir-goldens` exit 0, `73-assumptions` exit 0 (348 assumptions, 0 undeclared), `88-census-generality-fresh` exit 0 (extraction runs the check on the generality corpus too), `80-drt-pr` exit 0. `74`-`76` not run: the translator output and Lean are unchanged (corpus Lean byte-identical).
- Tree: base 7379bdef (claim commit on main); branch tsl/T-P0-57-externals-from-lowered-calls.
- Baseline-only: n/a (implementer runs no full check, §7)
- Probes (implementer mutations, `tsir-scope.ts`):
  - M1 the `extCall` violation never fires → killed: 5 tests (unit rejections, spec, per-module, assertWellScoped, every-extraction)
  - M2 membership test inverted → killed: the fixture extraction throws `ill-scoped TSIR` (file fails at collection)
  - M3 externals program-wide instead of per module → killed: "is per module: another module's declaration of the external does not cover it"
  - M4 the `extCall` case returns without visiting receiver/args → killed: "rejects an extCall to an undeclared external, in a body, in an argument, in a receiver, and in a constant"
  - M5 the spec checker does not read the module's externals → killed: "rejects an extCall in a spec expression …"
  - M6 the constant checker does not read the module's externals → killed: fixture extraction throws on `sliced` (and the unit test's `x:d`)
  - survivors: none
- Regenerated artifacts: unchanged (TSIR goldens, Lean corpus, digest not touched; `git diff --stat main...HEAD` lists only tsir-scope.ts, the new test, the new fixture and this task file).
- Flakes: none. Load average during the gates 13-25.
- Evidence: commits on the branch; no report files.
- Deviations:
  1. Acceptance (1) is obsolete on today's main: `fixtures/apps/field-path-shape.ts` `samePath`/`isStrictPrefix` (`xs.every((s, i) => …)`) no longer lower to an `extCall` (the golden's `samePath` body holds only `op: eq`/`and`, and the golden lists no externals at all; no TSIR golden contains an `extCall`). The fallback case the Goal names (a modelled entry whose call shape the facade does not model) is pinned instead on `xs.map(f, undefined)` → `x:es/ReadonlyArray#prototype.map` in the new fixture. Keeps the Goal.
  2. No `pr.json` re-pin and no golden regeneration: the change is a validator; the corpus TSIR is byte-identical (§8 R1: a byte-identical task proves it with `--check`).
  3. `packages/front/test/externals-register.test.ts` removed from `touches` in the claim commit (T-P3-10 overlap, see the claim entry); not edited.
  4. No spec edit: spec 005 §2 already states the invariant ("for every module m: { e.id } = { c.ext }", cited in externals-register.test.ts); the TSIR scope doc comment now names it. No CCR.
- Open: none.
- Next: reviewer: §9 step 5; the train's full gate ticks acceptance (4).

### 2026-12-02T00:14Z · wf31-rev-T-P0-57 · review (approved (train))
- Verdict: **approved (train)**. Reviewer is a different agent from the implementer (wf31-impl-T-P0-57); every result below was reproduced in `/home/yopu/Project/Perso/tsl-T-P0-57`, nothing taken from the implementer's log.
- §9 step 1 (diff): `git diff --stat main...HEAD` lists only `packages/front/src/tsir-scope.ts`, `packages/front/test/externals-from-lowered-calls.test.ts`, `packages/front/test/fixtures/externals-from-lowered-calls/{input.ts,tsconfig.json}` and this task file, all inside `touches`; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Instruction 1 needs no code: confirmed, `collectExternals` (`lower/module.ts`) registers exactly the ids in the lowered `extCall`s (`collectExternalIds(lowered, emitted)`, plus its own "emitted but no call node" internal error). The new test does not reach a child-process API (`tests/vitest-projects.test.ts` → passed), so no `SPAWNING_TESTS` entry is needed.
- Deviations, judged against reproduced evidence:
  1. accepted: `grep -l '"extCall"' fixtures/golden/tsir/*.json` → no file; `apps__field-path-shape.tsir.json` holds 0 `extCall`s although `fixtures/apps/field-path-shape.ts:40,43` still call `every((segment, i) => …)`. The fallback the Goal names is pinned on `xs.map(f, undefined)`; probe P4 below shows the test depends on that fallback shape.
  2. accepted: `gen-tsir-goldens.mjs --check` → exit 0, 51 byte-identical; `gen-corpus-lean.mjs --check` → exit 0, 138 byte-identical; check-step 80 → 0 stale modules. No re-pin needed (§8 R1).
  3. accepted: `externals-register.test.ts` unchanged on the branch; `node scripts/check-plan.mjs` → exit 0.
  4. accepted: `spec/components/005-tsir-v0.md` §2 (line 98, CCR-EL-185) already states "`externals` lists exactly the external ids the module's kept declarations call"; no spec change, no CCR.
- §9 step 2 (acceptance, re-run):
  - (1) superseded (deviation 1); `npx vitest run packages/front/test/externals-from-lowered-calls.test.ts packages/front/test/scope.test.ts tests/vitest-projects.test.ts` → exit 0, 3 files, 43 passed
  - (2) same run: unit rejections, per-module, assertWellScoped and the corpus test pass
  - (3) `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0 (51 byte-identical); `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0 (138 byte-identical)
  - (4) `pnpm check`: train (§9.1), not run by the reviewer
  - (5) check-step 80 (`80-drt-pr.mjs`, alone) → exit 0, `0 rise(s), 0 stale module(s), 0 unpinned`; `npx vitest run packages/cli/test/drt-gate.test.ts -t "the committed pin is fresh"` → exit 0, 1 passed
- §9 step 3 (independent mutation probes; each applied alone, file restored with `git checkout -- <file>`; tests: the new file + `scope.test.ts`):
  - P1 `scopeViolations` reads `module.externals.slice(1)` → killed (the fixture extraction throws `ill-scoped TSIR`, file fails at collection)
  - P2 the `extCall` violation only fires when `e.args.length > 0` → killed (4 unit tests)
  - P3 the LOWERING regresses: `collectExternals` skips pushing `x:…#prototype.map` → killed (fixture extraction throws `ill-scoped TSIR`): the new check catches the exact regression the task guards
  - P4 test probe: fixture `xs.map(f, undefined)` → `xs.map(f)` (modelled, no fallback) → killed (2 fixture tests): the fixture really exercises the opaque fallback
  - P5 the spec checker gets `new Set()` instead of the module's externals → SURVIVES the new file, `scope.test.ts` and the whole `npx vitest run packages/front` (7353 passed). Equivalent on every reachable input: `lowerSpecExpression` (`specs.ts`, `nodeCallRefusal`) refuses every `extCall` in a spec with TSL-E214, so no extracted spec expression holds one and the spec-side set is never consulted with a declared id. Not a bounce.
  - P6 the constant checker gets `new Set()` → killed (fixture extraction throws on `sliced`)
- §9 step 4 (cheap gates): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 (`front hygiene: ok`); `node scripts/check-plan.mjs` → exit 0 (601 tasks valid, 1 warning: stale tracker on the branch, by design); generator `--check` forms as in (3).
- §9 step 5 (pre-merge gate, train): main is still 7379bdef = the branch's merge base, so no rebase was needed. R4: the listed regenerated artifacts (TSIR goldens; Lean corpus by `--check`) are byte-identical; no digest change, nothing to commit. Pre-review gate: `npx vitest run packages/front` → exit 0, 109 files, 7353 passed; check-steps one module per command: `71-census-freshness` exit 0, `71-tsir-determinism` exit 0, `72-tsir-goldens` exit 0, `73-assumptions` exit 0 (348, 0 undeclared), `88-census-generality-fresh` exit 0, `80-drt-pr` exit 0. Extra: `npx vitest run packages/cli/test/extract.test.ts` → exit 0, 9 passed.
- Load: 16-29 during the gates; no flakes, no re-runs.
- Note (not a finding): the new fixture has no `fixtures/README.md` provenance row; only 5 of 90 `packages/front/test/fixtures/*` have one, so this follows the package's practice.
- baseline-only: n/a (no full run by the reviewer; the train's full gate ticks acceptance (4))
- train: ready

### 2026-12-02T01:50Z · wf31-train-5 · review → done
- Merge train wf31-train-5 (§9.1), carrying T-P0-57 alone. Boarded on main b357f541; stack in a detached worktree (`../tsl-train-wf31-5`), the branch's 5 commits cherry-picked cleanly; top of stack 76948b72.
- R4 on the top of the stack: `gen-tsir-goldens.mjs` (51 goldens) and `gen-corpus-lean.mjs` (138 files) re-run → byte-identical, nothing to commit; the digest is not listed.
- full gate: train wf31-train-5, `pnpm check` → exit 0 (`run-check: all steps passed`; vitest 373/374 files, 12975 passed, 3 failed = the 3 KNOWN-FAILURE evaluate-decision.differential tests), baseline-only: yes. Load 20-69 during the run; no flakes, no re-runs.
- main did not move during the gate (b357f541). Acceptance (4) ticked from this run.
